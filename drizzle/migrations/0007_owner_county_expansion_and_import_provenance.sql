-- 1. Server-maintained county registry (read-only for authenticated users)
CREATE TABLE IF NOT EXISTS public.county_registry (
  county_key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  state TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.county_registry TO authenticated;
GRANT ALL ON public.county_registry TO service_role;

ALTER TABLE public.county_registry ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read county registry"
ON public.county_registry
FOR SELECT
TO authenticated
USING (true);

INSERT INTO public.county_registry (county_key, label, state, active)
VALUES ('dekalb_ga', 'DeKalb County, GA', 'GA', true)
ON CONFLICT (county_key) DO NOTHING;

-- 2. Owner-scoped county settings
CREATE TABLE IF NOT EXISTS public.owner_county_settings (
  user_id UUID NOT NULL,
  county_key TEXT NOT NULL REFERENCES public.county_registry(county_key),
  enabled BOOLEAN NOT NULL DEFAULT false,
  coverage_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (coverage_status IN ('unverified', 'staging_validated', 'verified')),
  discovery_enabled BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, county_key)
);

GRANT SELECT, INSERT, UPDATE ON public.owner_county_settings TO authenticated;
GRANT ALL ON public.owner_county_settings TO service_role;

ALTER TABLE public.owner_county_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read own county settings"
ON public.owner_county_settings
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Owners insert own county settings"
ON public.owner_county_settings
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owners update own county settings"
ON public.owner_county_settings
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- 3. Append-only audit trail for county settings
CREATE TABLE IF NOT EXISTS public.county_settings_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  county_key TEXT NOT NULL,
  action TEXT NOT NULL,
  old_value JSONB,
  new_value JSONB,
  actor UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.county_settings_audit TO authenticated;
GRANT ALL ON public.county_settings_audit TO service_role;

ALTER TABLE public.county_settings_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read own county settings audit"
ON public.county_settings_audit
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- 4. Atomic import batches
CREATE TABLE IF NOT EXISTS public.import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  county_key TEXT NOT NULL REFERENCES public.county_registry(county_key),
  source_key TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'committed', 'failed')),
  environment TEXT NOT NULL DEFAULT 'live'
    CHECK (environment IN ('staging', 'live')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  UNIQUE (user_id, county_key, idempotency_key)
);

GRANT SELECT ON public.import_batches TO authenticated;
GRANT ALL ON public.import_batches TO service_role;

ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read own import batches"
ON public.import_batches
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- 5. Append-only parcel source observations
CREATE TABLE IF NOT EXISTS public.parcel_source_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.import_batches(id),
  user_id UUID NOT NULL,
  county_key TEXT NOT NULL REFERENCES public.county_registry(county_key),
  normalized_parcel_id TEXT NOT NULL,
  property_id UUID REFERENCES public.properties(id),
  source_url TEXT NOT NULL,
  retrieved_at TIMESTAMPTZ NOT NULL,
  observation_hash TEXT NOT NULL,
  raw JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, county_key, normalized_parcel_id, observation_hash)
);

GRANT SELECT ON public.parcel_source_observations TO authenticated;
GRANT ALL ON public.parcel_source_observations TO service_role;

ALTER TABLE public.parcel_source_observations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read own parcel source observations"
ON public.parcel_source_observations
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- 6. County-scoped matching column and unique index on properties
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS county_key TEXT;

UPDATE public.properties
SET county_key = 'dekalb_ga'
WHERE county_key IS NULL
  AND lower(county) LIKE '%dekalb%';

CREATE UNIQUE INDEX IF NOT EXISTS properties_user_county_parcel_uidx
  ON public.properties (user_id, county_key, normalized_parcel_id)
  WHERE county_key IS NOT NULL;

-- 7. Owner-only ambiguous import parcel review queue
CREATE TABLE IF NOT EXISTS public.import_parcel_review (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID REFERENCES public.import_batches(id),
  user_id UUID NOT NULL,
  county_key TEXT NOT NULL REFERENCES public.county_registry(county_key),
  normalized_parcel_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  raw JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.import_parcel_review TO authenticated;
GRANT ALL ON public.import_parcel_review TO service_role;

ALTER TABLE public.import_parcel_review ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read own import parcel review"
ON public.import_parcel_review
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- 8. Validation and audit triggers on owner_county_settings
CREATE OR REPLACE FUNCTION public.validate_owner_county_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_active BOOLEAN;
  v_dekalb_validated BOOLEAN;
BEGIN
  SELECT active INTO v_active
  FROM public.county_registry
  WHERE county_key = NEW.county_key;

  IF v_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Unknown or inactive county_key: %', NEW.county_key;
  END IF;

  IF NEW.discovery_enabled IS TRUE THEN
    RAISE EXCEPTION 'Discovery cannot be enabled in this phase.';
  END IF;

  IF NEW.coverage_status = 'verified' THEN
    RAISE EXCEPTION 'Coverage status cannot be set to verified in this phase.';
  END IF;

  IF NEW.coverage_status = 'staging_validated'
     AND (TG_OP = 'INSERT' OR OLD.coverage_status IS DISTINCT FROM 'staging_validated')
     AND current_setting('app.allow_staging_validation', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'coverage_status staging_validated requires a recorded staging validation run.';
  END IF;

  IF NEW.enabled IS TRUE AND NEW.county_key <> 'dekalb_ga' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.owner_county_settings
      WHERE user_id = NEW.user_id
        AND county_key = 'dekalb_ga'
        AND coverage_status = 'staging_validated'
    ) INTO v_dekalb_validated;

    IF NOT v_dekalb_validated THEN
      RAISE EXCEPTION 'DeKalb County must be staging_validated before enabling a second county.';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_owner_county_settings ON public.owner_county_settings;
CREATE TRIGGER trg_validate_owner_county_settings
BEFORE INSERT OR UPDATE ON public.owner_county_settings
FOR EACH ROW
EXECUTE FUNCTION public.validate_owner_county_settings();

CREATE OR REPLACE FUNCTION public.audit_owner_county_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.county_settings_audit (user_id, county_key, action, old_value, new_value, actor)
    VALUES (NEW.user_id, NEW.county_key, 'insert', NULL, to_jsonb(NEW), auth.uid());
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.county_settings_audit (user_id, county_key, action, old_value, new_value, actor)
    VALUES (NEW.user_id, NEW.county_key, 'update', to_jsonb(OLD), to_jsonb(NEW), auth.uid());
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.county_settings_audit (user_id, county_key, action, old_value, new_value, actor)
    VALUES (OLD.user_id, OLD.county_key, 'delete', to_jsonb(OLD), NULL, auth.uid());
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_owner_county_settings ON public.owner_county_settings;
CREATE TRIGGER trg_audit_owner_county_settings
AFTER INSERT OR UPDATE OR DELETE ON public.owner_county_settings
FOR EACH ROW
EXECUTE FUNCTION public.audit_owner_county_settings();

-- 9. SECURITY DEFINER helper to mark staging_validated from a committed staging batch
CREATE OR REPLACE FUNCTION public.record_staging_validation(_county_key TEXT, _batch_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_batch public.import_batches%ROWTYPE;
  v_caller UUID := auth.uid();
BEGIN
  SELECT * INTO v_batch
  FROM public.import_batches
  WHERE id = _batch_id
    AND county_key = _county_key
    AND environment = 'staging'
    AND status = 'committed';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Committed staging batch not found for county %.', _county_key;
  END IF;

  IF auth.role() <> 'service_role' AND v_batch.user_id IS DISTINCT FROM v_caller THEN
    RAISE EXCEPTION 'Forbidden: caller does not own this staging batch.';
  END IF;

  PERFORM set_config('app.allow_staging_validation', 'true', true);

  INSERT INTO public.owner_county_settings (user_id, county_key, enabled, coverage_status, discovery_enabled)
  VALUES (v_batch.user_id, _county_key, true, 'staging_validated', false)
  ON CONFLICT (user_id, county_key) DO UPDATE
    SET coverage_status = 'staging_validated',
        updated_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'county_key', _county_key,
    'batch_id', _batch_id,
    'coverage_status', 'staging_validated'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_staging_validation(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_staging_validation(TEXT, UUID) TO authenticated, service_role;

-- 10. Atomic, retry-safe parcel import function
CREATE OR REPLACE FUNCTION public.apply_parcel_import(_batch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := (_batch->>'user_id')::UUID;
  v_county_key TEXT := _batch->>'county_key';
  v_source_key TEXT := COALESCE(NULLIF(_batch->>'source_key', ''), 'county_sync');
  v_idempotency_key TEXT := _batch->>'idempotency_key';
  v_payload_hash TEXT := COALESCE(_batch->>'payload_hash', '');
  v_environment TEXT := COALESCE(NULLIF(_batch->>'environment', ''), 'live');
  v_county_label TEXT;
  v_county_active BOOLEAN;
  v_county_enabled BOOLEAN;
  v_batch_id UUID;
  v_existing_status TEXT;
  v_item JSONB;
  v_norm_parcel TEXT;
  v_parcel_id TEXT;
  v_obs_hash TEXT;
  v_source_url TEXT;
  v_retrieved_at TIMESTAMPTZ;
  v_match_count INTEGER;
  v_prop_id UUID;
  v_price_status TEXT;
  v_imported INTEGER := 0;
  v_updated INTEGER := 0;
  v_reviewed INTEGER := 0;
  v_observations INTEGER := 0;
  v_obs_inserted INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'user_id is required.';
  END IF;

  IF auth.role() <> 'service_role' AND auth.uid() IS DISTINCT FROM v_user_id THEN
    RAISE EXCEPTION 'Forbidden: caller does not match batch user_id.';
  END IF;

  IF v_county_key IS NULL OR v_idempotency_key IS NULL OR length(trim(v_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'county_key and idempotency_key are required.';
  END IF;

  SELECT label, active INTO v_county_label, v_county_active
  FROM public.county_registry
  WHERE county_key = v_county_key;

  IF v_county_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Unknown or inactive county_key: %', v_county_key;
  END IF;

  IF v_environment = 'live' THEN
    SELECT enabled INTO v_county_enabled
    FROM public.owner_county_settings
    WHERE user_id = v_user_id
      AND county_key = v_county_key;

    IF v_county_enabled IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'County % is not enabled for this owner.', v_county_key;
    END IF;
  END IF;

  INSERT INTO public.import_batches (
    user_id, county_key, source_key, idempotency_key, payload_hash, status, environment
  )
  VALUES (
    v_user_id, v_county_key, v_source_key, v_idempotency_key, v_payload_hash, 'pending', v_environment
  )
  ON CONFLICT (user_id, county_key, idempotency_key) DO NOTHING
  RETURNING id INTO v_batch_id;

  IF v_batch_id IS NULL THEN
    SELECT id, status INTO v_batch_id, v_existing_status
    FROM public.import_batches
    WHERE user_id = v_user_id
      AND county_key = v_county_key
      AND idempotency_key = v_idempotency_key;

    RETURN jsonb_build_object(
      'status', CASE WHEN v_existing_status = 'committed' THEN 'already_committed' ELSE v_existing_status END,
      'batch_id', v_batch_id,
      'imported_count', 0,
      'updated_count', 0,
      'review_count', 0,
      'observation_count', 0
    );
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(_batch->'items', '[]'::jsonb))
  LOOP
    v_norm_parcel := upper(regexp_replace(COALESCE(v_item->>'normalized_parcel_id', v_item->>'parcel_id', ''), '[^a-zA-Z0-9]', '', 'g'));
    v_parcel_id := COALESCE(NULLIF(trim(v_item->>'parcel_id'), ''), v_norm_parcel);
    v_source_url := COALESCE(NULLIF(trim(v_item->>'source_url'), ''), 'https://dekalbcountyga.gov/');
    v_retrieved_at := COALESCE((v_item->>'retrieved_at')::TIMESTAMPTZ, now());
    v_obs_hash := COALESCE(NULLIF(trim(v_item->>'observation_hash'), ''), md5(v_item::TEXT));

    IF length(v_norm_parcel) = 0 THEN
      INSERT INTO public.import_parcel_review (batch_id, user_id, county_key, normalized_parcel_id, reason, raw)
      VALUES (v_batch_id, v_user_id, v_county_key, '', 'Missing parcel identifier', v_item);
      v_reviewed := v_reviewed + 1;
      CONTINUE;
    END IF;

    SELECT COUNT(*) INTO v_match_count
    FROM public.properties
    WHERE user_id = v_user_id
      AND county_key = v_county_key
      AND normalized_parcel_id = v_norm_parcel;

    IF v_match_count > 1 THEN
      INSERT INTO public.import_parcel_review (batch_id, user_id, county_key, normalized_parcel_id, reason, raw)
      VALUES (v_batch_id, v_user_id, v_county_key, v_norm_parcel, 'Multiple existing parcels matched', v_item);
      v_reviewed := v_reviewed + 1;
      CONTINUE;
    END IF;

    IF v_match_count = 1 THEN
      SELECT id, price_status INTO v_prop_id, v_price_status
      FROM public.properties
      WHERE user_id = v_user_id
        AND county_key = v_county_key
        AND normalized_parcel_id = v_norm_parcel
      LIMIT 1;

      UPDATE public.properties
      SET
        address = COALESCE(NULLIF(trim(v_item->>'address'), ''), address),
        city = COALESCE(NULLIF(trim(v_item->>'city'), ''), city),
        state = COALESCE(NULLIF(trim(v_item->>'state'), ''), state),
        zip = COALESCE(v_item->>'zip', zip),
        property_type = COALESCE(NULLIF(trim(v_item->>'property_type'), ''), property_type),
        acquisition_mode = COALESCE(NULLIF(trim(v_item->>'acquisition_mode'), ''), acquisition_mode),
        readiness_bucket = COALESCE(NULLIF(trim(v_item->>'readiness_bucket'), ''), readiness_bucket),
        title_instrument = COALESCE(NULLIF(trim(v_item->>'title_instrument'), ''), title_instrument),
        asking_price = CASE WHEN v_price_status = 'owner_entered' THEN asking_price ELSE COALESCE((v_item->>'asking_price')::NUMERIC, asking_price) END,
        price_status = CASE WHEN v_price_status = 'owner_entered' THEN price_status ELSE COALESCE(NULLIF(trim(v_item->>'price_status'), ''), price_status) END,
        price_source = CASE WHEN v_price_status = 'owner_entered' THEN price_source ELSE COALESCE(v_item->>'price_source', price_source) END,
        price_source_url = CASE WHEN v_price_status = 'owner_entered' THEN price_source_url ELSE COALESCE(v_item->>'price_source_url', price_source_url) END,
        price_retrieved_at = CASE WHEN v_price_status = 'owner_entered' THEN price_retrieved_at ELSE COALESCE((v_item->>'price_retrieved_at')::TIMESTAMPTZ, price_retrieved_at) END,
        back_taxes = COALESCE((v_item->>'back_taxes')::NUMERIC, back_taxes),
        assessed_value = COALESCE((v_item->>'assessed_value')::NUMERIC, assessed_value),
        tax_sale_date = COALESCE((v_item->>'tax_sale_date')::DATE, tax_sale_date),
        tax_sale_date_status = COALESCE(NULLIF(trim(v_item->>'tax_sale_date_status'), ''), tax_sale_date_status),
        tax_sale_source_url = COALESCE(v_item->>'tax_sale_source_url', tax_sale_source_url),
        redemption_deadline = COALESCE((v_item->>'redemption_deadline')::DATE, redemption_deadline),
        redemption_status = COALESCE(NULLIF(trim(v_item->>'redemption_status'), ''), redemption_status),
        redemption_status_source = COALESCE(v_item->>'redemption_status_source', redemption_status_source),
        is_post_auction_leftover = COALESCE((v_item->>'is_post_auction_leftover')::BOOLEAN, is_post_auction_leftover),
        scheduled_for_auction = COALESCE((v_item->>'scheduled_for_auction')::BOOLEAN, scheduled_for_auction),
        other_liens_note = COALESCE(v_item->>'other_liens_note', other_liens_note),
        source_name = COALESCE(v_item->>'source_name', source_name),
        source_url = COALESCE(v_item->>'source_url', source_url),
        retrieved_at = v_retrieved_at,
        verification_status = COALESCE(NULLIF(trim(v_item->>'verification_status'), ''), verification_status),
        notes = COALESCE(v_item->>'notes', notes),
        updated_at = now()
      WHERE id = v_prop_id;

      v_updated := v_updated + 1;
    ELSE
      INSERT INTO public.properties (
        user_id, county, county_key, parcel_id, normalized_parcel_id,
        address, city, state, zip, property_type, acquisition_mode,
        readiness_bucket, title_instrument, asking_price, price_status,
        price_source, price_source_url, price_retrieved_at,
        back_taxes, assessed_value, tax_sale_date, tax_sale_date_status,
        tax_sale_source_url, redemption_deadline, redemption_status,
        redemption_status_source, is_post_auction_leftover, scheduled_for_auction,
        other_liens_note, source_name, source_url, retrieved_at,
        verification_status, notes
      )
      VALUES (
        v_user_id,
        COALESCE(NULLIF(trim(v_item->>'county'), ''), v_county_label),
        v_county_key,
        v_parcel_id,
        v_norm_parcel,
        COALESCE(NULLIF(trim(v_item->>'address'), ''), 'Address Pending'),
        COALESCE(NULLIF(trim(v_item->>'city'), ''), ''),
        COALESCE(NULLIF(trim(v_item->>'state'), ''), 'GA'),
        v_item->>'zip',
        COALESCE(NULLIF(trim(v_item->>'property_type'), ''), 'Unverified'),
        COALESCE(NULLIF(trim(v_item->>'acquisition_mode'), ''), 'Unverified'),
        COALESCE(NULLIF(trim(v_item->>'readiness_bucket'), ''), 'unverified'),
        COALESCE(NULLIF(trim(v_item->>'title_instrument'), ''), 'unverified'),
        (v_item->>'asking_price')::NUMERIC,
        COALESCE(NULLIF(trim(v_item->>'price_status'), ''), 'unverified'),
        v_item->>'price_source',
        v_item->>'price_source_url',
        (v_item->>'price_retrieved_at')::TIMESTAMPTZ,
        COALESCE((v_item->>'back_taxes')::NUMERIC, 0),
        (v_item->>'assessed_value')::NUMERIC,
        (v_item->>'tax_sale_date')::DATE,
        COALESCE(NULLIF(trim(v_item->>'tax_sale_date_status'), ''), 'unverified'),
        v_item->>'tax_sale_source_url',
        (v_item->>'redemption_deadline')::DATE,
        COALESCE(NULLIF(trim(v_item->>'redemption_status'), ''), 'unverified'),
        v_item->>'redemption_status_source',
        COALESCE((v_item->>'is_post_auction_leftover')::BOOLEAN, false),
        COALESCE((v_item->>'scheduled_for_auction')::BOOLEAN, false),
        v_item->>'other_liens_note',
        v_item->>'source_name',
        v_item->>'source_url',
        v_retrieved_at,
        COALESCE(NULLIF(trim(v_item->>'verification_status'), ''), 'unverified'),
        v_item->>'notes'
      )
      RETURNING id INTO v_prop_id;

      v_imported := v_imported + 1;
    END IF;

    INSERT INTO public.parcel_source_observations (
      batch_id, user_id, county_key, normalized_parcel_id, property_id,
      source_url, retrieved_at, observation_hash, raw
    )
    VALUES (
      v_batch_id, v_user_id, v_county_key, v_norm_parcel, v_prop_id,
      v_source_url, v_retrieved_at, v_obs_hash, v_item
    )
    ON CONFLICT (user_id, county_key, normalized_parcel_id, observation_hash) DO NOTHING;

    GET DIAGNOSTICS v_obs_inserted = ROW_COUNT;
    v_observations := v_observations + v_obs_inserted;
  END LOOP;

  UPDATE public.import_batches
  SET status = 'committed', finished_at = now()
  WHERE id = v_batch_id;

  RETURN jsonb_build_object(
    'status', 'committed',
    'batch_id', v_batch_id,
    'imported_count', v_imported,
    'updated_count', v_updated,
    'review_count', v_reviewed,
    'observation_count', v_observations
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_parcel_import(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_parcel_import(JSONB) TO authenticated, service_role;

-- Seed unverified, discovery-off settings for existing property owners in DeKalb
INSERT INTO public.owner_county_settings (user_id, county_key, enabled, coverage_status, discovery_enabled)
SELECT DISTINCT user_id, 'dekalb_ga', true, 'unverified', false
FROM public.properties
WHERE county_key = 'dekalb_ga'
ON CONFLICT (user_id, county_key) DO NOTHING;
