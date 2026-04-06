# AdPilot — AI Ad Optimization Agent

A headless AI agent that connects to your Shopify store and Meta Ads account. It automatically generates thousands of ad variations, tests them, and reallocates budget based on ROI — 24/7.

## Architecture

```
┌─────────────────────────────────────────────────┐
│                  AdPilot Agent                    │
│                                                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│  │ Shopify   │  │ Meta Ads │  │ Claude AI    │   │
│  │ Sync      │  │ Manager  │  │ Copy Engine  │   │
│  └─────┬────┘  └─────┬────┘  └──────┬───────┘   │
│        │             │              │             │
│  ┌─────▼─────────────▼──────────────▼───────┐    │
│  │         Budget Optimizer                  │    │
│  │   (Thompson Sampling + Rules Engine)      │    │
│  └─────────────────┬────────────────────────┘    │
│                    │                              │
│  ┌─────────────────▼────────────────────────┐    │
│  │         Anomaly Detector                  │    │
│  │   (3-layer safety: caps + rules + stats)  │    │
│  └──────────────────────────────────────────┘    │
└─────────────────────────────────────────────────┘
```

## What It Does

1. **Syncs your Shopify catalog** — Products, orders, revenue data refreshed every 15 min
2. **Generates ad variations with AI** — Claude creates diverse ad copy with different angles, tones, hooks
3. **Publishes to Meta Ads** — Creates campaigns, ad sets, and ads automatically
4. **Collects performance data** — Impressions, clicks, conversions, ROAS tracked hourly
5. **Optimizes budgets autonomously** — Shifts money to winners, starves losers every 4 hours
6. **Detects anomalies** — Auto-pauses runaway spend, CTR drops, zero-conversion ad sets

## Tech Stack

- **Next.js 14** (App Router) — Dashboard + API
- **PostgreSQL + Prisma** — Data layer
- **Redis + BullMQ** — Job queues for 24/7 background workers
- **Claude API** — Ad copy generation via structured output
- **Shopify GraphQL Admin API** — Product/order sync
- **Meta Marketing API** — Campaign management
- **Turborepo** — Monorepo management
- **Tailwind CSS** — Dashboard UI

## Quick Start

```bash
# 1. Clone and install
git clone https://github.com/Imaad-merchant/Ecommerce.git
cd Ecommerce
npm install

# 2. Start PostgreSQL + Redis
docker compose up -d

# 3. Configure environment
cp .env.example .env
# Edit .env with your API keys

# 4. Run database migrations
npm run db:migrate

# 5. Start the dashboard
cd apps/web && npm run dev

# 6. Start background workers (separate terminal)
npm run workers
```

## Project Structure

```
├── apps/
│   ├── web/              # Next.js 14 dashboard + API routes
│   │   ├── app/          # App Router pages
│   │   ├── components/   # React components
│   │   └── lib/          # Auth, API utilities
│   └── workers/          # BullMQ background workers
│       └── src/workers/  # 6 specialized workers
├── packages/
│   ├── db/               # Prisma schema (15 models)
│   ├── services/         # Core business logic
│   │   ├── shopify/      # Shopify API integration
│   │   ├── meta/         # Meta Ads API integration
│   │   ├── ai/           # Claude-powered ad generation
│   │   └── optimizer/    # Budget allocation algorithm
│   ├── config/           # Environment validation
│   └── types/            # Shared TypeScript types
└── docker-compose.yml    # PostgreSQL + Redis
```

## Key Features

### AI Ad Generation
- Generates ad copy using Claude with structured output (tool_use)
- 10+ advertising angles: benefit, price, social proof, urgency, lifestyle, etc.
- 7 tones: professional, casual, luxury, playful, direct, empathetic, authoritative
- 7 hook types: question, statistic, bold claim, story, pain point, social proof, curiosity gap
- Past performance data fed back to improve future generations

### Budget Optimizer
- **Thompson Sampling** for exploration vs exploitation balance
- New ads get fair exposure; proven performers get more budget
- Composite scoring: weighted ROAS (40%) + CPA (30%) + CTR (20%) + Recency (10%)
- Guardrail-constrained: max shift %, min/max budgets, approval thresholds

### 3-Layer Safety System
1. **Guardrail hard caps** — Max daily spend, max budget per ad set, min active ads
2. **Rules engine** — User-defined automation rules (if ROAS < 1x → pause)
3. **Anomaly detector** — Statistical detection of spend spikes, CTR drops, zero conversions

### Dashboard
- Real-time KPIs: spend, revenue, ROAS, active variations
- Campaign management with ad set drill-down
- Ad variation gallery with score badges and performance metrics
- Budget allocation visualization
- Complete activity log / audit trail
- Guardrail configuration UI
- Shopify + Meta OAuth integration settings

## Background Workers

| Worker | Frequency | Purpose |
|--------|-----------|---------|
| `shopify-sync` | 15 min | Sync products + orders |
| `meta-sync` | 30 min | Pull ad performance insights |
| `ad-generation` | Daily 6 AM | Generate new ad variations |
| `budget-optimization` | 4 hours | Reallocate budgets by score |
| `performance-collection` | 1 hour | Hourly metrics snapshots |
| `anomaly-detection` | 15 min | Detect spend/CTR anomalies |

## API Routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/campaigns` | GET, POST | List/create campaigns |
| `/api/ads/generate` | POST | Trigger AI ad generation |
| `/api/budget` | GET, PUT | Budget rules + guardrails |
| `/api/agent/status` | GET | Agent health and metrics |
| `/api/agent/pause` | POST | Emergency kill switch |
| `/api/analytics` | GET | Aggregated performance data |
| `/api/products` | GET | Synced Shopify catalog |
| `/api/activity` | GET | Paginated decision log |
| `/api/shopify/connect` | POST | Initiate Shopify OAuth |
| `/api/meta/connect` | POST | Initiate Meta OAuth |

## Environment Variables

See `.env.example` for all required configuration.

## License

MIT
