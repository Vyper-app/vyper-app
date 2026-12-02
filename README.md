# Vyper

**Guarded Solana Execution Workstation, Post-Trade Execution Forensics, and Onchain-Verified Social Callouts powered by CoinGecko Pro API and PARITY.**

Built for **Long Tail: Trading & Financial Markets**.

---

## Core Workstation Views

1. **Explore Screener (`Explore`)**
   Multi-layout market screener (`Grid`, `Compact Grid`, and `Table` views) covering Solana tokenized equities, ETFs, and commodities (`xStocks`, `Ondo`, `Backpack`, `Tether Gold`, `Paxos`) alongside trending Solana pools, ranked with live cross-issuer parity spreads, liquidity depth, and Pyth market hours.

2. **Parity Terminal & Guarded Swap (`Parity Terminal`)**
   - **Candlestick + Volume & Line Chart**: Interactive 1H CoinGecko pool OHLCV candlestick and volume chart (`Candles` / `Line` toggle) overlaid against Reference Oracle pricing (`Yahoo Finance` equities/commodities + `Pyth Hermes` market hours).
   - **Cross-Issuer Routing & Guarded Execution**: Routes across Solana DEXs (`Raydium`, `Meteora`, `Orca`, `Jupiter`) and evaluates user guardrails (spread cap, impact cap, liquidity floor, Top 10 holder concentration, and staleness). When caps are breached, Vyper recommends the best available issuer route and requires an explicit caution override (`override=true`) instead of silently routing into bad liquidity.

3. **Execution Audit (`Execution Audit`)**
   Audits any Solana wallet's swap history against CoinGecko 1-minute OHLCV candle bounds to quantify **Hidden Execution Tax** (USD and bps), anomalous/likely sandwiched fills, and venue drag across Raydium, Meteora, Orca, and PumpSwap.

4. **Wallet Portfolio (`Wallet`)**
   Displays live Solana holdings, unrealized and realized PnL metrics, and 1-click routing directly into `Parity Terminal` for exit or rebalancing checks.

5. **Onchain-Verified Social Callouts & Solana Blinks (`Live Callouts`)**
   Collapsible live rail combining onchain Solana pool whale swaps (`Onchain Tx` Solscan links) with Ed25519 wallet-signed trader callouts (`POST /api/callouts`):
   - Enforces a 10-minute signature freshness window (`400` if expired).
   - Verifies wallet balance (`>= $10`) or recent matching Solana swap (`>= $10` volume) via CoinGecko Pro API before accepting a callout (`403` otherwise), and derives position size server-side (`verified_holding` / `verified_trade`).
   - Supports 1-click **Guarded Copy** and shareable **Solana Actions / Blinks** (`/actions.json`, `/api/actions/guarded-swap`).

---

## Architecture & Tech Stack

- **Frontend**: React 19, Vite 6, Tailwind CSS v4, `@solana/wallet-adapter-react` (`Phantom`, `Solflare`), `@phosphor-icons/react`
- **Backend & Edge Runtime**: Hono on Cloudflare Workers (`@cloudflare/vite-plugin`, `wrangler`)
- **Market & Execution APIs**: CoinGecko Pro API, Jupiter Swap API (`lite-api.jup.ag` / `api.jup.ag`), Pyth Hermes, Yahoo Finance Reference Feeds

### CoinGecko Analyst Pro API Endpoints Used

| Capability | CoinGecko Endpoint |
|---|---|
| Tokenized Stocks, ETFs & Commodities | `GET /rwas/markets`, `GET /rwas/{id}?tokens=true` |
| Solana Pool Discovery & Depth | `GET /onchain/networks/solana/tokens/{mint}/pools` |
| Trending & Search Solana Pools | `GET /onchain/networks/solana/trending_pools`, `GET /onchain/search/pools` |
| Historical OHLCV & Candle Benchmarks | `GET /onchain/networks/solana/pools/{pool}/ohlcv/{hour\|minute}` |
| Live Onchain Pool Tape | `GET /onchain/networks/solana/pools/{pool}/trades` |
| Token Metadata, Security & Top Holders | `GET /onchain/networks/solana/tokens/multi/{mints}`, `.../info`, `.../top_holders` |
| Wallet Balances, PnL & Swap History | `GET /onchain/wallets/{addr}/balances`, `/pnl`, `/networks/solana/wallets/{addr}/trades` |

---

## Local Development

### Prerequisites
- Node.js 22+
- A CoinGecko Pro API key (`COINGECKO_API_KEY`)

### Setup & Run
1. Create your local environment file (`.dev.vars` is gitignored — never commit it):
   ```bash
   cp .dev.vars.example .dev.vars
   ```
   Edit `.dev.vars` and set `COINGECKO_API_KEY=your_key_here`.

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start local Cloudflare Workers + Vite dev server:
   ```bash
   npm run dev
   ```

4. *(Optional)* Refresh local token logos into `public/logos/` and `src/worker/lib/staticLogos.ts`:
   ```bash
   node scripts/download-logos.mjs
   ```

---

## Verification Commands

```bash
npm run typecheck
npm test
npm run build
npx wrangler deploy --dry-run
```

---

## Cloudflare Workers Deployment & CI/CD

### 1. GitHub Actions CI/CD (`.github/workflows/`)
Two workflows are included out of the box:

- **`.github/workflows/ci.yml`**: Runs on pull requests and pushes to `main` to verify `npm run typecheck`, `npm test`, `npm run build`, and `npx wrangler deploy --dry-run`.
- **`.github/workflows/deploy.yml`**: Runs on pushes to `main` and manual `workflow_dispatch` to build, test, deploy to Cloudflare Workers, and sync the Worker secret.

Configure these GitHub Repository Secrets under **Settings > Secrets and variables > Actions**:

| Secret Name | Required | Purpose |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Yes (for auto deploy) | Cloudflare API Token using the **Edit Cloudflare Workers** template |
| `CLOUDFLARE_ACCOUNT_ID` | Yes (for auto deploy) | Target Cloudflare Account ID |
| `COINGECKO_API_KEY` | Optional | Automatically pushed to Cloudflare via `wrangler secret put` on deploy if set |

> Note: Until `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are added to GitHub Secrets, `deploy.yml` skips deployment on push with a notice so CI stays green; triggering `workflow_dispatch` requires both secrets.

### 2. Cloudflare Workers Builds (Dashboard Git Integration)
If you prefer native Cloudflare Dashboard deployments from GitHub:
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`
- **Environment secret**: Add `COINGECKO_API_KEY` in the Worker's **Settings > Variables and Secrets**.

### 3. Manual CLI Deploy
```bash
npx wrangler login
npx wrangler secret put COINGECKO_API_KEY
npm run deploy
```
