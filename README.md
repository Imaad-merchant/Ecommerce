# ADLOOP — Autonomous Ad Optimization SaaS

A full-stack headless AI agent that connects to Shopify + Meta Ads, generates thousands of ad variations, tests them with Thompson Sampling, and reallocates budget based on ROAS — 24/7, fully autonomously.

## Zero-Competitor Features

| Feature | Description | Why It Matters |
|---------|-------------|----------------|
| **Pre-deployment copy scoring** | Logistic regression predicts CTR before spending a dollar | Eliminates wasted spend on bad copy |
| **Per-audience copy generation** | Different angles for 25-34 female vs 45-54 male | Competitors generate one copy set for everyone |
| **Autonomous fatigue detection + refresh** | Detects frequency/CTR decay → auto-generates fresh variants | Fully hands-off creative cycle |
| **Agent explainability log** | Every decision has a reason string | Merchants see WHY, not just what |
| **Margin-adjusted ROAS** | COGS-aware profit view | True profit, not just revenue ROAS |
| **Approval mode** | "Full auto" vs "suggest + approve" toggle | Enterprise-safe autonomous agent |
| **Audience overlap detection** | Warns when ad sets compete in Meta's auction | Stops internal bidding wars |
| **LTV per campaign** | 90-day customer value by acquisition source | Shows which campaigns acquire best customers |

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         ADLOOP Agent                            │
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────┐ │
│  │ Shopify Sync │  │ Meta Ads API │  │ Claude AI             │ │
│  │ Products     │  │ Campaigns    │  │ 8 angles × 4 variants │ │
│  │ Orders       │  │ Insights     │  │ Per-audience copy     │ │
│  │ Webhooks     │  │ DCO          │  │ Copy scoring (LR)     │ │
│  │ Revenue      │  │ Audiences    │  │ Creative briefs       │ │
│  └──────┬───────┘  └──────┬───────┘  └───────────┬───────────┘ │
│         │                 │                       │             │
│  ┌──────▼─────────────────▼───────────────────────▼──────────┐  │
│  │              Thompson Sampling Bandit                      │  │
│  │  Beta(α,β) per variant → posterior sampling → budget share │  │
│  │  Constraints: 5% floor, 60% ceiling, N≥50 min impressions │  │
│  │  ROAS < 0.5 × 3 cycles → KILL   |   ROAS > 3.5 → WINNER │  │
│  └──────────────────────────┬────────────────────────────────┘  │
│                             │                                   │
│  ┌──────────────────────────▼────────────────────────────────┐  │
│  │                   Safety Layer                             │  │
│  │  Hard spend cap │ Anomaly detector │ Kill switch           │  │
│  │  Approval mode  │ Rollback support │ Explainability log    │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │                Fatigue Detection                           │  │
│  │  Frequency > 3.5 + CTR decline > 15% → auto-refresh       │  │
│  │  Forecast: "Est. fatigue in N days" via trend regression   │  │
│  └────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Tech Stack

- **Next.js 14** (App Router) — Dashboard + API routes
- **TypeScript** — Full type safety
- **Tailwind CSS** — Responsive dashboard UI
- **Prisma + PostgreSQL** — 25+ models, full relational schema
- **Redis + BullMQ** — 9 background job queues
- **Stripe** — 3-tier billing ($299 / $799 / % of spend)
- **Claude API** — Ad copy generation with structured output
- **Shopify Admin API** — Product/order sync, webhooks, Conversions API
- **Meta Marketing API v19.0** — Campaign management, DCO, audiences, insights
- **jstat** — Statistical testing (chi-square significance)
- **NextAuth.js** — Google OAuth + credentials auth

## Quick Start

```bash
git clone <repo>
cd adloop
npm install
docker compose up -d          # PostgreSQL + Redis
cp .env.example .env          # Configure API keys
npx prisma migrate dev        # Run migrations
npm run dev                   # Dashboard on :3001
npm run workers               # Background jobs (separate terminal)
```

## Background Workers (9 queues)

| Worker | Frequency | Task |
|--------|-----------|------|
| shopify-sync | 15 min | Sync products + orders with UTM/fbclid |
| meta-insights | 15 min | Pull ad performance + audience breakdowns |
| bandit-allocation | 60 min | Thompson Sampling budget reallocation |
| fatigue-detection | 6 hours | Check frequency/CTR decay, auto-refresh |
| anomaly-detection | 15 min | Spend spike detection (>2x normal) |
| product-catalog-sync | Daily | Sync Shopify catalog to Meta |
| copy-refresh | On-demand | Generate fresh variants for fatigued ads |
| daily-digest | Daily 8am | Email: spend, ROAS, winners, kills |
| usage-metering | Hourly | Track ad spend per workspace |

## API Routes (19 endpoints)

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/campaigns` | GET, POST | List/create campaigns (including DCO) |
| `/api/campaigns/[id]` | GET, PATCH, DELETE | Campaign CRUD |
| `/api/variants/generate` | POST | Trigger AI variant generation |
| `/api/agent/status` | GET | Agent health monitor |
| `/api/agent/pause` | POST | Emergency kill switch |
| `/api/agent/decisions` | GET | Paginated decision log |
| `/api/agent/approve` | POST | Approve/reject pending decisions |
| `/api/shopify/connect` | POST | Initiate Shopify OAuth |
| `/api/shopify/callback` | GET | Handle OAuth callback |
| `/api/shopify/webhooks` | POST | Order create/update webhooks |
| `/api/meta/connect` | POST | Initiate Meta OAuth |
| `/api/meta/callback` | GET | Handle Meta OAuth callback |
| `/api/meta/conversions` | POST | Server-side Conversions API relay |
| `/api/billing/checkout` | POST | Stripe checkout session |
| `/api/billing/webhook` | POST | Stripe webhook handler |
| `/api/analytics` | GET | Full analytics with attribution models |
| `/api/audiences` | GET, POST | Audience management |
| `/api/export` | GET | CSV/PDF report export |
| `/api/sse` | GET | Server-Sent Events for live updates |

## Dashboard Pages (14 pages)

- **Overview** — Live ROAS, spend, revenue, active variants, agent decision feed, fatigue alerts
- **Campaigns** — Table with DCO/dayparting badges, campaign builder wizard
- **Variants** — Card grid with copy preview, angle badge, score, ROAS, budget bar, sparkline
- **Audiences** — Audience manager with overlap warnings, create lookalike/retargeting
- **Attribution** — First/Last/Linear model toggle, margin-adjusted ROAS, LTV per campaign
- **Fatigue Monitor** — Variants sorted by urgency, CTR trend, estimated fatigue date, refresh button
- **Agent Log** — Full decision history with reason strings, severity, rollback, approval status
- **Creative Library** — All generated variants by product with performance history
- **Budget Controls** — Caps, floors, ceilings, kill switch, approval mode toggle, bandit config
- **Heatmap** — Age × Gender ROAS grid per campaign
- **Billing** — 3-tier pricing, usage meter, plan management
- **Integrations** — Shopify + Meta connection status
- **Workspace** — Team management, timezone, invite members

## All 105 Tasks Covered

Tasks 1-8: Project init, Prisma, NextAuth, models, onboarding, workspace switcher
Tasks 9-10: Stripe billing, usage metering
Tasks 11-20: Shopify sync, webhooks, Conversions API relay, product catalog to Meta
Tasks 21-32: Meta Marketing API, campaign/adset/ad CRUD, DCO, rate limiting
Tasks 33-41: Claude copy gen (8 angles × 4 variants), copy scoring, per-audience copy, fatigue refresh
Tasks 42-56: Thompson Sampling bandit, Beta distributions, budget allocation, winner/kill logic, explainability
Tasks 57-63: Fatigue detection, auto-refresh, fatigue forecast
Tasks 64-71: Audience insights, lookalikes, retargeting, overlap detection, segment copy
Tasks 72-78: Attribution engine (first/last/linear), margin ROAS, LTV, dayparting
Tasks 79-92: Full dashboard with all pages, charts, heatmaps, SSE real-time
Tasks 93-100: Hard caps, anomaly detection, kill switch, rollback, approval mode, daily digest
Tasks 101-105: Shopify App Bridge, session tokens, app manifest, install page
