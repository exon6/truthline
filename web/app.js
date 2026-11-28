/* =========================================================================
   TRUTHLINE v10 — Orderblock Terminal (Obsidian/Paper · US/KR · 4 Indicators · Squarified Map)
   MACRO · FUNDAMENTALS · VALUATION | Set the Line. — by JM
========================================================================= */

(function () {
  'use strict';

  function loadSavedTheme() {
    const raw = localStorage.getItem('tl_theme_v10') || localStorage.getItem('tl_theme') || 'obsidian';
    if (raw === 'paper' || raw === 'light') return 'paper';
    return 'obsidian';
  }
  function loadSavedMarket() {
    return localStorage.getItem('tl_market_v10') === 'kr' ? 'kr' : 'us';
  }
  function loadSavedHeroMode() {
    return localStorage.getItem('tl_hero_mode_v10') === 'indicators' ? 'indicators' : 'benchmarks';
  }

  const CURATED_INDICATOR_IDS = ['vix_buy_sell', 'fear_greed', 'credit_liquidity', 'soxx_us10y'];

  const STATE = {
    mode: 'DEMO',
    theme: loadSavedTheme(),
    market: loadSavedMarket(),
    heroMode: loadSavedHeroMode(),
    tz: 'KST',
    viewMode: 'list',
    groupFilter: 'ALL',
    sectorFilter: 'ALL',
    sortBy: 'abs_z',
    snapshot: null,
    briefing: null,
    macro: null,
    calendar: null,
    superinvestors: null,
    portfolioSeries: null,
    detailCache: {},
    valOverrides: {},
    watchlist: [],
    portfolio: null,
    activeTab: 'market',
    activeQuoteTicker: 'NVDA',
    activeQuoteSubtab: 'summary',
    // Chart & Sub-filter states
    summaryRange: '1Y',
    summaryShowMa: true,
    summaryShowBands: true,
    finPeriod: 'annual',
    finStatement: 'IS',
    irFilter: 'ALL',
    insiderFilter: 'ALL',
    optChartMode: 'candle',
    optOverlays: { sigma: true, gex1: true, gex2: false, zg: true },
    activePortSubtab: 'holdings',
    portChartTab: 'value',
    portStackMode: 'stacked',
    portTf: '1Y',
    selectedHoldingTicker: undefined,
    drawerTab: 'overview',
    heroCollapsed: localStorage.getItem('tl_hero_collapsed_v8') === '1',
    portChartCollapsed: false,
    tmUni: 'NDX',
    tmSize: 'mcap',
    tmColor: 'change',
    tmZoomSector: null,
    activeNarrativePhase: 5,
    openWatchpointIdx: 0,
  };

  const DEFAULT_PORTFOLIO = [
    { ticker: 'NVDA', qty: 40, avg: 122.0 },
    { ticker: 'MSFT', qty: 15, avg: 418.0 },
    { ticker: 'GOOGL', qty: 35, avg: 175.0 },
    { ticker: 'TSM', qty: 25, avg: 172.0 },
    { ticker: 'QQQ', qty: 12, avg: 540.0 },
    { ticker: 'BTC-USD', qty: 0.12, avg: 78500.0 },
  ];

  // ---------- Utility Formatters ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtPx = (v) => {
    if (v == null || isNaN(v)) return '—';
    const n = Number(v);
    if (Math.abs(n) >= 1000) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const fmtPct = (v, sign = true) => {
    if (v == null || isNaN(v)) return '—';
    const n = Number(v);
    return (sign && n > 0 ? '+' : '') + n.toFixed(2) + '%';
  };
  const fmtZ = (v) => (v == null || isNaN(v) ? '—' : (v > 0 ? '+' : '') + Number(v).toFixed(2) + 'σ');
  const fmtNum = (v, d = 1) => (v == null || isNaN(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const fmtM = (v) => {
    if (v == null || isNaN(v)) return '—';
    const n = Number(v);
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'T';
    if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'B';
    return '$' + n.toFixed(0) + 'M';
  };
  const fmtMoneyCompact = (usd) => {
    if (usd == null || isNaN(usd)) return '—';
    const sign = usd < 0 ? '-' : '';
    const a = Math.abs(usd);
    if (a >= 1e12) return sign + '$' + (a / 1e12).toFixed(2) + 'T';
    if (a >= 1e9) return sign + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return sign + '$' + (a / 1e3).toFixed(1) + 'K';
    return sign + '$' + a.toFixed(0);
  };
  const getCssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').trim().replace('#', '');
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return hex || `rgba(148, 163, 184, ${alpha})`;
  }

  function themeColors() {
    const s = getComputedStyle(document.documentElement);
    const g = (k, fb) => (s.getPropertyValue(k) || '').trim() || fb;
    return {
      bg: g('--ob-bg', '#080A0D'),
      surface: g('--ob-surface', '#0F1319'),
      surfaceAlt: g('--ob-surface-alt', '#131820'),
      border: g('--ob-border', '#252E3D'),
      borderStrong: g('--ob-border-strong', '#3E4D64'),
      text: g('--ob-text', '#F4F7FC'),
      textSub: g('--ob-text-sub', '#CDD7E6'),
      muted: g('--ob-muted', '#8E9DB3'),
      up: g('--ob-up', '#00D67D'),
      down: g('--ob-down', '#F03E42'),
      blue: g('--ob-blue', '#2589FF'),
      crimson: g('--ob-crimson', '#B52325'),
      crimsonBright: g('--ob-crimson-bright', '#E8383B'),
      violet: g('--ob-violet', '#8F7AFF'),
      amber: g('--ob-amber', '#F5A623'),
      green: g('--ob-green', '#00D67D'),
      red: g('--ob-red', '#F03E42'),
    };
  }

  function rerenderVisualViews() {
    if (!STATE.snapshot) return;
    renderHomeHero();
    renderMarketIndicators();
    renderMarketTreemap();
    renderMacroTab();
    renderPortfolioTab();
    if (STATE.activeTab === 'quote') {
      const d = STATE.detailCache[STATE.activeQuoteTicker];
      if (d) {
        renderQuoteWorkspace();
        if (STATE.activeQuoteSubtab === 'summary') setTimeout(() => drawSummaryChart(d), 20);
        if (STATE.activeQuoteSubtab === 'options') setTimeout(() => drawOptionsCanvas(d), 20);
        if (STATE.activeQuoteSubtab === 'narrative') setTimeout(() => drawTimelineNarrativeCanvas(d), 20);
      }
    }
  }

  function syncHeaderToggles() {
    document.querySelectorAll('[data-theme-set]').forEach((b) => b.classList.toggle('active', b.dataset.themeSet === STATE.theme));
    document.querySelectorAll('[data-market-set]').forEach((b) => b.classList.toggle('active', b.dataset.marketSet === STATE.market));
    document.querySelectorAll('[data-hero-mode]').forEach((b) => b.classList.toggle('active', b.dataset.heroMode === STATE.heroMode));
  }

  function applyTheme(theme) {
    STATE.theme = (theme === 'paper' || theme === 'light') ? 'paper' : 'obsidian';
    document.documentElement.setAttribute('data-theme', STATE.theme);
    localStorage.setItem('tl_theme_v10', STATE.theme);
    const fav = $('faviconLink');
    if (fav) fav.href = `./assets/png/truthline-favicon-64x64-${STATE.theme === 'paper' ? 'white' : 'dark'}.png`;
    syncHeaderToggles();
    rerenderVisualViews();
  }

  function applyMarket(market) {
    STATE.market = market === 'kr' ? 'kr' : 'us';
    document.documentElement.setAttribute('data-market', STATE.market);
    localStorage.setItem('tl_market_v10', STATE.market);
    syncHeaderToggles();
    rerenderVisualViews();
  }

  function setHeroMode(mode) {
    STATE.heroMode = mode === 'indicators' ? 'indicators' : 'benchmarks';
    localStorage.setItem('tl_hero_mode_v10', STATE.heroMode);
    syncHeaderToggles();
    renderHomeHero();
  }

  function getCuratedIndicators() {
    const raw = (STATE.snapshot && STATE.snapshot.market_indicators) || [];
    const byId = {};
    raw.forEach((item) => {
      if (!item || !item.id) return;
      const normId = item.id === 'fear_greed_composite' ? 'fear_greed' : item.id;
      byId[normId] = { ...item, id: normId };
    });
    const ordered = CURATED_INDICATOR_IDS.map((id) => byId[id]).filter(Boolean);
    return ordered.length ? ordered : raw.slice(0, 4);
  }

  function miniSparkSvg(arr, w = 100, h = 26, color = 'var(--tl-stroke)') {
    if (!arr || arr.length < 2) return '';
    const min = Math.min(...arr), max = Math.max(...arr), span = max - min || 1;
    const pts = arr.map((v, i) => `${((i / (arr.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`).join(' ');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;"><polyline fill="none" stroke="${color}" stroke-width="1.5" points="${pts}"/></svg>`;
  }

  function falsifBadgeHtml(status, triggers) {
    if (status === 'TRIGGERED') return `<span class="badge crimson">기각 ${triggers || 1}</span>`;
    if (status === 'WARNING') return `<span class="badge amber">주의</span>`;
    return `<span class="badge pos">유효</span>`;
  }

  // ---------- Data Loading ----------
  async function fetchJsonSafe(url) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  async function initData() {
    const demo = window.TRUTHLINE_DEMO;
    const liveSnap = await fetchJsonSafe('./data/market_snapshot.json');
    if (liveSnap && Array.isArray(liveSnap.tickers) && liveSnap.tickers.length > 0) {
      STATE.mode = 'LIVE';
      STATE.snapshot = liveSnap;
      if (!STATE.snapshot.market_indicators || !STATE.snapshot.market_indicators.length) {
        STATE.snapshot.market_indicators = demo.snapshot.market_indicators;
      }
      STATE.briefing = (await fetchJsonSafe('./data/daily_briefing.json')) || demo.briefing;
      STATE.macro = (await fetchJsonSafe('./data/macro.json')) || demo.macro;
      STATE.calendar = (await fetchJsonSafe('./data/calendar.json')) || demo.calendar;
      const liveGurus = await fetchJsonSafe('./data/superinvestors.json');
      STATE.superinvestors = (liveGurus && Array.isArray(liveGurus.gurus) && liveGurus.gurus.length > 0)
        ? liveGurus
        : demo.superinvestors;
      STATE.portfolioSeries = (await fetchJsonSafe('./data/portfolio_series.json')) || demo.portfolio_series;
    } else {
      STATE.mode = 'DEMO';
      STATE.snapshot = demo.snapshot;
      STATE.briefing = demo.briefing;
      STATE.macro = demo.macro;
      STATE.calendar = demo.calendar;
      STATE.superinvestors = demo.superinvestors;
      STATE.portfolioSeries = demo.portfolio_series;
      Object.assign(STATE.detailCache, demo.details);
    }

    $('dataModeBadge').innerHTML = STATE.mode === 'LIVE'
      ? '<span class="dot pos"></span>LIVE JSON'
      : '<span class="dot amber"></span>DEMO SNAPSHOT';
    $('asOfLabel').textContent = `UPDATED: ${(STATE.snapshot.generated_at || '').replace('T', ' ').replace('Z', ' UTC')} · ${STATE.snapshot.universe_count || STATE.snapshot.tickers.length} SYMBOLS`;

    try {
      const savedP = JSON.parse(localStorage.getItem('tl_portfolio_v5') || localStorage.getItem('tl_portfolio_v4') || 'null');
      STATE.portfolio = Array.isArray(savedP) && savedP.length > 0 ? savedP : DEFAULT_PORTFOLIO.slice();
    } catch (_) {
      STATE.portfolio = DEFAULT_PORTFOLIO.slice();
    }
    try {
      STATE.watchlist = JSON.parse(localStorage.getItem('tl_watchlist_v5') || '["NVDA","AAPL","MSFT","TSM","BTC-USD"]');
    } catch (_) {
      STATE.watchlist = ['NVDA', 'AAPL', 'MSFT', 'TSM', 'BTC-USD'];
    }

    populateSelectors();
    renderMarketTab();
    initHeroCanvas();
    renderMacroTab();
    renderPortfolioTab();
    renderGuideTab();

    // Respect URL hash routing: #quote/NVDA/summary
    handleHashRoute();
  }

  async function getTickerDetail(sym) {
    if (STATE.detailCache[sym]) return STATE.detailCache[sym];
    if (STATE.mode === 'LIVE') {
      const live = await fetchJsonSafe(`./data/tickers/${encodeURIComponent(sym)}.json`);
      if (live) {
        STATE.detailCache[sym] = live;
        return live;
      }
    }
    if (window.TRUTHLINE_DEMO && window.TRUTHLINE_DEMO.details[sym]) {
      STATE.detailCache[sym] = window.TRUTHLINE_DEMO.details[sym];
      return STATE.detailCache[sym];
    }
    const row = (STATE.snapshot.tickers || []).find((t) => t.ticker === sym);
    if (!row) return null;
    const synth = {
      ...row,
      company_profile: { industry: row.theme, summary: `${row.name} (${row.ticker}) — ${row.sector}` },
      daily_1y: [],
      intraday_30m: [],
      sigma_gex: {
        option_source: row.option_source || sym, anchor_price: row.anchor_price,
        upper_1s: row.upper_1s, lower_1s: row.lower_1s, upper_2s: row.upper_1s * 1.04, lower_2s: row.lower_1s * 0.96,
        band_width_pct: row.band_width_pct, z_score: row.z_score, band_status: row.band_status,
        gamma_regime: row.gamma_regime, net_gex_m: row.net_gex_m, zero_gamma: row.zero_gamma,
        gex_s1: row.gex_s1, gex_r1: row.gex_r1, gex_s2: row.gex_s1 * 0.96, gex_r2: row.gex_r1 * 1.04,
        support_gex_share_pct: row.support_gex_share_pct, sigma_gex_confluence: row.sigma_gex_confluence, gex_profile: [],
      },
      technicals: { chart_score: row.chart_score, rsi14: row.rsi14, rsi_divergence: row.rsi_divergence },
      analyst: { target_mean: row.target_mean, analyst_upside_pct: row.analyst_upside_pct, consensus_rating: row.consensus_rating, dividend_yield_pct: row.dividend_yield_pct, estimates: [] },
      falsification: { status: row.falsification_status || 'INTACT', triggered_count: row.falsification_triggers || 0, line_summary: '상세 JSON 수집 대기 중', conditions: [] },
      narrative: { engine: 'summary', verdict_summary: `${sym} 요약 데이터`, bull_case: [], bear_case: [] },
      financials: { annual: [], quarterly: [] }, ir_filings: [], insiders: { summary_90d: {}, transactions: [] }, superinvestors: [], band_recap: [],
    };
    STATE.detailCache[sym] = synth;
    return synth;
  }

  function populateSelectors() {
    const tickers = STATE.snapshot.tickers || [];
    const sectors = ['ALL', ...Array.from(new Set(tickers.map((t) => t.sector))).sort()];
    $('sectorFilter').innerHTML = sectors.map((s) => `<option value="${esc(s)}">${s === 'ALL' ? '섹터: 전체' : esc(s)}</option>`).join('');

    const sortedAll = [...tickers].sort((a, b) => a.ticker.localeCompare(b.ticker));
    $('quoteTickerSelect').innerHTML = sortedAll.map((t) => `<option value="${esc(t.ticker)}">${esc(t.ticker)} — ${esc(t.name)}</option>`).join('');
    $('quoteTickerSelect').value = STATE.activeQuoteTicker;

    // Portfolio Tools selectors are populated dynamically when Tools subtab renders

    const gurus = (STATE.superinvestors && STATE.superinvestors.gurus) || [];
    $('guruSelect').innerHTML = `<option value="ALL">전체 거장 (${gurus.length}개 펀드)</option>` +
      gurus.map((g, idx) => `<option value="${idx}">${esc(g.name)} (${esc(g.manager)})</option>`).join('');
  }

  // =========================================================================
  // 0. KINETIC ANIMATED HOME HERO ENGINE (60fps Reactive Canvas + Marquee)
  // =========================================================================
  let HERO_RAF = null;
  let HERO_FRAME_COUNT = 0;
  let HERO_DRAW_FN = null;
  let HERO_RESIZE_FN = null;
  const HERO_MOUSE = { x: 0.5, y: 0.5, active: false };

  function syncHeroAnimation() {
    const shouldRun = STATE.activeTab === 'market' && !STATE.heroCollapsed && !document.hidden;
    if (shouldRun) {
      if (HERO_RESIZE_FN) HERO_RESIZE_FN();
      if (HERO_RAF === null && HERO_DRAW_FN) {
        HERO_RAF = requestAnimationFrame(HERO_DRAW_FN);
      }
    } else if (HERO_RAF !== null) {
      cancelAnimationFrame(HERO_RAF);
      HERO_RAF = null;
    }
  }

  function initHeroCanvas() {
    const canvas = $('tlHeroCanvas');
    const stage = $('tlHeroStage');
    if (!canvas || !stage) return;

    if (HERO_RAF !== null) {
      cancelAnimationFrame(HERO_RAF);
      HERO_RAF = null;
    }

    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    const particles = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00055,
      vy: (Math.random() - 0.5) * 0.00045,
      r: 1.2 + Math.random() * 1.8,
      crimson: Math.random() < 0.22,
    }));

    function resize() {
      const rect = stage.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(300, rect.width);
      H = Math.max(160, rect.height);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    HERO_RESIZE_FN = resize;
    resize();
    if (!stage.dataset.heroListenersBound) {
      stage.dataset.heroListenersBound = '1';
      window.addEventListener('resize', () => { if (HERO_RESIZE_FN) HERO_RESIZE_FN(); });
      document.addEventListener('visibilitychange', syncHeroAnimation);
      stage.addEventListener('mousemove', (e) => {
        const r = stage.getBoundingClientRect();
        HERO_MOUSE.x = (e.clientX - r.left) / Math.max(1, r.width);
        HERO_MOUSE.y = (e.clientY - r.top) / Math.max(1, r.height);
        HERO_MOUSE.active = true;
      });
      stage.addEventListener('mouseleave', () => { HERO_MOUSE.active = false; });
    }

    let t = 0;
    function frame() {
      if (STATE.activeTab !== 'market' || STATE.heroCollapsed || document.hidden) {
        HERO_RAF = null;
        return;
      }
      HERO_RAF = requestAnimationFrame(frame);
      HERO_FRAME_COUNT += 1;
      t += 0.014;
      ctx.clearRect(0, 0, W, H);
      const isPaper = STATE.theme === 'paper';
      const c = themeColors();

      // A) Subtle 3D Perspective Orderblock Grid Floor
      ctx.save();
      ctx.strokeStyle = isPaper ? 'rgba(15, 19, 25, 0.08)' : 'rgba(142, 157, 179, 0.09)';
      ctx.lineWidth = 1;
      const horizonY = H * 0.56;
      for (let i = 0; i <= 6; i++) {
        const p = Math.pow(i / 6, 1.75);
        const y = horizonY + p * (H - horizonY);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      const cols = 14;
      const driftX = (t * 14) % (W / cols);
      for (let i = -2; i <= cols + 2; i++) {
        const bx = (i * (W / cols)) + driftX;
        const tx = W * 0.5 + (bx - W * 0.5) * 0.36;
        ctx.beginPath(); ctx.moveTo(tx, horizonY); ctx.lineTo(bx, H); ctx.stroke();
      }
      // Subtle S/R horizontal zone bands
      ctx.fillStyle = hexToRgba(c.up, isPaper ? 0.045 : 0.055);
      ctx.fillRect(0, H * 0.72, W, H * 0.14);
      ctx.fillStyle = hexToRgba(c.down, isPaper ? 0.04 : 0.05);
      ctx.fillRect(0, H * 0.14, W, H * 0.12);
      ctx.restore();

      // B) 4 Layered Harmonic Signal Waves (Blue, Violet, Up-Signal, Surgical Crimson Laser)
      const waves = [
        { amp: 22, freq: 0.0042, speed: 1.1, yBase: 0.62, col: hexToRgba(c.blue, isPaper ? 0.28 : 0.32), lw: 1.4 },
        { amp: 16, freq: 0.0058, speed: -0.85, yBase: 0.52, col: hexToRgba(c.violet, isPaper ? 0.22 : 0.24), lw: 1.2 },
        { amp: 18, freq: 0.0036, speed: 0.7, yBase: 0.72, col: hexToRgba(c.up, isPaper ? 0.22 : 0.28), lw: 1.3 },
        { amp: 13, freq: 0.0048, speed: 1.45, yBase: 0.44, col: hexToRgba(c.crimsonBright, isPaper ? 0.65 : 0.80), lw: 2.0 },
      ];
      const mxShift = (HERO_MOUSE.x - 0.5) * 26;
      const myShift = (HERO_MOUSE.y - 0.5) * 14;

      waves.forEach((wv) => {
        ctx.save();
        ctx.beginPath();
        for (let x = 0; x <= W; x += 10) {
          const y = H * wv.yBase + myShift * 0.4
            + Math.sin(x * wv.freq + t * wv.speed + mxShift * 0.02) * wv.amp
            + Math.cos(x * wv.freq * 1.9 - t * wv.speed * 0.6) * (wv.amp * 0.35);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = wv.col;
        ctx.lineWidth = wv.lw;
        ctx.stroke();
        ctx.restore();
      });

      // C) Crisp Square Crimson Signal Node Traveling Along Truthline Laser
      const travelX = ((t * 72) % (W + 120)) - 60;
      const travelY = H * 0.44 + myShift * 0.4
        + Math.sin(travelX * 0.0048 + t * 1.45 + mxShift * 0.02) * 13
        + Math.cos(travelX * 0.0048 * 1.9 - t * 1.45 * 0.6) * 4.55;
      ctx.save();
      ctx.fillStyle = c.crimsonBright;
      ctx.fillRect(travelX - 3.5, travelY - 3.5, 7, 7);
      ctx.restore();

      // D) Floating Constellation Nodes & Hairline Connections
      particles.forEach((p) => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > 1) p.vx *= -1;
        if (p.y < 0 || p.y > 1) p.vy *= -1;
      });
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i], ax = a.x * W, ay = a.y * H;
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j], bx = b.x * W, by = b.y * H;
          const dist = Math.hypot(ax - bx, ay - by);
          if (dist < 115) {
            const alpha = (1 - dist / 115) * (isPaper ? 0.14 : 0.22);
            ctx.strokeStyle = (a.crimson || b.crimson)
              ? hexToRgba(c.crimsonBright, alpha.toFixed(3))
              : hexToRgba(isPaper ? c.text : c.blue, alpha.toFixed(3));
            ctx.lineWidth = 0.8;
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          }
        }
        ctx.fillStyle = a.crimson
          ? hexToRgba(c.crimsonBright, 0.82)
          : hexToRgba(isPaper ? c.text : c.textSub, isPaper ? 0.28 : 0.45);
        ctx.fillRect(ax - a.r * 0.6, ay - a.r * 0.6, a.r * 1.2, a.r * 1.2);
      }
    }
    HERO_DRAW_FN = frame;
    syncHeroAnimation();
  }

  function renderHomeHero() {
    const stage = $('tlHeroStage');
    const colBtn = $('heroCollapseBtn');
    if (stage) stage.classList.toggle('collapsed', STATE.heroCollapsed);
    if (colBtn) colBtn.textContent = STATE.heroCollapsed ? '▼ 히어로 펼치기' : '▲ 히어로 접기';

    const tickers = STATE.snapshot.tickers || [];
    const inds = getCuratedIndicators();
    const bms = STATE.snapshot.benchmarks || [];
    const vixInd = inds.find((x) => x.id === 'vix_buy_sell') || inds[0] || {};
    const reg = (STATE.macro && STATE.macro.regime) || {};
    const regLbl = (reg.playbook && reg.playbook.label_ko) || reg.current_regime || 'GOLDILOCKS';

    // Live Pulse Pill
    const pill = $('heroLivePill');
    if (pill) {
      const sigCol = vixInd.signal === 'BUY' ? 'var(--ob-up)' : (vixInd.signal === 'SELL' ? 'var(--ob-down)' : 'var(--ob-amber)');
      pill.innerHTML = `<span class="hero-live-dot"></span><span>${esc(regLbl)} · ${esc(vixInd.metric_text || 'VIX')} · <strong style="color:${sigCol};">${esc(vixInd.signal || 'BUY')} ${vixInd.score ?? 50}/100</strong></span>`;
    }

    // Right 4-Box Switcher (Mode A: 4 Main Benchmarks ↔ Mode B: 4 Curated Indicators)
    const lblEl = $('hero4BoxLabel');
    const sgEl = $('heroStatGrid');
    if (lblEl) {
      lblEl.textContent = STATE.heroMode === 'benchmarks'
        ? '4대 핵심 벤치마크 · SPY · QQQ · SOXX · BTC-USD'
        : '4대 정예 시장 인디케이터 요약 (클릭 시 음영 차트 모달)';
    }

    if (sgEl) {
      if (STATE.heroMode === 'benchmarks') {
        sgEl.innerHTML = bms.map((b) => {
          const z = Number(b.z_score || 0);
          const isUp = Number(b.change_pct || 0) >= 0;
          const pctPos = Math.max(2, Math.min(98, ((z + 2) / 4) * 100));
          const dotColor = z >= 1.5 ? 'var(--ob-down)' : (z <= -1.0 ? 'var(--ob-up)' : 'var(--ob-text)');
          const proxyTag = b.option_source && b.option_source.startsWith('PROXY:') ? `<span class="badge cyan">${esc(b.option_source)}</span>` : '';
          return `
            <div class="hero-bm-cell" onclick="window.TL.openQuote('${esc(b.ticker)}', 'options')">
              <div class="fv-bm-top">
                <div style="display:flex; align-items:center; gap:5px;">
                  <strong class="mono" style="font-size:14.5px;">${esc(b.ticker)}</strong>
                  ${proxyTag}
                </div>
                <div style="text-align:right;">
                  <strong class="mono" style="font-size:14.5px;">${fmtPx(b.price)}</strong>
                  <span class="mono ${isUp ? 'pos' : 'neg'}" style="font-size:11.5px; margin-left:5px; font-weight:700;">${fmtPct(b.change_pct)}</span>
                </div>
              </div>
              ${benchmarkAreaSvg(b.sparkline, isUp)}
              <div class="sigma-ruler" style="margin:3px 0 6px;"><div class="sigma-ruler-zone"></div><div class="sigma-ruler-dot" style="left:${pctPos}%; background:${dotColor};"></div></div>
              <div class="mono" style="display:flex; justify-content:space-between; align-items:center; gap:4px; font-size:10.5px;">
                <span class="badge ${b.gamma_regime === 'LONG_GAMMA' ? 'pos' : 'neg'}">${b.gamma_regime === 'LONG_GAMMA' ? 'LONG GAMMA' : 'SHORT GAMMA'}</span>
                <span class="muted">S1 ${fmtPx(b.gex_s1)}</span>
                <strong style="color:var(--ob-text);">${fmtZ(z)}</strong>
              </div>
            </div>
          `;
        }).join('');
      } else {
        sgEl.innerHTML = inds.map((ind) => {
          const score = Math.max(0, Math.min(100, Number(ind.score || 50)));
          const sigCol = ind.signal === 'BUY' ? 'var(--ob-up)' : (ind.signal === 'SELL' ? 'var(--ob-down)' : 'var(--ob-amber)');
          const badgeCls = ind.signal === 'BUY' ? 'pos' : (ind.signal === 'SELL' ? 'neg' : 'amber');
          return `
            <div class="hero-ind-cell" onclick="window.TL.openIndicatorModal('${esc(ind.id)}')">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px;">
                <strong style="font-family:var(--tl-font-display); font-size:12.5px; line-height:1.25;">${esc(ind.title)}</strong>
                <span class="badge ${badgeCls}">${esc(ind.signal)}</span>
              </div>
              <div class="hero-ind-score" style="color:${sigCol};">${score}<span class="muted" style="font-size:12px; font-weight:500;">/100</span></div>
              <div class="hero-ind-track"><div class="hero-ind-fill" style="width:${score}%; background:${sigCol};"></div></div>
              <div class="mono muted" style="display:flex; justify-content:space-between; font-size:10.5px; gap:6px;">
                <span>${esc(ind.metric_text || '')}</span>
                <span>${esc(ind.confirm_text || '')}</span>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Seamless Infinite Ticker Marquee (duplicate list 2x for continuous loop)
    const tapeTickers = [
      ...bms,
      ...tickers.filter((t) => !['SPY', 'QQQ', 'SOXX', 'BTC-USD'].includes(t.ticker)).slice(0, 14),
    ];
    const mkTapeItem = (t) => `
      <span class="marquee-item" onclick="window.TL.openQuote('${esc(t.ticker)}','summary')">
        <strong>${esc(t.ticker)}</strong>
        <span>${fmtPx(t.price)}</span>
        <span class="${t.change_pct >= 0 ? 'pos' : 'neg'}">${fmtPct(t.change_pct)}</span>
        <span class="muted">${fmtZ(t.z_score)}</span>
      </span>
    `;
    const tapeHtml = tapeTickers.map(mkTapeItem).join('');
    const track = $('heroMarqueeTrack');
    if (track) track.innerHTML = tapeHtml + tapeHtml;
  }

  // =========================================================================
  // 1. CURATED 4 SEMI-CIRCULAR MARKET INDICATORS (Dynamic --ob-* Tokens)
  // =========================================================================
  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = (angleDeg * Math.PI) / 180.0;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }
  function describeArc(cx, cy, r, startDeg, endDeg) {
    const s = polarToCartesian(cx, cy, r, startDeg);
    const e = polarToCartesian(cx, cy, r, endDeg);
    const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
  }

  function renderMarketIndicators() {
    const list = getCuratedIndicators();
    const grid = $('indicatorsGrid');
    if (!grid) return;
    if (!list.length) {
      grid.innerHTML = '<div class="card muted" style="grid-column:1/-1;">시장 인디케이터 데이터를 불러오는 중입니다.</div>';
      return;
    }
    const c = themeColors();
    grid.innerHTML = list.map((ind) => {
      const score = Math.max(0, Math.min(100, Number(ind.score || 50)));
      const cx = 120, cy = 104, r = 70;
      const needleDeg = 170 + (score / 100) * 200;
      const needlePt = polarToCartesian(cx, cy, r, needleDeg);
      const scoreColor = ind.signal === 'BUY' ? c.up : (ind.signal === 'SELL' ? c.down : c.amber);
      const zones = ind.zones || { low_mark: 'LOW', high_mark: 'HIGH' };
      const deltaHtml = ind.metric_delta_pct != null
        ? `<span class="${ind.metric_delta_pct >= 0 ? 'pos' : 'neg'}" style="margin-left:5px;">${fmtPct(ind.metric_delta_pct)}</span>`
        : '';

      return `
        <div class="ind-card">
          <div>
            <div class="ind-head">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--ob-accent-blue)" stroke-width="2" stroke-linecap="square"><path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>
              <span>${esc(ind.title)}</span>
            </div>
            <div class="ind-sub">${esc(ind.subtitle || '')}</div>

            <div class="ind-gauge-wrap">
              <svg viewBox="0 0 240 138" style="width:100%; height:auto; display:block;">
                <path d="${describeArc(cx, cy, r, 170, 232)}" fill="none" stroke="${hexToRgba(c.down, 0.72)}" stroke-width="11" stroke-linecap="butt" />
                <path d="${describeArc(cx, cy, r, 236, 304)}" fill="none" stroke="${c.borderStrong}" stroke-width="11" stroke-linecap="butt" />
                <path d="${describeArc(cx, cy, r, 308, 370)}" fill="none" stroke="${c.up}" stroke-width="11" stroke-linecap="butt" />
                <text x="52" y="16" fill="${c.muted}" font-size="9" font-family="JetBrains Mono" text-anchor="middle">${esc(zones.low_mark)}</text>
                <text x="188" y="16" fill="${c.muted}" font-size="9" font-family="JetBrains Mono" text-anchor="middle">${esc(zones.high_mark)}</text>
                <text x="48" y="133" fill="${c.muted}" font-size="8.8" font-family="JetBrains Mono" text-anchor="middle">${esc(ind.left_label || 'SELL')}</text>
                <text x="192" y="133" fill="${c.muted}" font-size="8.8" font-family="JetBrains Mono" text-anchor="middle">${esc(ind.right_label || 'BUY')}</text>
                <circle cx="${needlePt.x.toFixed(1)}" cy="${needlePt.y.toFixed(1)}" r="8" fill="${c.bg}" stroke="${scoreColor}" stroke-width="3.5" />
                <circle cx="${needlePt.x.toFixed(1)}" cy="${needlePt.y.toFixed(1)}" r="2.6" fill="${c.text}" />
              </svg>
              <div class="ind-score-row">
                <span class="ind-score-num" style="color:${scoreColor};">${score}</span>
                <span class="ind-score-den">/100</span>
              </div>
              <div class="ind-metric-line">${esc(ind.metric_text || '')}${deltaHtml}</div>
            </div>

            <div class="ind-pill-row">
              <span class="ind-signal-pill ${esc(ind.signal)}">${esc(ind.signal)}</span>
              <span class="mono muted" style="font-size:11px;">${esc(ind.confirm_text || '')}</span>
            </div>

            <div class="ind-rows">
              ${(ind.rows || []).map((r) => `
                <div class="ind-row">
                  <span class="muted">${esc(r.label)}</span>
                  <span class="ind-row-val">${esc(r.value)}</span>
                  <span class="ind-row-st ${esc(r.status)}">${esc(r.status)}</span>
                </div>
              `).join('')}
            </div>

            <div class="ind-stat">${esc(ind.stat_note || '')}</div>
          </div>
          <button class="ind-link" type="button" onclick="window.TL.openIndicatorModal('${esc(ind.id)}')">근거 · 1년 음영 차트 보기 &gt;</button>
        </div>
      `;
    }).join('');
  }

  function openIndicatorModal(idOrIdx) {
    const all = getCuratedIndicators();
    const normId = idOrIdx === 'fear_greed_composite' ? 'fear_greed' : idOrIdx;
    const ind = typeof normId === 'number' ? all[normId] : all.find((x) => x.id === normId);
    if (!ind) return;
    const c = themeColors();
    $('indModalTitle').textContent = `${ind.title} — ${ind.score}/100 (${ind.signal})`;
    $('indModalSub').textContent = ind.subtitle || '';
    let regimeChartHtml = '';
    const cs = ind.chart_series || [];
    if (cs.length >= 6) {
      const CW = 700, CH = 204, pL = 48, pR = 12, pT = 16, pB = 22;
      const cw = CW - pL - pR, ch = CH - pT - pB;
      const pxs = cs.map((pt) => pt.px);
      const minP = Math.min(...pxs) * 0.985, maxP = Math.max(...pxs) * 1.015;
      const xOf = (i) => pL + (i / Math.max(1, cs.length - 1)) * cw;
      const yOf = (p) => pT + ch - ((p - minP) / (maxP - minP || 1)) * ch;
      const bandW = cw / Math.max(1, cs.length - 1);
      const bands = cs.map((pt, i) => {
        if (pt.zone === 'NEUTRAL') return '';
        const col = pt.zone === 'BUY' ? hexToRgba(c.up, 0.22) : hexToRgba(c.down, 0.22);
        return `<rect x="${(xOf(i) - bandW * 0.5).toFixed(1)}" y="${pT}" width="${(bandW + 0.8).toFixed(1)}" height="${ch}" fill="${col}" />`;
      }).join('');
      const linePts = cs.map((pt, i) => `${xOf(i).toFixed(1)},${yOf(pt.px).toFixed(1)}`).join(' ');
      const titleLbl = ind.id === 'soxx_us10y'
        ? 'SOXX 주가 + 20D 상관 레짐 음영 (상승색: 동행 / 하락색: 금리압박)'
        : 'SPY 주가 + VIX BUY(≥20) / SELL(≤15) 구간 음영';
      regimeChartHtml = `
        <div class="card-sm" style="margin-bottom:14px;">
          <div class="section-kicker" style="margin-bottom:8px;">${esc(titleLbl)}</div>
          <svg viewBox="0 0 ${CW} ${CH}" style="width:100%; height:auto; background:${c.bg}; border:1px solid ${c.border}; display:block;">
            ${bands}
            ${[0, 0.5, 1].map((f) => { const v = maxP - (maxP - minP) * f, y = yOf(v); return `<line x1="${pL}" y1="${y}" x2="${CW - pR}" y2="${y}" stroke="${c.border}" stroke-width="0.7"/><text x="${pL - 6}" y="${y + 3}" text-anchor="end" fill="${c.muted}" font-size="9.5" font-family="JetBrains Mono">${fmtPx(v)}</text>`; }).join('')}
            <polyline fill="none" stroke="${c.text}" stroke-width="1.8" points="${linePts}" />
            <text x="${pL}" y="${CH - 5}" fill="${c.muted}" font-size="9.5" font-family="JetBrains Mono">${esc(cs[0].d)}</text>
            <text x="${CW - pR}" y="${CH - 5}" text-anchor="end" fill="${c.muted}" font-size="9.5" font-family="JetBrains Mono">${esc(cs[cs.length - 1].d)}</text>
          </svg>
        </div>
      `;
    }
    $('indModalBody').innerHTML = `
      ${regimeChartHtml}
      <div class="card-sm" style="margin-bottom:14px;">
        <div class="section-kicker" style="margin-bottom:8px;">CONFIRMATION BREAKDOWN (${esc(ind.confirm_text)})</div>
        ${(ind.rows || []).map((r) => `
          <div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--ob-border); font-size:13px;">
            <span>${esc(r.label)}</span>
            <span class="mono"><strong>${esc(r.value)}</strong> <span class="badge ${r.status === 'BUY' ? 'pos' : (r.status === 'SELL' ? 'neg' : 'amber')}" style="margin-left:6px;">${esc(r.status)}</span></span>
          </div>
        `).join('')}
      </div>
      <div class="falsification-box">
        <div class="falsification-kicker"><span>QUANTITATIVE RATIONALE · 산출 근거</span><span>TRUTHLINE</span></div>
        <ul style="margin:10px 0 0; padding-left:18px; font-size:13px; line-height:1.65; display:flex; flex-direction:column; gap:6px;">
          ${(ind.rationale || []).map((t) => `<li>${esc(t)}</li>`).join('')}
        </ul>
        <div class="mono muted" style="font-size:11.5px; margin-top:10px; padding-top:8px; border-top:1px solid var(--ob-border);">${esc(ind.stat_note || '')}</div>
      </div>
    `;
    $('indicatorModal').classList.add('open');
  }

  // =========================================================================
  // 2. TAB 01: MARKET MONITOR (Squarified Map, Briefing, Calendar, Screener)
  // =========================================================================
  function renderMarketTab() {
    renderHomeHero();
    renderMarketIndicators();
    renderMarketTreemap();
    renderBriefingAndSignals();
    renderCalendar();
    renderGroupChips();
    renderScreener();
  }

  function benchmarkAreaSvg(arr, isUp) {
    if (!arr || arr.length < 2) return '';
    const c = themeColors();
    const W = 240, H = 48, pad = 2;
    const min = Math.min(...arr), max = Math.max(...arr), span = max - min || 1;
    const pts = arr.map((v, i) => {
      const x = pad + (i / (arr.length - 1)) * (W - pad * 2);
      const y = H - pad - ((v - min) / span) * (H - pad * 2 - 3);
      return [x, y];
    });
    const linePts = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const areaPts = `${linePts} ${(W - pad).toFixed(1)},${H} ${pad},${H}`;
    const strokeCol = isUp ? c.up : c.down;
    const fillCol = hexToRgba(strokeCol, STATE.theme === 'paper' ? 0.16 : 0.24);
    const baseY = pts[0][1].toFixed(1);
    return `
      <svg viewBox="0 0 ${W} ${H}" class="fv-bm-chart" preserveAspectRatio="none">
        <line x1="0" y1="${baseY}" x2="${W}" y2="${baseY}" stroke="${c.border}" stroke-width="0.9" stroke-dasharray="3,3" />
        <polygon points="${areaPts}" fill="${fillCol}" />
        <polyline fill="none" stroke="${strokeCol}" stroke-width="1.8" points="${linePts}" />
      </svg>
    `;
  }

  // Authentic Bruls, Huizing, van Wijk (2000) Squarified Treemap Algorithm (Pixel-Exact)
  function squarifyLayout(items, x, y, w, h) {
    const out = [];
    if (!items.length || w <= 0 || h <= 0) return out;
    const totalWeight = items.reduce((s, it) => s + Math.max(0.0001, it._weight), 0) || 1;
    const totalArea = w * h;
    const scaled = items
      .map((it) => ({ ...it, _area: (Math.max(0.0001, it._weight) / totalWeight) * totalArea }))
      .sort((a, b) => b._area - a._area);

    const worstRatio = (row, sideLen) => {
      if (!row.length || sideLen <= 0) return Infinity;
      let sum = 0, maxA = 0, minA = Infinity;
      for (let i = 0; i < row.length; i++) {
        const a = row[i]._area;
        sum += a;
        if (a > maxA) maxA = a;
        if (a < minA) minA = a;
      }
      if (minA <= 0 || sum <= 0) return Infinity;
      const s2 = sideLen * sideLen;
      const sum2 = sum * sum;
      return Math.max((s2 * maxA) / sum2, sum2 / (s2 * minA));
    };

    let rx = x, ry = y, rw = w, rh = h;
    let idx = 0;
    while (idx < scaled.length && rw > 0.5 && rh > 0.5) {
      const horizStrip = rw < rh; // Lay row across shorter side
      const side = horizStrip ? rw : rh;
      const row = [scaled[idx++]];
      let best = worstRatio(row, side);
      while (idx < scaled.length) {
        row.push(scaled[idx]);
        const nxt = worstRatio(row, side);
        if (nxt <= best) {
          best = nxt;
          idx++;
        } else {
          row.pop();
          break;
        }
      }
      const rowArea = row.reduce((s, it) => s + it._area, 0);
      if (horizStrip) {
        const stripH = Math.min(rh, rowArea / Math.max(0.001, rw));
        let cx = rx;
        row.forEach((it, j) => {
          const tw = j === row.length - 1 ? Math.max(0, rx + rw - cx) : (it._area / Math.max(0.001, stripH));
          out.push({ ...it, x: cx, y: ry, w: tw, h: stripH });
          cx += tw;
        });
        ry += stripH;
        rh = Math.max(0, rh - stripH);
      } else {
        const stripW = Math.min(rw, rowArea / Math.max(0.001, rh));
        let cy = ry;
        row.forEach((it, j) => {
          const th = j === row.length - 1 ? Math.max(0, ry + rh - cy) : (it._area / Math.max(0.001, stripW));
          out.push({ ...it, x: rx, y: cy, w: stripW, h: th });
          cy += th;
        });
        rx += stripW;
        rw = Math.max(0, rw - stripW);
      }
    }
    return out;
  }

  // Vivid High-Saturation Heatmap Color Scale (US: Deep Emerald / Deep Red | KR: Deep Red / Cobalt Blue)
  function treemapColor(val, mode) {
    const neutral = STATE.theme === 'paper' ? '#475569' : '#26303D';
    if (val == null || isNaN(val)) return neutral;
    const v = Number(val);
    const isKr = STATE.market === 'kr';
    const upScale = isKr ? ['#7D1A1D', '#A61D22', '#CF2329'] : ['#0E5A38', '#0B7A4B', '#059E5E'];
    const dnScale = isKr ? ['#12417A', '#1356A8', '#166CD6'] : ['#7D1A1D', '#A61D22', '#CF2329'];

    if (mode === 'zscore') {
      if (v >= 1.5) return dnScale[2];
      if (v >= 0.8) return dnScale[1];
      if (v <= -1.5) return upScale[2];
      if (v <= -0.8) return upScale[1];
      return neutral;
    }
    if (mode === 'mos') {
      if (v >= 25) return upScale[2];
      if (v >= 10) return upScale[1];
      if (v <= -20) return dnScale[2];
      if (v <= -10) return dnScale[1];
      return neutral;
    }
    // 1-Day Change: ±0.3% / ±1.2% / ±2.8% (up) & ±2.5% (down)
    if (v >= 2.8) return upScale[2];
    if (v >= 1.2) return upScale[1];
    if (v >= 0.3) return upScale[0];
    if (v <= -2.5) return dnScale[2];
    if (v <= -1.2) return dnScale[1];
    if (v <= -0.3) return dnScale[0];
    return neutral;
  }

  const HM_TILE_DATA = {};
  function showHmTooltip(sym, ev) {
    const tip = $('hmTooltip');
    const t = HM_TILE_DATA[sym];
    if (!tip || !t) return;
    tip.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin-bottom:4px;">
        <strong class="mono" style="font-size:13px;">${esc(t.ticker)}</strong>
        <span class="mono ${t.change_pct >= 0 ? 'pos' : 'neg'}" style="font-weight:700;">${fmtPct(t.change_pct)}</span>
      </div>
      <div class="muted" style="font-size:11px; margin-bottom:6px;">${esc(t.name)} · ${esc(t.sector)}</div>
      <div class="mono" style="display:grid; grid-template-columns:1fr 1fr; gap:4px 10px; font-size:11px; border-top:1px solid var(--ob-border); padding-top:6px;">
        <span>현재가 <strong>${fmtPx(t.price)}</strong></span>
        <span>시총 <strong>${t.market_cap_m ? fmtM(t.market_cap_m) : '—'}</strong></span>
        <span>Z-Score <strong>${fmtZ(t.z_score)}</strong></span>
        <span>안전마진 <strong>${t.margin_of_safety_pct != null ? fmtPct(t.margin_of_safety_pct) : '—'}</strong></span>
      </div>
    `;
    tip.classList.add('open');
    moveHmTooltip(ev);
  }
  function moveHmTooltip(ev) {
    const tip = $('hmTooltip');
    if (!tip || !tip.classList.contains('open')) return;
    const pad = 14;
    const tw = tip.offsetWidth || 230;
    const th = tip.offsetHeight || 100;
    const lx = (ev.clientX + pad + tw > window.innerWidth) ? Math.max(8, ev.clientX - tw - pad) : (ev.clientX + pad);
    const ly = (ev.clientY + pad + th > window.innerHeight) ? Math.max(8, ev.clientY - th - pad) : (ev.clientY + pad);
    tip.style.left = `${lx}px`;
    tip.style.top = `${ly}px`;
  }
  function hideHmTooltip() {
    const tip = $('hmTooltip');
    if (tip) tip.classList.remove('open');
  }

  function renderMarketTreemap() {
    const container = $('marketTreemap');
    if (!container) return;
    hideHmTooltip();
    const all = STATE.snapshot.tickers || [];
    let rows = all.filter((t) => t.type === 'Equity');
    if (STATE.tmUni === 'NDX') {
      const ndxOnly = rows.filter((t) => t.index_group === 'NASDAQ100');
      if (ndxOnly.length >= 6) rows = ndxOnly;
    }

    const uniN = $('tmUniNdx'), uniA = $('tmUniAll'), szM = $('tmSizeMcap'), szE = $('tmSizeEq');
    if (uniN) uniN.classList.toggle('active', STATE.tmUni === 'NDX');
    if (uniA) uniA.classList.toggle('active', STATE.tmUni === 'ALL');
    if (szM) szM.classList.toggle('active', STATE.tmSize === 'mcap');
    if (szE) szE.classList.toggle('active', STATE.tmSize === 'equal');

    const bySec = {};
    rows.forEach((r) => {
      HM_TILE_DATA[r.ticker] = r;
      const w = STATE.tmSize === 'equal' ? 1 : Math.max(15, Number(r.market_cap_m || 45000));
      bySec[r.sector] = bySec[r.sector] || [];
      bySec[r.sector].push({ ...r, _weight: w });
    });

    if (STATE.tmZoomSector && !bySec[STATE.tmZoomSector]) {
      STATE.tmZoomSector = null;
    }
    const resetBtn = $('hmZoomResetBtn');
    if (resetBtn) resetBtn.style.display = STATE.tmZoomSector ? 'inline-block' : 'none';

    const secEntries = STATE.tmZoomSector
      ? [[STATE.tmZoomSector, bySec[STATE.tmZoomSector]]]
      : Object.entries(bySec);

    const secItems = secEntries.map(([sec, list]) => {
      list.sort((a, b) => b._weight - a._weight);
      return { sector: sec, list, _weight: list.reduce((s, x) => s + x._weight, 0) };
    }).sort((a, b) => b._weight - a._weight);

    const stageW = Math.max(300, container.clientWidth || container.getBoundingClientRect().width || 1100);
    const stageH = Math.max(320, container.clientHeight || container.getBoundingClientRect().height || 500);
    const secRects = squarifyLayout(secItems, 0, 0, stageW, stageH);
    const mode = STATE.tmColor;

    container.innerHTML = secRects.map((sr) => {
      const innerH = Math.max(1, sr.h - 20);
      const innerW = Math.max(1, sr.w);
      const innerRects = squarifyLayout(sr.list, 0, 0, innerW, innerH);
      const zoomHint = STATE.tmZoomSector ? '클릭: 전체 복귀' : '클릭: 100% 줌인';
      return `
        <div class="hm-sector" style="left:${sr.x.toFixed(1)}px; top:${sr.y.toFixed(1)}px; width:${sr.w.toFixed(1)}px; height:${sr.h.toFixed(1)}px;">
          <div class="hm-sector-head" data-sector="${esc(sr.sector)}" title="${esc(sr.sector)} (${sr.list.length}종목) — ${zoomHint}" onclick="window.TL.zoomSector(this.dataset.sector)">
            <span style="overflow:hidden; text-overflow:ellipsis;">${esc(sr.sector)} (${sr.list.length})</span>
            ${sr.w >= 135 ? `<span style="font-size:9px; opacity:0.8;">${STATE.tmZoomSector ? '← ALL' : 'ZOOM +'}</span>` : ''}
          </div>
          <div class="hm-sector-body">
            ${innerRects.map((t) => {
              const rawVal = mode === 'zscore' ? t.z_score : (mode === 'mos' ? t.margin_of_safety_pct : t.change_pct);
              const valStr = mode === 'zscore' ? fmtZ(rawVal) : (rawVal != null ? fmtPct(rawVal) : '—');
              const bg = treemapColor(rawVal, mode);
              const pxW = t.w, pxH = t.h;
              let labelHtml = '';
              if (pxW >= 64 && pxH >= 44) {
                const symFs = Math.max(10.5, Math.min(18, Math.floor(Math.min(pxW / 4.8, pxH / 2.6))));
                const valFs = Math.max(9.5, Math.min(13, symFs - 2.5));
                labelHtml = `<div class="hm-sym" style="font-size:${symFs}px;">${esc(t.ticker)}</div><div class="hm-val" style="font-size:${valFs}px;">${esc(valStr)}</div>`;
              } else if (pxW >= 38 && pxH >= 22) {
                labelHtml = `<div class="hm-sym" style="font-size:10px;">${esc(t.ticker)}</div>`;
              }
              return `
                <div class="hm-tile"
                     data-ticker="${esc(t.ticker)}"
                     style="left:${t.x.toFixed(1)}px; top:${t.y.toFixed(1)}px; width:${pxW.toFixed(1)}px; height:${pxH.toFixed(1)}px; background:${bg};"
                     onmouseenter="window.TL.showHmTip('${esc(t.ticker)}', event)"
                     onmousemove="window.TL.moveHmTip(event)"
                     onmouseleave="window.TL.hideHmTip()"
                     onclick="window.TL.openQuote('${esc(t.ticker)}','summary')">
                  ${labelHtml}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    const shownCount = secItems.reduce((s, x) => s + x.list.length, 0);
    const metaEl = $('tmMetaLabel');
    if (metaEl) {
      const scopeLbl = STATE.tmZoomSector ? `ZOOM: ${STATE.tmZoomSector}` : (STATE.tmUni === 'NDX' ? 'NASDAQ-100' : 'ALL EQUITIES');
      metaEl.textContent = `${scopeLbl} (${shownCount}종목) · Bruls Squarified · 크기: ${STATE.tmSize === 'mcap' ? '시가총액 비례' : '균등 분할'} · 마켓: ${STATE.market.toUpperCase()}`;
    }

    const legEl = $('tmLegendBar');
    if (legEl) {
      const neutral = STATE.theme === 'paper' ? '#475569' : '#26303D';
      const isKr = STATE.market === 'kr';
      const upS = isKr ? ['#7D1A1D', '#A61D22', '#CF2329'] : ['#0E5A38', '#0B7A4B', '#059E5E'];
      const dnS = isKr ? ['#12417A', '#1356A8', '#166CD6'] : ['#7D1A1D', '#A61D22', '#CF2329'];
      const cells = mode === 'zscore'
        ? [['-2σ 과매도', upS[2]], ['-1σ', upS[1]], ['0σ', neutral], ['+1σ', dnS[1]], ['+2σ 과열', dnS[2]]]
        : (mode === 'mos'
          ? [['-20% 고평가', dnS[2]], ['-10%', dnS[1]], ['적정', neutral], ['+10%', upS[1]], ['+25% 저평가', upS[2]]]
          : [['-2.5%-', dnS[2]], ['-1.2%', dnS[1]], ['-0.3%', dnS[0]], ['0%', neutral], ['+0.3%', upS[0]], ['+1.2%', upS[1]], ['+2.8%+', upS[2]]]);
      legEl.innerHTML = cells.map(([lbl, col]) => `<span class="tm-legend-cell" style="background:${col};">${lbl}</span>`).join('');
    }
  }

  function renderBriefingAndSignals() {
    const br = (STATE.briefing && STATE.briefing.briefing) || {};
    $('briefingEngineBadge').textContent = (br.engine || 'RULE ENGINE').toUpperCase();
    $('briefingCard').innerHTML = `
      <div class="mono muted" style="font-size:10.5px; letter-spacing:0.12em;">INDEPENDENT QUANT SUMMARY · by JM</div>
      <h2 style="margin:8px 0 12px; font-size:16px; font-weight:500; line-height:1.45;">${esc(br.headline || 'Set the Line.')}</h2>
      <ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:7px; font-size:12.5px;">
        ${(br.summary_bullets || []).map((b) => `<li>${esc(b)}</li>`).join('')}
      </ul>
      <div class="falsification-box" style="margin-top:14px;">
        <div class="falsification-kicker"><span>FALSIFICATION · 기준선 원칙</span><span>SET THE LINE.</span></div>
        <div class="muted" style="font-size:12px; margin-top:6px;">${esc(br.risk_note || '매수 논리보다 이 가설이 틀릴 조건을 먼저 점검합니다. 숫자가 바뀌면 기준선도 바꿉니다.')}</div>
      </div>
    `;

    const cards = STATE.snapshot.todays_cards || {};
    const mkPills = (list, fmtFn, cls, tab) => (list && list.length)
      ? list.slice(0, 6).map((x) => `<button class="badge ${cls}" style="cursor:pointer;" onclick="window.TL.openQuote('${esc(x.ticker)}','${tab}')">${fmtFn(x)}</button>`).join(' ')
      : '<span class="muted" style="font-size:11.5px;">금일 해당 종목 없음</span>';

    $('signalsBoard').innerHTML = `
      <div class="mono muted" style="font-size:10.5px; letter-spacing:0.12em; margin-bottom:12px;">TODAY'S CONFLUENCE &amp; FALSIFICATION BOARD</div>
      <div style="display:flex; flex-direction:column; gap:12px;">
        <div>
          <div style="font-size:12px; font-weight:500; margin-bottom:6px; display:flex; align-items:center; gap:6px;"><span class="dot violet"></span>1σ 하단 + GEX 주요 지지 중첩</div>
          <div class="chip-row">${mkPills(cards.sigma_gex_confluence, (x) => `${x.ticker} · S1 ${fmtPx(x.gex_s1)} (${fmtZ(x.z_score)})`, 'violet', 'options')}</div>
        </div>
        <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
          <div style="font-size:12px; font-weight:500; margin-bottom:6px; display:flex; align-items:center; gap:6px;"><span class="dot pos"></span>다모다란 저평가(≥+15%) + 옵션 과매도(≤-1σ)</div>
          <div class="chip-row">${mkPills(cards.value_oversold, (x) => `${x.ticker} · 안전마진 +${x.mos_pct}% (${fmtZ(x.z_score)})`, 'pos', 'valuation')}</div>
        </div>
        <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
          <div style="font-size:12px; font-weight:500; margin-bottom:6px; display:flex; align-items:center; gap:6px;"><span class="dot crimson"></span>FALSIFICATION · 가설 기각 경보 발동</div>
          <div class="chip-row">${mkPills(cards.falsification_alerts, (x) => `${x.ticker} · 기각 ${x.triggered_count}건`, 'crimson', 'narrative')}</div>
        </div>
        <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
          <div style="font-size:12px; font-weight:500; margin-bottom:6px; display:flex; align-items:center; gap:6px;"><span class="dot amber"></span>90일 내부자 클러스터 매수 (Form 4)</div>
          <div class="chip-row">${mkPills(cards.insider_cluster_buys, (x) => `${x.ticker} · ${fmtMoneyCompact(x.net_90d_usd)}`, 'amber', 'insiders')}</div>
        </div>
      </div>
    `;
  }

  function formatEventTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const tz = STATE.tz === 'KST' ? 'Asia/Seoul' : 'America/New_York';
    return d.toLocaleString('ko-KR', { timeZone: tz, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function renderCalendar() {
    const cal = STATE.calendar || { macro_events: [], earnings_events: [] };
    const macroRows = (cal.macro_events || []).slice(0, 7).map((e) => `
      <tr>
        <td class="mono muted">${esc(formatEventTime(e.date_iso))}</td>
        <td><span class="badge ${e.impact === 'HIGH' ? 'crimson' : 'amber'}" style="margin-right:6px;">${esc(e.impact)}</span>${esc(e.title)}</td>
        <td class="num mono">${e.actual ? `<strong>${esc(e.actual)}</strong>` : '<span class="muted">대기</span>'}</td>
        <td class="num mono muted">${esc(e.forecast || '—')} / ${esc(e.previous || '—')}</td>
      </tr>
    `).join('');
    const earnRows = (cal.earnings_events || []).slice(0, 7).map((e) => `
      <tr class="clickable" onclick="window.TL.openQuote('${esc(e.ticker)}','ir')">
        <td class="mono muted">${esc(e.date)}</td>
        <td><strong class="mono">${esc(e.ticker)}</strong> <span class="muted">${esc(e.name)}</span></td>
        <td class="num mono">${e.eps_estimate != null ? '$' + Number(e.eps_estimate).toFixed(2) : '—'}</td>
        <td class="num mono muted">${e.rev_estimate_m != null ? fmtM(e.rev_estimate_m) : '—'}</td>
      </tr>
    `).join('');
    $('calendarGrid').innerHTML = `
      <div class="table-wrap"><table class="tl-table"><thead><tr><th>일시 (${STATE.tz})</th><th>미국 주요 거시지표</th><th class="num">실제치</th><th class="num">예상 / 이전</th></tr></thead><tbody>${macroRows || '<tr><td colspan="4" class="muted">예정 없음</td></tr>'}</tbody></table></div>
      <div class="table-wrap"><table class="tl-table"><thead><tr><th>발표일</th><th>커버리지 실적 발표</th><th class="num">EPS 예상</th><th class="num">매출 예상</th></tr></thead><tbody>${earnRows || '<tr><td colspan="4" class="muted">예정 없음</td></tr>'}</tbody></table></div>
    `;
  }

  function renderGroupChips() {
    const tickers = STATE.snapshot.tickers || [];
    const groups = [
      { id: 'ALL', label: `전체 (${tickers.length})` },
      { id: 'WATCHLIST', label: `★ 관심종목 (${STATE.watchlist.length})` },
      { id: 'ETF', label: `ETF · 크립토 (${tickers.filter((t) => t.type !== 'Equity').length})` },
      { id: 'NASDAQ100', label: `나스닥 100 (${tickers.filter((t) => t.index_group === 'NASDAQ100').length})` },
      { id: 'NON_NDX_HIGHVOL', label: `비나스닥100 고거래량 (${tickers.filter((t) => t.index_group === 'NON_NDX_HIGHVOL').length})` },
      { id: 'CONFLUENCE', label: `1σ+GEX 중첩 (${tickers.filter((t) => t.sigma_gex_confluence).length})` },
      { id: 'VAL_OVERSOLD', label: `저평가+과매도 (${tickers.filter((t) => t.value_oversold_confluence).length})` },
      { id: 'FALSIF', label: `기각 경보 (${tickers.filter((t) => t.falsification_status === 'TRIGGERED').length})` },
    ];
    $('groupFilterRow').innerHTML = groups.map((g) => `<button class="chip ${STATE.groupFilter === g.id ? 'active' : ''}" type="button" onclick="window.TL.setGroup('${g.id}')">${esc(g.label)}</button>`).join('');
  }

  function getFilteredTickers() {
    let rows = (STATE.snapshot.tickers || []).map((r) => {
      const ov = STATE.valOverrides[r.ticker];
      return ov ? { ...r, intrinsic_value: ov.intrinsic_value, margin_of_safety_pct: ov.margin_of_safety_pct } : r;
    });
    if (STATE.groupFilter === 'WATCHLIST') rows = rows.filter((r) => STATE.watchlist.includes(r.ticker));
    else if (STATE.groupFilter === 'ETF') rows = rows.filter((r) => r.type !== 'Equity');
    else if (STATE.groupFilter === 'NASDAQ100') rows = rows.filter((r) => r.index_group === 'NASDAQ100');
    else if (STATE.groupFilter === 'NON_NDX_HIGHVOL') rows = rows.filter((r) => r.index_group === 'NON_NDX_HIGHVOL');
    else if (STATE.groupFilter === 'CONFLUENCE') rows = rows.filter((r) => r.sigma_gex_confluence);
    else if (STATE.groupFilter === 'VAL_OVERSOLD') rows = rows.filter((r) => r.value_oversold_confluence);
    else if (STATE.groupFilter === 'FALSIF') rows = rows.filter((r) => r.falsification_status === 'TRIGGERED');
    if (STATE.sectorFilter !== 'ALL') rows = rows.filter((r) => r.sector === STATE.sectorFilter);

    const sorters = {
      abs_z: (a, b) => Math.abs(b.z_score || 0) - Math.abs(a.z_score || 0),
      mos: (a, b) => (b.margin_of_safety_pct ?? -999) - (a.margin_of_safety_pct ?? -999),
      upside: (a, b) => (b.analyst_upside_pct ?? -999) - (a.analyst_upside_pct ?? -999),
      roic: (a, b) => (b.roic_pct ?? -999) - (a.roic_pct ?? -999),
      chart: (a, b) => (b.chart_score ?? -1) - (a.chart_score ?? -1),
      change: (a, b) => (b.change_pct ?? -999) - (a.change_pct ?? -999),
    };
    rows.sort(sorters[STATE.sortBy] || sorters.abs_z);
    return rows;
  }

  function renderScreener() {
    const rows = getFilteredTickers();
    const el = $('screenerContainer');
    if (!rows.length) { el.innerHTML = '<div class="card muted">조건에 맞는 종목이 없습니다.</div>'; return; }

    if (STATE.viewMode === 'card') {
      el.innerHTML = `<div class="grid-3">${rows.map((r) => `
        <div class="card-sm card-clickable" onclick="window.TL.openQuote('${esc(r.ticker)}','summary')">
          <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div>
              <strong class="mono" style="font-size:14.5px;">${STATE.watchlist.includes(r.ticker) ? '★ ' : ''}${esc(r.ticker)}</strong>
              <span class="muted" style="font-size:11px; margin-left:6px;">${esc(r.sector)}</span>
              <div class="muted" style="font-size:11px;">${esc(r.name)}</div>
            </div>
            <div style="text-align:right;">
              <div class="mono" style="font-weight:600;">${fmtPx(r.price)}</div>
              <div class="mono ${r.change_pct >= 0 ? 'pos' : 'neg'}" style="font-size:11px;">${fmtPct(r.change_pct)}</div>
            </div>
          </div>
          <div class="chip-row" style="margin-top:10px;">
            <span class="badge ${Math.abs(r.z_score) >= 1.5 ? 'neg' : (r.z_score <= -1 ? 'pos' : '')}">${fmtZ(r.z_score)}</span>
            <span class="badge ${r.gamma_regime === 'LONG_GAMMA' ? 'pos' : 'neg'}">${r.gamma_regime === 'LONG_GAMMA' ? 'LONG GAMMA' : 'SHORT GAMMA'}</span>
            ${r.sigma_gex_confluence ? '<span class="badge violet">1σ+GEX</span>' : ''}
            ${falsifBadgeHtml(r.falsification_status, r.falsification_triggers)}
          </div>
          <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11px; margin-top:10px; padding-top:8px; border-top:1px solid var(--tl-border);">
            <span>DCF: ${r.margin_of_safety_pct != null ? fmtPct(r.margin_of_safety_pct) : '—'}</span>
            <span>목표가: ${r.analyst_upside_pct != null ? fmtPct(r.analyst_upside_pct) : '—'}</span>
            <span>S1: ${fmtPx(r.gex_s1)}</span>
          </div>
        </div>
      `).join('')}</div>`;
      return;
    }

    el.innerHTML = `
      <div class="table-wrap">
        <table class="tl-table">
          <thead>
            <tr>
              <th>티커 / 종목명</th><th class="num">현재가</th><th class="num">등락</th><th class="num">Z-Score</th>
              <th>감마 · 시그널</th><th class="num">GEX S1 / R1</th><th class="num">DCF 안전마진</th>
              <th class="num">컨센서스 여력</th><th class="num">ROIC</th><th>가설 기각</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr class="clickable" onclick="window.TL.openQuote('${esc(r.ticker)}','summary')">
                <td><strong class="mono">${STATE.watchlist.includes(r.ticker) ? '★ ' : ''}${esc(r.ticker)}</strong> <span class="muted" style="margin-left:6px; font-size:11.5px;">${esc(r.name)}</span></td>
                <td class="num mono">${fmtPx(r.price)}</td>
                <td class="num mono ${r.change_pct >= 0 ? 'pos' : 'neg'}">${fmtPct(r.change_pct)}</td>
                <td class="num mono" style="font-weight:600; color:${r.z_score >= 1.5 ? 'var(--tl-neg)' : (r.z_score <= -1.0 ? 'var(--tl-pos)' : 'var(--tl-text)')};">${fmtZ(r.z_score)}</td>
                <td>
                  <span class="badge ${r.gamma_regime === 'LONG_GAMMA' ? 'pos' : 'neg'}">${r.gamma_regime === 'LONG_GAMMA' ? 'LONG GAMMA' : 'SHORT GAMMA'}</span>
                  ${r.sigma_gex_confluence ? '<span class="badge violet">1σ+GEX</span>' : ''}
                  ${r.value_oversold_confluence ? '<span class="badge cyan">저평가×과매도</span>' : ''}
                </td>
                <td class="num mono muted">${fmtPx(r.gex_s1)} / ${fmtPx(r.gex_r1)}</td>
                <td class="num mono ${r.margin_of_safety_pct >= 15 ? 'pos' : (r.margin_of_safety_pct <= -15 ? 'neg' : '')}">${r.margin_of_safety_pct != null ? fmtPct(r.margin_of_safety_pct) : '—'}</td>
                <td class="num mono ${r.analyst_upside_pct >= 10 ? 'pos' : (r.analyst_upside_pct < 0 ? 'neg' : 'muted')}">${r.analyst_upside_pct != null ? fmtPct(r.analyst_upside_pct) : '—'}</td>
                <td class="num mono muted">${r.roic_pct != null ? r.roic_pct.toFixed(1) + '%' : '—'}</td>
                <td>${falsifBadgeHtml(r.falsification_status, r.falsification_triggers)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // =========================================================================
  // 3. TAB 02: AI RESEARCH FULL-PAGE STOCK WORKSPACE (7 TABS)
  // =========================================================================
  const VALID_QUOTE_SUBTABS = ['summary', 'narrative', 'valuation', 'financials', 'ir', 'insiders', 'options'];
  function normalizeQuoteSubtab(subtab) {
    const s = String(subtab || 'summary').toLowerCase();
    if (s === 'overview') return 'summary';
    return VALID_QUOTE_SUBTABS.includes(s) ? s : 'summary';
  }

  async function openQuote(sym, subtab = 'summary', pushHash = true) {
    STATE.activeQuoteTicker = sym;
    STATE.activeQuoteSubtab = normalizeQuoteSubtab(subtab);
    switchTab('quote', false);
    $('quoteTickerSelect').value = sym;
    if (pushHash) {
      history.replaceState(null, '', `#quote/${encodeURIComponent(sym)}/${STATE.activeQuoteSubtab}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await renderQuoteWorkspace();
  }

  async function renderQuoteWorkspace() {
    const sym = STATE.activeQuoteTicker;
    const d = await getTickerDetail(sym);
    if (!d) return;

    // Update Watchlist button
    const isWatched = STATE.watchlist.includes(sym);
    $('quoteWatchBtn').textContent = isWatched ? '★ 관심종목 등록됨' : '☆ 관심종목 추가';
    $('quoteWatchBtn').classList.toggle('active', isWatched);

    // Sync 7-tab active state
    document.querySelectorAll('#quoteTabBar .quote-side-item').forEach((b) => {
      b.classList.toggle('active', b.dataset.qtab === STATE.activeQuoteSubtab);
    });

    const sg = d.sigma_gex || {};
    const val = d.valuation || {};
    const an = d.analyst || {};
    const f = d.falsification || { status: 'INTACT', triggered_count: 0 };
    const ov = STATE.valOverrides[sym];
    const mos = ov ? ov.margin_of_safety_pct : val.margin_of_safety_pct;
    const iv = ov ? ov.intrinsic_value : val.intrinsic_value;
    const mcap = val.market_cap_m ? fmtM(val.market_cap_m) : fmtMoneyCompact(d.fast_info && d.fast_info.market_cap);

    // Sticky Left Sidebar (Curved Snowflake + Meta)
    const sfObj = d.snowflake || { value: 3, future: 3, past: 3, health: 4, dividend: 1, total: 14 };
    const sideTop = $('quoteSidebarTop');
    if (sideTop) {
      sideTop.innerHTML = `
        <div style="text-align:center; margin-bottom:10px;">${buildSnowflakeSvg(sfObj, 178, true)}</div>
        <div style="font-size:15.5px; font-weight:600; line-height:1.3;">${esc(d.name)}</div>
        <div class="mono muted" style="font-size:11px; margin-top:3px;">US:${esc(d.ticker)} Stock Report</div>
        <div class="mono muted" style="font-size:11.5px; margin-top:6px;">Market Cap: <strong style="color:var(--tl-text);">${mcap}</strong></div>
        <div class="chip-row" style="margin-top:8px;">
          <span class="badge pos">Snowflake ${sfObj.total}/30</span>
          ${falsifBadgeHtml(f.status, f.triggered_count)}
        </div>
      `;
    }

    // Persistent AI Stock Masthead
    $('quoteMasthead').innerHTML = `
      <div class="quote-masthead-top">
        <div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span style="font-size:22px; font-weight:600;">${esc(d.name)}</span>
            <span class="mono muted" style="font-size:15px;">${esc(d.ticker)}:US</span>
            <span class="badge">${esc(d.sector)}</span>
            <span class="badge">${esc(d.theme)}</span>
            ${sg.sigma_gex_confluence ? '<span class="badge violet">1σ+GEX 지지 중첩</span>' : ''}
            ${falsifBadgeHtml(f.status, f.triggered_count)}
          </div>
          <div class="mono muted" style="font-size:11.5px; margin-top:6px;">
            EOD 종가 기준 · 옵션 소스 ${esc(sg.option_source || d.ticker)} · 앵커 ${fmtPx(sg.anchor_price)} · 주간 ±1σ [${fmtPx(sg.lower_1s)} – ${fmtPx(sg.upper_1s)}]
          </div>
        </div>
        <div style="text-align:right;">
          <div class="mono" style="font-size:28px; font-weight:700; line-height:1.1;">${fmtPx(d.price)}</div>
          <div class="mono ${d.change_pct >= 0 ? 'pos' : 'neg'}" style="font-size:13.5px; margin-top:4px;">
            ${fmtPct(d.change_pct)} <span class="muted" style="font-size:11.5px;">(전일 ${fmtPx(d.prev_close)})</span>
          </div>
        </div>
      </div>

      <div class="quote-kpi-strip">
        <div class="quote-kpi-item"><div class="k">시가총액</div><div class="v">${mcap}</div></div>
        <div class="quote-kpi-item"><div class="k">다모다란 내재가치</div><div class="v ${mos >= 15 ? 'pos' : (mos <= -15 ? 'neg' : '')}">${iv ? fmtPx(iv) : '—'} <span style="font-size:11px;">(${mos != null ? fmtPct(mos) : '—'})</span></div></div>
        <div class="quote-kpi-item"><div class="k">월가 평균 목표가</div><div class="v cyan">${an.target_mean ? fmtPx(an.target_mean) : '—'} <span style="font-size:11px;">(${an.analyst_upside_pct != null ? fmtPct(an.analyst_upside_pct) : '—'})</span></div></div>
        <div class="quote-kpi-item"><div class="k">주간 옵션 Z-Score</div><div class="v">${fmtZ(sg.z_score)} <span class="muted" style="font-size:11px;">(${sg.gamma_regime === 'LONG_GAMMA' ? 'LONG GAMMA' : 'SHORT GAMMA'})</span></div></div>
        <div class="quote-kpi-item"><div class="k">GEX S1 / R1</div><div class="v">${fmtPx(sg.gex_s1)} <span class="muted">/</span> ${fmtPx(sg.gex_r1)}</div></div>
        <div class="quote-kpi-item"><div class="k">FALSIFICATION 판정</div><div class="v">${falsifBadgeHtml(f.status, f.triggered_count)}</div></div>
      </div>
    `;

    // Render active subtab
    const sub = STATE.activeQuoteSubtab;
    if (sub === 'summary') renderQuoteSummary(d);
    else if (sub === 'narrative') renderQuoteNarrative(d);
    else if (sub === 'valuation') renderQuoteValuation(d);
    else if (sub === 'financials') renderQuoteFinancials(d);
    else if (sub === 'ir') renderQuoteIR(d);
    else if (sub === 'insiders') renderQuoteInsiders(d);
    else renderQuoteOptions(d);
  }

  function buildFairValueHistogramCard(d) {
    const val = d.valuation || {};
    const an = d.analyst || {};
    const iv = val.intrinsic_value;
    if (!iv && !an.target_mean) return '';
    const base = iv || an.target_mean || d.price;
    const buckets = [
      { label: 'Bear DCF',   px: base * 0.78, w: 34, col: 'var(--ob-crimson)' },
      { label: 'Wall St Low',px: an.target_low || base * 0.85, w: 46, col: 'var(--ob-violet)' },
      { label: 'Base DCF',   px: base, w: 94, col: 'var(--ob-blue)' },
      { label: 'Wall St Mean', px: an.target_mean || base * 1.06, w: 88, col: 'var(--ob-blue)' },
      { label: 'Bull DCF',   px: base * 1.24, w: 58, col: 'var(--ob-violet)' },
      { label: 'Wall St High', px: an.target_high || base * 1.35, w: 32, col: 'var(--ob-up)' },
    ].sort((a, b) => a.px - b.px);
    const lo = Math.min(...buckets.map((b) => b.px)), hi = Math.max(...buckets.map((b) => b.px));
    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; flex-wrap:wrap; gap:8px;">
          <div>
            <strong style="font-size:15.5px;">${esc(d.ticker)} Fair Value Distribution</strong>
            <div class="muted" style="font-size:12px;">다모다란 2단계 DCF 시나리오 및 월가 목표가 분포 vs 현재가 (${fmtPx(d.price)})</div>
          </div>
          <button class="tl-btn" type="button" onclick="window.TL.openQuote('${esc(d.ticker)}','valuation')">+ DCF 가정 직접 수정</button>
        </div>
        <div class="fv-hist-wrap">
          ${buckets.map((b) => {
            const isNear = Math.abs(b.px - d.price) / d.price < 0.08;
            return `
              <div class="fv-hist-col" title="${esc(b.label)}: ${fmtPx(b.px)}">
                <div class="mono muted" style="font-size:10px; margin-bottom:4px;">${esc(b.label)}</div>
                <div class="fv-hist-bar" style="height:${b.w}%; background:${isNear ? 'var(--ob-amber)' : b.col};"></div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="mono" style="display:flex; justify-content:space-between; font-size:11px; padding-top:6px;">
          ${buckets.map((b) => `<span style="flex:1; text-align:center;">${fmtPx(b.px)}</span>`).join('')}
        </div>
        <div class="mono muted" style="font-size:11px; margin-top:8px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <span><strong style="color:var(--ob-amber);">┃ Last Share Price: ${fmtPx(d.price)}</strong></span>
          <span>Valuation Range: <strong style="color:var(--tl-text);">${fmtPx(lo)} – ${fmtPx(hi)}</strong></span>
        </div>
      </div>
    `;
  }

  // --- Research Tab 1: 종목개요 (Summary) ---
  function renderQuoteSummary(d) {
    const prof = d.company_profile || {};
    const val = d.valuation || {};
    const mult = val.multiples || {};
    const ann = (d.financials && d.financials.annual) || [];
    const latestFin = ann[ann.length - 1] || {};
    const an = d.analyst || {};
    const rec = an.recommendations || {};
    const yLo = prof.year_low || (d.fast_info && d.fast_info.year_low) || d.price * 0.75;
    const yHi = prof.year_high || (d.fast_info && d.fast_info.year_high) || d.price * 1.15;
    const yPct = Math.max(2, Math.min(98, ((d.price - yLo) / Math.max(0.01, yHi - yLo)) * 100));

    // Consensus target & rating block
    let consensusHtml = '<div class="muted" style="font-size:12px;">애널리스트 컨센서스 없음 (ETF/크립토)</div>';
    if (an.target_mean && an.target_low && an.target_high) {
      const span = Math.max(1, an.target_high - an.target_low);
      const cPos = Math.max(0, Math.min(100, ((d.price - an.target_low) / span) * 100));
      const mPos = Math.max(0, Math.min(100, ((an.target_mean - an.target_low) / span) * 100));
      const totR = Math.max(1, rec.total || 1);
      const buyW = (((rec.strong_buy || 0) + (rec.buy || 0)) / totR) * 100;
      const holdW = ((rec.hold || 0) / totR) * 100;
      const sellW = (((rec.sell || 0) + (rec.strong_sell || 0)) / totR) * 100;
      consensusHtml = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span class="badge cyan">${esc(an.consensus_rating || 'CONSENSUS')} (${rec.total || 0}명)</span>
          <span class="mono" style="font-size:12.5px;">평균 <strong>${fmtPx(an.target_mean)}</strong> <span class="${an.analyst_upside_pct >= 0 ? 'pos' : 'neg'}">(${fmtPct(an.analyst_upside_pct)})</span></span>
        </div>
        <div class="sigma-ruler" style="height:8px;">
          <div class="sigma-ruler-dot" style="left:${mPos}%; background:var(--tl-cyan);"></div>
          <div class="sigma-ruler-dot" style="left:${cPos}%; background:var(--tl-crimson);"></div>
        </div>
        <div class="mono muted" style="display:flex; justify-content:space-between; font-size:10.5px; margin-bottom:12px;">
          <span>최저 ${fmtPx(an.target_low)}</span><span>현재 ${fmtPx(d.price)}</span><span>최고 ${fmtPx(an.target_high)}</span>
        </div>
        <div class="ratio-bar-track">
          <div style="width:${buyW}%; background:var(--tl-pos);"></div>
          <div style="width:${holdW}%; background:var(--tl-amber);"></div>
          <div style="width:${sellW}%; background:var(--tl-neg);"></div>
        </div>
        <div class="mono muted" style="display:flex; justify-content:space-between; font-size:10.5px;">
          <span class="pos">매수 ${buyW.toFixed(0)}%</span><span>중립 ${holdW.toFixed(0)}%</span><span class="neg">매도 ${sellW.toFixed(0)}%</span>
        </div>
      `;
    }

    // 5Y Financial Snapshot Bars
    const fin5 = ann.slice(-5);
    const maxRev = Math.max(...fin5.map((x) => x.revenue_m || 0), 1);
    const finChartHtml = fin5.length ? `
      <div style="display:flex; align-items:flex-end; justify-content:space-around; height:150px; padding-top:12px; border-bottom:1px solid var(--tl-border);">
        ${fin5.map((a) => `
          <div style="text-align:center; width:18%;">
            <div style="display:flex; align-items:flex-end; justify-content:center; gap:3px; height:120px;">
              <div style="width:14px; height:${Math.max(6, (a.revenue_m / maxRev) * 115)}px; background:var(--tl-border); border-radius:2px 2px 0 0;" title="매출 ${fmtM(a.revenue_m)}"></div>
              <div style="width:14px; height:${Math.max(4, (Math.max(0, a.net_income_m || 0) / maxRev) * 115)}px; background:var(--tl-pos); border-radius:2px 2px 0 0;" title="순이익 ${fmtM(a.net_income_m)}"></div>
              <div style="width:14px; height:${Math.max(4, (Math.max(0, a.fcf_m || 0) / maxRev) * 115)}px; background:var(--tl-cyan); border-radius:2px 2px 0 0;" title="FCF ${fmtM(a.fcf_m)}"></div>
            </div>
            <div class="mono muted" style="font-size:10.5px; margin-top:5px;">${esc(a.year)}</div>
          </div>
        `).join('')}
      </div>
      <div class="mono muted" style="font-size:10.5px; margin-top:8px;">■ 매출 (회색) · ■ 순이익 (에메랄드) · ■ FCF (시안)</div>
    ` : '<div class="muted" style="font-size:12px;">재무 시계열 없음 (ETF/크립토)</div>';

    $('quoteWorkspaceBody').innerHTML = `
      <!-- Price Chart Card -->
      <div class="card" style="margin-bottom:16px;">
        <div class="chip-row" style="justify-content:space-between; margin-bottom:10px;">
          <div class="chip-row">
            ${['5D', '1M', '3M', '6M', '1Y'].map((r) => `<button class="chip ${STATE.summaryRange === r ? 'active' : ''}" type="button" onclick="window.TL.setSummaryRange('${r}')">${r === '5D' ? '5D (30분봉)' : r}</button>`).join('')}
          </div>
          <div class="chip-row">
            <button class="tl-btn ${STATE.summaryShowMa ? 'active' : ''}" type="button" onclick="window.TL.toggleSummaryOpt('ma')">MA 20/50</button>
            <button class="tl-btn ${STATE.summaryShowBands ? 'active' : ''}" type="button" onclick="window.TL.toggleSummaryOpt('bands')">±1σ · GEX S1/R1</button>
          </div>
        </div>
        <div class="chart-canvas-wrap" style="height:310px;"><canvas id="summaryPriceCanvas" class="tl-canvas"></canvas></div>
        <div style="margin-top:12px; padding-top:10px; border-top:1px solid var(--tl-border);">
          <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11px; margin-bottom:4px;">
            <span>52주 최저 ${fmtPx(yLo)}</span>
            <span>52주 가격 위치 (${yPct.toFixed(0)}%)</span>
            <span>52주 최고 ${fmtPx(yHi)}</span>
          </div>
          <div class="sigma-ruler" style="margin:4px 0;"><div class="sigma-ruler-dot" style="left:${yPct}%; background:var(--tl-crimson);"></div></div>
        </div>
      </div>

      <!-- 12 Key Investment Metrics -->
      <div class="metric-grid-6" style="margin-bottom:16px;">
        <div class="card-sm"><div class="section-kicker">PER / Fwd PER</div><div class="mono" style="font-size:15px; font-weight:600; margin-top:4px;">${fmtNum(mult.pe, 1)}x <span class="muted">/ ${fmtNum(prof.forward_pe, 1)}x</span></div></div>
        <div class="card-sm"><div class="section-kicker">EV / EBITDA</div><div class="mono" style="font-size:15px; font-weight:600; margin-top:4px;">${fmtNum(mult.ev_ebitda, 1)}x</div></div>
        <div class="card-sm"><div class="section-kicker">P/FCF · 수익률</div><div class="mono" style="font-size:15px; font-weight:600; margin-top:4px;">${fmtNum(mult.p_fcf, 1)}x <span class="muted">(${mult.fcf_yield_pct != null ? mult.fcf_yield_pct.toFixed(1) + '%' : '—'})</span></div></div>
        <div class="card-sm"><div class="section-kicker">ROIC / ROE</div><div class="mono pos" style="font-size:15px; font-weight:600; margin-top:4px;">${latestFin.roic_pct != null ? latestFin.roic_pct.toFixed(1) + '%' : '—'} <span class="muted">/ ${latestFin.roe_pct != null ? latestFin.roe_pct.toFixed(1) + '%' : '—'}</span></div></div>
        <div class="card-sm"><div class="section-kicker">영업이익률 · YoY</div><div class="mono" style="font-size:15px; font-weight:600; margin-top:4px;">${latestFin.op_margin_pct != null ? latestFin.op_margin_pct.toFixed(1) + '%' : '—'} <span class="muted">/ ${latestFin.revenue_yoy_pct != null ? fmtPct(latestFin.revenue_yoy_pct) : '—'}</span></div></div>
        <div class="card-sm"><div class="section-kicker">배당률 · 베타</div><div class="mono" style="font-size:15px; font-weight:600; margin-top:4px;">${(an.dividend_yield_pct || 0).toFixed(2)}% <span class="muted">/ β ${fmtNum(prof.beta, 2)}</span></div></div>
      </div>

      <!-- Stock Report Blocks: RISK ANALYSIS & REWARDS + LAST EARNINGS CALL + FAIR VALUE DISTRIBUTION -->
      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <span class="section-kicker">RISK ANALYSIS &amp; REWARDS</span>
            <button class="tl-btn" type="button" onclick="window.TL.openQuote('${esc(d.ticker)}','narrative')">See All Risk Checks</button>
          </div>
          <div class="sws-risk-list">
            ${(d.falsification && d.falsification.conditions || []).filter((c) => c.state !== 'PASS').map((c) => `
              <div class="sws-risk-line">
                <span class="sws-dot-badge ${c.state === 'TRIGGERED' ? 'red' : 'amber'}">!</span>
                <div><strong>${esc(c.label)}</strong> <span class="muted">(${esc(c.current)})</span></div>
              </div>
            `).join('') || '<div class="sws-risk-line"><span class="sws-dot-badge green">✓</span><div><strong>주요 정량 리스크 경고 없음</strong> — 모든 FALSIFICATION 기준선 통과</div></div>'}
            ${(d.narrative && d.narrative.bull_case || []).slice(0, 2).map((b) => `
              <div class="sws-risk-line">
                <span class="sws-dot-badge green">★</span>
                <div>${esc(b)}</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <div>
              <strong style="font-size:15px;">Last Earnings Call</strong>
              <span class="mono muted" style="font-size:11px; margin-left:8px;">${esc((d.ir_filings && d.ir_filings[0] && d.ir_filings[0].date) || 'Latest Filing')}</span>
            </div>
            <button class="tl-btn" type="button" onclick="window.TL.openQuote('${esc(d.ticker)}','ir')">Full Transcript</button>
          </div>
          <p style="margin:0 0 12px; font-size:13px; color:var(--tl-text); line-height:1.65;">
            ${esc((localStorage.getItem('tl_transcript_' + d.ticker) || d.transcript_note || (d.narrative && d.narrative.verdict_summary) || '').replace(/[#*]/g, '').slice(0, 220))}...
          </p>
          <div class="chip-row">
            <button class="chip" type="button" onclick="window.TL.openQuote('${esc(d.ticker)}','ir')">어닝콜 요약 편집 ↗</button>
            <button class="chip" type="button" onclick="window.TL.openQuote('${esc(d.ticker)}','financials')">분기 실적 추이 ↗</button>
          </div>
        </div>
      </div>

      ${buildFairValueHistogramCard(d)}

      <!-- Bottom 3 Cards: 5Y Financial Bars + Wall Street Consensus + Company Profile -->
      <div class="grid-3">
        <div class="card"><div class="section-kicker" style="margin-bottom:8px;">5-YEAR FINANCIAL SUMMARY</div>${finChartHtml}</div>
        <div class="card"><div class="section-kicker" style="margin-bottom:10px;">WALL STREET CONSENSUS</div>${consensusHtml}</div>
        <div class="card">
          <div class="section-kicker" style="margin-bottom:8px;">COMPANY PROFILE</div>
          <p style="margin:0 0 10px; font-size:12.5px; color:var(--tl-muted); line-height:1.65;">${esc(prof.summary || d.name)}</p>
          <div class="mono muted" style="font-size:11px; display:flex; flex-direction:column; gap:4px; padding-top:8px; border-top:1px solid var(--tl-border);">
            <span>산업: ${esc(prof.industry || d.theme)}</span>
            <span>국가: ${esc(prof.country || 'United States')}${prof.employees ? ' · 임직원 ' + Number(prof.employees).toLocaleString() + '명' : ''}</span>
          </div>
        </div>
      </div>
    `;
    setTimeout(() => drawSummaryChart(d), 20);
  }

  function drawSummaryChart(d) {
    const canvas = $('summaryPriceCanvas');
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    const pad = { t: 18, r: 78, b: 24, l: 14 };
    const cw = w - pad.l - pad.r, ch = h - pad.t - pad.b;

    const range = STATE.summaryRange;
    let bars = [];
    if (range === '5D') {
      bars = (d.intraday_30m || []).map((b) => ({ d: b.t, o: b.o, h: b.h, l: b.l, c: b.c }));
    } else {
      const full = d.daily_1y || [];
      const sliceMap = { '1M': 22, '3M': 65, '6M': 126, '1Y': 252 };
      bars = full.slice(-(sliceMap[range] || 252));
    }
    ctx.clearRect(0, 0, w, h);
    if (!bars.length) {
      ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '12px JetBrains Mono';
      ctx.fillText('가격 시계열 데이터 없음', 20, 40); return;
    }

    const sg = d.sigma_gex || {};
    const prices = bars.flatMap((b) => [b.h, b.l]);
    if (STATE.summaryShowBands && range === '5D' && sg.upper_1s && sg.lower_1s) prices.push(sg.upper_1s, sg.lower_1s);
    const minP = Math.min(...prices) * 0.992, maxP = Math.max(...prices) * 1.008;
    const yOf = (p) => pad.t + ch - ((p - minP) / (maxP - minP || 1)) * ch;
    const xOf = (i) => pad.l + (i / Math.max(1, bars.length - 1)) * cw;

    // Grid
    ctx.strokeStyle = getCssVar('--tl-border'); ctx.lineWidth = 0.7;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ch / 4) * i;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '10px JetBrains Mono';
      ctx.fillText(fmtPx(maxP - ((maxP - minP) / 4) * i), w - pad.r + 6, y + 3);
    }

    // Optional ±1σ / GEX overlays
    const tc = themeColors();
    if (STATE.summaryShowBands) {
      const drawH = (v, lbl, col) => {
        if (v == null || v < minP || v > maxP) return;
        const y = yOf(v);
        ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
        ctx.fillStyle = col; ctx.font = '10px JetBrains Mono'; ctx.fillText(`${lbl} ${fmtPx(v)}`, pad.l + 4, y - 4);
        ctx.restore();
      };
      drawH(sg.upper_1s, '+1σ', tc.violet);
      drawH(sg.lower_1s, '-1σ', tc.violet);
      drawH(sg.gex_s1, 'GEX S1', tc.up);
      drawH(sg.gex_r1, 'GEX R1', tc.down);
    }

    // Area + Price Line
    const isUp = bars[bars.length - 1].c >= bars[0].c;
    const lineCol = isUp ? tc.up : tc.down;
    ctx.beginPath();
    bars.forEach((b, i) => { const x = xOf(i), y = yOf(b.c); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.strokeStyle = lineCol; ctx.lineWidth = 2; ctx.stroke();

    // Moving Averages (MA20 / MA50)
    if (STATE.summaryShowMa && bars.length >= 20) {
      const drawMa = (period, col) => {
        ctx.beginPath(); let started = false;
        for (let i = period - 1; i < bars.length; i++) {
          let sum = 0; for (let k = i - period + 1; k <= i; k++) sum += bars[k].c;
          const x = xOf(i), y = yOf(sum / period);
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.stroke();
      };
      drawMa(20, tc.blue);
      if (bars.length >= 50) drawMa(50, tc.amber);
    }
  }

  // --- Research Tab 2: 시계열 내러티브 그래프 + 주요 관전 포인트 흐름도 + FALSIFICATION ---
  function renderQuoteNarrative(d) {
    const f = d.falsification || { status: 'INTACT', conditions: [] };
    const nar = d.narrative || {};
    const tn = d.timeline_narrative || { phases: [], series: [], future_scenario: {} };
    const wps = d.watchpoints || [];
    const phases = tn.phases || [];
    const fut = tn.future_scenario || {};
    if (STATE.activeNarrativePhase > phases.length && STATE.activeNarrativePhase !== 'future') {
      STATE.activeNarrativePhase = phases.length || 1;
    }
    const selPhase = STATE.activeNarrativePhase === 'future'
      ? null
      : (phases.find((p) => p.id === STATE.activeNarrativePhase) || phases[phases.length - 1] || null);

    const savedThesis = localStorage.getItem('tl_thesis_' + d.ticker) || f.custom_thesis || '';
    const savedInval = localStorage.getItem('tl_inval_' + d.ticker) || (f.custom_invalidators || []).join('\n');

    let sidePanelHtml = '';
    if (STATE.activeNarrativePhase === 'future') {
      sidePanelHtml = `
        <div>
          <span class="badge cyan">향후 12개월 시나리오 팬</span>
          <h4 style="margin:8px 0 4px; font-size:15px;">${esc(d.ticker)} 미래 시나리오 (컨센서스 · DCF)</h4>
          <div class="mono muted" style="font-size:11px;">현재가 ${fmtPx(d.price)} 기준</div>
        </div>
        <div class="tn-factor-strip">
          <div><div class="muted" style="font-size:10px;">약세 (Bear)</div><div class="mono neg" style="font-weight:700; margin-top:3px;">${fmtPx(fut.bear_target)}</div><div class="mono neg" style="font-size:10px;">${fmtPct(fut.bear_downside_pct)}</div></div>
          <div><div class="muted" style="font-size:10px;">기본 (Base)</div><div class="mono cyan" style="font-weight:700; margin-top:3px;">${fmtPx(fut.base_target)}</div><div class="mono muted" style="font-size:10px;">혼합 적정가</div></div>
          <div><div class="muted" style="font-size:10px;">강세 (Bull)</div><div class="mono pos" style="font-weight:700; margin-top:3px;">${fmtPx(fut.bull_target)}</div><div class="mono pos" style="font-size:10px;">${fmtPct(fut.bull_upside_pct)}</div></div>
        </div>
        <div class="tn-callout">다모다란 2단계 FCFF 내재가치와 월가 목표가 상·하단을 결합한 향후 12개월 분포입니다. 아래 FALSIFICATION 기준선 이탈 시 약세 시나리오 비중을 확대합니다.</div>
        <div class="tn-event-card">
          <div class="section-kicker pos" style="margin-bottom:5px;">BULL CASE</div>
          <ul style="margin:0; padding-left:16px; font-size:12px; line-height:1.55;">${(nar.bull_case || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="tn-event-card">
          <div class="section-kicker crimson" style="margin-bottom:5px;">BEAR CASE</div>
          <ul style="margin:0; padding-left:16px; font-size:12px; line-height:1.55;">${(nar.bear_case || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </div>
      `;
    } else if (selPhase) {
      sidePanelHtml = `
        <div>
          <h4 style="margin:0 0 4px; font-size:15.5px;">${selPhase.id}. ${esc(selPhase.title)}</h4>
          <div class="mono muted" style="font-size:11px;">${esc(selPhase.start_date)} – ${esc(selPhase.end_date)}</div>
        </div>
        <div class="tn-factor-strip">
          <div><div class="muted" style="font-size:10px;">시장 요인 (β)</div><div class="mono ${selPhase.market_factor_pct >= 0 ? 'pos' : 'neg'}" style="font-weight:700; margin-top:3px;">${fmtPct(selPhase.market_factor_pct)}</div></div>
          <div><div class="muted" style="font-size:10px;">시장 외 요인(α)</div><div class="mono ${selPhase.alpha_factor_pct >= 0 ? 'pos' : 'neg'}" style="font-weight:700; margin-top:3px;">${fmtPct(selPhase.alpha_factor_pct)}</div></div>
          <div><div class="muted" style="font-size:10px;">구간 수익률</div><div class="mono ${selPhase.return_pct >= 0 ? 'pos' : 'neg'}" style="font-weight:700; margin-top:3px;">${fmtPct(selPhase.return_pct)}</div></div>
        </div>
        <div class="tn-callout">💡 ${esc(selPhase.insight)}</div>
        <div style="font-size:12.5px; color:var(--tl-muted); line-height:1.6;">${esc(selPhase.summary)}</div>
        <div>
          <div class="mono muted" style="font-size:10.5px; margin-bottom:6px;">관련 이벤트 (${(selPhase.events || []).length}건)</div>
          <div style="display:flex; flex-direction:column; gap:7px;">
            ${(selPhase.events || []).map((ev) => `
              <div class="tn-event-card">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                  <span class="mono muted" style="font-size:10.5px;">${esc(ev.date)} <span class="badge" style="margin-left:4px;">${esc(ev.tag)}</span></span>
                  <span class="mono ${ev.impact_pct >= 0 ? 'pos' : 'neg'}" style="font-weight:600; font-size:11.5px;">${fmtPct(ev.impact_pct)}</span>
                </div>
                <strong style="font-size:12.5px;">${esc(ev.title)}</strong>
                <div class="muted" style="font-size:11.5px; margin-top:3px; line-height:1.45;">${esc(ev.detail)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      sidePanelHtml = `<div class="muted" style="font-size:12.5px;">${esc(nar.verdict_summary || '시계열 내러티브 데이터를 불러오는 중입니다.')}</div>`;
    }

    const svgWrap2 = (str, maxPerLine) => {
      const s = String(str || '').trim();
      if (s.length <= maxPerLine) return [s];
      const target = Math.min(maxPerLine, Math.ceil(s.length / 2) + 2);
      let split = s.lastIndexOf(' · ', target);
      if (split > 4) return [s.slice(0, split).trim(), s.slice(split + 3).trim().slice(0, maxPerLine + 5)];
      split = s.lastIndexOf(' ', target);
      if (split > 4) return [s.slice(0, split).trim(), s.slice(split + 1).trim().slice(0, maxPerLine + 5)];
      return [s.slice(0, maxPerLine), s.slice(maxPerLine, maxPerLine * 2 + 4)];
    };
    const svgMultiline = (lines, x, yStart, dy, fill, size, weight = '600') =>
      `<text x="${x}" y="${lines.length === 1 ? yStart + 7 : yStart}" text-anchor="middle" fill="${fill}" font-size="${size}" font-weight="${weight}">${lines.map((ln, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : dy}">${esc(ln)}</tspan>`).join('')}</text>`;

    const tc = themeColors();
    const watchpointsHtml = wps.map((wp, idx) => {
      const isOpen = STATE.openWatchpointIdx === idx;
      const n0 = wp.nodes[0] || { date: '', label: '' };
      const n1 = wp.nodes[1] || { date: '', label: '' };
      const n2 = wp.nodes[2] || { date: '', label: '' };
      const l0 = svgWrap2(n0.label, 15);
      const l1 = svgWrap2(n1.label, 16);
      const l2 = svgWrap2(n2.label, 18);
      const lBull = svgWrap2(wp.bull_branch.title, 20);
      const lBear = svgWrap2(wp.bear_branch.title, 20);
      return `
        <div class="wp-card">
          <button class="wp-head" type="button" onclick="window.TL.toggleWatchpoint(${idx})">
            <span>${esc(wp.question)}</span>
            <span class="mono muted">${isOpen ? '▲' : '▼'}</span>
          </button>
          ${isOpen ? `
            <div class="wp-body">
              <div class="wp-flow-box">
                <svg viewBox="0 0 960 206" style="width:100%; min-width:720px; height:auto; display:block;">
                  <defs>
                    <marker id="arrG_${idx}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${tc.muted}"/></marker>
                    <marker id="arrB_${idx}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${tc.blue}"/></marker>
                    <marker id="arrPos_${idx}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${tc.up}"/></marker>
                    <marker id="arrNeg_${idx}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${tc.down}"/></marker>
                  </defs>
                  <!-- Node 1 -->
                  <rect x="8" y="58" width="182" height="88" rx="0" fill="${tc.surface}" stroke="${tc.border}" stroke-width="1.2"/>
                  <text x="99" y="82" text-anchor="middle" fill="${tc.muted}" font-size="10.5" font-family="JetBrains Mono">${esc(n0.date)}</text>
                  ${svgMultiline(l0, 99, 104, 16, tc.text, '11.2')}
                  <line x1="190" y1="102" x2="226" y2="102" stroke="${tc.muted}" stroke-width="1.4" marker-end="url(#arrG_${idx})"/>

                  <!-- Node 2 -->
                  <rect x="232" y="58" width="192" height="88" rx="0" fill="${tc.surface}" stroke="${tc.border}" stroke-width="1.2"/>
                  <text x="328" y="82" text-anchor="middle" fill="${tc.muted}" font-size="10.5" font-family="JetBrains Mono">${esc(n1.date)}</text>
                  ${svgMultiline(l1, 328, 104, 16, tc.text, '11.2')}
                  <line x1="424" y1="102" x2="460" y2="102" stroke="${tc.blue}" stroke-width="1.6" marker-end="url(#arrB_${idx})"/>

                  <!-- Node 3 (Active Verification Node) -->
                  <rect x="466" y="54" width="206" height="96" rx="0" fill="${hexToRgba(tc.blue, 0.11)}" stroke="${tc.blue}" stroke-width="1.6"/>
                  <text x="569" y="80" text-anchor="middle" fill="${tc.blue}" font-size="11" font-weight="600" font-family="JetBrains Mono">● ${esc(n2.date)}</text>
                  ${svgMultiline(l2, 569, 104, 16, tc.text, '11.2')}

                  <!-- Branching Dashed Arrows to Bull & Bear -->
                  <path d="M 672 95 C 702 95, 702 52, 728 52" fill="none" stroke="${tc.up}" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#arrPos_${idx})"/>
                  <path d="M 672 109 C 702 109, 702 154, 728 154" fill="none" stroke="${tc.down}" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#arrNeg_${idx})"/>

                  <!-- Bull Scenario Box -->
                  <rect x="734" y="10" width="218" height="84" rx="0" fill="${hexToRgba(tc.up, 0.11)}" stroke="${tc.up}" stroke-width="1.3" stroke-dasharray="4,3"/>
                  <text x="843" y="33" text-anchor="middle" fill="${tc.up}" font-size="10.5" font-weight="700" font-family="JetBrains Mono">${esc(wp.bull_branch.tag)}</text>
                  ${svgMultiline(lBull, 843, 55, 16, tc.text, '10.8', '500')}

                  <!-- Bear Scenario Box -->
                  <rect x="734" y="112" width="218" height="84" rx="0" fill="${hexToRgba(tc.down, 0.11)}" stroke="${tc.down}" stroke-width="1.3" stroke-dasharray="4,3"/>
                  <text x="843" y="135" text-anchor="middle" fill="${tc.down}" font-size="10.5" font-weight="700" font-family="JetBrains Mono">${esc(wp.bear_branch.tag)}</text>
                  ${svgMultiline(lBear, 843, 157, 16, tc.text, '10.8', '500')}
                </svg>
              </div>
              <div class="wp-checklist">
                <div class="mono muted" style="font-size:11px; margin-bottom:2px;">검증 체크리스트</div>
                ${(wp.checklist || []).map((ck) => `<div><span class="pos" style="font-weight:700; margin-right:6px;">✓</span>${esc(ck)}</div>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    $('quoteWorkspaceBody').innerHTML = `
      <!-- 1. Interactive Timeline Narrative Graph -->
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
          <div>
            <strong style="font-size:16px;">시계열 내러티브 (Timeline Narrative)</strong>
            <span class="mono muted" style="font-size:11px; margin-left:8px;">주가(실선) vs 베타(${tn.beta_used || 1.15}) 조정 지수(점선) · 국면별 알파 분해</span>
          </div>
          <span class="badge cyan">AI RESEARCH TIMELINE</span>
        </div>

        <div class="tn-phase-strip">
          ${phases.map((p) => {
            const act = STATE.activeNarrativePhase === p.id;
            const up = p.return_pct >= 0;
            return `
              <button class="tn-phase-card ${act ? 'active' : ''}" type="button" onclick="window.TL.selectNarPhase(${p.id})">
                <span class="tn-phase-num" style="background:${up ? 'var(--ob-up-bg)' : 'var(--ob-down-bg)'}; color:${up ? 'var(--ob-up)' : 'var(--ob-down)'};">${p.id}</span>
                <div class="tn-phase-title">${esc(p.title)}</div>
                <div class="tn-phase-ret ${up ? 'pos' : 'neg'}">${fmtPct(p.return_pct)}</div>
              </button>
            `;
          }).join('')}
          <button class="tn-phase-card ${STATE.activeNarrativePhase === 'future' ? 'active' : ''}" type="button" onclick="window.TL.selectNarPhase('future')">
            <span class="tn-phase-num" style="background:var(--ob-accent-blue-bg); color:var(--ob-accent-blue);">→</span>
            <div class="tn-phase-title">전문가 · DCF 기반<br/>미래 시나리오</div>
            <div class="tn-phase-ret cyan">${fut.bull_upside_pct != null ? fmtPct(fut.bull_upside_pct) : '12M Fan'}</div>
          </button>
        </div>

        <div class="tn-body-grid">
          <div class="chart-canvas-wrap" style="height:360px;"><canvas id="timelineNarrativeCanvas" class="tl-canvas"></canvas></div>
          <div class="tn-side-panel">${sidePanelHtml}</div>
        </div>
      </div>

      <!-- 2. Causal Key Watchpoints Flowchart -->
      <div style="margin-bottom:16px;">
        <div class="section-kicker" style="margin-bottom:8px;">주요 관전 포인트 · 인과 시나리오 트리</div>
        ${watchpointsHtml}
      </div>

      <!-- 3. JM's Signature FALSIFICATION Block -->
      <div class="falsification-box">
        <div class="falsification-kicker">
          <span>FALSIFICATION · 가설 기각 조건 자동 정량 감시 (JM 고유 분석)</span>
          ${falsifBadgeHtml(f.status, f.triggered_count)}
        </div>
        <p style="margin:8px 0 14px; font-size:13.5px;">${esc(f.line_summary || '')}</p>
        <div class="table-wrap" style="margin-bottom:16px;">
          <table class="tl-table">
            <thead><tr><th>기각 점검 항목</th><th>기준선 (Set the Line)</th><th>현재 관측치</th><th>판정</th></tr></thead>
            <tbody>
              ${(f.conditions || []).map((c) => `
                <tr>
                  <td><strong>${esc(c.label)}</strong></td>
                  <td class="mono muted">${esc(c.threshold)}</td>
                  <td class="mono">${esc(c.current)}</td>
                  <td><span class="badge ${c.state === 'TRIGGERED' ? 'crimson' : (c.state === 'WARN' ? 'amber' : 'pos')}">${esc(c.state)}</span></td>
                </tr>
              `).join('') || '<tr><td colspan="4" class="muted">정량 조건 대기 중</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="grid-2">
          <div>
            <div class="muted" style="font-size:11.5px; margin-bottom:5px;">내 핵심 투자 가설 (Thesis — 브라우저 자동 저장)</div>
            <textarea id="qThesisInput" class="tl-input" rows="3" style="width:100%; resize:vertical;">${esc(savedThesis)}</textarea>
          </div>
          <div>
            <div class="muted" style="font-size:11.5px; margin-bottom:5px;">내 가설 기각 조건 (줄바꿈 구분 — 틀릴 조건을 먼저 정의)</div>
            <textarea id="qInvalInput" class="tl-input" rows="3" style="width:100%; resize:vertical;">${esc(savedInval)}</textarea>
          </div>
        </div>
        <div style="margin-top:10px; display:flex; justify-content:flex-end; gap:8px;">
          <button id="qSaveThesisBtn" class="tl-btn crimson-btn" type="button" onclick="window.TL.saveQuoteThesis('${esc(d.ticker)}')">가설 · 기각 조건 저장</button>
        </div>
      </div>
    `;
    setTimeout(() => drawTimelineNarrativeCanvas(d), 20);
  }

  function drawTimelineNarrativeCanvas(d) {
    const canvas = $('timelineNarrativeCanvas');
    if (!canvas) return;
    const tn = d.timeline_narrative || { series: [], phases: [], future_scenario: {} };
    const series = tn.series || [];
    const phases = tn.phases || [];
    const fut = tn.future_scenario || {};
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    ctx.clearRect(0, 0, w, h);
    if (series.length < 4) {
      ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '12px JetBrains Mono';
      ctx.fillText('시계열 내러티브 시세 데이터 대기 중', 20, 40); return;
    }

    const pad = { t: 28, r: 64, b: 28, l: 16 };
    const cw = w - pad.l - pad.r, ch = h - pad.t - pad.b;
    const histW = cw * 0.80;
    const fanStartX = pad.l + histW;
    const fanEndX = pad.l + cw;

    const allP = series.flatMap((s) => [s.c, s.beta_idx]).filter((v) => v != null && !isNaN(v));
    if (fut.bull_target) allP.push(fut.bull_target);
    if (fut.bear_target) allP.push(fut.bear_target);
    const minP = Math.min(...allP) * 0.94, maxP = Math.max(...allP) * 1.06;
    const yOf = (p) => pad.t + ch - ((p - minP) / (maxP - minP || 1)) * ch;
    const xOfIdx = (i) => pad.l + (i / Math.max(1, series.length - 1)) * histW;

    // Grid lines
    ctx.strokeStyle = getCssVar('--tl-border'); ctx.lineWidth = 0.7;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ch / 4) * i;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '10px JetBrains Mono';
      ctx.fillText(fmtPx(maxP - ((maxP - minP) / 4) * i), w - pad.r + 6, y + 3);
    }

    // Highlight selected phase shaded band
    const tc = themeColors();
    const findIdxByDate = (dt) => {
      let best = 0;
      for (let i = 0; i < series.length; i++) { if (series[i].d <= dt) best = i; }
      return best;
    };
    phases.forEach((p) => {
      const i0 = findIdxByDate(p.start_date), i1 = findIdxByDate(p.end_date);
      const x0 = xOfIdx(i0), x1 = xOfIdx(i1);
      if (STATE.activeNarrativePhase === p.id) {
        const up = p.return_pct >= 0;
        ctx.fillStyle = hexToRgba(up ? tc.up : tc.down, 0.14);
        ctx.fillRect(x0, pad.t, Math.max(8, x1 - x0), ch);
        ctx.strokeStyle = up ? tc.up : tc.down;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0, pad.t); ctx.lineTo(x0, pad.t + ch); ctx.moveTo(x1, pad.t); ctx.lineTo(x1, pad.t + ch); ctx.stroke();
      }
      // Numbered Trend Arrow above phase
      const p0y = Math.max(pad.t + 16, yOf(p.start_px) - 24);
      const p1y = Math.max(pad.t + 16, yOf(p.end_px) - 24);
      const col = p.return_pct >= 0 ? tc.up : tc.down;
      ctx.strokeStyle = col; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x0 + 6, p0y); ctx.lineTo(x1 - 6, p1y); ctx.stroke();
      // Badge square with phase number (0px Orderblock)
      const mx = (x0 + x1) / 2, my = (p0y + p1y) / 2 - 11;
      ctx.fillStyle = tc.surface; ctx.strokeStyle = col; ctx.lineWidth = 1.2;
      ctx.fillRect(mx - 8, my - 8, 16, 16); ctx.strokeRect(mx - 8, my - 8, 16, 16);
      ctx.fillStyle = col; ctx.font = 'bold 9.5px JetBrains Mono'; ctx.textAlign = 'center';
      ctx.fillText(String(p.id), mx, my + 3.5);
      ctx.textAlign = 'left';
    });

    // Future Scenario Fan (Bull cone + Bear cone) on right 20%
    const lastPx = series[series.length - 1].c;
    const yNow = yOf(lastPx);
    if (fut.bull_target && fut.bear_target) {
      const yBull = yOf(fut.bull_target), yBase = yOf(fut.base_target || lastPx), yBear = yOf(fut.bear_target);
      ctx.fillStyle = hexToRgba(tc.up, STATE.activeNarrativePhase === 'future' ? 0.28 : 0.14);
      ctx.beginPath(); ctx.moveTo(fanStartX, yNow); ctx.lineTo(fanEndX, yBull); ctx.lineTo(fanEndX, yBase); ctx.closePath(); ctx.fill();
      ctx.fillStyle = hexToRgba(tc.down, STATE.activeNarrativePhase === 'future' ? 0.28 : 0.14);
      ctx.beginPath(); ctx.moveTo(fanStartX, yNow); ctx.lineTo(fanEndX, yBase); ctx.lineTo(fanEndX, yBear); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = tc.blue; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(fanStartX, yNow); ctx.lineTo(fanEndX, yBase); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = tc.muted; ctx.font = '9.5px JetBrains Mono';
      ctx.textAlign = 'right';
      ctx.fillText('12M 후', fanEndX, h - 8);
      ctx.textAlign = 'left';
    }

    // Beta-Adjusted Benchmark Line (dashed blue)
    ctx.strokeStyle = tc.blue; ctx.lineWidth = 1.3; ctx.setLineDash([3, 3]);
    ctx.beginPath();
    let bStarted = false;
    series.forEach((s, i) => {
      if (s.beta_idx == null) return;
      const x = xOfIdx(i), y = yOf(s.beta_idx);
      if (!bStarted) { ctx.moveTo(x, y); bStarted = true; } else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.setLineDash([]);

    // Actual Stock Price Line (solid high-contrast)
    ctx.strokeStyle = tc.text; ctx.lineWidth = 2.0;
    ctx.beginPath();
    series.forEach((s, i) => {
      const x = xOfIdx(i), y = yOf(s.c);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Bottom Date Labels
    [0, Math.floor(series.length * 0.33), Math.floor(series.length * 0.66), series.length - 1].forEach((idx, pos) => {
      ctx.fillStyle = tc.muted; ctx.font = '9.5px JetBrains Mono';
      ctx.textAlign = pos === 0 ? 'left' : (pos === 3 ? 'right' : 'center');
      ctx.fillText((series[idx].d || '').slice(2, 7), xOfIdx(idx), h - 8);
    });
    ctx.textAlign = 'left';
    // Legend top-left
    ctx.fillStyle = tc.text; ctx.font = '10px JetBrains Mono';
    ctx.fillText('━ 주가', pad.l + 4, 15);
    ctx.fillStyle = tc.blue;
    ctx.fillText('┄ 베타 조정 지수(SPY)', pad.l + 56, 15);
  }

  // --- Research Tab 3: 밸류에이션 (Embedded Damodaran DCF + Football Field) ---
  function computeDcfJS(price, inp) {
    const rev0 = inp.base_rev_m, ebit0 = inp.base_ebit_m, cash = inp.cash_m, debt = inp.debt_m, sh = inp.shares_m;
    const g5 = inp.rev_growth_5y_pct / 100, mTgt = inp.target_op_margin_pct / 100, s2c = Math.max(0.5, inp.sales_to_capital);
    const wacc = inp.wacc_pct / 100, tg = inp.terminal_growth_pct / 100, tax = inp.tax_rate_pct / 100, tRoic = Math.max(wacc, inp.terminal_roic_pct / 100);
    if (sh <= 0 || rev0 <= 0 || wacc <= tg + 0.004) return null;

    const curM = Math.max(-0.2, Math.min(0.78, ebit0 / rev0));
    let prevR = rev0, pv1 = 0;
    const proj = [];
    for (let yr = 1; yr <= 5; yr++) {
      const fade = yr / 5;
      const g = g5 * (1 - 0.3 * fade) + tg * (0.3 * fade);
      const rev = prevR * (1 + g);
      const m = curM + (mTgt - curM) * fade;
      const nopat = rev * m * (1 - tax);
      const reinv = Math.max(0, (rev - prevR) / s2c);
      const fcff = nopat - reinv;
      pv1 += fcff / Math.pow(1 + wacc, yr);
      proj.push({ year: `Y+${yr}`, revenue_m: rev, fcff_m: fcff });
      prevR = rev;
    }
    const rev6 = prevR * (1 + tg);
    const nopat6 = rev6 * mTgt * (1 - tax);
    const reinvTerm = Math.min(0.75, Math.max(0, tg / tRoic));
    const tv = (nopat6 * (1 - reinvTerm)) / (wacc - tg);
    const pvTv = tv / Math.pow(1 + wacc, 5);
    const ev = pv1 + pvTv;
    const eq = Math.max(0, ev + cash - debt);
    const iv = eq / sh;
    return { intrinsic_value: iv, margin_of_safety_pct: ((iv / price) - 1) * 100, ev, eq, pv1, pvTv, proj };
  }

  function renderQuoteValuation(d) {
    if (!d.valuation || !d.valuation.inputs_default) {
      $('quoteWorkspaceBody').innerHTML = '<div class="card muted">ETF/크립토 또는 재무 데이터가 없는 종목은 DCF 밸류에이션이 지원되지 않습니다. 옵션 · 1σ · GEX 탭을 이용해 주세요.</div>';
      return;
    }
    const baseInp = { ...d.valuation.inputs_default };
    const liveInp = { ...baseInp };
    const wb = d.valuation.wacc_breakdown || {};
    const mult = d.valuation.multiples || {};
    const an = d.analyst || {};
    const prof = d.company_profile || {};

    const curOpm = Number(baseInp.current_op_margin_pct || baseInp.target_op_margin_pct || 25);
    const histG = Number(baseInp.hist_cagr_pct || baseInp.rev_growth_5y_pct || 15);
    const maxRevG = Math.max(70, Math.ceil(Math.max(histG, baseInp.rev_growth_5y_pct) + 15));
    const maxOpm = Math.max(85, Math.ceil(Math.max(curOpm, baseInp.target_op_margin_pct) + 15));
    const maxRoic = Math.max(60, Math.ceil((baseInp.terminal_roic_pct || 20) + 20));

    const slidersDef = [
      { key: 'rev_growth_5y_pct', label: '5년 매출 성장률 (%)', min: -10, max: maxRevG, step: 0.5 },
      { key: 'target_op_margin_pct', label: '목표 영업이익률 (%)', min: 0, max: maxOpm, step: 0.5 },
      { key: 'sales_to_capital', label: 'Sales-to-Capital 비율', min: 0.5, max: 6.0, step: 0.05 },
      { key: 'wacc_pct', label: '자본비용 WACC (%)', min: 5.5, max: 16.0, step: 0.1 },
      { key: 'terminal_growth_pct', label: '영구 성장률 (%)', min: 1.0, max: 5.0, step: 0.1 },
      { key: 'tax_rate_pct', label: '실효 세율 (%)', min: 5, max: 35, step: 0.5 },
      { key: 'terminal_roic_pct', label: '영구 ROIC (%)', min: 6, max: maxRoic, step: 0.5 },
    ];

    $('quoteWorkspaceBody').innerHTML = `
      <div class="grid-val">
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span class="section-kicker">DAMODARAN 2-STAGE FCFF</span>
            <button id="qValResetBtn" class="tl-btn" type="button">초기화</button>
          </div>
          <div class="mono muted" style="font-size:11px; margin-bottom:10px; padding:7px 9px; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:6px;">
            실제 현황: 영업이익률 <strong style="color:var(--tl-text);">${curOpm.toFixed(1)}%</strong> · 3Y 매출성장 <strong style="color:var(--tl-text);">${histG.toFixed(1)}%</strong>
          </div>
          <div class="chip-row" style="margin-bottom:12px;">
            <button id="qPresetBear" class="chip" type="button" style="flex:1; font-size:11px;">보수 (정통)</button>
            <button id="qPresetBase" class="chip active" type="button" style="flex:1; font-size:11px;">기본 (혼합)</button>
            <button id="qPresetBull" class="chip" type="button" style="flex:1; font-size:11px;">강세 (현유지)</button>
          </div>
          ${slidersDef.map((s) => `
            <div class="slider-row">
              <div class="slider-label"><span class="muted">${s.label}</span><strong class="mono" id="qslv_${s.key}">${Number(liveInp[s.key]).toFixed(s.step < 0.2 ? 2 : 1)}</strong></div>
              <input class="tl-range" type="range" id="qsl_${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${liveInp[s.key]}" />
            </div>
          `).join('')}
          <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--tl-border); font-size:11.5px;" class="mono muted">
            합성등급 ${esc(wb.synthetic_rating || 'A')} · Rf ${wb.rf_pct}% · ERP ${wb.erp_pct}% · β ${wb.beta} · 기본 WACC ${wb.wacc_pct}%
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:16px; min-width:0;">
          <div id="qValSummary" class="grid-4"></div>
          <div class="card">
            <div class="section-kicker" style="margin-bottom:8px;">VALUATION FOOTBALL FIELD (현재가 기준선 vs DCF · 월가 · 52주)</div>
            <div id="qValFootball"></div>
          </div>
          <div class="grid-val-sub">
            <div class="card"><div class="section-kicker" style="margin-bottom:8px;">5-YEAR REVENUE &amp; FCFF PROJECTION</div><div id="qValProj"></div></div>
            <div class="card"><div class="section-kicker" style="margin-bottom:8px;">WACC × TERMINAL GROWTH MATRIX</div><div id="qValSens" style="overflow-x:auto;"></div></div>
          </div>
          <div class="card">
            <div class="section-kicker" style="margin-bottom:8px;">RELATIVE MULTIPLES vs INDUSTRY MEDIAN</div>
            <div class="grid-4">
              <div class="card-sm"><div class="muted" style="font-size:11px;">P/E vs 업종</div><div class="mono" style="font-size:15px; margin-top:4px;">${fmtNum(mult.pe, 1)}x <span class="muted">/ ${fmtNum(mult.industry_median_pe, 1)}x</span></div></div>
              <div class="card-sm"><div class="muted" style="font-size:11px;">EV/EBITDA vs 업종</div><div class="mono" style="font-size:15px; margin-top:4px;">${fmtNum(mult.ev_ebitda, 1)}x <span class="muted">/ ${fmtNum(mult.industry_median_ev_ebitda, 1)}x</span></div></div>
              <div class="card-sm"><div class="muted" style="font-size:11px;">EV/Sales vs 업종</div><div class="mono" style="font-size:15px; margin-top:4px;">${fmtNum(mult.ev_sales, 2)}x <span class="muted">/ ${fmtNum(mult.industry_median_ev_sales, 1)}x</span></div></div>
              <div class="card-sm"><div class="muted" style="font-size:11px;">FCF 수익률</div><div class="mono pos" style="font-size:15px; margin-top:4px;">${mult.fcf_yield_pct != null ? mult.fcf_yield_pct.toFixed(2) + '%' : '—'}</div></div>
            </div>
          </div>
        </div>
      </div>
    `;

    function recalc() {
      const res = computeDcfJS(d.price, liveInp);
      if (!res) return;
      STATE.valOverrides[d.ticker] = {
        intrinsic_value: Number(res.intrinsic_value.toFixed(2)),
        margin_of_safety_pct: Number(res.margin_of_safety_pct.toFixed(1)),
      };
      renderScreener();

      const bear = computeDcfJS(d.price, { ...liveInp, wacc_pct: liveInp.wacc_pct + 1.0, rev_growth_5y_pct: Math.max(1, liveInp.rev_growth_5y_pct - 3) });
      const bull = computeDcfJS(d.price, { ...liveInp, wacc_pct: Math.max(6, liveInp.wacc_pct - 1.0), rev_growth_5y_pct: liveInp.rev_growth_5y_pct + 3 });
      const mosCls = res.margin_of_safety_pct >= 15 ? 'pos' : (res.margin_of_safety_pct <= -15 ? 'neg' : '');

      $('qValSummary').innerHTML = `
        <div class="card-sm"><div class="section-kicker">현재 주가</div><div class="mono" style="font-size:19px; font-weight:600; margin-top:4px;">${fmtPx(d.price)}</div></div>
        <div class="card-sm"><div class="section-kicker">다모다란 Base 내재가치</div><div class="mono cyan" style="font-size:19px; font-weight:600; margin-top:4px;">${fmtPx(res.intrinsic_value)}</div></div>
        <div class="card-sm"><div class="section-kicker">안전마진 (MoS)</div><div class="mono ${mosCls}" style="font-size:19px; font-weight:600; margin-top:4px;">${fmtPct(res.margin_of_safety_pct)}</div></div>
        <div class="card-sm"><div class="section-kicker">월가 평균 목표가</div><div class="mono" style="font-size:19px; font-weight:600; margin-top:4px;">${fmtPx(an.target_mean)}</div></div>
      `;

      // Football Field Range Chart
      const ranges = [
        { label: '다모다란 DCF (Bear~Bull)', lo: bear ? bear.intrinsic_value : res.intrinsic_value * 0.85, hi: bull ? bull.intrinsic_value : res.intrinsic_value * 1.2, col: 'var(--tl-cyan)' },
        ...(an.target_low && an.target_high ? [{ label: '월가 목표가 (Low~High)', lo: an.target_low, hi: an.target_high, col: 'var(--tl-pos)' }] : []),
        { label: '52주 주가 레인지', lo: prof.year_low || (d.fast_info && d.fast_info.year_low) || d.price * 0.75, hi: prof.year_high || (d.fast_info && d.fast_info.year_high) || d.price * 1.15, col: 'var(--tl-muted)' },
      ];
      const allV = ranges.flatMap((r) => [r.lo, r.hi]).concat([d.price]);
      const gMin = Math.min(...allV) * 0.92, gMax = Math.max(...allV) * 1.06, span = gMax - gMin || 1;
      const spotPct = ((d.price - gMin) / span) * 100;
      $('qValFootball').innerHTML = ranges.map((r) => {
        const lPct = ((Math.min(r.lo, r.hi) - gMin) / span) * 100;
        const wPct = Math.max(2, (Math.abs(r.hi - r.lo) / span) * 100);
        return `
          <div class="football-row">
            <span class="muted">${esc(r.label)}</span>
            <div class="football-track">
              <div class="football-bar" style="left:${lPct.toFixed(1)}%; width:${wPct.toFixed(1)}%; background:${r.col}; opacity:0.75;"></div>
              <div class="football-spot-line" style="left:${spotPct.toFixed(1)}%;" title="현재가 ${fmtPx(d.price)}"></div>
            </div>
            <span class="mono" style="text-align:right; font-size:11.5px;">${fmtPx(r.lo)} – ${fmtPx(r.hi)}</span>
          </div>
        `;
      }).join('') + `<div class="mono muted" style="font-size:10.5px; margin-top:6px;">┃ 크림슨 수직선 = 현재 주가 (${fmtPx(d.price)})</div>`;

      // 5Y Bars
      const maxRev = Math.max(...res.proj.map((p) => p.revenue_m)) || 1;
      $('qValProj').innerHTML = `
        <div style="display:flex; align-items:flex-end; justify-content:space-around; height:155px; padding-top:12px; border-bottom:1px solid var(--tl-border);">
          ${res.proj.map((p) => `
            <div style="text-align:center; width:17%;">
              <div style="display:flex; align-items:flex-end; justify-content:center; gap:4px; height:125px;">
                <div style="width:15px; height:${Math.max(6, (p.revenue_m / maxRev) * 120)}px; background:var(--tl-border); border-radius:2px 2px 0 0;"></div>
                <div style="width:15px; height:${Math.max(4, (Math.max(0, p.fcff_m) / maxRev) * 120)}px; background:var(--tl-cyan); border-radius:2px 2px 0 0;"></div>
              </div>
              <div class="mono muted" style="font-size:10.5px; margin-top:5px;">${p.year}</div>
            </div>
          `).join('')}
        </div>
        <div class="mono muted" style="font-size:10.5px; margin-top:8px;">5년 PV ${fmtM(res.pv1)} · 영구가치 PV ${fmtM(res.pvTv)}</div>
      `;

      // 5x5 Sensitivity
      const wSteps = [-1, -0.5, 0, 0.5, 1].map((x) => Number((liveInp.wacc_pct + x).toFixed(2)));
      const tgSteps = [-0.5, -0.25, 0, 0.25, 0.5].map((x) => Math.max(0.5, Number((liveInp.terminal_growth_pct + x).toFixed(2))));
      $('qValSens').innerHTML = `
        <table class="tl-table">
          <thead><tr><th>WACC \\ g</th>${tgSteps.map((g) => `<th class="num">${g.toFixed(2)}%</th>`).join('')}</tr></thead>
          <tbody>
            ${wSteps.map((w) => `<tr><td class="mono muted">${w.toFixed(2)}%</td>${tgSteps.map((g) => {
              const r2 = computeDcfJS(d.price, { ...liveInp, wacc_pct: w, terminal_growth_pct: g });
              if (!r2) return '<td class="num muted">—</td>';
              const cls = r2.intrinsic_value >= d.price * 1.1 ? 'pos' : (r2.intrinsic_value <= d.price * 0.9 ? 'neg' : '');
              const isMid = w === Number(liveInp.wacc_pct.toFixed(2)) && g === Number(liveInp.terminal_growth_pct.toFixed(2));
              return `<td class="num mono ${cls}" style="${isMid ? 'background:var(--tl-surface-hover); font-weight:600;' : ''}">${fmtPx(r2.intrinsic_value)}</td>`;
            }).join('')}</tr>`).join('')}
          </tbody>
        </table>
      `;
    }

    slidersDef.forEach((s) => {
      const el = $('qsl_' + s.key);
      el.addEventListener('input', () => {
        liveInp[s.key] = Number(el.value);
        $('qslv_' + s.key).textContent = liveInp[s.key].toFixed(s.step < 0.2 ? 2 : 1);
        recalc();
      });
    });
    const applyPreset = (mode) => {
      if (mode === 'bear') {
        liveInp.rev_growth_5y_pct = Math.max(2, Number((baseInp.rev_growth_5y_pct * 0.72).toFixed(1)));
        liveInp.target_op_margin_pct = Math.max(8, Number((baseInp.target_op_margin_pct * 0.85).toFixed(1)));
        liveInp.wacc_pct = Number(Math.min(15, baseInp.wacc_pct + 0.8).toFixed(2));
      } else if (mode === 'bull') {
        liveInp.rev_growth_5y_pct = Math.min(maxRevG, Number(Math.max(baseInp.rev_growth_5y_pct * 1.2, histG * 0.85).toFixed(1)));
        liveInp.target_op_margin_pct = Math.min(maxOpm, Number(Math.max(baseInp.target_op_margin_pct, curOpm).toFixed(1)));
        liveInp.wacc_pct = Number(Math.max(6.5, baseInp.wacc_pct - 0.6).toFixed(2));
      } else {
        Object.assign(liveInp, baseInp);
      }
      slidersDef.forEach((s) => {
        const el = $('qsl_' + s.key);
        if (el) { el.value = liveInp[s.key]; $('qslv_' + s.key).textContent = Number(liveInp[s.key]).toFixed(s.step < 0.2 ? 2 : 1); }
      });
      ['Bear', 'Base', 'Bull'].forEach((k) => { const b = $('qPreset' + k); if (b) b.classList.toggle('active', k.toLowerCase() === mode); });
      recalc();
    };
    $('qPresetBear').onclick = () => applyPreset('bear');
    $('qPresetBase').onclick = () => applyPreset('base');
    $('qPresetBull').onclick = () => applyPreset('bull');
    $('qValResetBtn').onclick = () => { delete STATE.valOverrides[d.ticker]; renderQuoteValuation(d); };
    recalc();
  }

  // --- Research Tab 4: 재무제표 (IS / BS / CF / Ratios · Annual / Quarterly) ---
  function renderQuoteFinancials(d) {
    const fin = d.financials || { annual: [], quarterly: [] };
    const rows = STATE.finPeriod === 'annual' ? (fin.annual || []) : (fin.quarterly || []);
    const pKey = STATE.finPeriod === 'annual' ? 'year' : 'period';

    const stmtDefs = {
      IS: [
        { k: 'revenue_m', label: '매출액 (Revenue)', fmt: fmtM },
        { k: 'revenue_yoy_pct', label: '매출 성장률 (YoY %)', fmt: (v) => v != null ? fmtPct(v) : '—' },
        { k: 'gross_profit_m', label: '매출총이익 (Gross Profit)', fmt: fmtM },
        { k: 'ebit_m', label: '영업이익 (EBIT)', fmt: fmtM },
        { k: 'ebitda_m', label: 'EBITDA', fmt: fmtM },
        { k: 'net_income_m', label: '당기순이익 (Net Income)', fmt: fmtM },
        { k: 'eps_diluted', label: '희석 EPS ($)', fmt: (v) => v != null ? '$' + Number(v).toFixed(2) : '—' },
      ],
      BS: [
        { k: 'cash_m', label: '현금 및 단기투자자산', fmt: fmtM },
        { k: 'current_assets_m', label: '유동자산 (Current Assets)', fmt: fmtM },
        { k: 'total_assets_m', label: '자산총계 (Total Assets)', fmt: fmtM },
        { k: 'current_liabilities_m', label: '유동부채 (Current Liab.)', fmt: fmtM },
        { k: 'debt_m', label: '총차입금 (Total Debt)', fmt: fmtM },
        { k: 'net_debt_m', label: '순차입금 (Net Debt)', fmt: fmtM },
        { k: 'total_liabilities_m', label: '부채총계 (Total Liab.)', fmt: fmtM },
        { k: 'equity_m', label: '자본총계 (Equity)', fmt: fmtM },
      ],
      CF: [
        { k: 'ocf_m', label: '영업현금흐름 (OCF)', fmt: fmtM },
        { k: 'capex_m', label: '설비투자 (CapEx)', fmt: fmtM },
        { k: 'fcf_m', label: '잉여현금흐름 (FCF)', fmt: fmtM },
        { k: 'sbc_m', label: '주식보상비용 (SBC)', fmt: fmtM },
        { k: 'buybacks_m', label: '자사주 매입 (Buybacks)', fmt: fmtM },
        { k: 'dividends_paid_m', label: '배당금 지급 (Dividends)', fmt: fmtM },
      ],
      RATIOS: [
        { k: 'op_margin_pct', label: '영업이익률 (OPM %)', fmt: (v) => v != null ? v.toFixed(1) + '%' : '—' },
        { k: 'net_margin_pct', label: '순이익률 (NPM %)', fmt: (v) => v != null ? v.toFixed(1) + '%' : '—' },
        { k: 'fcf_margin_pct', label: 'FCF 마진율 (%)', fmt: (v) => v != null ? v.toFixed(1) + '%' : '—' },
        { k: 'roic_pct', label: '투하자본수익률 (ROIC %)', fmt: (v) => v != null ? v.toFixed(1) + '%' : '—' },
        { k: 'roe_pct', label: '자기자본수익률 (ROE %)', fmt: (v) => v != null ? v.toFixed(1) + '%' : '—' },
      ],
    };
    const fields = stmtDefs[STATE.finStatement] || stmtDefs.IS;
    const maxRev = Math.max(...rows.map((r) => r.revenue_m || 0), 1);

    $('quoteWorkspaceBody').innerHTML = `
      <div class="chip-row" style="justify-content:space-between; margin-bottom:14px;">
        <div class="chip-row">
          ${[['IS', '손익계산서 (IS)'], ['BS', '재무상태표 (BS)'], ['CF', '현금흐름표 (CF)'], ['RATIOS', '수익성 · 비율']].map(([id, lbl]) =>
            `<button class="chip ${STATE.finStatement === id ? 'active' : ''}" type="button" onclick="window.TL.setFinState('stmt','${id}')">${lbl}</button>`
          ).join('')}
        </div>
        <div class="chip-row">
          <button class="tl-btn ${STATE.finPeriod === 'annual' ? 'active' : ''}" type="button" onclick="window.TL.setFinState('period','annual')">연간 (Annual)</button>
          <button class="tl-btn ${STATE.finPeriod === 'quarterly' ? 'active' : ''}" type="button" onclick="window.TL.setFinState('period','quarterly')">분기 (Quarterly)</button>
        </div>
      </div>

      ${rows.length ? `
        <div class="card" style="margin-bottom:16px;">
          <div class="section-kicker" style="margin-bottom:10px;">REVENUE &amp; OPERATING PROFIT TREND (${STATE.finPeriod.toUpperCase()})</div>
          <div style="display:flex; align-items:flex-end; justify-content:space-around; height:150px; padding-top:10px; border-bottom:1px solid var(--tl-border);">
            ${rows.map((r) => `
              <div style="text-align:center; flex:1; max-width:90px;">
                <div style="display:flex; align-items:flex-end; justify-content:center; gap:4px; height:120px;">
                  <div style="width:16px; height:${Math.max(5, ((r.revenue_m || 0) / maxRev) * 115)}px; background:var(--tl-border); border-radius:2px 2px 0 0;" title="매출 ${fmtM(r.revenue_m)}"></div>
                  <div style="width:16px; height:${Math.max(3, (Math.max(0, r.ebit_m || 0) / maxRev) * 115)}px; background:var(--tl-cyan); border-radius:2px 2px 0 0;" title="영업이익 ${fmtM(r.ebit_m)}"></div>
                </div>
                <div class="mono muted" style="font-size:10px; margin-top:5px;">${esc(r[pKey])}</div>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="table-wrap">
          <table class="tl-table">
            <thead><tr><th>항목 (SEC EDGAR XBRL)</th>${rows.map((r) => `<th class="num">${esc(r[pKey])}</th>`).join('')}</tr></thead>
            <tbody>
              ${fields.map((f) => `<tr><td><strong>${esc(f.label)}</strong></td>${rows.map((r) => `<td class="num mono">${esc(f.fmt(r[f.k]))}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : '<div class="card muted">해당 종목의 SEC XBRL 재무제표 데이터가 없습니다 (ETF/크립토 또는 미수집).</div>'}
    `;
  }

  // --- Research Tab 5: IR 자료실 · 컨센서스 추정치 · 어닝콜 노트 ---
  function renderQuoteIR(d) {
    const irAll = d.ir_filings || [];
    const irFiltered = STATE.irFilter === 'ALL' ? irAll : irAll.filter((x) => x.form === STATE.irFilter);
    const ests = (d.analyst && d.analyst.estimates) || [];
    const savedTr = localStorage.getItem('tl_transcript_' + d.ticker) || d.transcript_note || '';

    $('quoteWorkspaceBody').innerHTML = `
      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
            <span class="section-kicker">SEC EDGAR OFFICIAL FILINGS (IR ARCHIVE)</span>
            <div class="chip-row">
              ${['ALL', '10-K', '10-Q', '8-K', '20-F'].map((f) => `<button class="chip ${STATE.irFilter === f ? 'active' : ''}" type="button" onclick="window.TL.setIrFilter('${f}')">${f}</button>`).join('')}
            </div>
          </div>
          <div class="table-wrap">
            <table class="tl-table">
              <thead><tr><th>공시 유형</th><th>내용</th><th>제출일</th></tr></thead>
              <tbody>
                ${irFiltered.map((f) => `
                  <tr>
                    <td><span class="badge ${f.form === '10-K' || f.form === '20-F' ? 'cyan' : ''}">${esc(f.form)}</span></td>
                    <td><a href="${esc(f.url)}" target="_blank" rel="noopener" style="color:var(--tl-text); text-decoration:underline;">${esc(f.description || f.form)} ↗</a></td>
                    <td class="mono muted">${esc(f.date)}</td>
                  </tr>
                `).join('') || '<tr><td colspan="3" class="muted">해당 유형의 공시가 없습니다.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="section-kicker" style="margin-bottom:12px;">WALL STREET FORWARD ESTIMATES (EPS · REVENUE)</div>
          <div class="table-wrap">
            <table class="tl-table">
              <thead><tr><th>기간</th><th class="num">EPS 예상</th><th class="num">EPS 성장</th><th class="num">매출 예상</th><th class="num">매출 성장</th></tr></thead>
              <tbody>
                ${ests.map((e) => `
                  <tr>
                    <td class="mono"><strong>${esc(e.period)}</strong></td>
                    <td class="num mono">${e.eps_avg != null ? '$' + Number(e.eps_avg).toFixed(2) : '—'}</td>
                    <td class="num mono ${e.eps_growth_pct >= 0 ? 'pos' : 'neg'}">${e.eps_growth_pct != null ? fmtPct(e.eps_growth_pct) : '—'}</td>
                    <td class="num mono">${e.rev_avg_m != null ? fmtM(e.rev_avg_m) : '—'}</td>
                    <td class="num mono ${e.rev_growth_pct >= 0 ? 'pos' : 'neg'}">${e.rev_growth_pct != null ? fmtPct(e.rev_growth_pct) : '—'}</td>
                  </tr>
                `).join('') || '<tr><td colspan="5" class="muted">향후 실적 추정치 없음</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
          <span class="section-kicker">EARNINGS CALL TRANSCRIPT &amp; RESEARCH NOTE (notes/transcripts/${esc(d.ticker)}.md 연동)</span>
          <button id="qSaveTrBtn" class="tl-btn crimson-btn" type="button" onclick="window.TL.saveTranscript('${esc(d.ticker)}')">어닝콜 요약 저장</button>
        </div>
        <textarea id="qTranscriptInput" class="tl-input mono" rows="7" style="width:100%; resize:vertical; line-height:1.65;" placeholder="어닝콜 핵심 발언, 가이던스, Q&A 요약을 붙여넣어 저장하거나 저장소 notes/transcripts/${esc(d.ticker)}.md에 커밋하면 자동 표시됩니다.">${esc(savedTr)}</textarea>
      </div>
    `;
  }

  // --- Research Tab 6: 내부자 거래 (Form 4) & 13F 거장 ---
  function renderQuoteInsiders(d) {
    const ins = d.insiders || { summary_90d: {}, transactions: [] };
    const s90 = ins.summary_90d || {};
    const buyU = s90.buy_usd || 0, sellU = s90.sell_usd || 0, totU = Math.max(1, buyU + sellU);
    const buyPct = (buyU / totU) * 100, sellPct = (sellU / totU) * 100;
    const txAll = ins.transactions || [];
    const txFilt = STATE.insiderFilter === 'ALL' ? txAll : txAll.filter((t) => t.action === STATE.insiderFilter);
    const gurus = d.superinvestors || [];

    $('quoteWorkspaceBody').innerHTML = `
      <div class="grid-3" style="margin-bottom:16px;">
        <div class="card-sm"><div class="section-kicker">90일 내부자 매수 (BUY)</div><div class="mono pos" style="font-size:19px; font-weight:600; margin-top:4px;">${fmtMoneyCompact(buyU)} <span class="muted" style="font-size:12px;">(${s90.buy_count || 0}건)</span></div></div>
        <div class="card-sm"><div class="section-kicker">90일 내부자 매도 (SELL)</div><div class="mono neg" style="font-size:19px; font-weight:600; margin-top:4px;">${fmtMoneyCompact(sellU)} <span class="muted" style="font-size:12px;">(${s90.sell_count || 0}건)</span></div></div>
        <div class="card-sm"><div class="section-kicker">90일 순매매 · 클러스터 시그널</div><div class="mono" style="font-size:19px; font-weight:600; margin-top:4px;">${fmtMoneyCompact(s90.net_usd || 0)} ${s90.cluster_buy_signal ? '<span class="badge pos">클러스터 매수</span>' : ''}</div></div>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11px;"><span>매수 비중 ${buyPct.toFixed(1)}%</span><span>매도 비중 ${sellPct.toFixed(1)}%</span></div>
        <div class="ratio-bar-track"><div style="width:${buyPct}%; background:var(--tl-pos);"></div><div style="width:${sellPct}%; background:var(--tl-neg);"></div></div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span class="section-kicker">SEC FORM 4 TRANSACTIONS</span>
            <div class="chip-row">
              ${[['ALL', '전체'], ['BUY', '매수'], ['SELL', '매도']].map(([k, l]) => `<button class="chip ${STATE.insiderFilter === k ? 'active' : ''}" type="button" onclick="window.TL.setInsiderFilter('${k}')">${l}</button>`).join('')}
            </div>
          </div>
          <div class="table-wrap">
            <table class="tl-table">
              <thead><tr><th>일자</th><th>임원 / 직책</th><th>구분</th><th class="num">단가</th><th class="num">금액</th></tr></thead>
              <tbody>
                ${txFilt.map((t) => `
                  <tr>
                    <td class="mono muted">${esc(t.date)}</td>
                    <td><strong>${esc(t.insider)}</strong><div class="muted" style="font-size:11px;">${esc(t.role)}</div></td>
                    <td><span class="badge ${t.action === 'BUY' ? 'pos' : 'neg'}">${esc(t.action)}</span></td>
                    <td class="num mono">${fmtPx(t.price)}</td>
                    <td class="num mono">${fmtMoneyCompact(t.value_usd)}</td>
                  </tr>
                `).join('') || '<tr><td colspan="5" class="muted">해당 Form 4 거래 내역 없음</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="section-kicker" style="margin-bottom:10px;">SEC FORM 13F-HR SUPERINVESTORS (${gurus.length}개 거장 보유)</div>
          <div class="table-wrap">
            <table class="tl-table">
              <thead><tr><th>펀드 / 매니저</th><th>분기 변동</th><th class="num">증감률</th><th class="num">포트 비중</th></tr></thead>
              <tbody>
                ${gurus.map((g) => `
                  <tr>
                    <td><strong>${esc(g.fund)}</strong><div class="muted" style="font-size:11px;">${esc(g.manager)} · ${esc(g.filing_date)}</div></td>
                    <td><span class="badge ${g.action === 'NEW' || g.action === 'ADDED' ? 'pos' : (g.action === 'REDUCED' ? 'neg' : '')}">${esc(g.action)}</span></td>
                    <td class="num mono ${g.change_pct >= 0 ? 'pos' : 'neg'}">${fmtPct(g.change_pct)}</td>
                    <td class="num mono">${g.portfolio_weight_pct}%</td>
                  </tr>
                `).join('') || '<tr><td colspan="4" class="muted">15대 추적 거장 포트폴리오 내 보유 내역 없음</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // --- Research Tab 7: 옵션 · 1σ · GEX (TRUTHLINE 고유 분석) ---
  function renderQuoteOptions(d) {
    const sg = d.sigma_gex || {};
    const tech = d.technicals || {};
    $('quoteWorkspaceBody').innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div class="chip-row" style="justify-content:space-between; margin-bottom:10px;">
          <div class="chip-row">
            <button class="tl-btn ${STATE.optChartMode === 'candle' ? 'active' : ''}" type="button" onclick="window.TL.setOptMode('candle')">5일 30분봉 캔들</button>
            <button class="tl-btn ${STATE.optChartMode === 'line' ? 'active' : ''}" type="button" onclick="window.TL.setOptMode('line')">라인 차트</button>
          </div>
          <div class="chip-row">
            <button class="tl-btn ${STATE.optOverlays.sigma ? 'active' : ''}" type="button" onclick="window.TL.toggleOptOverlay('sigma')">±1σ 밴드</button>
            <button class="tl-btn ${STATE.optOverlays.gex1 ? 'active' : ''}" type="button" onclick="window.TL.toggleOptOverlay('gex1')">GEX S1/R1</button>
            <button class="tl-btn ${STATE.optOverlays.zg ? 'active' : ''}" type="button" onclick="window.TL.toggleOptOverlay('zg')">Zero Gamma</button>
            <button class="tl-btn ${STATE.optOverlays.gex2 ? 'active' : ''}" type="button" onclick="window.TL.toggleOptOverlay('gex2')">S2/R2</button>
          </div>
        </div>
        <div class="chart-canvas-wrap" style="height:330px;"><canvas id="optionsIntradayCanvas" class="tl-canvas"></canvas></div>
        <div id="optHoverReadout" class="mono muted" style="font-size:11px; margin-top:7px;">차트 위에 마우스를 올리면 30분봉 OHLCV가 표시됩니다.</div>
      </div>

      <div class="grid-3">
        <div class="card">
          <div class="section-kicker" style="margin-bottom:10px;">STRIKE NET GEX DISTRIBUTION ($M)</div>
          <div id="qGexProfile"></div>
        </div>
        <div class="card">
          <div class="section-kicker" style="margin-bottom:10px;">4-WEEK 1σ BAND RECAP</div>
          <table class="tl-table">
            <thead><tr><th>주간 마감</th><th class="num">마감 Z</th><th class="num">차주 수익률</th></tr></thead>
            <tbody>
              ${(d.band_recap || []).map((w) => `<tr><td class="mono muted">${esc(w.week_end)}</td><td class="num mono">${fmtZ(w.close_z)}</td><td class="num mono ${w.next_week_ret_pct >= 0 ? 'pos' : 'neg'}">${fmtPct(w.next_week_ret_pct)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">리캡 없음</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card">
          <div class="section-kicker" style="margin-bottom:10px;">OPTIONS &amp; TECHNICAL METRICS</div>
          <div class="mono" style="display:flex; flex-direction:column; gap:8px; font-size:12px;">
            <div style="display:flex; justify-content:space-between;"><span class="muted">ATM 내재변동성 (IV)</span><strong>${sg.atm_iv_pct != null ? sg.atm_iv_pct + '%' : '—'}</strong></div>
            <div style="display:flex; justify-content:space-between;"><span class="muted">주간 예상 변동폭 (±1σ)</span><strong>±${sg.band_width_pct}% (${fmtPx(sg.expected_move_usd)})</strong></div>
            <div style="display:flex; justify-content:space-between;"><span class="muted">순감마 (Net GEX)</span><strong>${sg.net_gex_m != null ? sg.net_gex_m + 'M' : '—'} (${esc(String(sg.gamma_regime || 'N/A').replace('_', ' '))})</strong></div>
            <div style="display:flex; justify-content:space-between;"><span class="muted">Zero Gamma (Flip)</span><strong>${fmtPx(sg.zero_gamma)}</strong></div>
            <div style="display:flex; justify-content:space-between;"><span class="muted">최강 지지 S1 비중</span><strong>${sg.support_gex_share_pct || 0}%</strong></div>
            <div style="display:flex; justify-content:space-between; border-top:1px solid var(--tl-border); padding-top:8px;"><span class="muted">차트 점수 / RSI(14)</span><strong>${tech.chart_score ?? '—'}/100 · RSI ${tech.rsi14 ?? '—'}</strong></div>
            <div style="display:flex; justify-content:space-between;"><span class="muted">RSI 다이버전스</span><strong>${esc(tech.rsi_divergence || 'NONE')}</strong></div>
          </div>
        </div>
      </div>
    `;
    setTimeout(() => {
      drawOptionsCanvas(d);
      renderGexProfileSvg(sg.gex_profile || [], d.price);
    }, 20);
  }

  function drawOptionsCanvas(d, hoverIdx = -1) {
    const canvas = $('optionsIntradayCanvas');
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    const pad = { t: 18, r: 78, b: 24, l: 14 };
    const cw = w - pad.l - pad.r, ch = h - pad.t - pad.b;
    const bars = d.intraday_30m || [];
    const sg = d.sigma_gex || {};
    ctx.clearRect(0, 0, w, h);
    if (!bars.length) { ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '12px JetBrains Mono'; ctx.fillText('30분봉 데이터 없음', 20, 40); return; }

    const prices = bars.flatMap((b) => [b.h, b.l]);
    if (STATE.optOverlays.sigma && sg.upper_1s && sg.lower_1s) prices.push(sg.upper_1s, sg.lower_1s);
    if (STATE.optOverlays.gex1 && sg.gex_s1 && sg.gex_r1) prices.push(sg.gex_s1, sg.gex_r1);
    if (STATE.optOverlays.gex2 && sg.gex_s2 && sg.gex_r2) prices.push(sg.gex_s2, sg.gex_r2);
    const minP = Math.min(...prices) * 0.996, maxP = Math.max(...prices) * 1.004;
    const yOf = (p) => pad.t + ch - ((p - minP) / (maxP - minP || 1)) * ch;

    ctx.strokeStyle = getCssVar('--tl-border'); ctx.lineWidth = 0.7;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ch / 4) * i;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '10px JetBrains Mono';
      ctx.fillText(fmtPx(maxP - ((maxP - minP) / 4) * i), w - pad.r + 6, y + 3);
    }

    const drawH = (val, lbl, col, dashed = true) => {
      if (val == null || val < minP || val > maxP) return;
      const y = yOf(val);
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1.1; if (dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = col; ctx.font = '10px JetBrains Mono'; ctx.fillText(`${lbl} ${fmtPx(val)}`, pad.l + 4, y - 4);
      ctx.restore();
    };
    const tc = themeColors();
    if (STATE.optOverlays.sigma) { drawH(sg.upper_1s, '+1σ', tc.violet); drawH(sg.lower_1s, '-1σ', tc.violet); drawH(sg.anchor_price, 'ANCHOR', tc.muted); }
    if (STATE.optOverlays.gex1) { drawH(sg.gex_r1, 'GEX R1', tc.down, false); drawH(sg.gex_s1, 'GEX S1', tc.up, false); }
    if (STATE.optOverlays.zg) drawH(sg.zero_gamma, 'Zero Gamma', tc.amber);
    if (STATE.optOverlays.gex2) { drawH(sg.gex_r2, 'R2', tc.crimson); drawH(sg.gex_s2, 'S2', tc.blue); }

    const stepX = cw / Math.max(1, bars.length);
    if (STATE.optChartMode === 'line') {
      ctx.strokeStyle = getCssVar('--tl-text'); ctx.lineWidth = 1.8; ctx.beginPath();
      bars.forEach((b, i) => { const x = pad.l + (i + 0.5) * stepX, y = yOf(b.c); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
    } else {
      const bw = Math.max(2, stepX * 0.58);
      bars.forEach((b, i) => {
        const x = pad.l + (i + 0.5) * stepX, up = b.c >= b.o, col = up ? getCssVar('--tl-pos') : getCssVar('--tl-neg');
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, yOf(b.h)); ctx.lineTo(x, yOf(b.l)); ctx.stroke();
        const yT = yOf(Math.max(b.o, b.c)), yB = yOf(Math.min(b.o, b.c));
        ctx.fillRect(x - bw / 2, yT, bw, Math.max(1.5, yB - yT));
      });
    }

    if (hoverIdx >= 0 && hoverIdx < bars.length) {
      const hb = bars[hoverIdx];
      const hx = pad.l + (hoverIdx + 0.5) * stepX;
      const hy = yOf(hb.c);
      ctx.save();
      ctx.strokeStyle = getCssVar('--tl-stroke');
      ctx.lineWidth = 0.9;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, h - pad.b); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad.l, hy); ctx.lineTo(w - pad.r, hy); ctx.stroke();
      ctx.restore();
      const ro = $('optHoverReadout');
      if (ro) {
        ro.innerHTML = `<strong style="color:var(--tl-text);">${esc(hb.t)}</strong> · O ${fmtPx(hb.o)} · H ${fmtPx(hb.h)} · L ${fmtPx(hb.l)} · <strong class="${hb.c >= hb.o ? 'pos' : 'neg'}">C ${fmtPx(hb.c)}</strong> · Vol ${Number(hb.v || 0).toLocaleString()}`;
      }
    }

    if (!canvas.dataset.hoverBound) {
      canvas.dataset.hoverBound = '1';
      canvas.addEventListener('mousemove', (ev) => {
        const bRect = canvas.getBoundingClientRect();
        const mx = ev.clientX - bRect.left;
        const innerW = bRect.width - pad.l - pad.r;
        const idx = Math.floor(((mx - pad.l) / Math.max(1, innerW)) * bars.length);
        if (idx >= 0 && idx < bars.length) drawOptionsCanvas(d, idx);
      });
      canvas.addEventListener('mouseleave', () => {
        drawOptionsCanvas(d, -1);
        const ro = $('optHoverReadout');
        if (ro) ro.textContent = '차트 위에 마우스를 올리면 30분봉 OHLCV가 표시됩니다.';
      });
    }
  }

  function renderGexProfileSvg(prof, spot) {
    const el = $('qGexProfile');
    if (!el) return;
    if (!prof.length) { el.innerHTML = '<div class="muted" style="font-size:12px;">GEX 분포 없음</div>'; return; }
    const maxAbs = Math.max(...prof.map((p) => Math.abs(p.net_gex_m))) || 1;
    el.innerHTML = prof.map((p) => {
      const wPct = Math.max(2, (Math.abs(p.net_gex_m) / maxAbs) * 48);
      const pos = p.net_gex_m >= 0;
      const isNear = Math.abs(p.strike - spot) / spot < 0.015;
      return `
        <div class="mono" style="display:grid; grid-template-columns:66px 1fr 54px; align-items:center; gap:6px; font-size:10.5px; padding:2px 0; ${isNear ? 'color:var(--tl-text); font-weight:600;' : 'color:var(--tl-muted);'}">
          <span>${fmtPx(p.strike)}</span>
          <div style="position:relative; height:10px; background:var(--tl-bg); border-radius:2px;">
            <div style="position:absolute; left:50%; top:0; bottom:0; width:1px; background:var(--tl-border);"></div>
            <div style="position:absolute; top:1px; bottom:1px; border-radius:2px; background:${pos ? 'var(--tl-pos)' : 'var(--tl-neg)'}; ${pos ? `left:50%; width:${wPct}%;` : `right:50%; width:${wPct}%;`}"></div>
          </div>
          <span style="text-align:right; color:${pos ? 'var(--tl-pos)' : 'var(--tl-neg)'};">${p.net_gex_m > 0 ? '+' : ''}${p.net_gex_m.toFixed(1)}</span>
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // 4. TAB 03: GLOBAL MACRO & 13F SUPERINVESTORS
  // =========================================================================
  function renderMacroTab() {
    const m = STATE.macro || {};
    const reg = m.regime || { current_regime: 'GOLDILOCKS', trajectory_4m: [], playbook: {} };
    $('macroRegimeBadge').textContent = (reg.playbook && reg.playbook.label_ko) || reg.current_regime;

    const traj = reg.trajectory_4m || [];
    const W = 420, H = 220, cx = W / 2, cy = H / 2;
    const xOf = (gz) => Math.max(20, Math.min(W - 20, cx + gz * 85));
    const yOf = (iz) => Math.max(20, Math.min(H - 20, cy - iz * 48));
    const polyPts = traj.map((p) => `${xOf(p.growth_z).toFixed(1)},${yOf(p.inflation_z).toFixed(1)}`).join(' ');
    $('macroQuadrantSvg').innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px;">
        <line x1="${cx}" y1="12" x2="${cx}" y2="${H - 12}" stroke="var(--tl-border)" stroke-dasharray="3,3" />
        <line x1="12" y1="${cy}" x2="${W - 12}" y2="${cy}" stroke="var(--tl-border)" stroke-dasharray="3,3" />
        <text x="18" y="24" fill="var(--tl-crimson)" font-size="10" font-family="JetBrains Mono">STAGFLATION</text>
        <text x="${W - 95}" y="24" fill="var(--tl-amber)" font-size="10" font-family="JetBrains Mono">REFLATION</text>
        <text x="18" y="${H - 12}" fill="var(--tl-cyan)" font-size="10" font-family="JetBrains Mono">SLOWDOWN</text>
        <text x="${W - 102}" y="${H - 12}" fill="var(--tl-pos)" font-size="10" font-family="JetBrains Mono">GOLDILOCKS</text>
        ${polyPts ? `<polyline fill="none" stroke="var(--tl-stroke)" stroke-width="1.6" points="${polyPts}" />` : ''}
        ${traj.map((p, idx) => `<circle cx="${xOf(p.growth_z).toFixed(1)}" cy="${yOf(p.inflation_z).toFixed(1)}" r="${idx === traj.length - 1 ? 5.5 : 3.2}" fill="${idx === traj.length - 1 ? 'var(--tl-crimson)' : 'var(--tl-surface)'}" stroke="var(--tl-stroke)" stroke-width="1.3" /><text x="${(xOf(p.growth_z) + 7).toFixed(1)}" y="${(yOf(p.inflation_z) + 3).toFixed(1)}" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${p.month.slice(5)}</text>`).join('')}
      </svg>
    `;
    const pb = reg.playbook || {};
    $('macroPlaybookBox').innerHTML = `
      <div style="font-size:12.5px; margin-bottom:8px;">${esc(pb.summary_ko || '')}</div>
      <div class="chip-row" style="font-size:11px;">
        <span class="muted">선호:</span> ${(pb.overweight || []).map((s) => `<span class="badge pos">${esc(s)}</span>`).join('')}
        <span class="muted" style="margin-left:6px;">회피:</span> ${(pb.underweight || []).map((s) => `<span class="badge neg">${esc(s)}</span>`).join('')}
      </div>
    `;

    const yc = m.yield_curve || [];
    if (yc.length >= 2) {
      const vals = yc.flatMap((y) => [y.current, y.three_months_ago]);
      const minY = Math.min(...vals) - 0.25, maxY = Math.max(...vals) + 0.25;
      const sx = (i) => 36 + (i / (yc.length - 1)) * (W - 60);
      const sy = (v) => H - 30 - ((v - minY) / (maxY - minY || 1)) * (H - 54);
      $('yieldCurveSvg').innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px;">
          <polyline fill="none" stroke="var(--tl-muted)" stroke-width="1.3" stroke-dasharray="4,3" points="${yc.map((y, i) => `${sx(i).toFixed(1)},${sy(y.three_months_ago).toFixed(1)}`).join(' ')}" />
          <polyline fill="none" stroke="var(--tl-cyan)" stroke-width="2" points="${yc.map((y, i) => `${sx(i).toFixed(1)},${sy(y.current).toFixed(1)}`).join(' ')}" />
          ${yc.map((y, i) => `<circle cx="${sx(i).toFixed(1)}" cy="${sy(y.current).toFixed(1)}" r="3.5" fill="var(--tl-cyan)" /><text x="${sx(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="var(--tl-muted)" font-size="10" font-family="JetBrains Mono">${y.tenor}</text><text x="${sx(i).toFixed(1)}" y="${(sy(y.current) - 8).toFixed(1)}" text-anchor="middle" fill="var(--tl-text)" font-size="9.5" font-family="JetBrains Mono">${y.current.toFixed(2)}%</text>`).join('')}
        </svg>
      `;
    }
    const ind = m.indicators || {}, prox = m.market_proxies || {};
    $('macroSpreadStats').innerHTML = `
      <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11.5px; flex-wrap:wrap; gap:8px;">
        <span>Fed Funds: <strong style="color:var(--tl-text);">${ind.FEDFUNDS ? ind.FEDFUNDS.latest + '%' : '—'}</strong></span>
        <span>10Y-2Y: <strong style="color:var(--tl-text);">${ind.T10Y2Y ? ind.T10Y2Y.latest + '%' : '—'}</strong></span>
        <span>HY OAS: <strong style="color:var(--tl-text);">${ind.BAMLH0A0HYM2 ? ind.BAMLH0A0HYM2.latest + '%' : '—'}</strong></span>
        <span>VIX: <strong style="color:var(--tl-text);">${prox.vix ? prox.vix.latest : '—'}</strong> · DXY: <strong style="color:var(--tl-text);">${prox.dxy ? prox.dxy.latest : '—'}</strong></span>
      </div>
    `;
    const coreKeys = ['CPIAUCSL', 'PCEPILFE', 'UNRATE', 'PAYEMS', 'FEDFUNDS', 'M2SL'].filter((k) => ind[k]);
    const fallbackKeys = coreKeys.length ? coreKeys : Object.keys(ind).slice(0, 6);
    const cardList = [
      ...fallbackKeys.map((k) => { const v = ind[k]; return { title: v.name, main: v.yoy_pct != null ? `${v.yoy_pct > 0 ? '+' : ''}${v.yoy_pct}% YoY` : `${v.latest}${v.unit}`, sub: `기준일 ${v.as_of}`, spark: v.sparkline }; }),
      ...(prox.vix ? [{ title: 'CBOE VIX', main: String(prox.vix.latest), sub: `전일 ${prox.vix.prev}`, spark: prox.vix.sparkline }] : []),
      ...(prox.dxy ? [{ title: 'US Dollar (DXY)', main: String(prox.dxy.latest), sub: `전일 ${prox.dxy.prev}`, spark: prox.dxy.sparkline }] : []),
    ];
    $('macroIndicatorsGrid').innerHTML = cardList.map((c) => `
      <div class="card-sm">
        <div class="muted" style="font-size:11.5px;">${esc(c.title)}</div>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:6px;">
          <div><div class="mono" style="font-size:17px; font-weight:600;">${esc(c.main)}</div><div class="mono muted" style="font-size:10.5px;">${esc(c.sub)}</div></div>
          ${miniSparkSvg(c.spark, 88, 28, 'var(--tl-cyan)')}
        </div>
      </div>
    `).join('');
    renderGuruBoard();
  }

  function renderGuruBoard() {
    const gurus = (STATE.superinvestors && STATE.superinvestors.gurus) || [];
    const sel = $('guruSelect').value;
    const list = sel === 'ALL' ? gurus : [gurus[Number(sel)]].filter(Boolean);
    $('guruBoard').innerHTML = `<div class="grid-3">${list.map((g) => `
      <div class="card-sm">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px;">
          <div><strong style="font-size:14px;">${esc(g.name)}</strong><div class="muted" style="font-size:11.5px;">${esc(g.manager)} · ${esc(g.style || '')}</div></div>
          <span class="mono muted" style="font-size:10.5px;">${esc(g.filing_date || '')}</span>
        </div>
        <table class="tl-table">
          <thead><tr><th>티커</th><th>변동</th><th class="num">비중</th></tr></thead>
          <tbody>
            ${(g.positions || []).slice(0, 6).map((p) => `
              <tr class="clickable" onclick="window.TL.openQuote('${esc(p.ticker)}','insiders')">
                <td class="mono"><strong>${esc(p.ticker)}</strong></td>
                <td><span class="badge ${p.action === 'NEW' || p.action === 'ADDED' ? 'pos' : (p.action === 'SOLD_OUT' || p.action === 'REDUCED' ? 'neg' : '')}">${esc(p.action)}</span></td>
                <td class="num mono">${p.portfolio_weight_pct}%</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `).join('')}</div>`;
  }

  // =========================================================================
  // 5. TAB 04: PORTFOLIO SIDEBAR WORKSPACE (v8)
  // =========================================================================
  function computeWeeklyReturnMap(arr) {
    const out = new Map();
    if (!Array.isArray(arr) || arr.length < 2) return out;
    for (let i = 1; i < arr.length; i++) {
      if (arr[i - 1].c > 0 && arr[i].d) out.set(arr[i].d, (arr[i].c - arr[i - 1].c) / arr[i - 1].c);
    }
    return out;
  }
  function pearsonCorr(a, b) {
    let xaArr = [], xbArr = [];
    if (a instanceof Map && b instanceof Map) {
      a.forEach((va, dt) => { if (b.has(dt)) { xaArr.push(va); xbArr.push(b.get(dt)); } });
    } else {
      const n0 = Math.min(a.length, b.length);
      xaArr = a.slice(0, n0); xbArr = b.slice(0, n0);
    }
    const n = xaArr.length;
    if (n < 4) return 0;
    let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += xaArr[i]; mb += xbArr[i]; } ma /= n; mb /= n;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < n; i++) { const xa = xaArr[i] - ma, xb = xbArr[i] - mb; num += xa * xb; da += xa * xa; db += xb * xb; }
    const den = Math.sqrt(da * db); return den > 1e-12 ? num / den : 0;
  }

  // Smooth Organic Curved Snowflake Blob SVG (Catmull-Rom -> Cubic Bezier)
  function buildSnowflakeSvg(sf, size = 210, showLabels = true) {
    const axes = [
      { key: 'value', label: 'VALUE', rot: 0 },
      { key: 'future', label: 'FUTURE', rot: 72 },
      { key: 'past', label: 'PAST', rot: -36 },
      { key: 'health', label: 'HEALTH', rot: 36 },
      { key: 'dividend', label: 'DIVIDEND', rot: -72 },
    ];
    const cx = size / 2, cy = size / 2;
    const maxR = showLabels ? size * 0.36 : size * 0.43;
    const pt = (idx, frac) => {
      const ang = (-90 + idx * 72) * (Math.PI / 180);
      return { x: cx + maxR * frac * Math.cos(ang), y: cy + maxR * frac * Math.sin(ang) };
    };
    const total = Number(sf.total || 0);
    const tc = themeColors();
    const fillCol = total >= 22 ? tc.up : (total >= 15 ? tc.amber : (total >= 10 ? tc.blue : tc.down));

    // Dark concentric rings matching image_a7cebb & image_a7d242
    const rings = [1.0, 0.72, 0.44].map((fr, idx) =>
      `<circle cx="${cx}" cy="${cy}" r="${(maxR * fr).toFixed(1)}" fill="${idx === 0 ? 'rgba(255,255,255,0.03)' : 'none'}" stroke="var(--tl-border)" stroke-width="${idx === 0 ? (showLabels ? 11 : 4) : 1.1}" opacity="${idx === 0 ? 0.55 : 0.7}" />`
    ).join('');
    const spokes = axes.map((_, i) => {
      const p = pt(i, 1.0);
      return `<line x1="${cx}" y1="${cy}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="var(--tl-bg)" stroke-width="${showLabels ? 1.5 : 0.8}" opacity="0.7" />`;
    }).join('');

    // Compute smooth closed Catmull-Rom spline path around 5 data points
    const pts = axes.map((a, i) => {
      const v = Math.max(0.9, Math.min(6, Number(sf[a.key] || 0))) / 6.0;
      return pt(i, v);
    });
    const n = pts.length;
    let dPath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      dPath += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    dPath += ' Z';

    const labels = showLabels ? axes.map((a, i) => {
      const p = pt(i, 1.14);
      return `<text x="${p.x.toFixed(1)}" y="${(p.y + 3).toFixed(1)}" text-anchor="middle" fill="var(--tl-text)" font-size="8.5" font-weight="600" letter-spacing="0.06em" font-family="JetBrains Mono" transform="rotate(${a.rot} ${p.x.toFixed(1)} ${p.y.toFixed(1)})">${a.label}</text>`;
    }).join('') : '';

    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block; margin:0 auto;">
        ${rings}${spokes}
        <path d="${dPath}" fill="${fillCol}" fill-opacity="0.72" stroke="${fillCol}" stroke-width="${showLabels ? 2.2 : 1.3}" />
        ${labels}
      </svg>
    `;
  }

  function buildDonutSvg(items, centerTitle, centerVal) {
    const tc = themeColors();
    const palette = [tc.blue, tc.up, tc.amber, tc.violet, tc.crimsonBright, tc.down, tc.muted, tc.textSub];
    const total = items.reduce((a, b) => a + b.value, 0) || 1;
    const r = 64, circ = 2 * Math.PI * r;
    let offset = 0;
    const segs = items.map((it, idx) => {
      const pct = it.value / total, len = pct * circ, col = palette[idx % palette.length];
      const svgSeg = `<circle cx="85" cy="85" r="${r}" fill="none" stroke="${col}" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 85 85)" />`;
      offset += len;
      return { ...it, pct: pct * 100, col, svgSeg };
    });
    return `
      <div class="donut-wrap">
        <svg width="170" height="170" viewBox="0 0 170 170">
          <circle cx="85" cy="85" r="${r}" fill="none" stroke="var(--tl-border)" stroke-width="22" />
          ${segs.map((s) => s.svgSeg).join('')}
          <text x="85" y="81" text-anchor="middle" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${esc(centerTitle)}</text>
          <text x="85" y="98" text-anchor="middle" fill="var(--tl-text)" font-size="14" font-weight="600" font-family="JetBrains Mono">${esc(centerVal)}</text>
        </svg>
        <div class="donut-legend">
          ${segs.slice(0, 7).map((s) => `<div class="donut-leg-row"><span style="display:flex; align-items:center;"><span class="donut-swatch" style="background:${s.col};"></span>${esc(s.label)}</span><span class="mono"><strong>${s.pct.toFixed(1)}%</strong></span></div>`).join('')}
        </div>
      </div>
    `;
  }

  function computePortfolioModel() {
    const snapMap = Object.fromEntries((STATE.snapshot.tickers || []).map((t) => [t.ticker, t]));
    const seriesMap = (STATE.portfolioSeries && STATE.portfolioSeries.series) || {};
    const rfAnnual = ((STATE.macro && STATE.macro.us10y_yield) || 4.25) / 100;

    let totalVal = 0, totalCost = 0, totalDivUsd = 0, dayPnlUsd = 0;
    let riskChecksTotal = 0, rewardChecksTotal = 0;

    const enriched = STATE.portfolio.map((h) => {
      const s = snapMap[h.ticker];
      const ov = STATE.valOverrides[h.ticker];
      const px = s ? s.price : h.avg, val = px * h.qty, cost = h.avg * h.qty;
      const chg1dPct = (s && s.change_pct) || 0;
      const chg1dUsd = val - val / (1 + chg1dPct / 100);
      const pnlUsd = val - cost, pnlPct = cost > 0 ? ((val / cost) - 1) * 100 : 0;
      const divY = (s && s.dividend_yield_pct) || 0, divUsd = val * (divY / 100);
      totalVal += val; totalCost += cost; totalDivUsd += divUsd; dayPnlUsd += chg1dUsd;

      let gexAlert = '—';
      if (s && s.gex_s1 && Math.abs(px - s.gex_s1) / px <= 0.045) gexAlert = `S1 근접 (${fmtPx(s.gex_s1)})`;
      else if (s && s.gex_r1 && Math.abs(px - s.gex_r1) / px <= 0.045) gexAlert = `R1 근접 (${fmtPx(s.gex_r1)})`;

      const sf = (s && s.snowflake) || { value: 3, future: 3, past: 3, health: 4, dividend: 1, total: 14 };
      const iv = ov ? ov.intrinsic_value : (s && s.intrinsic_value);
      const mos = ov ? ov.margin_of_safety_pct : (s && s.margin_of_safety_pct);

      // Count Risks & Rewards per holding
      if (s && s.falsification_status === 'TRIGGERED') riskChecksTotal += (s.falsification_triggers || 1);
      if (s && s.gamma_regime === 'SHORT_GAMMA') riskChecksTotal += 1;
      if (mos != null && mos <= -15) riskChecksTotal += 1;
      if (mos != null && mos >= 15) rewardChecksTotal += 2;
      if (s && s.sigma_gex_confluence) rewardChecksTotal += 1;
      if ((s && s.roic_pct) >= 18) rewardChecksTotal += 1;
      if (sf.health >= 4) rewardChecksTotal += 1;

      return { ...h, snap: s, name: (s && s.name) || h.ticker, px, val, cost, chg1dPct, chg1dUsd, pnlUsd, pnlPct, divY, divUsd, gexAlert, sf, iv, mos, sector: (s && s.sector) || 'Other' };
    });

    enriched.forEach((e) => { e.weight = totalVal > 0 ? (e.val / totalVal) : 0; });
    enriched.sort((a, b) => b.val - a.val);

    const portSf = { value: 0, future: 0, past: 0, health: 0, dividend: 0 };
    enriched.forEach((e) => { Object.keys(portSf).forEach((k) => { portSf[k] += (e.sf[k] || 0) * e.weight; }); });
    Object.keys(portSf).forEach((k) => { portSf[k] = Number(portSf[k].toFixed(1)); });
    portSf.total = Number((portSf.value + portSf.future + portSf.past + portSf.health + portSf.dividend).toFixed(1));

    // Build 52-week date-aligned stacked dollar value history per holding
    const spySeries = seriesMap['SPY'] || [], qqqSeries = seriesMap['QQQ'] || [];
    const nPts = Math.max(2, spySeries.length || 52);
    const dates = spySeries.length ? spySeries.map((x) => x.d) : Array.from({ length: nPts }, (_, i) => `W${i + 1}`);
    const holdingValueSeries = enriched.map((e) => {
      const sArr = seriesMap[e.ticker];
      if (sArr && sArr.length >= 2) {
        const byDate = new Map(sArr.map((p) => [p.d, p.c]));
        let lastKnown = sArr[0].c;
        let matched = 0;
        const aligned = dates.map((dt) => {
          if (byDate.has(dt)) { lastKnown = byDate.get(dt); matched += 1; }
          return lastKnown * e.qty;
        });
        if (matched >= 2) return aligned;
      }
      return Array.from({ length: nPts }, (_, i) => e.cost + (e.val - e.cost) * (i / Math.max(1, nPts - 1)));
    });
    const totalValSeries = Array.from({ length: nPts }, (_, i) => holdingValueSeries.reduce((acc, arr) => acc + arr[i], 0));

    // Date-aligned Weekly returns & Risk metrics
    const spyRetMap = computeWeeklyReturnMap(spySeries);
    const spyDates = Array.from(spyRetMap.keys());
    const nW = spyDates.length;
    const retLookup = {};
    enriched.forEach((e) => {
      const m = computeWeeklyReturnMap(seriesMap[e.ticker]);
      if (m.size >= 4) retLookup[e.ticker] = m;
    });
    const portRets = [], spyRets = [];
    for (let i = 0; i < nW; i++) {
      const dt = spyDates[i];
      let rSum = 0, wSum = 0;
      enriched.forEach((e) => {
        const m = retLookup[e.ticker];
        if (m && m.has(dt)) { rSum += e.weight * m.get(dt); wSum += e.weight; }
      });
      portRets.push(wSum > 0 ? rSum / wSum : 0);
      spyRets.push(spyRetMap.get(dt) || 0);
    }
    let eq = [100], peak = 100, mdd = 0;
    portRets.forEach((r) => { const nxt = eq[eq.length - 1] * (1 + r); eq.push(nxt); if (nxt > peak) peak = nxt; const dd = (nxt / peak - 1) * 100; if (dd < mdd) mdd = dd; });
    const meanW = portRets.reduce((a, b) => a + b, 0) / Math.max(1, portRets.length);
    const varW = portRets.reduce((a, b) => a + Math.pow(b - meanW, 2), 0) / Math.max(1, portRets.length - 1);
    const annVol = Math.sqrt(varW) * Math.sqrt(52) * 100;
    const rawTotalFactor = eq[eq.length - 1] / 100;
    const annRet = nW > 0 ? (Math.pow(Math.max(0.01, rawTotalFactor), 52 / nW) - 1) * 100 : 0;
    const sharpe = annVol > 0 ? (annRet / 100 - rfAnnual) / (annVol / 100) : 0;
    let cov = 0, varSpy = 0; const meanSpy = spyRets.reduce((a, b) => a + b, 0) / Math.max(1, spyRets.length);
    for (let i = 0; i < nW; i++) { cov += (portRets[i] - meanW) * (spyRets[i] - meanSpy); varSpy += Math.pow(spyRets[i] - meanSpy, 2); }
    const beta = varSpy > 1e-12 ? cov / varSpy : 1.0;

    const eqWithMos = enriched.filter((e) => e.mos != null);
    const wMos = eqWithMos.length ? eqWithMos.reduce((a, b) => a + b.mos * b.weight, 0) / eqWithMos.reduce((a, b) => a + b.weight, 0) : null;

    // One-line Portfolio Snowflake Summary
    let sfSentence = '균형 잡힌 포트폴리오 구조입니다.';
    if (portSf.past >= 4.2 && portSf.value >= 3.8) sfSentence = '견조한 과거 실적과 저평가 안전마진을 겸비한 포트폴리오입니다.';
    else if (portSf.future >= 4.2) sfSentence = '높은 성장 기대와 AI·테크 모멘텀 중심의 성장형 포트폴리오입니다.';
    else if (portSf.health >= 4.5) sfSentence = '탄탄한 재무 건전성과 현금흐름 방어력이 돋보이는 포트폴리오입니다.';

    return {
      enriched, totalVal, totalCost, totalPnlUsd: totalVal - totalCost,
      totalPnlPct: totalCost > 0 ? ((totalVal / totalCost) - 1) * 100 : 0,
      dayPnlUsd, dayPnlPct: totalVal > 0 ? (dayPnlUsd / totalVal) * 100 : 0,
      totalDivUsd, portDivYield: totalVal > 0 ? (totalDivUsd / totalVal) * 100 : 0,
      portSf, sfSentence, riskChecksTotal, rewardChecksTotal, wMos,
      dates, holdingValueSeries, totalValSeries, eq, spySeries, qqqSeries, retLookup,
      annVol, annRet, sharpe, mdd, beta, rfAnnual,
    };
  }

  function buildStackedValueSvg(pm) {
    const tfSlices = { '1M': 5, '3M': 13, 'YTD': 38, '1Y': 52, 'All': 52 };
    const nTake = Math.min(pm.totalValSeries.length, tfSlices[STATE.portTf] || 52);
    const startIdx = Math.max(0, pm.totalValSeries.length - nTake);
    const W = 680, H = 195, padL = 54, padR = 12, padT = 12, padB = 22;
    const cw = W - padL - padR, ch = H - padT - padB;

    const tc = themeColors();
    if (STATE.portChartTab === 'perf') {
      const norm = (arr) => (!arr.length ? [] : arr.map((v) => (v / arr[0]) * 100));
      const pEq = norm(pm.totalValSeries.slice(startIdx));
      const sEq = norm((pm.spySeries || []).slice(startIdx).map((x) => x.c));
      const qEq = norm((pm.qqqSeries || []).slice(startIdx).map((x) => x.c));
      const allV = [...pEq, ...sEq, ...qEq];
      const minV = Math.min(...allV) - 2, maxV = Math.max(...allV) + 2;
      const xOf = (i, len) => padL + (i / Math.max(1, len - 1)) * cw;
      const yOf = (v) => padT + ch - ((v - minV) / (maxV - minV || 1)) * ch;
      const mkL = (arr) => arr.map((v, i) => `${xOf(i, arr.length).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
      return `
        <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
          ${[0, 0.5, 1].map((f) => { const v = maxV - (maxV - minV) * f, y = yOf(v); return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${tc.border}" stroke-width="0.7"/><text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="${tc.muted}" font-size="9.5" font-family="JetBrains Mono">${(v - 100 >= 0 ? '+' : '') + (v - 100).toFixed(0)}%</text>`; }).join('')}
          ${sEq.length ? `<polyline fill="none" stroke="${tc.muted}" stroke-width="1.3" stroke-dasharray="4,3" points="${mkL(sEq)}" />` : ''}
          ${qEq.length ? `<polyline fill="none" stroke="${tc.blue}" stroke-width="1.6" points="${mkL(qEq)}" />` : ''}
          <polyline fill="none" stroke="${tc.up}" stroke-width="2.2" points="${mkL(pEq)}" />
        </svg>
      `;
    }

    // Value Over Time: Stacked Area Chart or Combined Area (Dynamic --ob-* Tokens)
    const stackColors = [tc.violet, tc.blue, tc.up, tc.amber, tc.crimson, tc.muted];
    const sliceTot = pm.totalValSeries.slice(startIdx);
    const maxY = Math.max(...sliceTot, pm.totalCost) * 1.08 || 1;
    const xOf = (i) => padL + (i / Math.max(1, sliceTot.length - 1)) * cw;
    const yOf = (v) => padT + ch - (v / maxY) * ch;

    let areasSvg = '';
    if (STATE.portStackMode === 'stacked' && pm.holdingValueSeries.length) {
      const layers = pm.holdingValueSeries.slice(0, 5);
      if (pm.holdingValueSeries.length > 5) {
        const rest = pm.holdingValueSeries.slice(5);
        layers.push(Array.from({ length: pm.totalValSeries.length }, (_, i) => rest.reduce((acc, a) => acc + (a[i] || 0), 0)));
      }
      const cum = new Array(sliceTot.length).fill(0);
      layers.forEach((arr, sIdx) => {
        const sl = arr.slice(startIdx);
        const top = sl.map((v, i) => cum[i] + v);
        const topPts = top.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
        const botPts = cum.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).reverse().join(' ');
        areasSvg += `<polygon points="${topPts} ${botPts}" fill="${stackColors[sIdx % stackColors.length]}" fill-opacity="0.72" />`;
        for (let i = 0; i < cum.length; i++) cum[i] = top[i];
      });
    } else {
      const topPts = sliceTot.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
      const botPts = `${xOf(sliceTot.length - 1).toFixed(1)},${(padT + ch).toFixed(1)} ${xOf(0).toFixed(1)},${(padT + ch).toFixed(1)}`;
      areasSvg = `<polygon points="${topPts} ${botPts}" fill="${tc.up}" fill-opacity="0.22" /><polyline fill="none" stroke="${tc.up}" stroke-width="2" points="${topPts}" />`;
    }
    const costY = yOf(pm.totalCost);
    const dSlice = pm.dates.slice(startIdx);
    const tickIdxs = [0, Math.floor(dSlice.length / 2), dSlice.length - 1];

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
        ${[0, 0.33, 0.66, 1].map((f) => { const v = maxY * (1 - f), y = yOf(v); return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${tc.border}" stroke-width="0.7"/><text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="${tc.muted}" font-size="9.5" font-family="JetBrains Mono">${fmtMoneyCompact(v)}</text>`; }).join('')}
        ${areasSvg}
        <line x1="${padL}" y1="${costY.toFixed(1)}" x2="${W - padR}" y2="${costY.toFixed(1)}" stroke="${tc.text}" stroke-width="1.3" stroke-dasharray="4,3" opacity="0.85" />
        ${tickIdxs.map((idx, tPos) => `<text x="${xOf(idx).toFixed(1)}" y="${H - 5}" text-anchor="${tPos === 0 ? 'start' : (tPos === tickIdxs.length - 1 ? 'end' : 'middle')}" fill="${tc.muted}" font-size="9.5" font-family="JetBrains Mono">${esc((dSlice[idx] || '').slice(0, 7))}</text>`).join('')}
      </svg>
    `;
  }

  function renderPortfolioTab() {
    const pm = computePortfolioModel();
    if (STATE.selectedHoldingTicker === undefined && pm.enriched.length) {
      STATE.selectedHoldingTicker = pm.enriched[0].ticker;
    } else if (STATE.selectedHoldingTicker !== null && STATE.selectedHoldingTicker !== undefined && !pm.enriched.some((e) => e.ticker === STATE.selectedHoldingTicker)) {
      STATE.selectedHoldingTicker = pm.enriched.length ? pm.enriched[0].ticker : null;
    }

    // Count Updates (Falsification triggers + GEX proximity + Confluences)
    const portUpdates = [];
    pm.enriched.forEach((e) => {
      if (e.snap && e.snap.falsification_status === 'TRIGGERED') portUpdates.push({ ticker: e.ticker, level: 'crimson', tag: 'FALSIFICATION 기각', text: `${e.ticker} 정량 기각 조건 ${e.snap.falsification_triggers}건 발동` });
      if (e.gexAlert !== '—') portUpdates.push({ ticker: e.ticker, level: 'violet', tag: 'GEX 지지/저항 근접', text: `${e.ticker} 현재가 ${fmtPx(e.px)} · ${e.gexAlert}` });
      if (e.snap && e.snap.sigma_gex_confluence) portUpdates.push({ ticker: e.ticker, level: 'pos', tag: '1σ+GEX 중첩', text: `${e.ticker} 주간 -1σ 하단과 GEX S1 지지선 중첩` });
    });
    const updBadge = $('portUpdatesBadge');
    if (updBadge) updBadge.textContent = String(portUpdates.length);

    // 1. Compact Sticky Left Sidebar (Total Value + Curved Snowflake + Risk/Reward) — NEVER blocks right stage!
    const sbEl = $('portSidebarSummary');
    if (sbEl) {
      sbEl.innerHTML = `
        <div>
          <div class="section-kicker" style="display:flex; justify-content:space-between; align-items:center;">
            <span>MY TRUTHLINE</span>
            <span class="badge pos">${pm.enriched.length}종목</span>
          </div>
          <div class="mono" style="font-size:24px; font-weight:700; margin-top:6px; line-height:1.1;">${fmtMoneyCompact(pm.totalVal)}</div>
          <div class="mono" style="display:flex; justify-content:space-between; font-size:11.5px; margin-top:6px;">
            <span class="${pm.dayPnlUsd >= 0 ? 'pos' : 'neg'}">1D ${fmtPct(pm.dayPnlPct)}</span>
            <span class="${pm.totalPnlUsd >= 0 ? 'pos' : 'neg'}">총 ${fmtPct(pm.totalPnlPct)}</span>
          </div>
          <div style="margin:10px 0 6px;">${buildSnowflakeSvg(pm.portSf, 168, true)}</div>
          <div style="font-size:12px; color:var(--tl-muted); line-height:1.45; margin-bottom:10px;">${esc(pm.sfSentence)}</div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="mono muted" style="font-size:11px;">Snowflake <strong style="color:var(--tl-text);">${pm.portSf.total}/30</strong></span>
            <div class="chip-row">
              <span class="rr-pill risk" style="padding:2px 8px; font-size:11px;">! ${pm.riskChecksTotal}</span>
              <span class="rr-pill reward" style="padding:2px 8px; font-size:11px;">★ ${pm.rewardChecksTotal}</span>
            </div>
          </div>
        </div>
      `;
    }

    document.querySelectorAll('#swsSubtabBar .port-side-btn').forEach((b) => b.classList.toggle('active', b.dataset.ptab === STATE.activePortSubtab));

    const body = $('swsPortfolioBody');
    const sub = STATE.activePortSubtab;

    // --- Subtab 1: HOLDINGS (5 Return Cards + Card-Row List + Sticky Right Inspector Drawer, image_a7d16c) ---
    if (sub === 'holdings') {
      const selItem = pm.enriched.find((e) => e.ticker === STATE.selectedHoldingTicker) || null;
      let drawerHtml = '';
      if (selItem) {
        const s = selItem.snap || {};
        const savedNote = localStorage.getItem('tl_holding_note_' + selItem.ticker) || '';
        const dTab = STATE.drawerTab;
        let dContent = '';
        if (dTab === 'overview') {
          dContent = `
            <div class="card-sm" style="margin-bottom:12px; background:var(--tl-bg);">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <span class="section-kicker">IMPORTANT SIGNALS</span>
                <button class="ind-link" style="margin:0;" onclick="window.TL.openQuote('${esc(selItem.ticker)}','summary')">풀 리포트 →</button>
              </div>
              <div style="font-size:12.5px; line-height:1.55;">
                주간 옵션 <strong>${fmtZ(s.z_score)}</strong> (${esc(s.gamma_regime || 'N/A')}) · GEX S1 ${fmtPx(s.gex_s1)} / R1 ${fmtPx(s.gex_r1)}<br/>
                다모다란 안전마진 <strong class="${selItem.mos >= 15 ? 'pos' : (selItem.mos <= -15 ? 'neg' : '')}">${selItem.mos != null ? fmtPct(selItem.mos) : '—'}</strong> · 기각판정 ${falsifBadgeHtml(s.falsification_status, s.falsification_triggers)}
              </div>
            </div>

            <div class="card-sm" style="margin-bottom:12px; background:var(--tl-bg);">
              <div class="section-kicker" style="margin-bottom:6px;">MY NOTES</div>
              <textarea id="drawerNoteInput" class="tl-input" rows="2" style="width:100%; resize:vertical; font-size:12px;" placeholder="이 보유 종목에 대한 매매 메모...">${esc(savedNote)}</textarea>
              <div style="margin-top:6px; text-align:right;"><button id="drawerSaveNoteBtn" class="tl-btn" type="button" onclick="window.TL.saveDrawerNote('${esc(selItem.ticker)}')">메모 저장</button></div>
            </div>

            <div class="card-sm" style="background:var(--tl-bg);">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
                <div>
                  <div class="section-kicker">SNOWFLAKE ANALYSIS</div>
                  <div class="mono" style="font-size:15px; font-weight:600; margin-top:6px;">${selItem.sf.total} / 30</div>
                  <div class="muted" style="font-size:11.5px; margin-top:4px;">${esc(selItem.sector)}</div>
                </div>
                ${buildSnowflakeSvg(selItem.sf, 128, true)}
              </div>
              <div class="mono" style="display:grid; grid-template-columns:repeat(4,1fr); gap:6px; margin-top:10px; padding-top:10px; border-top:1px solid var(--tl-border); font-size:11px;">
                <div><span class="muted">PE</span><br/><strong>${s.pe ? s.pe.toFixed(1) + 'x' : '—'}</strong></div>
                <div><span class="muted">ROIC</span><br/><strong>${s.roic_pct ? s.roic_pct.toFixed(0) + '%' : '—'}</strong></div>
                <div><span class="muted">YoY</span><br/><strong>${s.revenue_yoy_pct != null ? fmtPct(s.revenue_yoy_pct, false) : '—'}</strong></div>
                <div><span class="muted">Div</span><br/><strong>${selItem.divY.toFixed(1)}%</strong></div>
              </div>
            </div>
          `;
        } else if (dTab === 'holding') {
          dContent = `
            <div class="mono" style="display:flex; flex-direction:column; gap:8px; font-size:12.5px;">
              <div style="display:flex; justify-content:space-between;"><span class="muted">보유 수량</span><strong>${selItem.qty}</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">평균 매입가</span><strong>${fmtPx(selItem.avg)}</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">현재 주가</span><strong>${fmtPx(selItem.px)}</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">평가 금액</span><strong>${fmtMoneyCompact(selItem.val)} (${(selItem.weight * 100).toFixed(1)}%)</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">평가 손익</span><strong class="${selItem.pnlUsd >= 0 ? 'pos' : 'neg'}">${selItem.pnlUsd >= 0 ? '+' : ''}${fmtMoneyCompact(selItem.pnlUsd)} (${fmtPct(selItem.pnlPct)})</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">예상 연 배당금</span><strong class="pos">${fmtMoneyCompact(selItem.divUsd)}</strong></div>
            </div>
          `;
        } else {
          dContent = `
            <div class="falsification-box">
              <div class="falsification-kicker"><span>FALSIFICATION</span>${falsifBadgeHtml(s.falsification_status, s.falsification_triggers)}</div>
              <p style="font-size:12.5px; margin:8px 0;">GEX 근접: ${esc(selItem.gexAlert)} · 1σ+GEX 중첩: ${s.sigma_gex_confluence ? '예' : '아니오'}</p>
              <button class="tl-btn crimson-btn" type="button" onclick="window.TL.openQuote('${esc(selItem.ticker)}','narrative')">상세 기각 체크리스트 열기 →</button>
            </div>
          `;
        }

        drawerHtml = `
          <aside class="sws-drawer">
            <div style="display:flex; justify-content:space-between; align-items:flex-start;">
              <div>
                <strong class="mono" style="font-size:16px;">${esc(selItem.ticker)}</strong>
                <span class="mono" style="margin-left:6px; font-size:14px;">${fmtPx(selItem.px)}</span>
                <div class="muted" style="font-size:11.5px; margin-top:2px;">${esc(selItem.name)}</div>
              </div>
              <button class="tl-btn" type="button" onclick="window.TL.selectHolding(null)" style="padding:3px 8px;">✕</button>
            </div>
            <div class="sws-drawer-tabs">
              <button class="sws-drawer-tab ${dTab === 'overview' ? 'active' : ''}" type="button" onclick="window.TL.setDrawerTab('overview')">Overview</button>
              <button class="sws-drawer-tab ${dTab === 'holding' ? 'active' : ''}" type="button" onclick="window.TL.setDrawerTab('holding')">Holding</button>
              <button class="sws-drawer-tab ${dTab === 'falsif' ? 'active' : ''}" type="button" onclick="window.TL.setDrawerTab('falsif')">Falsification</button>
            </div>
            ${dContent}
          </aside>
        `;
      }

      body.innerHTML = `
        <!-- 5 Return Breakdown Cards (image_a7d16c top row) -->
        <div class="sws-return-strip">
          <div class="sws-ret-card ${pm.totalPnlUsd >= 0 ? 'tint-pos' : 'tint-neg'}">
            <div class="sws-ret-title"><span>Unrealized Returns</span><span>ⓘ</span></div>
            <div class="sws-ret-val">${pm.totalPnlUsd >= 0 ? '+' : ''}${fmtMoneyCompact(pm.totalPnlUsd)}</div>
            <div class="sws-ret-sub ${pm.totalPnlPct >= 0 ? 'pos' : 'neg'}">${fmtPct(pm.totalPnlPct)}</div>
          </div>
          <div class="sws-ret-card">
            <div class="sws-ret-title"><span>Cost Basis</span><span>ⓘ</span></div>
            <div class="sws-ret-val">${fmtMoneyCompact(pm.totalCost)}</div>
            <div class="sws-ret-sub muted">${pm.enriched.length} active positions</div>
          </div>
          <div class="sws-ret-card tint-pos">
            <div class="sws-ret-title"><span>Estimated Dividends</span><span>ⓘ</span></div>
            <div class="sws-ret-val">${fmtMoneyCompact(pm.totalDivUsd)} <span class="muted" style="font-size:12px;">/yr</span></div>
            <div class="sws-ret-sub pos">${pm.portDivYield.toFixed(2)}% Yield</div>
          </div>
          <div class="sws-ret-card ${pm.mdd <= -15 ? 'tint-neg' : ''}">
            <div class="sws-ret-title"><span>Risk (MDD / Beta)</span><span>ⓘ</span></div>
            <div class="sws-ret-val neg">${pm.mdd.toFixed(1)}%</div>
            <div class="sws-ret-sub muted">β ${pm.beta.toFixed(2)} · Vol ${pm.annVol.toFixed(1)}%</div>
          </div>
          <div class="sws-ret-card ${pm.wMos >= 10 ? 'tint-pos' : (pm.wMos <= -10 ? 'tint-neg' : '')}">
            <div class="sws-ret-title"><span>Weighted DCF MoS</span><span>ⓘ</span></div>
            <div class="sws-ret-val">${pm.wMos != null ? fmtPct(pm.wMos) : '—'}</div>
            <div class="sws-ret-sub muted">Damodaran Fair Value</div>
          </div>
        </div>

        <!-- Value Over Time / Performance vs Market Chart (Only inside Holdings, Collapsible!) -->
        <div class="sws-chart-card" style="margin-bottom:16px; padding:16px 20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:${STATE.portChartCollapsed ? '0' : '12px'};">
            <div class="chip-row">
              <div class="sws-pill-switch">
                <button class="${STATE.portChartTab === 'value' ? 'active' : ''}" type="button" onclick="window.TL.setPortChart('tab','value')">Value Over Time</button>
                <button class="${STATE.portChartTab === 'perf' ? 'active' : ''}" type="button" onclick="window.TL.setPortChart('tab','perf')">Performance Vs Market</button>
              </div>
              ${STATE.portChartTab === 'value' && !STATE.portChartCollapsed ? `
                <div class="sws-pill-switch">
                  <button class="${STATE.portStackMode === 'stacked' ? 'active' : ''}" type="button" onclick="window.TL.setPortChart('stack','stacked')">Stacked</button>
                  <button class="${STATE.portStackMode === 'combined' ? 'active' : ''}" type="button" onclick="window.TL.setPortChart('stack','combined')">Combined</button>
                </div>
              ` : ''}
            </div>
            <div class="chip-row">
              ${!STATE.portChartCollapsed ? `<div class="sws-pill-switch">${['1M', '3M', 'YTD', '1Y', 'All'].map((tf) => `<button class="${STATE.portTf === tf ? 'active' : ''}" type="button" onclick="window.TL.setPortChart('tf','${tf}')">${tf}</button>`).join('')}</div>` : ''}
              <button class="tl-btn" type="button" onclick="window.TL.togglePortChart()">${STATE.portChartCollapsed ? '▼ 차트 펼치기' : '▲ 차트 접기'}</button>
            </div>
          </div>
          ${!STATE.portChartCollapsed ? `
            <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11.5px; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
              <span><strong style="color:var(--ob-up);">━ Portfolio ${fmtMoneyCompact(pm.totalVal)}</strong> · <strong style="color:var(--tl-text);">━ Cost ${fmtMoneyCompact(pm.totalCost)}</strong></span>
              <span>1Y ${fmtPct(pm.annRet)} · Sharpe ${pm.sharpe.toFixed(2)} · β ${pm.beta.toFixed(2)}</span>
            </div>
            ${buildStackedValueSvg(pm)}
          ` : ''}
        </div>

        <!-- Holdings Card-Row Table + Sticky Right Inspector Drawer -->
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <strong style="font-size:16px;">Holdings</strong>
            <span class="badge">${pm.enriched.length}</span>
          </div>
          <span class="mono muted" style="font-size:11px;">행 클릭 → 우측 인스펙터 · 더블클릭 → 종목 풀페이지</span>
        </div>

        <div class="sws-holdings-split ${selItem ? '' : 'no-drawer'}">
          <div>
            <div class="sws-h-head">
              <span>Symbol</span><span>Last Price</span><span>Fair Value</span><span>1D % Return</span><span>Total Return</span><span style="text-align:right;">Value / Cost</span>
            </div>
            ${pm.enriched.map((e) => {
              const valLabel = e.mos != null
                ? `<div class="mono ${e.mos >= 0 ? 'pos' : 'neg'}" style="font-size:11px;">${Math.abs(e.mos).toFixed(1)}% ${e.mos >= 0 ? 'undervalued' : 'overvalued'}</div>`
                : `<div class="mono muted" style="font-size:11px;">${fmtZ(e.snap && e.snap.z_score)}</div>`;
              return `
                <div class="sws-h-row ${STATE.selectedHoldingTicker === e.ticker ? 'selected' : ''}"
                     onclick="window.TL.selectHolding('${esc(e.ticker)}')"
                     ondblclick="window.TL.openQuote('${esc(e.ticker)}','summary')">
                  <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                    <div style="flex-shrink:0;">${buildSnowflakeSvg(e.sf, 40, false)}</div>
                    <div style="min-width:0;">
                      <strong class="mono" style="color:var(--ob-text); font-size:13.5px;">${esc(e.ticker)}</strong>
                      <div class="muted" style="font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(e.name)}</div>
                    </div>
                  </div>
                  <div>
                    <div class="mono" style="font-weight:600;">${fmtPx(e.px)}</div>
                    ${valLabel}
                  </div>
                  <div class="mono" style="font-weight:500;">${e.iv ? fmtPx(e.iv) : '—'}</div>
                  <div>
                    <div class="mono ${e.chg1dPct >= 0 ? 'pos' : 'neg'}">${fmtPct(e.chg1dPct)}</div>
                    <div class="mono muted" style="font-size:11px;">${e.chg1dUsd >= 0 ? '+' : ''}${fmtMoneyCompact(e.chg1dUsd)}</div>
                  </div>
                  <div>
                    <div class="mono ${e.pnlPct >= 0 ? 'pos' : 'neg'}" style="font-weight:600;">${fmtPct(e.pnlPct)}</div>
                    <div class="mono muted" style="font-size:11px;">${e.pnlUsd >= 0 ? '+' : ''}${fmtMoneyCompact(e.pnlUsd)}</div>
                  </div>
                  <div style="text-align:right;">
                    <div class="mono" style="font-weight:600;">${fmtMoneyCompact(e.val)}</div>
                    <div class="mono muted" style="font-size:11px;">${fmtMoneyCompact(e.cost)}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          ${drawerHtml}
        </div>
      `;
      return;
    }

    // --- Subtab 2: ANALYSIS (Donuts + Snowflake Breakdown + Correlation Matrix + Risk Checks) ---
    if (sub === 'analysis') {
      const byHolding = pm.enriched.map((e) => ({ label: e.ticker, value: e.val }));
      const secMap = {};
      pm.enriched.forEach((e) => { secMap[e.sector] = (secMap[e.sector] || 0) + e.val; });
      const bySector = Object.entries(secMap).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
      const validHoldings = pm.enriched.filter((e) => pm.retLookup[e.ticker]).slice(0, 8);
      const sfRows = [
        { k: 'value', label: 'VALUE (가치)', col: 'var(--ob-up)' },
        { k: 'future', label: 'FUTURE (성장)', col: 'var(--ob-blue)' },
        { k: 'past', label: 'PAST (실적)', col: 'var(--ob-violet)' },
        { k: 'health', label: 'HEALTH (건전)', col: 'var(--ob-amber)' },
        { k: 'dividend', label: 'DIVIDEND (배당)', col: 'var(--ob-text-sub)' },
      ];
      body.innerHTML = `
        <div class="grid-2" style="margin-bottom:16px;">
          <div class="card"><div class="section-kicker" style="margin-bottom:12px;">HOLDINGS ALLOCATION (종목 비중)</div>${buildDonutSvg(byHolding, 'HOLDINGS', `${pm.enriched.length}종목`)}</div>
          <div class="card"><div class="section-kicker" style="margin-bottom:12px;">SECTOR DIVERSIFICATION (섹터 분산)</div>${buildDonutSvg(bySector, 'SECTORS', `${bySector.length}섹터`)}</div>
        </div>
        <div class="grid-2" style="margin-bottom:16px;">
          <div class="card">
            <div class="section-kicker" style="margin-bottom:10px;">SNOWFLAKE 5-AXIS BREAKDOWN</div>
            ${sfRows.map((r) => `<div class="sf-bar-row"><span class="mono muted">${r.label}</span><div class="sf-bar-track"><div class="sf-bar-fill" style="width:${(pm.portSf[r.k] / 6) * 100}%; background:${r.col};"></div></div><strong class="mono" style="text-align:right;">${pm.portSf[r.k].toFixed(1)}/6</strong></div>`).join('')}
          </div>
          <div class="card">
            <div class="section-kicker" style="margin-bottom:10px;">HOLDINGS CORRELATION MATRIX (52W RETURNS)</div>
            <div style="overflow-x:auto;">
              ${validHoldings.length >= 2 ? `<table class="tl-table"><thead><tr><th></th>${validHoldings.map((h) => `<th class="num" style="text-align:center;">${esc(h.ticker)}</th>`).join('')}</tr></thead><tbody>${validHoldings.map((rH) => `<tr><td class="mono"><strong>${esc(rH.ticker)}</strong></td>${validHoldings.map((cH) => { const c = rH.ticker === cH.ticker ? 1.0 : pearsonCorr(pm.retLookup[rH.ticker], pm.retLookup[cH.ticker]); const bg = c >= 0.75 ? 'var(--ob-crimson-soft)' : (c >= 0.45 ? 'var(--ob-amber-soft)' : (c <= 0.15 ? 'var(--ob-up-soft)' : 'transparent')); return `<td class="corr-cell" style="background:${bg};">${c.toFixed(2)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>` : '<div class="muted">2종목 이상 필요</div>'}
            </div>
          </div>
        </div>
      `;
      return;
    }

    // --- Subtab 3: VALUATIONS ---
    if (sub === 'valuation') {
      const eqRows = pm.enriched.filter((e) => e.snap && e.snap.type === 'Equity');
      const wPeDen = eqRows.filter((e) => e.snap.pe).reduce((a, b) => a + b.weight, 0);
      const wPe = wPeDen > 0 ? eqRows.filter((e) => e.snap.pe).reduce((a, b) => a + b.snap.pe * b.weight, 0) / wPeDen : null;
      body.innerHTML = `
        <div class="grid-3" style="margin-bottom:16px;">
          <div class="card-sm"><div class="section-kicker">포트폴리오 가중 PER</div><div class="mono" style="font-size:21px; font-weight:600; margin-top:4px;">${wPe ? wPe.toFixed(1) + 'x' : '—'} <span class="muted" style="font-size:12px;">vs S&amp;P500 22x</span></div></div>
          <div class="card-sm"><div class="section-kicker">가중 다모다란 안전마진</div><div class="mono ${pm.wMos >= 10 ? 'pos' : (pm.wMos <= -10 ? 'neg' : '')}" style="font-size:21px; font-weight:600; margin-top:4px;">${pm.wMos != null ? fmtPct(pm.wMos) : '—'}</div></div>
          <div class="card-sm"><div class="section-kicker">저평가 보유 종목</div><div class="mono pos" style="font-size:21px; font-weight:600; margin-top:4px;">${eqRows.filter((e) => (e.mos || 0) >= 15).length} / ${eqRows.length}</div></div>
        </div>
        <div class="card">
          <div class="section-kicker" style="margin-bottom:12px;">HOLDINGS FAIR VALUE vs CURRENT PRICE (클릭 시 DCF 수정)</div>
          ${eqRows.map((e) => {
            const iv = e.iv || e.px, maxV = Math.max(e.px, iv) * 1.15;
            return `<div style="padding:10px 0; border-bottom:1px solid var(--tl-border); cursor:pointer;" onclick="window.TL.openQuote('${esc(e.ticker)}','valuation')"><div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:6px;"><span><strong class="mono">${esc(e.ticker)}</strong> <span class="muted">현재 ${fmtPx(e.px)} vs 적정가 ${fmtPx(iv)}</span></span><strong class="mono ${(e.mos || 0) >= 0 ? 'pos' : 'neg'}">${e.mos != null ? fmtPct(e.mos) : '—'}</strong></div><div style="display:flex; flex-direction:column; gap:4px;"><div style="height:7px; background:var(--tl-bg);"><div style="width:${((e.px / maxV) * 100).toFixed(1)}%; height:100%; background:var(--tl-muted);"></div></div><div style="height:7px; background:var(--tl-bg);"><div style="width:${((iv / maxV) * 100).toFixed(1)}%; height:100%; background:${(e.mos || 0) >= 0 ? 'var(--ob-up)' : 'var(--ob-down)'};"></div></div></div></div>`;
          }).join('') || '<div class="muted">개별주 없음</div>'}
        </div>
      `;
      return;
    }

    // --- Subtab 4: DIVIDENDS ---
    if (sub === 'dividends') {
      const months = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];
      const monthly = new Array(12).fill(0);
      pm.enriched.forEach((e, idx) => { if (e.divUsd <= 0) return; const sm = idx % 3; for (let q = 0; q < 4; q++) monthly[(sm + q * 3) % 12] += e.divUsd / 4; });
      const maxM = Math.max(...monthly, 1);
      body.innerHTML = `
        <div class="grid-3" style="margin-bottom:16px;">
          <div class="card-sm"><div class="section-kicker">예상 연간 배당금</div><div class="mono pos" style="font-size:21px; font-weight:600; margin-top:4px;">${fmtMoneyCompact(pm.totalDivUsd)}</div></div>
          <div class="card-sm"><div class="section-kicker">월 평균 배당</div><div class="mono" style="font-size:21px; font-weight:600; margin-top:4px;">${fmtMoneyCompact(pm.totalDivUsd / 12)}</div></div>
          <div class="card-sm"><div class="section-kicker">평균 배당수익률</div><div class="mono cyan" style="font-size:21px; font-weight:600; margin-top:4px;">${pm.portDivYield.toFixed(2)}%</div></div>
        </div>
        <div class="card" style="margin-bottom:16px;">
          <div class="section-kicker" style="margin-bottom:10px;">ESTIMATED 12-MONTH DIVIDEND INCOME CALENDAR</div>
          <div style="display:flex; align-items:flex-end; justify-content:space-between; height:145px; padding-top:12px; border-bottom:1px solid var(--tl-border); gap:6px;">
            ${monthly.map((v, i) => `<div style="flex:1; text-align:center;"><div class="mono muted" style="font-size:9.5px; margin-bottom:4px;">${v > 0 ? '$' + Math.round(v) : ''}</div><div style="height:${Math.max(4, (v / maxM) * 100)}px; background:var(--ob-up); opacity:0.85; margin:0 auto; max-width:26px;"></div><div class="mono muted" style="font-size:10px; margin-top:5px;">${months[i]}</div></div>`).join('')}
          </div>
        </div>
        <div class="table-wrap"><table class="tl-table"><thead><tr><th>티커</th><th class="num">평가액</th><th class="num">배당률</th><th class="num">예상 연 배당금</th></tr></thead><tbody>${pm.enriched.map((e) => `<tr><td class="mono"><strong>${esc(e.ticker)}</strong></td><td class="num mono">${fmtMoneyCompact(e.val)}</td><td class="num mono">${e.divY.toFixed(2)}%</td><td class="num mono pos">${fmtMoneyCompact(e.divUsd)}</td></tr>`).join('')}</tbody></table></div>
      `;
      return;
    }

    // --- Subtab 5: UPDATES (Portfolio Signal Feed) ---
    if (sub === 'updates') {
      body.innerHTML = `
        <div class="card">
          <div class="section-kicker" style="margin-bottom:12px;">PORTFOLIO IMPORTANT UPDATES &amp; FALSIFICATION ALERTS (${portUpdates.length})</div>
          ${portUpdates.length ? portUpdates.map((u) => `
            <div class="sws-check-item" style="margin-bottom:8px; cursor:pointer;" onclick="window.TL.openQuote('${esc(u.ticker)}','narrative')">
              <span class="badge ${u.level}">${esc(u.tag)}</span>
              <div><strong>${esc(u.ticker)}</strong> — ${esc(u.text)}</div>
            </div>
          `).join('') : '<div class="muted">현재 보유 종목에 특이 경보가 없습니다.</div>'}
        </div>
      `;
      return;
    }

    // --- Subtab 6: TOOLS (Holdings Editor + Leverage Hedge Calc + Obsidian YAML) ---
    const pairs = STATE.snapshot.leverage_pairs || [];
    const sortedAll = [...(STATE.snapshot.tickers || [])].sort((a, b) => a.ticker.localeCompare(b.ticker));
    body.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="section-kicker" style="margin-bottom:10px;">ADD / EDIT TRANSACTIONS (LOCALSTORAGE 저장)</div>
          <div class="muted" style="font-size:11.5px; margin-bottom:6px;">단건 추가 (티커 · 수량 · 평단가)</div>
          <div class="port-add-grid">
            <input id="portAddTicker" class="tl-input mono" placeholder="예: AAPL" />
            <input id="portAddQty" class="tl-input mono" type="number" step="any" placeholder="수량" />
            <input id="portAddAvg" class="tl-input mono" type="number" step="any" placeholder="평단가" />
            <button id="portAddBtn" class="tl-btn primary" type="button">+ 추가</button>
          </div>
          <div class="muted" style="font-size:11.5px; margin-bottom:6px;">일괄 입력 (한 줄당: <code>티커 수량 평단가</code>)</div>
          <textarea id="portBulkInput" class="tl-input mono" rows="6" style="width:100%; resize:vertical;">${esc(STATE.portfolio.map((h) => `${h.ticker} ${h.qty} ${h.avg}`).join('\n'))}</textarea>
          <div style="margin-top:8px;"><button id="portBulkApplyBtn" class="tl-btn primary" type="button">목록 반영</button></div>
        </div>
        <div style="display:flex; flex-direction:column; gap:16px; min-width:0;">
          <div class="card">
            <div class="section-kicker" style="margin-bottom:10px;">LEVERAGE &amp; INVERSE HEDGE CALCULATOR</div>
            <div class="grid-2" style="gap:10px; margin-bottom:10px;">
              <div><div class="muted" style="font-size:11px; margin-bottom:4px;">기초자산 페어</div><select id="levPairSelect" class="tl-select" style="width:100%;">${pairs.map((p, idx) => `<option value="${idx}">${esc(p.base)} → ${esc(p.bull)} (${p.factor}x) / ${esc(p.bear)} (-${p.factor}x)</option>`).join('')}</select></div>
              <div><div class="muted" style="font-size:11px; margin-bottom:4px;">목표 기초자산 가격 ($)</div><input id="levTargetPrice" class="tl-input mono" type="number" step="0.5" style="width:100%;" value="${pairs.length && pairs[0].base_price ? (pairs[0].base_price * 0.95).toFixed(2) : ''}" /></div>
            </div>
            <div id="levCalcResult"></div>
          </div>
          <div class="card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
              <div class="section-kicker">SIGMA OS // OBSIDIAN VAULT BRIDGE</div>
              <div class="chip-row">
                <select id="obsTickerSelect" class="tl-select">${sortedAll.map((t) => `<option value="${esc(t.ticker)}">${esc(t.ticker)}</option>`).join('')}</select>
                <button id="obsCopyBtn" class="tl-btn crimson-btn" type="button">마크다운 복사</button>
              </div>
            </div>
            <pre id="obsPreview" class="mono" style="margin:0; padding:12px; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px; font-size:11px; overflow-x:auto; max-width:100%; max-height:200px; color:var(--tl-muted);"></pre>
          </div>
        </div>
      </div>
    `;
    $('levPairSelect').addEventListener('change', () => { const p = pairs[Number($('levPairSelect').value || 0)]; if (p && p.base_price) $('levTargetPrice').value = (p.base_price * 0.95).toFixed(2); updateLeverageCalc(); });
    $('levTargetPrice').addEventListener('input', updateLeverageCalc);
    $('obsTickerSelect').addEventListener('change', updateObsidianPreview);
    $('obsCopyBtn').addEventListener('click', () => { navigator.clipboard && navigator.clipboard.writeText($('obsPreview').textContent); $('obsCopyBtn').textContent = '복사 완료!'; setTimeout(() => { $('obsCopyBtn').textContent = '마크다운 복사'; }, 1400); });
    $('portAddBtn').addEventListener('click', () => {
      const tk = $('portAddTicker').value.trim().toUpperCase(), qty = Number($('portAddQty').value), avg = Number($('portAddAvg').value);
      if (tk && qty > 0 && avg > 0) {
        const idx = STATE.portfolio.findIndex((x) => x.ticker === tk);
        if (idx >= 0) STATE.portfolio[idx] = { ticker: tk, qty, avg }; else STATE.portfolio.push({ ticker: tk, qty, avg });
        localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio));
        STATE.activePortSubtab = 'holdings'; STATE.selectedHoldingTicker = tk; renderPortfolioTab();
      }
    });
    $('portBulkApplyBtn').addEventListener('click', () => {
      const parsed = [];
      $('portBulkInput').value.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => {
        const parts = l.split(/[\s,]+/);
        if (parts.length >= 3) { const tk = parts[0].toUpperCase(), qty = Number(parts[1]), avg = Number(parts[2]); if (tk && qty > 0 && avg > 0) parsed.push({ ticker: tk, qty, avg }); }
      });
      if (parsed.length) { STATE.portfolio = parsed; localStorage.setItem('tl_portfolio_v5', JSON.stringify(parsed)); STATE.activePortSubtab = 'holdings'; renderPortfolioTab(); }
    });
    updateLeverageCalc();
    updateObsidianPreview();
  }

  function updateLeverageCalc() {
    const el = $('levCalcResult'); if (!el) return;
    const pairs = STATE.snapshot.leverage_pairs || [], p = pairs[Number($('levPairSelect').value || 0)], target = Number($('levTargetPrice').value || 0);
    if (!p || !p.base_price || !target) { el.innerHTML = '<div class="muted" style="font-size:12px;">목표가를 입력하세요.</div>'; return; }
    const chg = (target / p.base_price) - 1;
    el.innerHTML = `<div class="mono" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; font-size:12px; padding:10px; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px;"><div><span class="muted">${esc(p.base)} 변화</span><br/><strong class="${chg >= 0 ? 'pos' : 'neg'}">${fmtPct(chg * 100)}</strong></div><div><span class="muted">${esc(p.bull)} (${p.factor}x)</span><br/><strong>${fmtPx(p.bull_price ? p.bull_price * (1 + chg * p.factor) : null)}</strong></div><div><span class="muted">${esc(p.bear)} (-${p.factor}x)</span><br/><strong>${fmtPx(p.bear_price ? p.bear_price * (1 - chg * p.factor) : null)}</strong></div></div>`;
  }

  async function buildObsidianYaml(sym) {
    const d = await getTickerDetail(sym); if (!d) return '';
    const sg = d.sigma_gex || {}, val = d.valuation || {}, f = d.falsification || {}, an = d.analyst || {}, sf = d.snowflake || {};
    const dt = (STATE.snapshot.generated_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    const customTh = localStorage.getItem('tl_thesis_' + sym) || f.custom_thesis || '';
    return ['---', `ticker: ${d.ticker}`, `name: "${d.name}"`, `date: ${dt}`, `price: ${d.price}`, `z_score: ${sg.z_score ?? 'null'}`, `gamma_regime: ${sg.gamma_regime || 'N/A'}`, `snowflake_total: ${sf.total ?? 'null'}`, `intrinsic_value: ${val.intrinsic_value ?? 'null'}`, `margin_of_safety_pct: ${val.margin_of_safety_pct ?? 'null'}`, `falsification_status: ${f.status || 'INTACT'}`, 'tags: [truthline, equity-research, sigma-os]', '---', '', `# ${d.ticker} — TRUTHLINE Snapshot (${dt})`, '> Set the Line. — by JM', '', '## 1. 옵션 · 수급 기준선', `- 현재가: ${fmtPx(d.price)} (${fmtPct(d.change_pct)}) | Z-Score: ${fmtZ(sg.z_score)}`, `- 주간 ±1σ: ${fmtPx(sg.lower_1s)} ~ ${fmtPx(sg.upper_1s)} | GEX S1: ${fmtPx(sg.gex_s1)} / R1: ${fmtPx(sg.gex_r1)} (${sg.gamma_regime})`, '', '## 2. 가치평가 & 스노우플레이크', `- 다모다란 내재가치: ${fmtPx(val.intrinsic_value)} (안전마진 ${val.margin_of_safety_pct != null ? fmtPct(val.margin_of_safety_pct) : 'N/A'})`, `- 월가 평균 목표가: ${fmtPx(an.target_mean)} (${an.consensus_rating || 'N/A'}) | Snowflake: ${sf.total ?? '—'}/30`, '', '## 3. FALSIFICATION · 가설 기각 조건', customTh ? `- 투자 가설: ${customTh}` : '', `- 현재 판정: **${f.status || 'INTACT'}** — ${f.line_summary || ''}`, ...(f.conditions || []).map((c) => `- [${c.state}] ${c.label}: ${c.current} (기준: ${c.threshold})`)].filter(Boolean).join('\n');
  }

  async function updateObsidianPreview() {
    const sel = $('obsTickerSelect'), pre = $('obsPreview');
    if (sel && pre) pre.textContent = await buildObsidianYaml(sel.value);
  }

  // =========================================================================
  // 6. TAB 05: TRUTHLINE GUIDE
  // =========================================================================
  function renderGuideTab() {
    const el = $('guideContainer');
    if (!el) return;
    el.innerHTML = `
      <div class="guide-hero">
        <div class="mono crimson" style="font-size:11px; letter-spacing:0.18em; font-weight:600;">TRUTHLINE USER GUIDE · SET THE LINE.</div>
        <h1 style="margin:8px 0 12px; font-size:26px; font-weight:600;">가격이 진실과 만나는 기준선을 읽는 법</h1>
        <p class="muted" style="font-size:14px; line-height:1.75; max-width:860px; margin:0 0 18px;">
          TRUTHLINE은 단순 주가 시세판이 아닙니다. <strong>옵션 내재변동성(1σ·감마)</strong>으로 단기 가격 범위를 재고,
          <strong>다모다란 2단계 FCFF</strong>로 기업의 본질가치를 계산하며,
          <strong>FALSIFICATION(가설 기각 조건)</strong>으로 "내가 틀렸음을 인정할 기준선"을 사전에 고정하는 1인 퀀트 리서치 터미널입니다.
        </p>
        <div class="chip-row">
          <span class="badge pos">100% 무료 공식 API (SEC·FRED·Yahoo·Cboe)</span>
          <span class="badge cyan">커버리지 139종목 (나스닥100 + 고거래량)</span>
          <span class="badge violet">매일 장 마감 자동 갱신</span>
        </div>
      </div>

      <!-- Section 1: 1-Sigma & GEX Mechanics (Worked Example) -->
      <div class="section-head"><div class="section-title"><span class="section-kicker">01 · MECHANICS</span><span>주간 ±1σ 밴드 · GEX 지지 중첩 원리</span></div></div>
      <div class="grid-3" style="margin-bottom:16px;">
        <div class="card">
          <div class="mono cyan" style="font-size:11px; margin-bottom:6px;">STEP 01 · THE ANCHOR</div>
          <strong style="font-size:15px;">금요일 정규장 종가 고정</strong>
          <p class="muted" style="font-size:12.5px; line-height:1.65; margin:8px 0 0;">매주 금요일 종가가 차주 전체의 기준점(Anchor)으로 고정됩니다. 월~금 중에는 기준점이 이동하지 않으므로 주중 누적 이탈 강도를 동일 선상에서 비교할 수 있습니다.</p>
        </div>
        <div class="card">
          <div class="mono violet" style="font-size:11px; margin-bottom:6px;">STEP 02 · THE 1σ WIDTH</div>
          <strong style="font-size:15px;">옵션 내재변동성(IV) 기반 폭</strong>
          <p class="muted" style="font-size:12.5px; line-height:1.65; margin:8px 0 0;">과거 수익률이 아니라 차주 만기 등가격(ATM) 옵션 IV에서 <code>Anchor × IV × √(5/252)</code>를 계산합니다. 실적 발표 주간에는 옵션 시장이 스스로 밴드를 넓혀 반영합니다.</p>
        </div>
        <div class="card">
          <div class="mono pos" style="font-size:11px; margin-bottom:6px;">STEP 03 · Z-SCORE &amp; GEX 중첩</div>
          <strong style="font-size:15px;">독립 지표의 교차 검증</strong>
          <p class="muted" style="font-size:12.5px; line-height:1.65; margin:8px 0 0;"><code>Z = (현재가 - 앵커) ÷ 1σ폭</code>으로 $10 종목과 $1,000 종목을 같은 눈금에 놓습니다. IV에서 나온 <strong>-1σ 하단</strong>과 미결제약정(OI)에서 나온 <strong>GEX S1 지지</strong>가 2.5% 이내로 겹치면 보라색 중첩 시그널이 점등됩니다.</p>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div class="section-kicker" style="margin-bottom:8px;">WORKED EXAMPLE · 계산 예시</div>
        <p style="margin:0; font-size:13px; line-height:1.7;">
          어떤 주식이 금요일 <strong>$200</strong>에 마감했고 차주 옵션 내재변동성이 <strong>±5% (±$10)</strong>를 반영하고 있다면,
          <strong>Anchor = $200 · 하단 -1σ = $190 · 상단 +1σ = $210</strong>이 됩니다.
          수요일 주가가 $205라면 <code>+0.50σ (NORMAL)</code>, $210 돌파 시 <code>+1.00σ (+1σ)</code>, $185까지 밀리면 <code>-1.50σ (OVERSOLD)</code>로 분류됩니다.
          이때 GEX S1 주요 지지선이 $190 부근에 함께 쌓여 있다면, 두 독립적인 옵션 변수가 같은 가격을 지목한 <strong>반응 구간(Reaction Zone)</strong>이 됩니다.
        </p>
      </div>

      <!-- Section 2: Market Indicators & Valuation & Falsification -->
      <div class="section-head"><div class="section-title"><span class="section-kicker">02 · CORE ENGINES</span><span>정예 4종 시장 인디케이터 · 다모다란 DCF · FALSIFICATION 해석법</span></div></div>
      <div class="grid-3" style="margin-bottom:18px;">
        <div class="card">
          <strong style="font-size:14.5px;">정예 4종 시장 인디케이터</strong>
          <p class="muted" style="font-size:12.5px; line-height:1.65; margin:8px 0 0;">
            <strong>BUY &amp; SELL Indicator (VIX):</strong> VIX ≥ 20 구간·기간구조 역전(<code>VIX÷VIX3M ≥ 1.0</code>)·풋/콜 과열 시 역발상 매수 점수가 상승합니다.<br/>
            <strong>FEAR &amp; GREED · CREDIT &amp; LIQUIDITY:</strong> 4팩터 심리 합성과 FRED HY OAS·10Y-2Y·M2 유동성으로 거시 체력을 계측합니다.<br/>
            <strong>SOXX × US 10Y:</strong> 20D 상관계수(<code>corr</code>)가 양수면 경기 동행(Risk-off), 음수면 국채금리 압박(Rate-led) 레짐으로 판독합니다.
          </p>
        </div>
        <div class="card">
          <strong style="font-size:14.5px;">다모다란 2단계 FCFF &amp; 프리셋</strong>
          <p class="muted" style="font-size:12.5px; line-height:1.65; margin:8px 0 0;">
            SEC EDGAR 10년 재무제표와 FRED 미국 10년물 국채금리, 합성 신용등급을 결합해 자동 WACC와 5년 FCFF를 계산합니다.
            초우량 고마진 기업(예: NVDA)은 슬라이더 상한이 자동 확장되며, <strong>보수(정통) · 기본(혼합) · 강세(현유지)</strong> 3단 프리셋으로 즉석 비교가 가능합니다.
          </p>
        </div>
        <div class="card">
          <strong style="font-size:14.5px;">FALSIFICATION · 가설 기각 조건</strong>
          <p class="muted" style="font-size:12.5px; line-height:1.65; margin:8px 0 0;">
            매수 이유보다 <strong>틀릴 조건 5가지</strong>(숏감마 S1 이탈, 20일선 2일 이탈·차트 붕괴, 안전마진 과열, 매출 역성장, 내부자 대량 매도)를 매일 자동 감시합니다.
            <code>TRIGGERED</code>가 점등되면 관성적 보유를 멈추고 투자 가설을 원점에서 재검토합니다.
          </p>
        </div>
      </div>

      <!-- Section 3: What It Does NOT Say (Limits) -->
      <div class="falsification-box" style="margin-bottom:18px;">
        <div class="falsification-kicker"><span>LIMITS · 숫자가 말해주지 않는 것 (오해 금지)</span><span>DO NOT MISREAD</span></div>
        <div class="grid-2" style="margin-top:10px; gap:12px; font-size:12.5px;">
          <div><strong>• "-1σ = 무조건 매수"가 아닙니다:</strong> 이번 주 옵션이 예상한 것보다 더 크게 빠졌다는 뜻이며, 악재가 내일도 이어지면 -2σ, -3σ로 확장될 수 있습니다.</div>
          <div><strong>• "+1σ = 무조건 매도"가 아닙니다:</strong> 강한 추세장은 수 주 연속 상단 밖에서 움직입니다. 추세 종료가 아니라 '이례적 확장'을 알릴 뿐입니다.</div>
          <div><strong>• "넓은 밴드 = 강세"가 아닙니다:</strong> ±12% 밴드는 방향이 아니라 시장이 양방향 큰 변동(실적·숏감마)에 대비하고 있다는 의미입니다.</div>
          <div><strong>• GEX 지지선은 영구 벽이 아닙니다:</strong> 감마는 딜러의 포지션이며 거래·만기에 따라 목요일쯤 사라질 수 있는 동적 반응 구간입니다.</div>
        </div>
      </div>

      <!-- Section 4: 6-Step Top-Down Workflow -->
      <div class="section-head"><div class="section-title"><span class="section-kicker">03 · WORKFLOW</span><span>TRUTHLINE v10 6단계 탑다운 리서치 순서</span></div></div>
      <div class="guide-step-grid" style="margin-bottom:18px;">
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">01</div><strong>정예 4종 시장 인디케이터 점검</strong><div class="muted" style="font-size:12px; margin-top:4px;">VIX 매수·매도, 공포·탐욕, 신용·유동성, SOXX×10Y 레짐과 1년 음영 차트 모달로 공격/방어 비중을 결정합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">02</div><strong>히어로 4-박스 벤치마크 확인</strong><div class="muted" style="font-size:12px; margin-top:4px;">히어로 우측 4-박스에서 SPY·QQQ·SOXX·BTC-USD(±1σ·감마)와 4대 인디케이터 요약을 원클릭 전환합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">03</div><strong>Squarified 히트맵 &amp; 섹터 줌인</strong><div class="muted" style="font-size:12px; margin-top:4px;">Bruls Squarified Zero-Overflow 히트맵에서 등락률·Z-Score·안전마진을 스캔하고, 섹터 헤더 클릭 시 100% 단독 줌인합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">04</div><strong>교차 시그널 스크리닝</strong><div class="muted" style="font-size:12px; margin-top:4px;">'1σ+GEX 중첩'과 '다모다란 저평가+과매도' 필터 및 <code>/</code> 빠른 검색으로 후보군을 압축합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">05</div><strong>AI 리서치 7-탭 심층 분석</strong><div class="muted" style="font-size:12px; margin-top:4px;">시계열 내러티브 알파 분해, 관전 포인트 트리, 10년 재무, 확장 레인지 DCF, Form 4/13F를 검증합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">06</div><strong>기준선 설정 &amp; 듀얼 테마 추적</strong><div class="muted" style="font-size:12px; margin-top:4px;">OBSIDIAN/PAPER · US/KR 컬러를 자유 전환하며 My Truthline 기각 경보와 Obsidian YAML을 자동 추적합니다.</div></div>
      </div>

      <!-- Section 5: FAQ Accordion -->
      <div class="section-head"><div class="section-title"><span class="section-kicker">04 · FAQ</span><span>자주 묻는 질문 및 데이터 기준</span></div></div>
      <details class="guide-faq-item" open>
        <summary><span>Q. 비트코인(BTC-USD)의 1σ와 감마(GEX)는 어떻게 계산되나요?</span><span class="mono muted">+</span></summary>
        <div class="guide-faq-body">현물 BTC-USD에는 미국 거래소 표준 옵션체인이 없으므로, 거래량이 가장 풍부한 현물 ETF <strong>IBIT</strong> 옵션체인(<code>PROXY:IBIT</code>)에서 ATM IV와 행사가별 OI를 가져와 BTC 현물 가격 비율로 환산합니다. 이때 OI를 역비율로 정규화하여 실제 달러 GEX 규모가 왜곡되지 않도록 보존합니다.</div>
      </details>
      <details class="guide-faq-item">
        <summary><span>Q. 다모다란 DCF 기본값이 월가 목표가보다 낮게 나오는 경우가 있는데 오류인가요?</span><span class="mono muted">+</span></summary>
        <div class="guide-faq-body">오류가 아닙니다. 다모다란 모델은 초고성장·초고마진 기업도 장기적으로는 자본비용(WACC)과 업종 평균 쪽으로 일정 부분 수렴한다고 가정하기 때문입니다. TRUTHLINE v10에서는 컨센서스 성장률을 50% 혼합하고, 상단의 <strong>보수 / 기본 / 강세</strong> 프리셋과 확장된 슬라이더로 본인의 가정을 즉시 시뮬레이션할 수 있습니다.</div>
      </details>
      <details class="guide-faq-item">
        <summary><span>Q. 데이터 갱신 시점과 무료 API 출처는 어떻게 되나요?</span><span class="mono muted">+</span></summary>
        <div class="guide-faq-body">GitHub Actions가 화~토 오전 07:05 KST(미국 정규장 마감 직후)에 시세·1σ·GEX·거시·인디케이터를, 토요일 오전 08:30 KST에 주간 앵커·SEC EDGAR(10-K/10-Q/Form 4/13F-HR)·다모다란 DCF·내러티브를 자동 갱신합니다. 출처는 SEC EDGAR, 세인트루이스 연은(FRED), Yahoo Finance, Cboe 지연 옵션 데이터입니다. 본 사이트의 모든 정보는 정량 연구 목적이며 투자 권유가 아닙니다.</div>
      </details>
    `;
  }

  // ---------- Navigation, Hash Routing & Event Binding ----------
  function switchTab(tabId, updateHash = true) {
    STATE.activeTab = tabId;
    document.querySelectorAll('.nav-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tabId));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tabId));
    syncHeroAnimation();
    if (tabId === 'market') {
      setTimeout(() => renderMarketTreemap(), 20);
    }
    if (tabId === 'quote') {
      renderQuoteWorkspace();
      if (updateHash) history.replaceState(null, '', `#quote/${encodeURIComponent(STATE.activeQuoteTicker)}/${STATE.activeQuoteSubtab}`);
    } else if (updateHash) {
      history.replaceState(null, '', `#${tabId}`);
    }
  }

  function handleHashRoute() {
    const h = (window.location.hash || '').replace(/^#/, '');
    if (!h) return;
    if (h.startsWith('quote/')) {
      const parts = h.split('/');
      const sym = decodeURIComponent(parts[1] || 'NVDA').toUpperCase();
      const sub = normalizeQuoteSubtab(parts[2] || 'summary');
      openQuote(sym, sub, false);
    } else if (['market', 'macro', 'portfolio', 'guide'].includes(h)) {
      switchTab(h, false);
    }
  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
    document.querySelectorAll('[data-theme-set]').forEach((btn) => btn.addEventListener('click', () => applyTheme(btn.dataset.themeSet)));
    document.querySelectorAll('[data-market-set]').forEach((btn) => btn.addEventListener('click', () => applyMarket(btn.dataset.marketSet)));
    document.querySelectorAll('[data-hero-mode]').forEach((btn) => btn.addEventListener('click', () => setHeroMode(btn.dataset.heroMode)));

    $('tzKstBtn').addEventListener('click', () => { STATE.tz = 'KST'; $('tzKstBtn').classList.add('active'); $('tzEtBtn').classList.remove('active'); renderCalendar(); });
    $('tzEtBtn').addEventListener('click', () => { STATE.tz = 'ET'; $('tzEtBtn').classList.add('active'); $('tzKstBtn').classList.remove('active'); renderCalendar(); });
    $('tmColorSelect').addEventListener('change', (e) => { STATE.tmColor = e.target.value; renderMarketTreemap(); });
    $('sectorFilter').addEventListener('change', (e) => { STATE.sectorFilter = e.target.value; renderScreener(); });
    $('sortSelect').addEventListener('change', (e) => { STATE.sortBy = e.target.value; renderScreener(); });
    $('viewListBtn').addEventListener('click', () => { STATE.viewMode = 'list'; $('viewListBtn').classList.add('active'); $('viewCardBtn').classList.remove('active'); renderScreener(); });
    $('viewCardBtn').addEventListener('click', () => { STATE.viewMode = 'card'; $('viewCardBtn').classList.add('active'); $('viewListBtn').classList.remove('active'); renderScreener(); });

    // Quote Workspace Controls
    $('quoteTickerSelect').addEventListener('change', (e) => openQuote(e.target.value, STATE.activeQuoteSubtab));
    document.querySelectorAll('#quoteTabBar .quote-side-item').forEach((b) => {
      b.addEventListener('click', () => {
        STATE.activeQuoteSubtab = b.dataset.qtab;
        history.replaceState(null, '', `#quote/${encodeURIComponent(STATE.activeQuoteTicker)}/${STATE.activeQuoteSubtab}`);
        renderQuoteWorkspace();
      });
    });
    $('quoteWatchBtn').addEventListener('click', () => {
      const sym = STATE.activeQuoteTicker;
      if (STATE.watchlist.includes(sym)) STATE.watchlist = STATE.watchlist.filter((x) => x !== sym);
      else STATE.watchlist.push(sym);
      localStorage.setItem('tl_watchlist_v5', JSON.stringify(STATE.watchlist));
      renderQuoteWorkspace();
      renderGroupChips();
      renderScreener();
    });
    $('quoteObsBtn').addEventListener('click', async () => {
      const md = await buildObsidianYaml(STATE.activeQuoteTicker);
      navigator.clipboard && navigator.clipboard.writeText(md);
      $('quoteObsBtn').textContent = '복사 완료!';
      setTimeout(() => { $('quoteObsBtn').textContent = 'Obsidian YAML 복사'; }, 1400);
    });

    $('guruSelect').addEventListener('change', renderGuruBoard);

    // Portfolio Sub-Tabs & Reset/Export Controls
    document.querySelectorAll('#swsSubtabBar .port-side-btn').forEach((b) => {
      b.addEventListener('click', () => {
        STATE.activePortSubtab = b.dataset.ptab;
        renderPortfolioTab();
      });
    });
    $('portQuickAddBtn').addEventListener('click', () => { STATE.activePortSubtab = 'tools'; renderPortfolioTab(); });
    $('portQuickEditBtn').addEventListener('click', () => { STATE.activePortSubtab = 'tools'; renderPortfolioTab(); });
    $('quoteAddPortBtn').addEventListener('click', () => { const sym = STATE.activeQuoteTicker; const row = (STATE.snapshot.tickers || []).find((t) => t.ticker === sym); if (!STATE.portfolio.some((p) => p.ticker === sym)) { STATE.portfolio.push({ ticker: sym, qty: 10, avg: row ? row.price : 100 }); localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio)); } STATE.activePortSubtab = 'holdings'; STATE.selectedHoldingTicker = sym; switchTab('portfolio'); renderPortfolioTab(); });
    $('portResetBtn').addEventListener('click', () => { STATE.portfolio = DEFAULT_PORTFOLIO.slice(); localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio)); renderPortfolioTab(); });
    $('portExportBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(STATE.portfolio, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'truthline-portfolio.json'; a.click();
    });

    // Hero Controls
    $('heroCollapseBtn').addEventListener('click', () => { STATE.heroCollapsed = !STATE.heroCollapsed; localStorage.setItem('tl_hero_collapsed_v8', STATE.heroCollapsed ? '1' : '0'); renderHomeHero(); syncHeroAnimation(); });

    // Indicator Rationale Modal & Global Keyboard Shortcuts
    $('indModalClose').addEventListener('click', () => $('indicatorModal').classList.remove('open'));
    $('indicatorModal').addEventListener('click', (e) => { if (e.target.id === 'indicatorModal') $('indicatorModal').classList.remove('open'); });
    let slashShortcutPending = false;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        $('indicatorModal').classList.remove('open');
        $('searchResults').classList.remove('open');
        hideHmTooltip();
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
          e.preventDefault();
          slashShortcutPending = true;
          const inp = $('globalSearch');
          if (inp) { inp.focus(); inp.select(); }
          setTimeout(() => { slashShortcutPending = false; }, 120);
        }
      }
    }, true);

    // Global Search
    const searchInput = $('globalSearch'), searchRes = $('searchResults');
    searchInput.addEventListener('input', () => {
      if (slashShortcutPending && searchInput.value === '/') {
        searchInput.value = '';
        slashShortcutPending = false;
      }
      const q = searchInput.value.trim().toLowerCase();
      if (!q) { searchRes.classList.remove('open'); return; }
      const matches = (STATE.snapshot.tickers || []).filter((t) => t.ticker.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)).slice(0, 8);
      if (!matches.length) { searchRes.classList.remove('open'); return; }
      searchRes.innerHTML = matches.map((m) => `
        <div class="search-item" onclick="window.TL.openQuote('${esc(m.ticker)}','summary'); document.getElementById('searchResults').classList.remove('open'); document.getElementById('globalSearch').value='';">
          <span><strong class="mono">${esc(m.ticker)}</strong> <span class="muted">${esc(m.name)}</span></span>
          <span class="mono">${fmtPx(m.price)} (${fmtZ(m.z_score)})</span>
        </div>
      `).join('');
      searchRes.classList.add('open');
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.search-wrap')) searchRes.classList.remove('open'); });
    window.addEventListener('hashchange', handleHashRoute);

    // Responsive ResizeObserver for Bruls Squarified Treemap
    const tmEl = $('marketTreemap');
    let tmResizeTimer = null;
    if (tmEl && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (STATE.activeTab !== 'market' || !STATE.snapshot) return;
        clearTimeout(tmResizeTimer);
        tmResizeTimer = setTimeout(() => renderMarketTreemap(), 60);
      });
      ro.observe(tmEl);
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (STATE.activeTab === 'market' && STATE.snapshot) {
          renderMarketTreemap();
        } else if (STATE.activeTab === 'quote') {
          const d = STATE.detailCache[STATE.activeQuoteTicker];
          if (d) {
            if (STATE.activeQuoteSubtab === 'summary') drawSummaryChart(d);
            else if (STATE.activeQuoteSubtab === 'options') drawOptionsCanvas(d);
            else if (STATE.activeQuoteSubtab === 'narrative') drawTimelineNarrativeCanvas(d);
          }
        }
      }, 80);
    });
  }

  window.TL = {
    switchTab,
    openQuote,
    openIndicatorModal,
    setTheme: applyTheme,
    setMarket: applyMarket,
    setHeroMode,
    isHeroRunning: () => HERO_RAF !== null,
    getHeroFrames: () => HERO_FRAME_COUNT,
    togglePortChart: () => { STATE.portChartCollapsed = !STATE.portChartCollapsed; renderPortfolioTab(); },
    setPortChart: (kind, val) => { if (kind === 'tab') STATE.portChartTab = val; if (kind === 'tf') STATE.portTf = val; if (kind === 'stack') STATE.portStackMode = val; renderPortfolioTab(); },
    selectHolding: (tk) => { STATE.selectedHoldingTicker = tk; STATE.drawerTab = 'overview'; renderPortfolioTab(); },
    setDrawerTab: (t) => { STATE.drawerTab = t; renderPortfolioTab(); },
    saveDrawerNote: (tk) => { const el = $('drawerNoteInput'); if (el) localStorage.setItem('tl_holding_note_' + tk, el.value); const b = $('drawerSaveNoteBtn'); if (b) { b.textContent = '저장됨!'; setTimeout(() => { b.textContent = '메모 저장'; }, 1200); } },
    setMapOpt: (kind, val) => { if (kind === 'uni') { STATE.tmUni = val; STATE.tmZoomSector = null; } if (kind === 'size') STATE.tmSize = val; renderMarketTreemap(); },
    zoomSector: (sec) => { STATE.tmZoomSector = (STATE.tmZoomSector === sec ? null : sec); renderMarketTreemap(); },
    resetMapZoom: () => { STATE.tmZoomSector = null; renderMarketTreemap(); },
    showHmTip: showHmTooltip,
    moveHmTip: moveHmTooltip,
    hideHmTip: hideHmTooltip,
    selectNarPhase: async (p) => { STATE.activeNarrativePhase = p; const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteNarrative(d); },
    toggleWatchpoint: async (idx) => { STATE.openWatchpointIdx = (STATE.openWatchpointIdx === idx ? -1 : idx); const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteNarrative(d); },
    setGroup: (g) => { STATE.groupFilter = g; renderGroupChips(); renderScreener(); },
    setSummaryRange: async (r) => { STATE.summaryRange = r; const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteSummary(d); },
    toggleSummaryOpt: async (k) => {
      if (k === 'ma') STATE.summaryShowMa = !STATE.summaryShowMa;
      if (k === 'bands') STATE.summaryShowBands = !STATE.summaryShowBands;
      const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteSummary(d);
    },
    setFinState: async (kind, val) => {
      if (kind === 'stmt') STATE.finStatement = val;
      if (kind === 'period') STATE.finPeriod = val;
      const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteFinancials(d);
    },
    setIrFilter: async (f) => { STATE.irFilter = f; const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteIR(d); },
    setInsiderFilter: async (f) => { STATE.insiderFilter = f; const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteInsiders(d); },
    setOptMode: async (m) => { STATE.optChartMode = m; const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteOptions(d); },
    toggleOptOverlay: async (k) => { STATE.optOverlays[k] = !STATE.optOverlays[k]; const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteOptions(d); },
    saveQuoteThesis: (sym) => {
      const tEl = $('qThesisInput'), iEl = $('qInvalInput');
      if (tEl) localStorage.setItem('tl_thesis_' + sym, tEl.value);
      if (iEl) localStorage.setItem('tl_inval_' + sym, iEl.value);
      const b = $('qSaveThesisBtn');
      if (b) { b.textContent = '저장 완료!'; setTimeout(() => { b.textContent = '가설 · 기각 조건 저장'; }, 1400); }
    },
    saveTranscript: (sym) => {
      const el = $('qTranscriptInput');
      if (el) localStorage.setItem('tl_transcript_' + sym, el.value);
      const b = $('qSaveTrBtn');
      if (b) { b.textContent = '저장 완료!'; setTimeout(() => { b.textContent = '어닝콜 요약 저장'; }, 1400); }
    },
  };

  document.documentElement.setAttribute('data-theme', STATE.theme);
  document.documentElement.setAttribute('data-market', STATE.market);
  const initFav = $('faviconLink');
  if (initFav) initFav.href = `./assets/png/truthline-favicon-64x64-${STATE.theme === 'paper' ? 'white' : 'dark'}.png`;
  syncHeaderToggles();
  bindEvents();
  initData();
})();
