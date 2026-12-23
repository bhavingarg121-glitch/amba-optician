import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const customerCreateSchema = z.object({
  fullName: z.string().min(2, "Full name is required").max(120),
  whatsappPhone: z
    .string()
    .min(10, "Valid WhatsApp phone number is required")
    .max(20),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  dateOfBirth: z.string().optional().or(z.literal("")),
  gender: z.string().optional().or(z.literal("")),
  preferredLanguage: z.string().min(2).default("English"),
  address: z.string().max(300).optional().or(z.literal("")),
  status: z
    .enum(["new", "regular", "vip", "inactive", "potential_repeat", "archived"])
    .default("new"),
  tags: z.array(z.string()).default([]),
  marketingConsent: z.boolean().default(false),
  consentSource: z.string().default("in_store_registration"),
  staffNotes: z.string().max(1000).optional().or(z.literal("")),
});

export const purchaseItemSchema = z.object({
  productId: z.string().optional().nullable(),
  category: z.enum([
    "spectacles",
    "frames",
    "prescription_lenses",
    "contact_lenses",
    "sunglasses",
    "accessories",
    "other",
  ]),
  productName: z.string().min(1, "Product name is required"),
  brand: z.string().default("Generic"),
  frameDetails: z.string().optional().default(""),
  lensDetails: z.string().optional().default(""),
  lensType: z.string().optional().default(""),
  lensCoating: z.string().optional().default(""),
  quantity: z.coerce.number().int().min(1).default(1),
  unitPrice: z.coerce.number().min(0),
  discount: z.coerce.number().min(0).default(0),
  replacementReminderDays: z.coerce.number().int().min(1).max(1095).optional().nullable(),
});

export const purchaseCreateSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  invoiceNumber: z.string().min(2, "Invoice number is required"),
  purchaseDate: z.string().min(1, "Purchase date is required"),
  paymentStatus: z.enum(["paid", "partial", "pending", "refunded"]).default("paid"),
  warrantyInfo: z.string().optional().default(""),
  notes: z.string().optional().default(""),
  prescription: z
    .object({
      rightEyeSph: z.string().optional(),
      rightEyeCyl: z.string().optional(),
      rightEyeAxis: z.string().optional(),
      leftEyeSph: z.string().optional(),
      leftEyeCyl: z.string().optional(),
      leftEyeAxis: z.string().optional(),
      pupillaryDistance: z.string().optional(),
      notes: z.string().optional(),
    })
    .optional()
    .nullable(),
  items: z.array(purchaseItemSchema).min(1, "Add at least one product"),
});

export const automationRuleCreateSchema = z.object({
  name: z.string().min(3, "Rule name is required"),
  description: z.string().min(3, "Description is required"),
  trigger: z.enum([
    "customer_registered",
    "purchase_recorded",
    "birthday_approaching",
    "lens_replacement_due",
    "customer_inactive",
    "festival_campaign",
    "new_product_arrival",
    "customer_replied",
    "manual_campaign",
    "scheduled_datetime",
  ]),
  audienceSegment: z.string().default("all_opted_in"),
  delayHours: z.coerce.number().int().min(0).max(8760).default(0),
  templateName: z.string().min(1, "Template is required"),
  isActive: z.boolean().default(true),
  requiresApproval: z.boolean().default(false),
  conditions: z
    .array(
      z.object({
        id: z.string(),
        field: z.enum([
          "marketing_consent",
          "segment",
          "purchased_category",
          "not_purchased_days",
          "preferred_language",
          "not_received_campaign",
          "not_suppressed",
        ]),
        operator: z.enum(["equals", "not_equals", "greater_than", "in"]),
        value: z.string(),
      })
    )
    .default([]),
  actions: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum([
          "send_whatsapp_template",
          "create_follow_up_task",
          "notify_owner",
          "add_customer_tag",
          "schedule_reminder",
          "record_activity",
          "update_customer_status",
        ]),
        config: z.record(z.string(), z.string()),
      })
    )
    .default([]),
});

export const campaignCreateSchema = z.object({
  name: z.string().min(3, "Campaign name is required"),
  type: z.enum([
    "promotional",
    "birthday",
    "festival",
    "new_arrivals",
    "inactive_reactivation",
    "product_specific",
  ]),
  segmentId: z.string().min(1, "Segment is required"),
  segmentName: z.string().min(1),
  templateName: z.string().min(1, "Template is required"),
  templateVariables: z.record(z.string(), z.string()).default({}),
  scheduledFor: z.string().optional().nullable(),
  submitForApproval: z.boolean().default(true),
});

export const staffCreateSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(10),
  role: z.enum(["owner", "manager", "staff"]),
  canViewPrescriptions: z.boolean().default(false),
});
