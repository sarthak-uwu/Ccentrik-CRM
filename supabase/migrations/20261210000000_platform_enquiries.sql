-- ============================================================
-- PLATFORM ENQUIRY MODULE
-- Ingests enquiry-form submissions from Ccentrik Global and
-- Ccentrik Infotech websites via API-key-authenticated POSTs,
-- and tracks CRM-side status/assignment/notes for each enquiry.
-- ============================================================

-- 1. Core enquiry table ------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_enquiries (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform            text NOT NULL CHECK (platform IN ('global','infotech')),
  external_enquiry_id text,

  -- shared fields
  full_name           text,
  email               text,
  phone               text,
  country             text,

  -- Ccentrik Global fields
  first_name          text,
  last_name           text,
  company_size        text,
  company_website     text,

  -- Ccentrik Infotech fields
  inquiry_type        text,
  subject             text,
  message             text,

  additional_fields   jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw_payload         jsonb NOT NULL DEFAULT '{}'::jsonb,

  status              text NOT NULL DEFAULT 'new'
                       CHECK (status IN ('new','contacted','in_progress','qualified','converted','closed')),
  assigned_to         uuid REFERENCES profiles(id) ON DELETE SET NULL,

  source_ip           text,
  user_agent          text,

  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  UNIQUE (platform, external_enquiry_id)
);

CREATE INDEX IF NOT EXISTS idx_platform_enquiries_platform    ON platform_enquiries(platform);
CREATE INDEX IF NOT EXISTS idx_platform_enquiries_status      ON platform_enquiries(status);
CREATE INDEX IF NOT EXISTS idx_platform_enquiries_created_at  ON platform_enquiries(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_enquiries_email       ON platform_enquiries(email);
CREATE INDEX IF NOT EXISTS idx_platform_enquiries_assigned_to ON platform_enquiries(assigned_to);

ALTER TABLE platform_enquiries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "platform_enquiries_all" ON platform_enquiries;
CREATE POLICY "platform_enquiries_all" ON platform_enquiries FOR ALL USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION set_platform_enquiries_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_platform_enquiries_updated_at ON platform_enquiries;
CREATE TRIGGER trg_platform_enquiries_updated_at
  BEFORE UPDATE ON platform_enquiries
  FOR EACH ROW EXECUTE FUNCTION set_platform_enquiries_updated_at();

-- 2. Status / assignment / notes audit trail ---------------------------------
CREATE TABLE IF NOT EXISTS platform_enquiry_activity (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id    uuid NOT NULL REFERENCES platform_enquiries(id) ON DELETE CASCADE,
  type          text NOT NULL CHECK (type IN ('status_change','assignment','note','created')),
  from_value    text,
  to_value      text,
  note          text,
  created_by    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_platform_enquiry_activity_enquiry ON platform_enquiry_activity(enquiry_id);

ALTER TABLE platform_enquiry_activity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "platform_enquiry_activity_all" ON platform_enquiry_activity;
CREATE POLICY "platform_enquiry_activity_all" ON platform_enquiry_activity FOR ALL USING (true) WITH CHECK (true);

-- 3. Per-platform API credential + integration settings ----------------------
CREATE TABLE IF NOT EXISTS platform_enquiry_integrations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform            text NOT NULL UNIQUE CHECK (platform IN ('global','infotech')),
  enabled             boolean NOT NULL DEFAULT false,
  api_key_prefix      text NOT NULL DEFAULT 'unset',
  api_key_hash        text NOT NULL DEFAULT 'unset',
  last_success_at     timestamptz,
  last_failure_at     timestamptz,
  last_failure_reason text,
  total_received      integer NOT NULL DEFAULT 0,
  total_rejected      integer NOT NULL DEFAULT 0,
  created_by          uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE platform_enquiry_integrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "platform_enquiry_integrations_all" ON platform_enquiry_integrations;
CREATE POLICY "platform_enquiry_integrations_all" ON platform_enquiry_integrations FOR ALL USING (true) WITH CHECK (true);

INSERT INTO platform_enquiry_integrations (platform, enabled, api_key_prefix, api_key_hash)
VALUES
  ('global',   false, 'unset', 'unset'),
  ('infotech', false, 'unset', 'unset')
ON CONFLICT (platform) DO NOTHING;

-- 4. Request / error log for the admin integrations panel --------------------
CREATE TABLE IF NOT EXISTS platform_enquiry_request_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform      text NOT NULL CHECK (platform IN ('global','infotech')),
  status        text NOT NULL CHECK (status IN ('success','rejected','error')),
  http_status   integer,
  error_message text,
  enquiry_id    uuid REFERENCES platform_enquiries(id) ON DELETE SET NULL,
  source_ip     text,
  request_body  jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_platform_enquiry_logs_platform_created
  ON platform_enquiry_request_logs(platform, created_at DESC);

ALTER TABLE platform_enquiry_request_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "platform_enquiry_request_logs_all" ON platform_enquiry_request_logs;
CREATE POLICY "platform_enquiry_request_logs_all" ON platform_enquiry_request_logs FOR ALL USING (true) WITH CHECK (true);
