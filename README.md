# Amba Optician

Customer Relationship Management (CRM), WhatsApp Business automation, real-time Server-Sent Events (SSE), and AI/RAG copilot built with Next.js, React, Tailwind CSS, and Supabase.

## Features

- **Customer & Purchase Management**: Customer profiles, CSV import/export, duplicate merging, purchase records, and prescription/order tracking.
- **WhatsApp Automation & Campaigns**: Automated workflows, scheduled jobs, customer segmentation, message templates, broadcast campaigns, and Meta WhatsApp Business Cloud API integration (with a mock provider fallback for local development).
- **Real-Time Updates**: Live inbox conversations, notifications, and dashboard updates over SSE (`/api/realtime/stream`).
- **AI & RAG Copilot**: Optional AI-assisted replies and auto-reply support using Gemini, Groq, or OpenAI-compatible endpoints.
- **Store & Staff Controls**: Role-based staff management, consent settings, security settings, and Supabase Row Level Security (RLS) policies.

## Getting Started

1. **Install dependencies**:

   ```bash
   npm install
   ```

2. **Configure environment variables**:

   Copy `.env.example` to `.env.local` and fill in your credentials as needed:

   ```bash
   cp .env.example .env.local
   ```

   - **Supabase**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (when unset, the app falls back to the local demo store).
   - **Session & Cron**: `SESSION_SECRET`, `CRON_SECRET`.
   - **WhatsApp Cloud API** (optional): `WHATSAPP_API_VERSION`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_TEST_MODE`.
   - **AI Copilot** (optional): `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `WHATSAPP_AI_AUTOREPLY`.

3. **Run database migrations** (if using Supabase):

   Apply the SQL migrations in `supabase/migrations/`:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`

4. **Start the development server**:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Build the production bundle
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run test` — Run tests with Vitest (`vitest run`)
