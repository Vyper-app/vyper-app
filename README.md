# Vyper

**Consumer Solana Trading Workspace for Tokenized Stocks, Gold, and Onchain Assets with Automatic Price Protection and Verified Live Callouts.**

Built with React 19, Vite, Tailwind CSS v4, CoinGecko Pro API, Jupiter Swap API, and Cloudflare Workers.

---

## Core Experience

1. **Markets Screener (`Explore`)**
   Multi-layout market screener (`Grid`, `Compact Grid`, and `Table` views) covering Solana tokenized stocks, ETFs, gold (`xStocks`, `Ondo`, `Backpack`, `Tether Gold`, `Paxos`), and trending Solana tokens with a **Top Deals** discount strip, persistent **Watchlist** tab, and natural-language quick trade in `⌘K` (e.g., `buy 1 sol nvda`, `sell 2 nvda`, `deals`).

2. **Trade & Multi-Timeframe Chart (`Trade`)**
   - **Candlestick & Line Chart**: Interactive `15m`, `1H`, `4H`, and `1D` OHLCV candlestick + volume chart (`Candles` / `Line` toggle) with a live market reference line on tokenized equities/gold, live US Open / Close market countdown, and target **Price Alerts** (`Drops Below`, `Rises Above`, or `Below Market Price`).
   - **Auto-Routed Best Price, Savings Badge & SOL/USDC Payments**: Automatically selects the best Solana route behind the scenes with a live **Best price · Saves \$X** badge, supports paying or settling in **USDC** or **SOL**, displays real wallet balances with `25%` / `50%` / `Max` quick-fill buttons, and enforces quiet price-protection checks before signing via Phantom or Solflare.

3. **Wallet Holdings & Activity (`Wallet`)**
   Displays live Solana balances, PnL metrics, **Saved with Vyper** savings tracking, **Holdings**, and a clean **Activity** feed of recent swaps (`Good Price` / `High Slippage`, Solscan links), plus 1-click **Follow / Following** for any trader profile.

4. **Verified Live Callouts & Solana Blinks (`Live Callouts`)**
   Live rail combining onchain Solana whale swaps with Ed25519 wallet-signed trader callouts validated server-side against CoinGecko Solana balances and trades (`>= $10`), with a **Following** filter, 1-click **Copy Buy/Sell**, and shareable **Solana Actions / Blinks** (`/actions.json`, `/api/actions/guarded-swap`).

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
- **Persistent Callouts (Optional)**: Create a Workers KV namespace in Cloudflare Dashboard and bind it to variable name `VYPER_CALLOUTS` under **Settings > Bindings** to persist signed trader callouts globally across deployments (falls back automatically to Worker Cache API + memory when unbound).

### 3. Manual CLI Deploy
```bash
npx wrangler login
npx wrangler secret put COINGECKO_API_KEY
npm run deploy
```
