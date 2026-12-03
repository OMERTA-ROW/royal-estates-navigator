CREATE TABLE public.county_autopilot_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  county_label text NOT NULL,
  cadence text NOT NULL DEFAULT 'quarterly' CHECK (cadence IN ('quarterly', 'semiannual')),
  enabled boolean NOT NULL DEFAULT true,
  last_requested_at timestamptz,
  next_request_due_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, county_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.county_autopilot_schedules TO authenticated;
GRANT ALL ON public.county_autopilot_schedules TO service_role;
ALTER TABLE public.county_autopilot_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage own county_autopilot_schedules"
  ON public.county_autopilot_schedules
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.records_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  office_key text NOT NULL,
  office_name text NOT NULL,
  recipient_email text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'sent', 'replied', 'overdue', 'cancelled')),
  sent_at timestamptz,
  reply_due_at timestamptz,
  replied_at timestamptz,
  gmail_message_id text,
  gmail_thread_id text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_records_requests_user_status ON public.records_requests (user_id, status);
CREATE INDEX idx_records_requests_thread ON public.records_requests (user_id, gmail_thread_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.records_requests TO authenticated;
GRANT ALL ON public.records_requests TO service_role;
ALTER TABLE public.records_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage own records_requests"
  ON public.records_requests
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.autopilot_review_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  request_id uuid REFERENCES public.records_requests(id) ON DELETE SET NULL,
  gmail_message_id text,
  sender_email text,
  subject text,
  attachment_name text,
  reason text NOT NULL,
  extracted_parcel_id text,
  extracted_address text,
  raw_snippet text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_autopilot_review_user_status ON public.autopilot_review_queue (user_id, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.autopilot_review_queue TO authenticated;
GRANT ALL ON public.autopilot_review_queue TO service_role;
ALTER TABLE public.autopilot_review_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage own autopilot_review_queue"
  ON public.autopilot_review_queue
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.property_watchlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL,
  parcel_id text NOT NULL,
  normalized_parcel_id text NOT NULL,
  address text NOT NULL,
  city text NOT NULL DEFAULT 'Decatur',
  state text NOT NULL DEFAULT 'GA',
  watch_reason text NOT NULL CHECK (watch_reason IN ('scheduled_auction', 'redemption_12_24m')),
  status text NOT NULL DEFAULT 'watching' CHECK (status IN ('watching', 'promoted', 'dismissed')),
  tax_sale_date date,
  redemption_deadline date,
  back_taxes numeric,
  asking_price numeric,
  source_name text,
  source_url text,
  promoted_property_id uuid REFERENCES public.properties(id) ON DELETE SET NULL,
  promoted_at timestamptz,
  last_checked_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, county_key, normalized_parcel_id)
);

CREATE INDEX idx_property_watchlist_user_status ON public.property_watchlist (user_id, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_watchlist TO authenticated;
GRANT ALL ON public.property_watchlist TO service_role;
ALTER TABLE public.property_watchlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage own property_watchlist"
  ON public.property_watchlist
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.autopilot_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  county_key text NOT NULL DEFAULT 'dekalb_ga',
  event_type text NOT NULL,
  summary text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_autopilot_activity_user_created ON public.autopilot_activity_log (user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.autopilot_activity_log TO authenticated;
GRANT ALL ON public.autopilot_activity_log TO service_role;
ALTER TABLE public.autopilot_activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage own autopilot_activity_log"
  ON public.autopilot_activity_log
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);