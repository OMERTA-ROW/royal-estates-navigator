-- REVIEW PROPOSAL ONLY: Lovable manages the executable migration directories.
-- Apply only after review against the actual database schema and after the
-- importer is updated to use county-scoped identity and preserve source events.
-- Previously overwritten source history cannot be reconstructed.

BEGIN;

-- Derive identity from the original values, not the caller-supplied normalized
-- ID. A collision or an empty key aborts the transaction rather than deleting
-- or merging existing records.
ALTER TABLE public.properties
  ADD COLUMN county_key text GENERATED ALWAYS AS
    (lower(regexp_replace(btrim(county), '\s+', ' ', 'g'))) STORED,
  ADD COLUMN parcel_key text GENERATED ALWAYS AS
    (regexp_replace(upper(parcel_id), '[^A-Z0-9]', '', 'g')) STORED,
  ADD CONSTRAINT properties_county_key_nonempty CHECK (county_key <> ''),
  ADD CONSTRAINT properties_parcel_key_nonempty CHECK (parcel_key <> ''),
  ADD CONSTRAINT properties_owner_county_parcel_key UNIQUE (user_id, county_key, parcel_key),
  ADD CONSTRAINT properties_owner_county_id_key UNIQUE (user_id, county_key, id);

-- The original constraint prevents the same parcel ID in different counties.
ALTER TABLE public.properties DROP CONSTRAINT properties_user_id_normalized_parcel_id_key;

CREATE TABLE public.parcel_source_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  property_id uuid NOT NULL,
  source_name text,
  source_url text,
  retrieved_at timestamptz,
  snapshot jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parcel_source_events_source_required CHECK (
    nullif(btrim(source_name), '') IS NOT NULL OR nullif(btrim(source_url), '') IS NOT NULL
  ),
  CONSTRAINT parcel_source_events_property_fk
    FOREIGN KEY (user_id, county_key, property_id)
    REFERENCES public.properties (user_id, county_key, id) ON DELETE RESTRICT
);

-- Capture all remaining provenance and parcel fields before any future import
-- can overwrite them. Existing property documents and sync runs remain intact.
INSERT INTO public.parcel_source_events
  (user_id, county_key, property_id, source_name, source_url, retrieved_at, snapshot)
SELECT user_id, county_key, id, coalesce(nullif(btrim(source_name), ''), nullif(btrim(price_source), '')),
       coalesce(nullif(btrim(source_url), ''), nullif(btrim(price_source_url), ''), nullif(btrim(tax_sale_source_url), '')),
       coalesce(retrieved_at, price_retrieved_at), to_jsonb(p)
FROM public.properties AS p
WHERE nullif(btrim(source_name), '') IS NOT NULL
   OR nullif(btrim(source_url), '') IS NOT NULL
   OR nullif(btrim(price_source), '') IS NOT NULL
   OR nullif(btrim(price_source_url), '') IS NOT NULL
   OR nullif(btrim(tax_sale_source_url), '') IS NOT NULL;

CREATE TABLE public.county_offerings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county text NOT NULL,
  county_key text GENERATED ALWAYS AS
    (lower(regexp_replace(btrim(county), '\s+', ' ', 'g'))) STORED,
  county_offering_id text,
  evidence_url text NOT NULL CHECK (btrim(evidence_url) <> ''),
  evidence_description text NOT NULL CHECK (btrim(evidence_description) <> ''),
  asking_price numeric CHECK (asking_price >= 0),
  asking_price_source_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT county_offerings_county_key_nonempty CHECK (county_key <> ''),
  CONSTRAINT county_offerings_identifier_nonempty
    CHECK (county_offering_id IS NULL OR btrim(county_offering_id) <> ''),
  CONSTRAINT county_offerings_price_source_required CHECK (
    asking_price IS NULL OR nullif(btrim(asking_price_source_url), '') IS NOT NULL
  ),
  CONSTRAINT county_offerings_owner_county_id_key UNIQUE (user_id, county_key, id)
);

CREATE UNIQUE INDEX county_offerings_owner_county_offering_key
  ON public.county_offerings (user_id, county_key, lower(btrim(county_offering_id)))
  WHERE county_offering_id IS NOT NULL;

CREATE TABLE public.county_offering_parcels (
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  offering_id uuid NOT NULL,
  property_id uuid NOT NULL,
  evidence_url text NOT NULL CHECK (btrim(evidence_url) <> ''),
  evidence_description text NOT NULL CHECK (btrim(evidence_description) <> ''),
  PRIMARY KEY (offering_id, property_id),
  FOREIGN KEY (user_id, county_key, offering_id)
    REFERENCES public.county_offerings (user_id, county_key, id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, county_key, property_id)
    REFERENCES public.properties (user_id, county_key, id) ON DELETE RESTRICT
);

CREATE TABLE public.county_offering_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  offering_id uuid NOT NULL,
  source_fee_key text NOT NULL CHECK (btrim(source_fee_key) <> ''),
  description text NOT NULL CHECK (btrim(description) <> ''),
  amount numeric NOT NULL CHECK (amount >= 0),
  source_url text NOT NULL CHECK (btrim(source_url) <> ''),
  FOREIGN KEY (user_id, county_key, offering_id)
    REFERENCES public.county_offerings (user_id, county_key, id) ON DELETE CASCADE,
  UNIQUE (offering_id, source_fee_key)
);

CREATE TABLE public.parcel_recorded_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  property_id uuid NOT NULL,
  source_fee_key text NOT NULL CHECK (btrim(source_fee_key) <> ''),
  description text NOT NULL CHECK (btrim(description) <> ''),
  amount numeric NOT NULL CHECK (amount >= 0),
  source_url text NOT NULL CHECK (btrim(source_url) <> ''),
  FOREIGN KEY (user_id, county_key, property_id)
    REFERENCES public.properties (user_id, county_key, id) ON DELETE RESTRICT,
  UNIQUE (property_id, source_fee_key)
);

CREATE TABLE public.parcel_market_estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  property_id uuid NOT NULL,
  amount numeric NOT NULL CHECK (amount >= 0),
  source_url text NOT NULL CHECK (btrim(source_url) <> ''),
  estimated_at timestamptz NOT NULL,
  FOREIGN KEY (user_id, county_key, property_id)
    REFERENCES public.properties (user_id, county_key, id) ON DELETE RESTRICT
);

-- Ambiguous relationships are kept separately from confirmed membership.
CREATE TABLE public.parcel_match_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  property_id uuid NOT NULL,
  candidate_property_id uuid,
  evidence_description text NOT NULL CHECK (btrim(evidence_description) <> ''),
  evidence_url text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (candidate_property_id IS NULL OR candidate_property_id <> property_id),
  FOREIGN KEY (user_id, county_key, property_id)
    REFERENCES public.properties (user_id, county_key, id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, county_key, candidate_property_id)
    REFERENCES public.properties (user_id, county_key, id) ON DELETE RESTRICT
);

CREATE INDEX parcel_source_events_property_idx
  ON public.parcel_source_events (user_id, property_id, recorded_at DESC);
CREATE INDEX county_offering_parcels_property_idx
  ON public.county_offering_parcels (user_id, property_id);
CREATE INDEX parcel_match_reviews_owner_status_idx
  ON public.parcel_match_reviews (user_id, status);

ALTER TABLE public.parcel_source_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.county_offerings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.county_offering_parcels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.county_offering_fees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parcel_recorded_fees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parcel_market_estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parcel_match_reviews ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.parcel_source_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.county_offerings,
  public.county_offering_parcels, public.county_offering_fees,
  public.parcel_recorded_fees, public.parcel_market_estimates,
  public.parcel_match_reviews TO authenticated;
GRANT ALL ON public.parcel_source_events, public.county_offerings,
  public.county_offering_parcels, public.county_offering_fees,
  public.parcel_recorded_fees, public.parcel_market_estimates,
  public.parcel_match_reviews TO service_role;

CREATE POLICY "Owners read parcel source events" ON public.parcel_source_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owners insert parcel source events" ON public.parcel_source_events
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners manage county offerings" ON public.county_offerings
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners manage offering parcels" ON public.county_offering_parcels
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners manage offering fees" ON public.county_offering_fees
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners manage parcel fees" ON public.parcel_recorded_fees
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners manage market estimates" ON public.parcel_market_estimates
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners manage parcel match reviews" ON public.parcel_match_reviews
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

COMMIT;
