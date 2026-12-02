ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS tax_sale_date DATE,
  ADD COLUMN IF NOT EXISTS tax_sale_date_status TEXT NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS tax_sale_source_url TEXT,
  ADD COLUMN IF NOT EXISTS redemption_status TEXT NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS redemption_status_source TEXT,
  ADD COLUMN IF NOT EXISTS is_post_auction_leftover BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_for_auction BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS additional_tax_liens NUMERIC,
  ADD COLUMN IF NOT EXISTS other_liens_note TEXT;

ALTER TABLE public.properties
  ADD CONSTRAINT properties_tax_sale_date_status_check
  CHECK (tax_sale_date_status IN ('confirmed', 'estimated', 'unverified'));

ALTER TABLE public.properties
  ADD CONSTRAINT properties_redemption_status_check
  CHECK (redemption_status IN ('open', 'ending_soon', 'over', 'barred', 'not_applicable', 'unverified'));

-- Backfill DRLBA Land Bank inventory (confirmed non-auction leftover held by DRLBA)
UPDATE public.properties
SET
  is_post_auction_leftover = true,
  scheduled_for_auction = false,
  redemption_status = 'not_applicable',
  redemption_status_source = 'DRLBA direct non-auction inventory (drlb.org)',
  other_liens_note = 'Check GSCCCA for other liens before buying'
WHERE source_name ILIKE '%DRLBA%' OR acquisition_mode ILIKE '%Land Bank%';

-- Backfill DeKalb County-Owned inventory (held by county, O.C.G.A. § 36-9-3)
UPDATE public.properties
SET
  is_post_auction_leftover = true,
  scheduled_for_auction = false,
  redemption_status = 'not_applicable',
  redemption_status_source = 'DeKalb County GIS County-Owned inventory (O.C.G.A. § 36-9-3)',
  other_liens_note = 'Check GSCCCA for other liens before buying'
WHERE source_name ILIKE '%County-Owned%' OR acquisition_mode ILIKE '%County Surplus%';

-- Backfill Delinquent Tax / Tax-Sale parcels (confirmed GIS SALEDATE, but unsold/struck-off status unverified)
UPDATE public.properties
SET
  is_post_auction_leftover = false,
  scheduled_for_auction = false,
  tax_sale_date = CASE
    WHEN redemption_deadline IS NOT NULL THEN (redemption_deadline - INTERVAL '1 year')::date
    ELSE NULL
  END,
  tax_sale_date_status = CASE
    WHEN redemption_deadline IS NOT NULL THEN 'confirmed'
    ELSE 'unverified'
  END,
  tax_sale_source_url = CASE
    WHEN redemption_deadline IS NOT NULL THEN source_url
    ELSE NULL
  END,
  redemption_status = CASE
    WHEN redemption_deadline IS NULL THEN 'unverified'
    WHEN redemption_deadline <= CURRENT_DATE THEN 'over'
    WHEN redemption_deadline <= (CURRENT_DATE + INTERVAL '90 days') THEN 'ending_soon'
    ELSE 'open'
  END,
  redemption_status_source = CASE
    WHEN redemption_deadline IS NOT NULL THEN 'Estimated from 12-month O.C.G.A. § 48-4-40 window on GIS SALEDATE (barment/redemption not confirmed in court records)'
    ELSE NULL
  END,
  other_liens_note = 'Check GSCCCA for other liens before buying'
WHERE source_name ILIKE '%Delinquent%' OR acquisition_mode ILIKE '%Tax-Deed%';