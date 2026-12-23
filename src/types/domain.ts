export type UserRole = "owner" | "manager" | "staff";

export type CustomerStatus =
  | "new"
  | "regular"
  | "vip"
  | "inactive"
  | "potential_repeat"
  | "archived";

export type ConsentStatus = "opted_in" | "opted_out" | "not_asked" | "pending";

export type ProductCategory =
  | "spectacles"
  | "frames"
  | "prescription_lenses"
  | "contact_lenses"
  | "sunglasses"
  | "accessories"
  | "other";

export type PaymentStatus = "paid" | "partial" | "pending" | "refunded";

export type MessageStatus =
  | "queued"
  | "scheduled"
  | "processing"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "cancelled";

export type TriggerType =
  | "customer_registered"
  | "purchase_recorded"
  | "birthday_approaching"
  | "lens_replacement_due"
  | "customer_inactive"
  | "festival_campaign"
  | "new_product_arrival"
  | "customer_replied"
  | "manual_campaign"
  | "scheduled_datetime";

export type CampaignType =
  | "promotional"
  | "birthday"
  | "festival"
  | "new_arrivals"
  | "inactive_reactivation"
  | "product_specific";

export type CampaignStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "scheduled"
  | "sending"
  | "completed"
  | "rejected"
  | "cancelled";

export type JobStatus =
  | "pending"
  | "locked"
  | "completed"
  | "failed"
  | "dead_letter"
  | "cancelled";

export interface Store {
  id: string;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  timezone: string;
  openingHours: string;
  defaultLanguage: string;
  quietHoursStart: string; // e.g. "21:00"
  quietHoursEnd: string;   // e.g. "09:00"
  maxMessagesPerCustomerPerWeek: number;
  defaultLensReplacementDays: number;
  inactivityThresholdDays: number;
  consentWordingVersion: string;
  consentWordingText: string;
  whatsappConfig: {
    wabaId: string;
    phoneNumberId: string;
    businessPhone: string;
    webhookVerified: boolean;
    coexistenceStatus: "eligible" | "migration_required" | "not_checked" | "connected";
    testMode: boolean;
    lastHealthCheckAt: string | null;
    estimatedCostPerMessageInr: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  storeId: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone: string;
  isActive: boolean;
  canViewPrescriptions: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CustomerConsent {
  id: string;
  storeId: string;
  customerId: string;
  status: ConsentStatus;
  consentTimestamp: string | null;
  consentSource: string;
  consentWordingVersion: string;
  consentWordingText: string;
  revokedAt: string | null;
  recordedByStaffId: string | null;
  createdAt: string;
}

export interface CustomerPreference {
  id: string;
  storeId: string;
  customerId: string;
  preferredLanguage: string;
  preferredChannel: "whatsapp" | "none";
  lensReplacementDaysOverride: number | null;
  interestedInNewArrivals: boolean;
  allowBirthdayOffers: boolean;
  allowFestivalOffers: boolean;
  updatedAt: string;
}

export interface Customer {
  id: string;
  storeId: string;
  customerCode: string;
  fullName: string;
  whatsappPhone: string;
  email?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  preferredLanguage: string;
  address?: string | null;
  registrationDate: string;
  status: CustomerStatus;
  tags: string[];
  marketingConsent: boolean;
  consentTimestamp: string | null;
  consentSource: string;
  consentWordingVersion: string;
  totalPurchases: number;
  totalSpending: number;
  lastPurchaseDate: string | null;
  nextLensReminderDate: string | null;
  staffNotes: string;
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  storeId: string;
  sku: string;
  name: string;
  category: ProductCategory;
  brand: string;
  price: number;
  isNewArrival: boolean;
  defaultReplacementDays: number | null;
  createdAt: string;
}

export interface PrescriptionData {
  rightEyeSph?: string;
  rightEyeCyl?: string;
  rightEyeAxis?: string;
  leftEyeSph?: string;
  leftEyeCyl?: string;
  leftEyeAxis?: string;
  pupillaryDistance?: string;
  notes?: string;
}

export interface PurchaseItem {
  id: string;
  purchaseId: string;
  productId?: string | null;
  category: ProductCategory;
  productName: string;
  brand: string;
  frameDetails?: string;
  lensDetails?: string;
  lensType?: string;
  lensCoating?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  replacementReminderDays?: number | null;
}

export interface PurchaseAuditEntry {
  id: string;
  editedAt: string;
  editedByStaffName: string;
  summary: string;
}

export interface Purchase {
  id: string;
  storeId: string;
  customerId: string;
  invoiceNumber: string;
  purchaseDate: string;
  items: PurchaseItem[];
  subtotal: number;
  discount: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  warrantyInfo?: string;
  prescription?: PrescriptionData | null;
  staffId: string;
  staffName: string;
  notes?: string;
  auditHistory: PurchaseAuditEntry[];
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationCondition {
  id: string;
  field:
    | "marketing_consent"
    | "segment"
    | "purchased_category"
    | "not_purchased_days"
    | "preferred_language"
    | "not_received_campaign"
    | "not_suppressed";
  operator: "equals" | "not_equals" | "greater_than" | "in";
  value: string;
}

export interface AutomationAction {
  id: string;
  type:
    | "send_whatsapp_template"
    | "create_follow_up_task"
    | "notify_owner"
    | "add_customer_tag"
    | "schedule_reminder"
    | "record_activity"
    | "update_customer_status";
  config: Record<string, string>;
}

export interface AutomationRule {
  id: string;
  storeId: string;
  name: string;
  description: string;
  trigger: TriggerType;
  conditions: AutomationCondition[];
  audienceSegment: string;
  delayHours: number;
  actions: AutomationAction[];
  templateName: string;
  isActive: boolean;
  requiresApproval: boolean;
  executionCount: number;
  lastExecutedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledJob {
  id: string;
  storeId: string;
  ruleId: string | null;
  ruleName: string;
  customerId: string;
  customerName: string;
  triggerEvent: string;
  idempotencyKey: string;
  scheduledFor: string;
  status: JobStatus;
  retryCount: number;
  maxRetries: number;
  lockedAt: string | null;
  lastError: string | null;
  payload: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationExecution {
  id: string;
  storeId: string;
  ruleId: string | null;
  ruleName: string;
  customerId: string;
  customerName: string;
  triggerEvent: string;
  executedAt: string;
  result: "success" | "failed" | "skipped" | "pending_approval";
  failureReason: string | null;
  retryCount: number;
  idempotencyKey: string;
  simulated: boolean;
}

export interface WhatsAppTemplate {
  id: string;
  storeId: string;
  name: string;
  category: "UTILITY" | "MARKETING" | "AUTHENTICATION";
  language: string;
  status: "APPROVED" | "PENDING" | "REJECTED";
  bodyText: string;
  variables: string[];
  headerText?: string;
  footerText?: string;
  createdAt: string;
}

export interface Campaign {
  id: string;
  storeId: string;
  name: string;
  type: CampaignType;
  segmentId: string;
  segmentName: string;
  templateName: string;
  templateVariables: Record<string, string>;
  status: CampaignStatus;
  requiresApproval: boolean;
  approvedByStaffId: string | null;
  approvedAt: string | null;
  scheduledFor: string | null;
  metrics: {
    totalTargeted: number;
    eligibleRecipients: number;
    excludedRecipients: number;
    queued: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    replies: number;
    optOuts: number;
  };
  estimatedCostInr: number;
  simulated: boolean;
  createdByStaffId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Conversation {
  id: string;
  storeId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  unreadCount: number;
  lastMessageAt: string;
  lastMessagePreview: string;
  customerServiceWindowExpiresAt: string | null;
  internalNotes: string;
  status: "open" | "resolved";
}

export interface Message {
  id: string;
  storeId: string;
  conversationId: string;
  customerId: string;
  direction: "inbound" | "outbound";
  messageType: "template" | "text";
  templateName?: string;
  body: string;
  status: MessageStatus;
  failureReason?: string | null;
  providerMessageId?: string | null;
  simulated: boolean;
  sentAt: string;
}

export interface SuppressionEntry {
  id: string;
  storeId: string;
  phone: string;
  customerId: string | null;
  reason: "stop_keyword" | "manual_opt_out" | "bounce" | "complaint";
  createdAt: string;
}

export interface FollowUpTask {
  id: string;
  storeId: string;
  customerId: string;
  customerName: string;
  title: string;
  dueDate: string;
  status: "pending" | "completed" | "cancelled";
  assignedStaffId: string | null;
  source: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  storeId: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "error" | "success";
  isRead: boolean;
  link?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  storeId: string;
  actorStaffId: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface SegmentCondition {
  field:
    | "status"
    | "marketingConsent"
    | "preferredLanguage"
    | "purchasedCategory"
    | "inactiveDaysMin"
    | "totalSpendingMin"
    | "tag";
  operator: "equals" | "not_equals" | "gte" | "includes";
  value: string;
}

export interface CustomSegmentDefinition {
  id: string;
  name: string;
  logic: "AND" | "OR";
  conditions: SegmentCondition[];
}
