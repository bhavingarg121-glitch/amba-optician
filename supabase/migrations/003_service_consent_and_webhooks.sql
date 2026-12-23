-- Amba Optician — Additive Migration 003
-- Adds independent service communication consent, webhook idempotency tracking,
-- and enables Supabase Realtime publication for multi-device staff sync.

-- 1. Independent Service Communication Consent on customers
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS service_consent BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS service_consent_timestamp TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS service_consent_source TEXT NOT NULL DEFAULT 'not_asked';

-- 2. Consent category ('service' | 'marketing') on customer_consents audit log
ALTER TABLE customer_consents
  ADD COLUMN IF NOT EXISTS consent_category TEXT NOT NULL DEFAULT 'marketing';

CREATE INDEX IF NOT EXISTS idx_customer_consents_category
  ON customer_consents(customer_id, consent_category, created_at DESC);

-- 3. Meta WhatsApp Webhook Idempotency Table
CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'meta_cloud',
  provider_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(provider, provider_event_id)
);

ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'webhook_events' AND policyname = 'store_isolation_webhook_events'
  ) THEN
    CREATE POLICY store_isolation_webhook_events ON webhook_events
      FOR ALL USING (store_id = auth_user_store_id());
  END IF;
END $$;

-- 4. Enable Supabase Realtime for multi-device staff synchronization
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'customers',
      'purchases',
      'conversations',
      'messages',
      'notifications',
      'follow_up_tasks'
    ])
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', tbl);
    END IF;
  END LOOP;
END $$;
