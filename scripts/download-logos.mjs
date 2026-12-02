import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const LOGOS_DIR = path.join(ROOT, 'public', 'logos');
const OUTPUT_TS = path.join(ROOT, 'src', 'worker', 'lib', 'staticLogos.ts');
const CG_BASE = 'https://pro-api.coingecko.com/api/v3';

const CORE_TOKENS = [
  {
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    symbol: 'USDC',
    coinId: 'usd-coin',
  },
  {
    mint: 'So11111111111111111111111111111111111111112',
    symbol: 'SOL',
    coinId: 'wrapped-solana',
  },
  {
    mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    symbol: 'USDT',
    coinId: 'tether',
  },
  {
    mint: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij',
    symbol: 'cbBTC',
    coinId: 'coinbase-wrapped-btc',
  },
  {
    mint: 'G7vQWurMkMMm2dU3iZpXYFTHT9Biio4F4gZCrwFpKNwG',
    symbol: 'BIRB',
    coinId: 'moonbirds',
  },
  {
    mint: '98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g',
    symbol: 'HYPE',
    coinId: 'wormhole-bridged-hype',
  },
  {
    mint: 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS',
    symbol: 'ZEC',
    coinId: 'omnibridge-bridged-zcash-solana',
  },
  {
    mint: 'KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS',
    symbol: 'KMNO',
    coinId: 'kamino',
  },
  {
    mint: 'pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn',
    symbol: 'PUMP',
    coinId: 'pump-fun',
  },
  {
    mint: 'ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe',
    symbol: 'ANT',
    coinId: null,
  },
  {
    mint: 'SQQQAa3gUxgnqcEsdjPA4RQNQBgB97TnG2hJhk2WaGE',
    symbol: 'SQQQ',
    coinId: null,
  },
  {
    mint: 'SKHYhSjuRWHgikq8eRKbtBbpABgJSkd7ytQV14i9EQ3',
    symbol: 'SKHY',
    coinId: 'sk-hynix-backpack-securities',
  },
  {
    mint: 'MUxEsUKSMACyw5fZf68wxf5FLnZVhtU9CwH8uNNGay1',
    symbol: 'MU',
    coinId: 'micron-technology-backpack-securities',
  },
  {
    mint: 'TTWofwAge91oFhZs7kpQdyrVRkmevgM88xijGvQFbKo',
    symbol: 'TTWO',
    coinId: 'take-two-interactive-software-backpack-securities',
  },
  {
    mint: 'DRAMjSWR7HRfJKjRkvQWYL2bcaejaVhuxEcjf4pAY4Cw',
    symbol: 'DRAM',
    coinId: 'roundhill-memory-etf-backpack-securities',
  },
  {
    mint: 'SPCXxcqXj6e5dJDVNovHN8744zkbhM2bYudU45BimGb',
    symbol: 'SPCX',
    coinId: 'spacex-backpack-securities',
  },
];

async function readApiKey() {
  if (process.env.COINGECKO_API_KEY) return process.env.COINGECKO_API_KEY.trim();
  const envFile = await fs.readFile(path.join(ROOT, '.dev.vars'), 'utf8');
  const match = envFile.match(/COINGECKO_API_KEY=(.+)/);
  if (!match) throw new Error('Missing COINGECKO_API_KEY in .dev.vars');
  return match[1].trim();
}

async function readCuratedRwaTokens() {
  const catalogCode = await fs.readFile(path.join(ROOT, 'src', 'worker', 'lib', 'rwaCatalog.ts'), 'utf8');
  const entries = [];
  const blockRe =
    /coinId:\s*'([^']+)',\s*symbol:\s*'([^']+)',\s*name:\s*'[^']+',\s*issuerName:\s*'[^']+',\s*mint:\s*'([^']+)'/g;
  let m;
  while ((m = blockRe.exec(catalogCode)) !== null) {
    entries.push({ coinId: m[1], symbol: m[2], mint: m[3] });
  }
  return entries;
}

function isUsableUrl(url) {
  if (!url || typeof url !== 'string') return false;
  if (url.includes('missing.png')) return false;
  return url.startsWith('https://') || url.startsWith('http://');
}

function inferExt(contentType, url) {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  if (ct.includes('svg')) return 'svg';
  if (ct.includes('gif')) return 'gif';
  const cleanUrl = url.split('?')[0].toLowerCase();
  if (cleanUrl.endsWith('.webp')) return 'webp';
  if (cleanUrl.endsWith('.jpg') || cleanUrl.endsWith('.jpeg')) return 'jpg';
  if (cleanUrl.endsWith('.svg')) return 'svg';
  return 'png';
}

function isValidImageBuffer(buf) {
  if (!buf || buf.length < 100 || buf.length > 150000) return false;
  const textHead = buf.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
  if (textHead.startsWith('<!doctype') || textHead.startsWith('<html')) return false;
  // PNG, JPEG, WEBP (RIFF), GIF, or SVG
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = buf.subarray(0, 4).toString('ascii') === 'RIFF';
  const isGif = buf.subarray(0, 3).toString('ascii') === 'GIF';
  const isSvg = textHead.startsWith('<svg') || textHead.startsWith('<?xml');
  return isPng || isJpg || isWebp || isGif || isSvg;
}

function sanitizeBaseName(symbol, mint) {
  const cleanSym = symbol.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (['usdc', 'sol', 'usdt', 'cbbtc', 'birb', 'hype', 'zec', 'kmno', 'pump', 'ant', 'sqqq'].includes(cleanSym)) {
    return cleanSym;
  }
  return `${cleanSym || 'token'}-${mint.slice(0, 6).toLowerCase()}`;
}

async function fetchJson(url, headers = {}, timeoutMs = 10000) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) return { ok: false, status: res.status, data: null };
  const data = await res.json().catch(() => null);
  return { ok: true, status: res.status, data };
}

async function downloadImage(rawUrl) {
  const candidates = [];
  if (rawUrl.includes('coin-images.coingecko.com') && rawUrl.includes('/large/')) {
    candidates.push(rawUrl.replace('/large/', '/small/'));
  }
  candidates.push(rawUrl);

  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!isValidImageBuffer(buf)) continue;
      const ext = inferExt(res.headers.get('content-type'), candidate);
      return { buf, ext, sourceUrl: candidate };
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function main() {
  const apiKey = await readApiKey();
  const curatedRwas = await readCuratedRwaTokens();

  const tokenByMint = new Map();
  for (const t of [...curatedRwas, ...CORE_TOKENS]) {
    if (!tokenByMint.has(t.mint)) {
      tokenByMint.set(t.mint, { ...t });
    }
  }

  const allMints = Array.from(tokenByMint.keys());
  const urlByMint = new Map();
  const coinIdByMint = new Map();

  for (const t of tokenByMint.values()) {
    if (t.coinId) coinIdByMint.set(t.mint, t.coinId);
  }

  // Batch fetch from CoinGecko /tokens/multi (max 30 addresses per call)
  for (let i = 0; i < allMints.length; i += 30) {
    const chunk = allMints.slice(i, i + 30);
    const resp = await fetchJson(
      `${CG_BASE}/onchain/networks/solana/tokens/multi/${chunk.join(',')}`,
      { 'x-cg-pro-api-key': apiKey },
      12000,
    );
    if (!resp.ok) {
      throw new Error(`CoinGecko tokens/multi failed with HTTP ${resp.status}`);
    }
    for (const item of resp.data?.data ?? []) {
      const addr = item.attributes?.address;
      if (!addr) continue;
      if (item.attributes?.coingecko_coin_id && !coinIdByMint.has(addr)) {
        coinIdByMint.set(addr, item.attributes.coingecko_coin_id);
      }
      if (isUsableUrl(item.attributes?.image_url)) {
        urlByMint.set(addr, item.attributes.image_url);
      }
    }
  }

  // Fallback 1: CoinGecko /coins/markets for any mint with coinId still missing image_url
  const missingWithCoinId = allMints.filter((m) => !urlByMint.has(m) && coinIdByMint.get(m));
  if (missingWithCoinId.length > 0) {
    const ids = Array.from(new Set(missingWithCoinId.map((m) => coinIdByMint.get(m))));
    const mktResp = await fetchJson(
      `${CG_BASE}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids.join(','))}`,
      { 'x-cg-pro-api-key': apiKey },
      10000,
    );
    if (mktResp.ok && Array.isArray(mktResp.data)) {
      const byId = new Map(mktResp.data.map((c) => [c.id, c.image]));
      for (const mint of missingWithCoinId) {
        const img = byId.get(coinIdByMint.get(mint));
        if (isUsableUrl(img)) urlByMint.set(mint, img);
      }
    }
  }

  // Fallback 2: Jupiter Tokens v2 for newly launched SPL tokens missing from CoinGecko (e.g. ANT, SQQQ)
  const stillMissing = allMints.filter((m) => !urlByMint.has(m));
  if (stillMissing.length > 0) {
    for (let i = 0; i < stillMissing.length; i += 20) {
      const chunk = stillMissing.slice(i, i + 20);
      const jup = await fetchJson(
        `https://lite-api.jup.ag/tokens/v2/search?query=${chunk.join(',')}`,
        {},
        8000,
      );
      if (jup.ok && Array.isArray(jup.data)) {
        for (const item of jup.data) {
          const icon = item.icon || item.logoURI;
          if (item.id && isUsableUrl(icon) && !urlByMint.has(item.id)) {
            urlByMint.set(item.id, icon);
          }
        }
      }
    }
  }

  await fs.mkdir(LOGOS_DIR, { recursive: true });

  const downloadedByUrl = new Map();
  const staticByMint = {};
  const staticByCoinId = {};

  for (const mint of allMints) {
    const meta = tokenByMint.get(mint);
    const imgUrl = urlByMint.get(mint);
    if (!imgUrl) {
      console.warn(`No logo URL found for ${meta.symbol} (${mint})`);
      continue;
    }

    let publicPath = downloadedByUrl.get(imgUrl);
    if (!publicPath) {
      const dl = await downloadImage(imgUrl);
      if (!dl) {
        console.warn(`Failed downloading valid image for ${meta.symbol} (${mint})`);
        continue;
      }
      const fileName = `${sanitizeBaseName(meta.symbol, mint)}.${dl.ext}`;
      const diskPath = path.join(LOGOS_DIR, fileName);
      await fs.writeFile(diskPath, dl.buf);
      publicPath = `/logos/${fileName}`;
      downloadedByUrl.set(imgUrl, publicPath);
      console.log(`Saved ${publicPath} (${dl.buf.length} bytes)`);
    }

    staticByMint[mint] = publicPath;
    const cgId = coinIdByMint.get(mint);
    if (cgId) {
      staticByCoinId[cgId] = publicPath;
    }
  }

  // Native SOL aliases point to the wrapped SOL static asset
  const solPath = staticByMint['So11111111111111111111111111111111111111112'];
  if (solPath) {
    staticByMint['11111111111111111111111111111111'] = solPath;
    staticByMint['So11111111111111111111111111111111111111111'] = solPath;
    staticByCoinId['solana'] = solPath;
    staticByCoinId['wrapped-solana'] = solPath;
  }

  const tsContent = `// Auto-generated by scripts/download-logos.mjs. Do not edit by hand.
export const STATIC_LOGO_BY_MINT: Record<string, string> = ${JSON.stringify(staticByMint, null, 2)};

export const STATIC_LOGO_BY_COIN_ID: Record<string, string> = ${JSON.stringify(staticByCoinId, null, 2)};
`;

  await fs.writeFile(OUTPUT_TS, tsContent, 'utf8');
  console.log(
    `Generated staticLogos.ts with ${Object.keys(staticByMint).length} mints and ${Object.keys(staticByCoinId).length} coinIds.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
