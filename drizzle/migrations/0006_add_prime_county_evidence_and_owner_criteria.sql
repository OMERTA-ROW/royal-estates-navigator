CREATE TABLE public.prime_owner_criteria (
 user_id uuid PRIMARY KEY,
 eligible_areas text[] NOT NULL DEFAULT '{}',
 max_total_cost numeric DEFAULT NULL CHECK (max_total_cost IS NULL OR max_total_cost >= 0),
 require_road_access boolean NOT NULL DEFAULT false,
 recheck_days integer NOT NULL DEFAULT 30 CHECK (recheck_days BETWEEN 1 AND 365),
 configured boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prime_owner_criteria TO authenticated;
GRANT ALL ON public.prime_owner_criteria TO service_role;
ALTER TABLE public.prime_owner_criteria ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage prime criteria" ON public.prime_owner_criteria FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TABLE public.prime_county_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 property_id uuid NOT NULL REFERENCES public.properties(id),
 county text NOT NULL,
 parcel_id text NOT NULL,
 source_name text NOT NULL,
 source_url text NOT NULL,
 direct_purchase_status text NOT NULL CHECK (direct_purchase_status IN ('available','sold','withdrawn','unverified')),
 verified_at timestamptz NOT NULL,
 expires_at timestamptz,
 road_access_source_url text,
 recorded_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.prime_county_evidence TO authenticated;
GRANT ALL ON public.prime_county_evidence TO service_role;
ALTER TABLE public.prime_county_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read evidence" ON public.prime_county_evidence FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owners append evidence for own parcel" ON public.prime_county_evidence FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND p.user_id = auth.uid() AND lower(regexp_replace(p.county, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace(prime_county_evidence.county, '[^a-zA-Z0-9]', '', 'g')) AND upper(regexp_replace(p.parcel_id, '[^a-zA-Z0-9]', '', 'g')) = upper(regexp_replace(prime_county_evidence.parcel_id, '[^a-zA-Z0-9]', '', 'g'))));
CREATE INDEX prime_evidence_owner_parcel ON public.prime_county_evidence(user_id, property_id, recorded_at DESC);
