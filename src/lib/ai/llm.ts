import { getServerEnv } from "@/lib/env";
import type { RetrievedChunk } from "./rag";

export type LlmProviderName =
  | "gemini"
  | "groq"
  | "openai"
  | "rag_local_fallback";

export interface AiReplyResult {
  reply: string;
  provider: LlmProviderName;
  model: string;
  retrievedSources: Array<{ title: string; source: string; score: number }>;
}

function buildSystemPrompt(
  storeName: string,
  customerName: string,
  preferredLanguage: string,
  chunks: RetrievedChunk[]
): string {
  const contextText = chunks
    .map((c, i) => `[${i + 1}] (${c.title}): ${c.content}`)
    .join("\n");

  return `You are the helpful WhatsApp customer care assistant for ${storeName}, a trusted optical store.
Customer Name: ${customerName}
Preferred Language: ${preferredLanguage}

STRICT RULES:
- Answer ONLY using the verified store, catalog, and customer context below. Do NOT invent prices, stock, or medical prescriptions.
- Keep the WhatsApp message warm, concise (2-4 sentences), and actionable.
- Never share another customer's data.
- If the customer asks for a medical prescription value, advise visiting ${storeName} or speaking with our optometrist directly.

VERIFIED CONTEXT (RAG):
${contextText}`;
}

export async function generateRagWhatsAppReply(params: {
  storeName: string;
  customerName: string;
  preferredLanguage: string;
  customerMessage: string;
  chunks: RetrievedChunk[];
}): Promise<AiReplyResult> {
  const env = getServerEnv();
  const systemPrompt = buildSystemPrompt(
    params.storeName,
    params.customerName,
    params.preferredLanguage,
    params.chunks
  );

  const sources = params.chunks.map((c) => ({
    title: c.title,
    source: c.source,
    score: Number(c.score.toFixed(3)),
  }));

  // 1. Try Google Gemini API (Free tier via Google AI Studio)
  if (env.geminiApiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              { role: "user", parts: [{ text: params.customerMessage }] },
            ],
            generationConfig: { temperature: 0.3, maxOutputTokens: 250 },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return {
            reply: text,
            provider: "gemini",
            model: "gemini-2.5-flash",
            retrievedSources: sources,
          };
        }
      }
    } catch {
      // Fall through to next provider
    }
  }

  // 2. Try Groq API (Free tier)
  if (env.groqApiKey) {
    try {
      const res = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.groqApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: params.customerMessage },
            ],
            temperature: 0.3,
            max_tokens: 250,
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) {
          return {
            reply: text,
            provider: "groq",
            model: "llama-3.3-70b-versatile",
            retrievedSources: sources,
          };
        }
      }
    } catch {
      // Fall through to next provider
    }
  }

  // 3. Try OpenAI-compatible API (OpenAI or local Ollama)
  if (env.openaiApiKey || env.openaiBaseUrl) {
    try {
      const base = (env.openaiBaseUrl || "https://api.openai.com/v1").replace(
        /\/$/,
        ""
      );
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: {
          ...(env.openaiApiKey
            ? { Authorization: `Bearer ${env.openaiApiKey}` }
            : {}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.openaiModel || "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: params.customerMessage },
          ],
          temperature: 0.3,
          max_tokens: 250,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) {
          return {
            reply: text,
            provider: "openai",
            model: env.openaiModel || "gpt-4o-mini",
            retrievedSources: sources,
          };
        }
      }
    } catch {
      // Fall through to deterministic RAG fallback
    }
  }

  // 4. Deterministic Grounded RAG Fallback (zero API key required)
  const topSnippet = params.chunks[0]?.content ?? "";
  const fallbackReply = `Hi ${params.customerName}, thank you for messaging ${params.storeName}! ${topSnippet} Please let us know if you would like to book a visit or speak with our optometrist.`;

  return {
    reply: fallbackReply,
    provider: "rag_local_fallback",
    model: "tfidf-rag-v1",
    retrievedSources: sources,
  };
}
