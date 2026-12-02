ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS price_status TEXT NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS price_source TEXT,
  ADD COLUMN IF NOT EXISTS price_source_url TEXT,
  ADD COLUMN IF NOT EXISTS price_retrieved_at TIMESTAMPTZ;

ALTER TABLE public.properties
  ADD CONSTRAINT properties_price_status_check
  CHECK (price_status IN ('verified', 'estimated', 'owner_entered', 'unverified'));

COMMENT ON COLUMN public.properties.price_status IS 'Price provenance: verified (official source), estimated (e.g. tax payoff base cost), owner_entered (manual override), or unverified.';