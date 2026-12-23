import { daysBetween } from "@/lib/utils";
import type {
  Customer,
  CustomerPreference,
  CustomSegmentDefinition,
  Purchase,
  SegmentCondition,
  SuppressionEntry,
} from "@/types/domain";

export interface PredefinedSegment {
  id: string;
  name: string;
  description: string;
}

export const PREDEFINED_SEGMENTS: PredefinedSegment[] = [
  {
    id: "all_opted_in",
    name: "All Opted-In Customers",
    description: "Active customers with explicit WhatsApp marketing consent",
  },
  {
    id: "new_customers",
    name: "New Customers",
    description: "Recently registered customers",
  },
  {
    id: "repeat_customers",
    name: "Repeat Customers",
    description: "Customers with 2 or more purchases",
  },
  {
    id: "vip_customers",
    name: "VIP Customers",
    description: "High-value or VIP-tagged customers",
  },
  {
    id: "spectacle_buyers",
    name: "Spectacle Buyers",
    description: "Purchased prescription spectacles or frames",
  },
  {
    id: "contact_lens_buyers",
    name: "Contact Lens Buyers",
    description: "Purchased contact lenses",
  },
  {
    id: "sunglasses_buyers",
    name: "Sunglasses Buyers",
    description: "Purchased sunglasses",
  },
  {
    id: "birthday_this_month",
    name: "Birthday This Month",
    description: "Customers whose birthday falls in the current month",
  },
  {
    id: "lens_reminder_due",
    name: "Lens Replacement Due",
    description: "Customers due for eye checkup or lens replacement within 14 days",
  },
  {
    id: "inactive_90",
    name: "Inactive for 90+ Days",
    description: "No purchase recorded in the last 90 days",
  },
  {
    id: "inactive_180",
    name: "Inactive for 180+ Days",
    description: "No purchase recorded in the last 180 days",
  },
  {
    id: "new_arrivals_interested",
    name: "Interested in New Arrivals",
    description: "Opted-in customers interested in new frame/sunglass arrivals",
  },
];

export interface SegmentEvaluationResult {
  totalMatched: number;
  eligibleForMarketing: Customer[];
  excludedCount: number;
  excludedReasons: Array<{ customerId: string; customerName: string; reason: string }>;
}

function customerPurchasedCategory(
  customerId: string,
  category: string,
  purchases: Purchase[]
): boolean {
  return purchases.some(
    (p) =>
      p.customerId === customerId &&
      p.items.some((item) => item.category === category)
  );
}

export function matchesPredefinedSegment(
  customer: Customer,
  segmentId: string,
  purchases: Purchase[],
  preferences: CustomerPreference[],
  now = new Date()
): boolean {
  if (customer.status === "archived") return false;
  const currentMonth = now.getMonth() + 1;

  switch (segmentId) {
    case "all_customers":
      return true;
    case "all_opted_in":
      return customer.marketingConsent;
    case "new_customers":
      return customer.status === "new";
    case "repeat_customers":
      return customer.totalPurchases >= 2;
    case "vip_customers":
      return customer.status === "vip" || customer.tags.includes("VIP");
    case "spectacle_buyers":
      return (
        customerPurchasedCategory(customer.id, "spectacles", purchases) ||
        customerPurchasedCategory(customer.id, "frames", purchases) ||
        customer.tags.some((t) => t.toLowerCase().includes("spectacle"))
      );
    case "contact_lens_buyers":
      return (
        customerPurchasedCategory(customer.id, "contact_lenses", purchases) ||
        customer.tags.some((t) => t.toLowerCase().includes("contact lens"))
      );
    case "sunglasses_buyers":
      return (
        customerPurchasedCategory(customer.id, "sunglasses", purchases) ||
        customer.tags.some((t) => t.toLowerCase().includes("sunglass"))
      );
    case "birthday_this_month": {
      if (!customer.dateOfBirth) return false;
      const month = Number(customer.dateOfBirth.split("-")[1]);
      return month === currentMonth;
    }
    case "lens_reminder_due": {
      if (!customer.nextLensReminderDate) return false;
      const diffDays = Math.ceil(
        (new Date(customer.nextLensReminderDate).getTime() - now.getTime()) /
          86400000
      );
      return diffDays <= 14;
    }
    case "inactive_90": {
      if (!customer.lastPurchaseDate) return true;
      return daysBetween(customer.lastPurchaseDate, now) >= 90;
    }
    case "inactive_180": {
      if (!customer.lastPurchaseDate) return true;
      return daysBetween(customer.lastPurchaseDate, now) >= 180;
    }
    case "new_arrivals_interested": {
      const pref = preferences.find((p) => p.customerId === customer.id);
      return customer.marketingConsent && (pref?.interestedInNewArrivals ?? true);
    }
    default:
      return false;
  }
}

function matchesSingleCondition(
  customer: Customer,
  cond: SegmentCondition,
  purchases: Purchase[],
  now: Date
): boolean {
  switch (cond.field) {
    case "status":
      return cond.operator === "equals"
        ? customer.status === cond.value
        : customer.status !== cond.value;
    case "marketingConsent":
      return String(customer.marketingConsent) === cond.value;
    case "preferredLanguage":
      return cond.operator === "equals"
        ? customer.preferredLanguage.toLowerCase() === cond.value.toLowerCase()
        : customer.preferredLanguage.toLowerCase() !== cond.value.toLowerCase();
    case "purchasedCategory":
      return customerPurchasedCategory(customer.id, cond.value, purchases);
    case "inactiveDaysMin": {
      const minDays = Number(cond.value) || 0;
      if (!customer.lastPurchaseDate) return true;
      return daysBetween(customer.lastPurchaseDate, now) >= minDays;
    }
    case "totalSpendingMin":
      return customer.totalSpending >= (Number(cond.value) || 0);
    case "tag":
      return customer.tags.some(
        (t) => t.toLowerCase() === cond.value.toLowerCase()
      );
    default:
      return false;
  }
}

export function evaluateSegment(params: {
  customers: Customer[];
  purchases: Purchase[];
  preferences: CustomerPreference[];
  suppressionList: SuppressionEntry[];
  segmentId: string;
  customSegment?: CustomSegmentDefinition | null;
  requireMarketingConsent: boolean;
  now?: Date;
}): SegmentEvaluationResult {
  const now = params.now ?? new Date();
  const suppressedPhones = new Set(params.suppressionList.map((s) => s.phone));

  const matched = params.customers.filter((c) => {
    if (c.status === "archived") return false;
    if (params.customSegment && params.customSegment.conditions.length > 0) {
      const results = params.customSegment.conditions.map((cond) =>
        matchesSingleCondition(c, cond, params.purchases, now)
      );
      return params.customSegment.logic === "AND"
        ? results.every(Boolean)
        : results.some(Boolean);
    }
    return matchesPredefinedSegment(
      c,
      params.segmentId,
      params.purchases,
      params.preferences,
      now
    );
  });

  const eligibleForMarketing: Customer[] = [];
  const excludedReasons: Array<{
    customerId: string;
    customerName: string;
    reason: string;
  }> = [];

  for (const c of matched) {
    if (suppressedPhones.has(c.whatsappPhone)) {
      excludedReasons.push({
        customerId: c.id,
        customerName: c.fullName,
        reason: "On suppression list (STOP / opt-out)",
      });
      continue;
    }
    if (params.requireMarketingConsent && !c.marketingConsent) {
      excludedReasons.push({
        customerId: c.id,
        customerName: c.fullName,
        reason: "Missing explicit marketing consent",
      });
      continue;
    }
    eligibleForMarketing.push(c);
  }

  return {
    totalMatched: matched.length,
    eligibleForMarketing,
    excludedCount: excludedReasons.length,
    excludedReasons,
  };
}
