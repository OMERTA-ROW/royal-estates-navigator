CREATE TABLE public.chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL DEFAULT 'New Session',
  model_id TEXT NOT NULL DEFAULT 'openai/gpt-6-astra',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_sessions TO authenticated;
GRANT ALL ON public.chat_sessions TO service_role;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own chat sessions"
  ON public.chat_sessions FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own chat messages"
  ON public.chat_messages FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  county TEXT NOT NULL DEFAULT 'DeKalb County, GA',
  parcel_id TEXT NOT NULL,
  normalized_parcel_id TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Decatur',
  state TEXT NOT NULL DEFAULT 'GA',
  zip TEXT,
  property_type TEXT NOT NULL DEFAULT 'Single-Family Residential',
  acquisition_mode TEXT NOT NULL DEFAULT 'Fixed-Price Direct Purchase',
  readiness_bucket TEXT NOT NULL DEFAULT 'unverified' CHECK (readiness_bucket IN ('ready_now', '1_90_days', '91_365_days', 'unverified')),
  title_instrument TEXT NOT NULL DEFAULT 'unverified' CHECK (title_instrument IN ('clear_title', 'deed', 'lien', 'redemption', 'unverified')),
  asking_price NUMERIC,
  estimated_rehab NUMERIC DEFAULT 0,
  back_taxes NUMERIC DEFAULT 0,
  closing_costs NUMERIC DEFAULT 0,
  redemption_deadline DATE,
  source_name TEXT,
  source_url TEXT,
  retrieved_at TIMESTAMPTZ,
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  is_saved BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, normalized_parcel_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.properties TO authenticated;
GRANT ALL ON public.properties TO service_role;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own properties"
  ON public.properties FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.property_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'County Record / PDF',
  raw_text TEXT NOT NULL,
  extracted_parcel_id TEXT,
  extracted_address TEXT,
  evaluation_summary TEXT,
  source_url TEXT,
  retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_documents TO authenticated;
GRANT ALL ON public.property_documents TO service_role;
ALTER TABLE public.property_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own property documents"
  ON public.property_documents FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.due_diligence_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'blocked', 'na')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.due_diligence_items TO authenticated;
GRANT ALL ON public.due_diligence_items TO service_role;
ALTER TABLE public.due_diligence_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own due diligence items"
  ON public.due_diligence_items FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_chat_messages_session_id ON public.chat_messages(session_id, created_at);
CREATE INDEX idx_properties_user_bucket ON public.properties(user_id, readiness_bucket);
CREATE INDEX idx_property_documents_user ON public.property_documents(user_id, created_at DESC);
CREATE INDEX idx_due_diligence_property ON public.due_diligence_items(property_id);