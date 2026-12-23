import type { DemoDatabase } from "@/lib/db/demo-store";
import { formatDateIST, formatINR } from "@/lib/utils";

export interface RagDocument {
  id: string;
  source: "store_info" | "product_catalog" | "customer_profile" | "purchase_history" | "policy";
  title: string;
  content: string;
}

export interface RetrievedChunk extends RagDocument {
  score: number;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function computeTfIdfScore(queryTokens: string[], docTokens: string[], idfMap: Map<string, number>): number {
  if (docTokens.length === 0 || queryTokens.length === 0) return 0;
  const tf = new Map<string, number>();
  for (const t of docTokens) {
    tf.set(t, (tf.get(t) ?? 0) + 1);
  }
  let score = 0;
  for (const qt of queryTokens) {
    const freq = tf.get(qt) ?? 0;
    if (freq > 0) {
      const idf = idfMap.get(qt) ?? 1;
      score += (freq / docTokens.length) * idf;
    }
  }
  return score;
}

/**
 * Builds a live RAG corpus directly from the current store, product catalog,
 * optical policies, and the specific customer's 360° profile + purchase history.
 */
export function buildLiveRagCorpus(
  db: DemoDatabase,
  customerId?: string | null
): RagDocument[] {
  const docs: RagDocument[] = [
    {
      id: "store_hours_location",
      source: "store_info",
      title: "Amba Optician Store Hours & Address",
      content: `${db.store.name} (${db.store.tagline}) is located at ${db.store.address}. Opening hours: ${db.store.openingHours}. Contact phone: ${db.store.phone}, Email: ${db.store.email}.`,
    },
    {
      id: "policy_eye_checkup",
      source: "policy",
      title: "Complimentary Eye Checkup & Frame Adjustments",
      content: `Amba Optician offers complimentary computerized eye testing, ultrasonic frame cleaning, and nose-pad/temple adjustments for all registered customers. Standard lens replacement checkup is recommended every ${db.store.defaultLensReplacementDays} days.`,
    },
    {
      id: "policy_warranty",
      source: "policy",
      title: "Lens & Frame Warranty Policy",
      content: `Branded frames and anti-glare/blue-cut coatings include a 1-year to 2-year manufacturer warranty against peeling or manufacturing defects. Contact lenses are sealed manufacturer packs.`,
    },
  ];

  for (const p of db.products) {
    docs.push({
      id: `prod_${p.id}`,
      source: "product_catalog",
      title: `${p.brand} — ${p.name}`,
      content: `Product: ${p.name} by ${p.brand} (Category: ${p.category.replace(/_/g, " ")}, SKU: ${p.sku}). Price: ${formatINR(p.price)}. ${p.isNewArrival ? "Currently featured as a New Arrival." : "In stock."}`,
    });
  }

  if (customerId) {
    const customer = db.customers.find((c) => c.id === customerId);
    if (customer) {
      docs.push({
        id: `cust_profile_${customer.id}`,
        source: "customer_profile",
        title: `Customer Profile: ${customer.fullName}`,
        content: `Customer ${customer.fullName} (${customer.customerCode}), preferred language: ${customer.preferredLanguage}, status: ${customer.status}, total purchases: ${customer.totalPurchases}, lifetime spending: ${formatINR(customer.totalSpending)}, next lens checkup reminder: ${formatDateIST(customer.nextLensReminderDate)}. Notes: ${customer.staffNotes || "None"}.`,
      });

      const custPurchases = db.purchases.filter(
        (p) => p.customerId === customer.id
      );
      for (const pur of custPurchases) {
        const itemSummary = pur.items
          .map(
            (i) =>
              `${i.productName} (${i.category.replace(/_/g, " ")}, ${i.lensCoating || i.lensType || i.brand})`
          )
          .join("; ");
        docs.push({
          id: `pur_${pur.id}`,
          source: "purchase_history",
          title: `Invoice ${pur.invoiceNumber}`,
          content: `Purchase on ${formatDateIST(pur.purchaseDate)} (Invoice ${pur.invoiceNumber}, Total ${formatINR(pur.totalAmount)}, Status: ${pur.paymentStatus}). Items: ${itemSummary}. Warranty: ${pur.warrantyInfo || "Standard store warranty"}.`,
        });
      }
    }
  }

  return docs;
}

export function retrieveRagContext(
  db: DemoDatabase,
  query: string,
  customerId?: string | null,
  topK = 4
): RetrievedChunk[] {
  const corpus = buildLiveRagCorpus(db, customerId);
  const queryTokens = tokenize(query);

  const docTokenList = corpus.map((d) => tokenize(`${d.title} ${d.content}`));
  const idfMap = new Map<string, number>();

  for (const qt of new Set(queryTokens)) {
    const docsWithTerm = docTokenList.filter((tokens) =>
      tokens.includes(qt)
    ).length;
    idfMap.set(qt, Math.log(1 + corpus.length / (1 + docsWithTerm)));
  }

  const scored = corpus.map((doc, idx) => {
    let score = computeTfIdfScore(queryTokens, docTokenList[idx], idfMap);
    // Boost customer's own profile & recent purchase slightly for personalized replies
    if (doc.source === "customer_profile" || doc.source === "purchase_history") {
      score += 0.15;
    }
    return { ...doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
