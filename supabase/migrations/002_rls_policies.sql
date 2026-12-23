-- Amba Optician — Row Level Security (RLS) Policies
-- Ensures strict multi-store tenant isolation via store_id

CREATE OR REPLACE FUNCTION auth_user_store_id()
RETURNS UUID AS $$
  SELECT store_id FROM staff_members WHERE profile_id = auth.uid() AND is_active = true LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION auth_user_role()
RETURNS TEXT AS $$
  SELECT role FROM staff_members WHERE profile_id = auth.uid() AND is_active = true LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Enable RLS across all tenant-scoped tables
ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_tag_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_conditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheduled_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppression_list ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_up_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Store isolation policies
CREATE POLICY store_isolation_stores ON stores
  FOR ALL USING (id = auth_user_store_id());

CREATE POLICY store_isolation_staff ON staff_members
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_customers ON customers
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_preferences ON customer_preferences
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_consents ON customer_consents
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_tags ON customer_tags
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_tag_assignments ON customer_tag_assignments
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_products ON products
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_purchases ON purchases
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_purchase_items ON purchase_items
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_automation_rules ON automation_rules
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_automation_conditions ON automation_conditions
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_automation_actions ON automation_actions
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_scheduled_jobs ON scheduled_jobs
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_automation_executions ON automation_executions
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_templates ON whatsapp_templates
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_campaigns ON campaigns
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_campaign_recipients ON campaign_recipients
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_conversations ON conversations
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_messages ON messages
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_message_queue ON message_queue
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_message_logs ON message_logs
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_suppression ON suppression_list
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_tasks ON follow_up_tasks
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_notifications ON notifications
  FOR ALL USING (store_id = auth_user_store_id());

CREATE POLICY store_isolation_audit_logs ON audit_logs
  FOR ALL USING (store_id = auth_user_store_id());
