/**
 * TRUTHLINE v16 // Optional Zero-Cost Cloudflare Worker Proxy (Free Plan)
 * - Free Tier: 100,000 req/day, 10ms CPU/req, no credit card, hard stop on overage.
 * - Zero npm dependencies: works via Cloudflare Dashboard copy-paste OR `wrangler deploy`.
 *
 * Endpoints:
 *   GET /api/health                 -> Worker status & version
 *   GET /api/quote?ticker=SOUN      -> On-demand live quote + 1Y OHLCV + Finviz stats + ticker RSS news (60s Edge Cache)
 *   GET /api/quotes?tickers=SPY,QQQ -> Fast batch live price/change refresh, max 12 symbols (60s Edge Cache)
 *   GET /api/news?limit=40          -> Live breaking RSS feed from 4 fast free sources (300s Edge Cache)
 */

const TICKER_RE = /^[A-Z0-9.\-^=]{1,12}$/;
const UA = 'Mozilla/5.0 (compatible; TRUTHLINE-Portal/16.0)';

const LIVE_RSS_FEEDS = [
  { name: 'CNBC Markets', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664', cat: 'market' },
  { name: 'CNBC Tech', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910', cat: 'market' },
  { name: 'MarketWatch Top', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories', cat: 'market' },
  { name: 'Yahoo Core', url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=SPY,QQQ,NVDA,AAPL,MSFT,AMZN,META,GOOGL,TSLA,AVGO&region=US&lang=en-US', cat: 'market' },
];

function corsHeaders(request, env) {
  const allowed = (env && env.ALLOWED_ORIGINS) ? String(env.ALLOWED_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean) : [];
  const reqOrigin = request.headers.get('Origin') || '';
  const origin = allowed.length === 0 ? '*' : (allowed.includes(reqOrigin) ? reqOrigin : allowed[0]);
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function jsonResponse(data, request, env, status = 200, cacheSec = 60) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheSec > 0 ? `public, max-age=${cacheSec}, s-maxage=${cacheSec}` : 'no-store',
      ...corsHeaders(request, env),
    },
  });
}

function roundNum(v, d = 2) {
  if (v == null || !Number.isFinite(Number(v))) return null;
  const f = Math.pow(10, d);
  return Math.round(Number(v) * f) / f;
}

function decodeXml(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssXml(xmlText, sourceName, defaultCat = 'market', limit = 15) {
  const items = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(xmlText)) !== null && items.length < limit) {
    const block = m[1];
    const titleM = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const pubM = block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i);
    const title = titleM ? decodeXml(titleM[1]) : '';
    const url = linkM ? decodeXml(linkM[1]) : '';
    if (!title || !url) continue;
    const pubRaw = pubM ? decodeXml(pubM[1]) : '';
    let pubIso = '';
    let pubKst = pubRaw.slice(0, 16);
    if (pubRaw) {
      const dt = new Date(pubRaw);
      if (!Number.isNaN(dt.getTime())) {
        pubIso = dt.toISOString().replace(/\.\d+Z$/, 'Z');
        const kst = new Date(dt.getTime() + 9 * 3600 * 1000);
        const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(kst.getUTCDate()).padStart(2, '0');
        const hh = String(kst.getUTCHours()).padStart(2, '0');
        const mi = String(kst.getUTCMinutes()).padStart(2, '0');
        pubKst = `${mm}/${dd} ${hh}:${mi} KST`;
      }
    }
    items.push({
      source: sourceName,
      category: defaultCat,
      title,
      url,
      published: pubRaw.slice(0, 16),
      published_iso: pubIso,
      published_kst: pubKst,
      live_worker: true,
    });
  }
  return items;
}

function computeStatsFromDaily(spot, daily) {
  const out = {};
  if (!daily.length || !spot) return out;
  const closes = daily.map((b) => b.c).filter((v) => v > 0);
  const highs = daily.map((b) => b.h).filter((v) => v > 0);
  const lows = daily.map((b) => b.l).filter((v) => v > 0);
  const vols = daily.map((b) => b.v).filter((v) => v >= 0);

  const pctSince = (n) => {
    if (closes.length <= n) return null;
    const base = closes[closes.length - 1 - n];
    return base > 0 ? roundNum(((spot / base) - 1) * 100, 2) : null;
  };
  out.perf_w_pct = pctSince(5);
  out.perf_m_pct = pctSince(21);
  out.perf_q_pct = pctSince(63);
  out.perf_half_pct = pctSince(126);
  out.perf_y_pct = closes.length >= 180 ? pctSince(Math.min(251, closes.length - 1)) : null;

  const avgTail = (arr, n) => {
    const sl = arr.slice(-n);
    return sl.length ? sl.reduce((a, b) => a + b, 0) / sl.length : null;
  };
  const ma20 = avgTail(closes, 20);
  const ma50 = avgTail(closes, 50);
  const ma200 = avgTail(closes, 200);
  out.ma20 = roundNum(ma20, 2);
  out.ma50 = roundNum(ma50, 2);
  out.ma200 = roundNum(ma200, 2);
  if (ma20) out.sma20_gap_pct = roundNum(((spot / ma20) - 1) * 100, 2);
  if (ma50) out.sma50_gap_pct = roundNum(((spot / ma50) - 1) * 100, 2);
  if (ma200) out.sma200_gap_pct = roundNum(((spot / ma200) - 1) * 100, 2);

  if (highs.length && lows.length) {
    const h52 = Math.max(...highs.slice(-252));
    const l52 = Math.min(...lows.slice(-252));
    out.high_52w = roundNum(h52, 2);
    out.low_52w = roundNum(l52, 2);
    if (h52 > 0) out.dist_52w_high_pct = roundNum(((spot / h52) - 1) * 100, 2);
    if (l52 > 0) out.dist_52w_low_pct = roundNum(((spot / l52) - 1) * 100, 2);
  }

  if (daily.length >= 15) {
    let trSum = 0;
    let cnt = 0;
    for (let i = Math.max(1, daily.length - 14); i < daily.length; i++) {
      const h = daily[i].h, l = daily[i].l, pc = daily[i - 1].c;
      if (h > 0 && l > 0 && pc > 0) {
        trSum += Math.max(Math.abs(h - l), Math.abs(h - pc), Math.abs(l - pc));
        cnt++;
      }
    }
    if (cnt > 0) {
      const atr = trSum / cnt;
      out.atr14 = roundNum(atr, 2);
      out.atr14_pct = roundNum((atr / spot) * 100, 2);
    }
  }

  if (vols.length >= 2) {
    const lastV = vols[vols.length - 1];
    const avg63 = avgTail(vols, 63);
    out.volume = Math.round(lastV);
    out.avg_vol_3m = avg63 ? Math.round(avg63) : null;
    if (avg63 && avg63 > 0) out.rel_volume = roundNum(lastV / avg63, 2);
  }

  return out;
}

async function fetchYahooOnDemandQuote(ticker) {
  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1y`;
  const newsUrl = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(ticker)}&region=US&lang=en-US`;

  const [chartRes, newsRes] = await Promise.all([
    fetch(chartUrl, { headers: { 'User-Agent': UA } }),
    fetch(newsUrl, { headers: { 'User-Agent': UA } }).catch(() => null),
  ]);

  if (!chartRes.ok) {
    return { error: `Yahoo chart HTTP ${chartRes.status}`, status: chartRes.status === 404 ? 404 : 502 };
  }
  const j = await chartRes.json();
  const res0 = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res0 || !res0.meta) {
    return { error: 'Ticker not found on Yahoo Finance', status: 404 };
  }

  const meta = res0.meta;
  const ts = res0.timestamp || [];
  const q0 = (res0.indicators && res0.indicators.quote && res0.indicators.quote[0]) || {};
  const opens = q0.open || [];
  const highs = q0.high || [];
  const lows = q0.low || [];
  const closes = q0.close || [];
  const vols = q0.volume || [];

  const daily = [];
  for (let i = 0; i < ts.length; i++) {
    const c = closes[i];
    if (c == null || !Number.isFinite(c)) continue;
    const dStr = new Date(ts[i] * 1000).toISOString().slice(0, 10);
    daily.push({
      d: dStr,
      o: roundNum(opens[i] ?? c, 2),
      h: roundNum(highs[i] ?? c, 2),
      l: roundNum(lows[i] ?? c, 2),
      c: roundNum(c, 2),
      v: Math.round(vols[i] || 0),
    });
  }

  const spot = roundNum(meta.regularMarketPrice ?? (daily.length ? daily[daily.length - 1].c : null), 2);
  // Note: for range=1y, meta.chartPreviousClose is 1 year ago; always prefer meta.previousClose or penultimate daily bar!
  const prevDaily = daily.length >= 2 ? daily[daily.length - 2].c : null;
  const prevClose = roundNum(meta.previousClose ?? prevDaily ?? spot, 2);
  const chgPct = (spot && prevClose && prevClose > 0) ? roundNum(((spot / prevClose) - 1) * 100, 2) : 0;
  const stats = computeStatsFromDaily(spot, daily);

  let news = [];
  if (newsRes && newsRes.ok) {
    try {
      const xml = await newsRes.text();
      news = parseRssXml(xml, 'Yahoo Finance', 'market', 8);
    } catch (_) {}
  }

  return {
    status: 200,
    data: {
      ok: true,
      on_demand: true,
      source: 'cloudflare-worker',
      ticker: String(meta.symbol || ticker).toUpperCase(),
      name: meta.longName || meta.shortName || ticker,
      exchange: meta.exchangeName || meta.fullExchangeName || 'US',
      currency: meta.currency || 'USD',
      type: meta.instrumentType === 'ETF' ? 'ETF' : (meta.instrumentType === 'CRYPTOCURRENCY' ? 'Crypto' : 'Equity'),
      price: spot,
      prev_close: prevClose,
      change_pct: chgPct,
      day_high: roundNum(meta.regularMarketDayHigh, 2),
      day_low: roundNum(meta.regularMarketDayLow, 2),
      year_high: roundNum(meta.fiftyTwoWeekHigh ?? stats.high_52w, 2),
      year_low: roundNum(meta.fiftyTwoWeekLow ?? stats.low_52w, 2),
      finviz_stats: stats,
      daily_1y: daily.slice(-252),
      news,
      updated_at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    },
  };
}

async function fetchBatchQuotes(tickers) {
  const out = {};
  const fetches = tickers.slice(0, 12).map(async (tk) => {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(tk)}?interval=1d&range=5d`;
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) return;
      const j = await r.json();
      const res0 = j && j.chart && j.chart.result && j.chart.result[0];
      const meta = res0 && res0.meta;
      if (!meta || meta.regularMarketPrice == null) return;
      const cl = ((res0.indicators && res0.indicators.quote && res0.indicators.quote[0] && res0.indicators.quote[0].close) || []).filter((v) => v != null && Number.isFinite(v));
      const px = roundNum(meta.regularMarketPrice, 2);
      const prev = roundNum(meta.previousClose ?? (cl.length >= 2 ? cl[cl.length - 2] : meta.chartPreviousClose) ?? px, 2);
      const chg = prev > 0 ? roundNum(((px / prev) - 1) * 100, 2) : 0;
      out[tk] = { price: px, prev_close: prev, change_pct: chg };
    } catch (_) {}
  });
  await Promise.all(fetches);
  return {
    ok: true,
    count: Object.keys(out).length,
    quotes: out,
    updated_at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  };
}

async function fetchLiveNews(limit = 40) {
  const results = await Promise.all(
    LIVE_RSS_FEEDS.map(async (spec) => {
      try {
        const r = await fetch(spec.url, { headers: { 'User-Agent': UA } });
        if (!r.ok) return [];
        const xml = await r.text();
        return parseRssXml(xml, spec.name, spec.cat, 14);
      } catch (_) {
        return [];
      }
    }),
  );
  const seen = new Set();
  const merged = [];
  for (const list of results) {
    for (const item of list) {
      const key = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 56);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }
  merged.sort((a, b) => String(b.published_iso || '').localeCompare(String(a.published_iso || '')));
  return {
    ok: true,
    source: 'cloudflare-worker',
    count: Math.min(limit, merged.length),
    items: merged.slice(0, limit),
    updated_at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  };
}

async function withEdgeCache(request, ttlSec, ctx, producer) {
  const cache = (typeof caches !== 'undefined' && caches.default) ? caches.default : null;
  if (cache) {
    const cached = await cache.match(request);
    if (cached) return cached;
  }
  const resp = await producer();
  if (cache && resp.status === 200 && ttlSec > 0) {
    const putPromise = cache.put(request, resp.clone());
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(putPromise);
  }
  return resp;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (request.method !== 'GET') {
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, request, env, 405, 0);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/' || path === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'truthline-proxy',
        version: '16.0',
        free_tier: true,
        endpoints: ['/api/health', '/api/quote?ticker=SOUN', '/api/quotes?tickers=SPY,QQQ', '/api/news?limit=40'],
        ts: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      }, request, env, 200, 30);
    }

    if (path === '/api/quote') {
      const sym = String(url.searchParams.get('ticker') || '').trim().toUpperCase();
      if (!TICKER_RE.test(sym)) {
        return jsonResponse({ ok: false, error: 'Invalid ticker format' }, request, env, 400, 0);
      }
      return withEdgeCache(request, 60, ctx, async () => {
        const res = await fetchYahooOnDemandQuote(sym);
        if (res.status !== 200) {
          return jsonResponse({ ok: false, error: res.error }, request, env, res.status, 0);
        }
        return jsonResponse(res.data, request, env, 200, 60);
      });
    }

    if (path === '/api/quotes') {
      const raw = String(url.searchParams.get('tickers') || '');
      const list = raw.split(',').map((x) => x.trim().toUpperCase()).filter((x) => TICKER_RE.test(x)).slice(0, 12);
      if (!list.length) {
        return jsonResponse({ ok: false, error: 'Provide ?tickers=SPY,QQQ' }, request, env, 400, 0);
      }
      return withEdgeCache(request, 60, ctx, async () => {
        const data = await fetchBatchQuotes(list);
        return jsonResponse(data, request, env, 200, 60);
      });
    }

    if (path === '/api/news') {
      const lim = Math.max(5, Math.min(60, Number(url.searchParams.get('limit') || 40) || 40));
      return withEdgeCache(request, 300, ctx, async () => {
        const data = await fetchLiveNews(lim);
        return jsonResponse(data, request, env, 200, 300);
      });
    }

    return jsonResponse({ ok: false, error: 'Not Found' }, request, env, 404, 0);
  },
};
