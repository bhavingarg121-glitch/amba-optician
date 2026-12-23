import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getServerEnv } from "@/lib/env";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider";
import { GET as getHealth } from "@/app/api/health/route";
import { POST as postCron } from "@/app/api/cron/process-jobs/route";

describe("Production Guardrails & Security", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("enforces sliding-window rate limit and returns retryAfterSec", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
  });

  it("never falls back to MockWhatsAppProvider in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const provider = getWhatsAppProvider(true);
    expect(provider.name).toBe("meta_cloud");
    expect(provider.simulated).toBe(false);
  });

  it("never uses hardcoded sessionSecret or cronSecret in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "");
    vi.stubEnv("CRON_SECRET", "");
    const env = getServerEnv();
    expect(env.sessionSecret).toBe("");
    expect(env.cronSecret).toBe("");
  });

  it("returns 503 degraded on /api/health in production when DB is unconfigured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    const res = await getHealth();
    expect(res.status).toBe(503);
    const body = (await res.json()) as {
      status: string;
      integrations: { database: { connected: boolean } };
    };
    expect(body.status).toBe("degraded");
    expect(body.integrations.database.connected).toBe(false);
  });

  it("rejects /api/cron/process-jobs with 503 in production when CRON_SECRET is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CRON_SECRET", "");
    const req = new Request("http://localhost/api/cron/process-jobs", {
      method: "POST",
    });
    const res = await postCron(req);
    expect(res.status).toBe(503);
  });
});
