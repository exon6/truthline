/* =========================================================================
   TRUTHLINE — Client-Side Quantitative Research Engine (Zero-Dependency)
   MACRO · FUNDAMENTALS · VALUATION | Set the Line. — by JM
========================================================================= */

(function () {
  'use strict';

  const STATE = {
    mode: 'DEMO',
    lang: 'KR',
    theme: localStorage.getItem('tl_theme') || 'dark',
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
    activeModalTicker: null,
    activeModalSubtab: 'options',
    chartMode: 'candle',
    chartOverlays: { sigma: true, gex1: true, gex2: false, zg: true },
    portfolio: null,
    activeValTicker: 'NVDA',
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
  const fmtMoneyCompact = (usd) => {
    if (usd == null || isNaN(usd)) return '—';
    const sign = usd < 0 ? '-' : '';
    const a = Math.abs(usd);
    if (a >= 1e9) return sign + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return sign + '$' + (a / 1e3).toFixed(1) + 'K';
    return sign + '$' + a.toFixed(0);
  };

  function getCssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  const I18N = {
    KR: {
      tab_market: '시장 · 1σ 모니터',
      tab_valuation: '가치평가 (DCF)',
      tab_macro: '글로벌 거시 · 13F',
      tab_portfolio: 'My Truthline · 리스크',
      sec_benchmarks: '4대 벤치마크 주간 ±1σ · 감마 현황',
      sec_briefing: '장 마감 정량 요약 · 오늘의 시그널 보드',
      sec_calendar: '주간 주요 거시지표 · 커버리지 실적 일정',
      sec_screener: '통합 퀀트 · 옵션 · 기각조건 모니터',
      search_ph: '티커·종목명 검색 (단축키 /, 예: NVDA, BTC-USD)...',
    },
    EN: {
      tab_market: 'Market · 1σ Monitor',
      tab_valuation: 'Valuation (DCF)',
      tab_macro: 'Global Macro · 13F',
      tab_portfolio: 'My Truthline · Risk',
      sec_benchmarks: '4 Core Benchmarks Weekly ±1σ · Gamma',
      sec_briefing: 'EOD Quantitative Briefing · Signal Board',
      sec_calendar: 'Weekly Macro & Coverage Earnings Calendar',
      sec_screener: 'Unified Quant · Options · Falsification Screener',
      search_ph: 'Search ticker or name (press /, e.g. NVDA, BTC-USD)...',
    },
  };

  function applyLang(lang) {
    STATE.lang = lang;
    const dict = I18N[lang] || I18N.KR;
    document.documentElement.lang = lang === 'EN' ? 'en' : 'ko';
    const btn = $('langToggle');
    if (btn) btn.textContent = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = dict[k];
    });
    const gs = $('globalSearch');
    if (gs && dict.search_ph) gs.placeholder = dict.search_ph;
  }

  function applyTheme(theme) {
    STATE.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('tl_theme', theme);
    const fav = $('faviconLink');
    if (fav) fav.href = `./assets/png/truthline-favicon-64x64-${theme === 'light' ? 'white' : 'dark'}.png`;
    if (STATE.activeModalTicker && STATE.activeModalSubtab === 'options') {
      const d = STATE.detailCache[STATE.activeModalTicker];
      if (d) setTimeout(() => drawIntradayCanvas(d), 20);
    }
  }

  // ---------- Data Loading (Live ./data/*.json -> Demo Fallback) ----------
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
      STATE.briefing = (await fetchJsonSafe('./data/daily_briefing.json')) || demo.briefing;
      STATE.macro = (await fetchJsonSafe('./data/macro.json')) || demo.macro;
      STATE.calendar = (await fetchJsonSafe('./data/calendar.json')) || demo.calendar;
      const liveGurus = await fetchJsonSafe('./data/superinvestors.json');
      STATE.superinvestors = (liveGurus && Array.isArray(liveGurus.gurus) && liveGurus.gurus.length > 0) ? liveGurus : demo.superinvestors;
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

    const badge = $('dataModeBadge');
    if (badge) {
      badge.innerHTML = STATE.mode === 'LIVE'
        ? '<span class="dot pos"></span>LIVE JSON'
        : '<span class="dot amber"></span>DEMO SNAPSHOT';
    }
    const asOf = $('asOfLabel');
    if (asOf) {
      asOf.textContent = `UPDATED: ${(STATE.snapshot.generated_at || '').replace('T', ' ').replace('Z', ' UTC')} · ${STATE.snapshot.universe_count || STATE.snapshot.tickers.length} SYMBOLS`;
    }

    // Load Portfolio from localStorage
    try {
      const saved = JSON.parse(localStorage.getItem('tl_portfolio_v4') || 'null');
      STATE.portfolio = Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_PORTFOLIO.slice();
    } catch (_) {
      STATE.portfolio = DEFAULT_PORTFOLIO.slice();
    }

    populateSelectors();
    renderMarketTab();
    renderValuationTab();
    renderMacroTab();
    renderPortfolioTab();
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
    // Synthesize lightweight detail from snapshot row if missing
    const row = (STATE.snapshot.tickers || []).find((t) => t.ticker === sym);
    if (!row) return null;
    const synth = {
      ...row,
      sigma_gex: {
        option_source: row.option_source || sym, anchor_price: row.anchor_price,
        upper_1s: row.upper_1s, lower_1s: row.lower_1s, upper_2s: row.upper_1s * 1.04, lower_2s: row.lower_1s * 0.96,
        band_width_pct: row.band_width_pct, z_score: row.z_score, band_status: row.band_status,
        gamma_regime: row.gamma_regime, net_gex_m: row.net_gex_m, zero_gamma: row.zero_gamma,
        gex_s1: row.gex_s1, gex_r1: row.gex_r1, gex_s2: row.gex_s1 * 0.96, gex_r2: row.gex_r1 * 1.04,
        support_gex_share_pct: row.support_gex_share_pct, sigma_gex_confluence: row.sigma_gex_confluence, gex_profile: [],
      },
      technicals: { chart_score: row.chart_score, rsi14: row.rsi14, rsi_divergence: row.rsi_divergence },
      analyst: { target_mean: row.target_mean, analyst_upside_pct: row.analyst_upside_pct, consensus_rating: row.consensus_rating, dividend_yield_pct: row.dividend_yield_pct },
      falsification: { status: row.falsification_status || 'INTACT', triggered_count: row.falsification_triggers || 0, line_summary: '상세 JSON 생성 대기 중', conditions: [] },
      narrative: { engine: 'summary', verdict_summary: `${sym} 요약 데이터`, bull_case: [], bear_case: [] },
      financials: { annual: [], quarterly: [] }, ir_filings: [], insiders: { summary_90d: {}, transactions: [] }, superinvestors: [], intraday_30m: [], band_recap: [],
    };
    STATE.detailCache[sym] = synth;
    return synth;
  }

  // ---------- Sparkline SVG Helper ----------
  function miniSparkSvg(arr, w = 110, h = 28, color = 'var(--tl-stroke)') {
    if (!arr || arr.length < 2) return '';
    const min = Math.min(...arr), max = Math.max(...arr), span = max - min || 1;
    const pts = arr.map((v, i) => {
      const x = (i / (arr.length - 1)) * (w - 4) + 2;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;"><polyline fill="none" stroke="${color}" stroke-width="1.5" points="${pts}"/></svg>`;
  }

  // ---------- Selectors & Search ----------
  function populateSelectors() {
    const tickers = STATE.snapshot.tickers || [];
    const sectors = ['ALL', ...Array.from(new Set(tickers.map((t) => t.sector))).sort()];
    $('sectorFilter').innerHTML = sectors.map((s) => `<option value="${esc(s)}">${s === 'ALL' ? '섹터: 전체' : esc(s)}</option>`).join('');

    const equities = tickers.filter((t) => t.type === 'Equity');
    $('valTickerSelect').innerHTML = equities.map((t) => `<option value="${esc(t.ticker)}">${esc(t.ticker)} — ${esc(t.name)}</option>`).join('');
    const valuedEquities = equities.filter((e) => e.intrinsic_value != null);
    if (equities.length && !equities.some((e) => e.ticker === STATE.activeValTicker && e.intrinsic_value != null)) {
      STATE.activeValTicker = (valuedEquities[0] || equities[0]).ticker;
    }
    $('valTickerSelect').value = STATE.activeValTicker;

    $('obsTickerSelect').innerHTML = tickers.map((t) => `<option value="${esc(t.ticker)}">${esc(t.ticker)}</option>`).join('');

    const pairs = STATE.snapshot.leverage_pairs || [];
    $('levPairSelect').innerHTML = pairs.map((p, idx) => `<option value="${idx}">${esc(p.base)} → ${esc(p.bull)} (${p.factor}x) / ${esc(p.bear)} (-${p.factor}x)</option>`).join('');
    if (pairs.length) {
      $('levTargetPrice').value = pairs[0].base_price ? (pairs[0].base_price * 0.95).toFixed(2) : '';
    }

    const gurus = (STATE.superinvestors && STATE.superinvestors.gurus) || [];
    $('guruSelect').innerHTML = `<option value="ALL">전체 거장 (${gurus.length}개 펀드)</option>` +
      gurus.map((g, idx) => `<option value="${idx}">${esc(g.name)} (${esc(g.manager)})</option>`).join('');
  }

  // ---------- TAB 01: MARKET & 1σ MONITOR ----------
  function renderMarketTab() {
    renderBenchmarks();
    renderBriefingAndSignals();
    renderCalendar();
    renderGroupChips();
    renderScreener();
  }

  function renderBenchmarks() {
    const bms = STATE.snapshot.benchmarks || [];
    $('benchmarksGrid').innerHTML = bms.map((b) => {
      const z = Number(b.z_score || 0);
      const pctPos = Math.max(2, Math.min(98, ((z + 2) / 4) * 100));
      const dotColor = z >= 1.5 ? 'var(--tl-neg)' : (z <= -1.0 ? 'var(--tl-pos)' : 'var(--tl-stroke)');
      const chgCls = b.change_pct >= 0 ? 'pos' : 'neg';
      const proxyTag = b.option_source && b.option_source.startsWith('PROXY:')
        ? `<span class="badge cyan">${esc(b.option_source)}</span>` : '';
      return `
        <div class="card-sm card-clickable" onclick="window.TL.openTicker('${esc(b.ticker)}')">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <div style="display:flex; align-items:center; gap:6px;">
                <strong class="mono" style="font-size:15px;">${esc(b.ticker)}</strong>
                ${proxyTag}
              </div>
              <div class="muted" style="font-size:11px; margin-top:2px;">${esc(b.name)}</div>
            </div>
            <div style="text-align:right;">
              <div class="mono" style="font-size:15px; font-weight:600;">${fmtPx(b.price)}</div>
              <div class="mono ${chgCls}" style="font-size:11.5px;">${fmtPct(b.change_pct)}</div>
            </div>
          </div>
          <div class="sigma-ruler">
            <div class="sigma-ruler-zone"></div>
            <div class="sigma-ruler-dot" style="left:${pctPos}%; background:${dotColor};"></div>
          </div>
          <div class="mono" style="display:flex; justify-content:space-between; font-size:11px; color:var(--tl-muted);">
            <span>${fmtPx(b.lower_1s)} – ${fmtPx(b.upper_1s)} (±${b.band_width_pct}%)</span>
            <strong style="color:var(--tl-text);">${fmtZ(z)}</strong>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px; padding-top:8px; border-top:1px solid var(--tl-border);">
            <div class="mono" style="font-size:10.5px;">
              <span class="badge ${b.gamma_regime === 'LONG_GAMMA' ? 'pos' : 'neg'}">${b.gamma_regime === 'LONG_GAMMA' ? 'LONG Γ' : 'SHORT Γ'}</span>
              <span class="muted" style="margin-left:4px;">S1 ${fmtPx(b.gex_s1)}</span>
            </div>
            ${miniSparkSvg(b.sparkline, 84, 22, b.change_pct >= 0 ? 'var(--tl-pos)' : 'var(--tl-neg)')}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderBriefingAndSignals() {
    const br = (STATE.briefing && STATE.briefing.briefing) || {};
    $('briefingEngineBadge').textContent = (br.engine || 'RULE ENGINE').toUpperCase();
    $('briefingCard').innerHTML = `
      <div class="mono muted" style="font-size:10.5px; letter-spacing:0.12em;">INDEPENDENT QUANT SUMMARY · by JM</div>
      <h2 style="margin:8px 0 12px; font-size:16px; font-weight:500; line-height:1.45;">${esc(br.headline || 'Set the Line.')}</h2>
      <ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:7px; font-size:12.5px; color:var(--tl-text);">
        ${(br.summary_bullets || []).map((b) => `<li>${esc(b)}</li>`).join('')}
      </ul>
      <div class="falsification-box" style="margin-top:14px;">
        <div class="falsification-kicker"><span>FALSIFICATION · 기준선 원칙</span><span>SET THE LINE.</span></div>
        <div class="muted" style="font-size:12px; margin-top:6px;">${esc(br.risk_note || '매수 논리보다 이 가설이 틀릴 조건을 먼저 점검합니다. 숫자가 바뀌면 기준선도 바꿉니다.')}</div>
      </div>
    `;

    const cards = STATE.snapshot.todays_cards || {};
    const mkPills = (list, fmtFn, cls) => (list && list.length)
      ? list.slice(0, 6).map((x) => `<button class="badge ${cls}" style="cursor:pointer;" onclick="window.TL.openTicker('${esc(x.ticker)}')">${fmtFn(x)}</button>`).join(' ')
      : '<span class="muted" style="font-size:11.5px;">금일 해당 종목 없음</span>';

    $('signalsBoard').innerHTML = `
      <div class="mono muted" style="font-size:10.5px; letter-spacing:0.12em; margin-bottom:12px;">TODAY'S CONFLUENCE &amp; FALSIFICATION BOARD</div>
      <div style="display:flex; flex-direction:column; gap:12px;">
        <div>
          <div style="font-size:12px; font-weight:500; margin-bottom:6px; display:flex; align-items:center; gap:6px;"><span class="dot violet"></span>1σ 하단 + GEX 주요 지지 중첩</div>
          <div class="chip-row">${mkPills(cards.sigma_gex_confluence, (x) => `${x.ticker} · S1 ${fmtPx(x.gex_s1)} (${fmtZ(x.z_score)})`, 'violet')}</div>
        </div>
        <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
          <div style="font-size:12px; font-weight:500; margin-bottom:6px; display:flex; align-items:center; gap:6px;"><span class="dot pos"></span>다모다란 저평가(≥+15%) + 옵션 과매도(≤-1σ)</div>
          <div class="chip-row">${mkPills(cards.value_oversold, (x) => `${x.ticker} · 안전마진 +${x.mos_pct}% (${fmtZ(x.z_score)})`, 'pos')}</div>
        </div>
        <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
          <div style="font-size:12px; font-weight:500; margin-bottom:6px; display:flex; align-items:center; gap:6px;"><span class="dot crimson"></span>FALSIFICATION · 가설 기각 경보 발동</div>
          <div class="chip-row">${mkPills(cards.falsification_alerts, (x) => `${x.ticker} · 기각 ${x.triggered_count}건`, 'crimson')}</div>
        </div>
        <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
          <div style="font-size:12px; font-weight:500; margin-bottom:6px; display:flex; align-items:center; gap:6px;"><span class="dot amber"></span>90일 내부자 클러스터 매수 (Form 4)</div>
          <div class="chip-row">${mkPills(cards.insider_cluster_buys, (x) => `${x.ticker} · ${fmtMoneyCompact(x.net_90d_usd)}`, 'amber')}</div>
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
      <tr class="clickable" onclick="window.TL.openTicker('${esc(e.ticker)}')">
        <td class="mono muted">${esc(e.date)}</td>
        <td><strong class="mono">${esc(e.ticker)}</strong> <span class="muted">${esc(e.name)}</span></td>
        <td class="num mono">${e.eps_estimate != null ? '$' + Number(e.eps_estimate).toFixed(2) : '—'}</td>
        <td class="num mono muted">${e.rev_estimate_m != null ? '$' + fmtNum(e.rev_estimate_m, 0) + 'M' : '—'}</td>
      </tr>
    `).join('');

    $('calendarGrid').innerHTML = `
      <div class="table-wrap">
        <table class="tl-table">
          <thead><tr><th>일시 (${STATE.tz})</th><th>미국 주요 거시지표</th><th class="num">실제치</th><th class="num">예상 / 이전</th></tr></thead>
          <tbody>${macroRows || '<tr><td colspan="4" class="muted">예정된 거시 이벤트 없음</td></tr>'}</tbody>
        </table>
      </div>
      <div class="table-wrap">
        <table class="tl-table">
          <thead><tr><th>발표일</th><th>커버리지 실적 발표</th><th class="num">EPS 예상</th><th class="num">매출 예상</th></tr></thead>
          <tbody>${earnRows || '<tr><td colspan="4" class="muted">향후 21일 내 예정된 실적 없음</td></tr>'}</tbody>
        </table>
      </div>
    `;
  }

  function renderGroupChips() {
    const tickers = STATE.snapshot.tickers || [];
    const groups = [
      { id: 'ALL', label: `전체 (${tickers.length})` },
      { id: 'ETF', label: `ETF · 크립토 (${tickers.filter((t) => t.type !== 'Equity').length})` },
      { id: 'NASDAQ100', label: `나스닥 100 (${tickers.filter((t) => t.index_group === 'NASDAQ100').length})` },
      { id: 'NON_NDX_HIGHVOL', label: `비나스닥100 고거래량 (${tickers.filter((t) => t.index_group === 'NON_NDX_HIGHVOL').length})` },
      { id: 'CONFLUENCE', label: `1σ+GEX 중첩 (${tickers.filter((t) => t.sigma_gex_confluence).length})` },
      { id: 'VAL_OVERSOLD', label: `저평가+과매도 (${tickers.filter((t) => t.value_oversold_confluence).length})` },
      { id: 'FALSIF', label: `기각 경보 (${tickers.filter((t) => t.falsification_status === 'TRIGGERED').length})` },
    ];
    $('groupFilterRow').innerHTML = groups.map((g) => `
      <button class="chip ${STATE.groupFilter === g.id ? 'active' : ''}" type="button" onclick="window.TL.setGroup('${g.id}')">${esc(g.label)}</button>
    `).join('');
  }

  function getFilteredTickers() {
    let rows = (STATE.snapshot.tickers || []).map((r) => {
      const ov = STATE.valOverrides[r.ticker];
      return ov ? { ...r, intrinsic_value: ov.intrinsic_value, margin_of_safety_pct: ov.margin_of_safety_pct } : r;
    });
    if (STATE.groupFilter === 'ETF') rows = rows.filter((r) => r.type !== 'Equity');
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

  function falsifBadgeHtml(status, triggers) {
    if (status === 'TRIGGERED') return `<span class="badge crimson">기각 ${triggers || 1}</span>`;
    if (status === 'WARNING') return `<span class="badge amber">주의</span>`;
    return `<span class="badge pos">유효</span>`;
  }

  function renderScreener() {
    const rows = getFilteredTickers();
    const el = $('screenerContainer');
    if (!rows.length) {
      el.innerHTML = '<div class="card muted">조건에 맞는 종목이 없습니다.</div>';
      return;
    }

    if (STATE.viewMode === 'card') {
      el.innerHTML = `<div class="grid-3">${rows.map((r) => `
        <div class="card-sm card-clickable" onclick="window.TL.openTicker('${esc(r.ticker)}')">
          <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div>
              <strong class="mono" style="font-size:14.5px;">${esc(r.ticker)}</strong>
              <span class="muted" style="font-size:11.5px; margin-left:6px;">${esc(r.sector)}</span>
              <div class="muted" style="font-size:11px;">${esc(r.name)}</div>
            </div>
            <div style="text-align:right;">
              <div class="mono" style="font-weight:600;">${fmtPx(r.price)}</div>
              <div class="mono ${r.change_pct >= 0 ? 'pos' : 'neg'}" style="font-size:11px;">${fmtPct(r.change_pct)}</div>
            </div>
          </div>
          <div class="chip-row" style="margin-top:10px;">
            <span class="badge ${Math.abs(r.z_score) >= 1.5 ? 'neg' : (r.z_score <= -1 ? 'pos' : '')}">${fmtZ(r.z_score)}</span>
            <span class="badge ${r.gamma_regime === 'LONG_GAMMA' ? 'pos' : 'neg'}">${r.gamma_regime === 'LONG_GAMMA' ? 'LONG Γ' : 'SHORT Γ'}</span>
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
              <th>티커 / 종목명</th>
              <th class="num">현재가</th>
              <th class="num">등락</th>
              <th class="num">Z-Score</th>
              <th>감마 · 시그널</th>
              <th class="num">GEX S1 / R1</th>
              <th class="num">DCF 안전마진</th>
              <th class="num">컨센서스 여력</th>
              <th class="num">ROIC</th>
              <th>가설 기각</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr class="clickable" onclick="window.TL.openTicker('${esc(r.ticker)}')">
                <td>
                  <strong class="mono">${esc(r.ticker)}</strong>
                  <span class="muted" style="margin-left:6px; font-size:11.5px;">${esc(r.name)}</span>
                </td>
                <td class="num mono">${fmtPx(r.price)}</td>
                <td class="num mono ${r.change_pct >= 0 ? 'pos' : 'neg'}">${fmtPct(r.change_pct)}</td>
                <td class="num mono" style="font-weight:600; color:${r.z_score >= 1.5 ? 'var(--tl-neg)' : (r.z_score <= -1.0 ? 'var(--tl-pos)' : 'var(--tl-text)')};">${fmtZ(r.z_score)}</td>
                <td>
                  <span class="badge ${r.gamma_regime === 'LONG_GAMMA' ? 'pos' : 'neg'}">${r.gamma_regime === 'LONG_GAMMA' ? 'LONG Γ' : 'SHORT Γ'}</span>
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

  // ---------- TICKER DOSSIER MODAL (3 Subtabs) ----------
  async function openTicker(sym) {
    const d = await getTickerDetail(sym);
    if (!d) return;
    STATE.activeModalTicker = sym;
    STATE.activeModalSubtab = 'options';

    $('modalTicker').textContent = d.ticker;
    $('modalName').textContent = `${d.name} · ${d.sector}`;
    const sg = d.sigma_gex || {};
    const f = d.falsification || {};
    $('modalBadges').innerHTML = `
      <span class="badge ${sg.gamma_regime === 'LONG_GAMMA' ? 'pos' : 'neg'}">${sg.gamma_regime === 'LONG_GAMMA' ? 'LONG GAMMA' : 'SHORT GAMMA'}</span>
      ${sg.sigma_gex_confluence ? '<span class="badge violet">1σ 하단 + GEX 중첩</span>' : ''}
      ${falsifBadgeHtml(f.status, f.triggered_count)}
      ${sg.option_source && sg.option_source.startsWith('PROXY:') ? `<span class="badge cyan">${esc(sg.option_source)}</span>` : ''}
    `;
    $('modalPriceLine').innerHTML = `
      <strong style="font-size:17px;">${fmtPx(d.price)}</strong>
      <span class="${d.change_pct >= 0 ? 'pos' : 'neg'}" style="margin-left:8px;">${fmtPct(d.change_pct)}</span>
      <span class="muted" style="margin-left:14px;">주간 1σ: ${fmtPx(sg.lower_1s)} – ${fmtPx(sg.upper_1s)} (${fmtZ(sg.z_score)}) · 앵커 ${fmtPx(sg.anchor_price)}</span>
    `;
    $('modalJumpValBtn').style.display = d.type === 'Equity' ? 'inline-block' : 'none';

    document.querySelectorAll('[data-subtab]').forEach((b) => b.classList.toggle('active', b.dataset.subtab === 'options'));
    $('tickerModal').classList.add('open');
    renderModalSubtab(d);
  }

  function renderModalSubtab(d) {
    const body = $('modalBody');
    const sg = d.sigma_gex || {};
    if (STATE.activeModalSubtab === 'options') {
      body.innerHTML = `
        <div class="chip-row" style="justify-content:space-between; margin-bottom:10px;">
          <div class="chip-row">
            <button class="tl-btn ${STATE.chartMode === 'candle' ? 'active' : ''}" onclick="window.TL.setChartMode('candle')">30분봉 캔들</button>
            <button class="tl-btn ${STATE.chartMode === 'line' ? 'active' : ''}" onclick="window.TL.setChartMode('line')">라인 차트</button>
          </div>
          <div class="chip-row">
            <button class="tl-btn ${STATE.chartOverlays.sigma ? 'active' : ''}" onclick="window.TL.toggleOverlay('sigma')">±1σ 밴드</button>
            <button class="tl-btn ${STATE.chartOverlays.gex1 ? 'active' : ''}" onclick="window.TL.toggleOverlay('gex1')">GEX S1/R1</button>
            <button class="tl-btn ${STATE.chartOverlays.zg ? 'active' : ''}" onclick="window.TL.toggleOverlay('zg')">Zero Γ</button>
            <button class="tl-btn ${STATE.chartOverlays.gex2 ? 'active' : ''}" onclick="window.TL.toggleOverlay('gex2')">S2/R2</button>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <div id="intradayOhlcReadout" class="mono muted" style="position:absolute; top:6px; left:10px; z-index:2; font-size:10.5px; pointer-events:none; background:var(--tl-surface-subtle); padding:2px 6px; border-radius:4px;">5D 30M OHLC — 차트에 마우스를 올리면 봉 상세가 표시됩니다</div>
          <canvas id="intradayCanvas" class="tl-canvas"></canvas>
        </div>
        <div class="grid-2" style="margin-top:16px;">
          <div class="card-sm">
            <div class="section-kicker" style="margin-bottom:8px;">STRIKE NET GEX DISTRIBUTION ($M)</div>
            <div id="gexProfileSvg"></div>
          </div>
          <div class="card-sm">
            <div class="section-kicker" style="margin-bottom:8px;">4-WEEK 1σ BAND RECAP</div>
            <table class="tl-table">
              <thead><tr><th>주간 마감</th><th class="num">마감 Z</th><th class="num">차주 수익률</th></tr></thead>
              <tbody>
                ${(d.band_recap || []).map((w) => `
                  <tr>
                    <td class="mono muted">${esc(w.week_end)}</td>
                    <td class="num mono">${fmtZ(w.close_z)}</td>
                    <td class="num mono ${w.next_week_ret_pct >= 0 ? 'pos' : 'neg'}">${fmtPct(w.next_week_ret_pct)}</td>
                  </tr>
                `).join('') || '<tr><td colspan="3" class="muted">리캡 데이터 없음</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;
      setTimeout(() => {
        drawIntradayCanvas(d);
        renderGexProfileSvg(sg.gex_profile || [], d.price);
      }, 20);
      return;
    }

    if (STATE.activeModalSubtab === 'falsification') {
      const f = d.falsification || { status: 'INTACT', conditions: [] };
      const nar = d.narrative || {};
      const an = d.analyst || {};
      const savedCustom = localStorage.getItem('tl_thesis_' + d.ticker) || f.custom_thesis || '';

      let targetBarHtml = '<div class="muted" style="font-size:12px;">애널리스트 목표가 데이터 없음 (ETF/크립토 또는 미집계)</div>';
      if (an.target_low && an.target_high && an.target_mean) {
        const span = Math.max(1, an.target_high - an.target_low);
        const curPct = Math.max(0, Math.min(100, ((d.price - an.target_low) / span) * 100));
        const meanPct = Math.max(0, Math.min(100, ((an.target_mean - an.target_low) / span) * 100));
        const rec = an.recommendations || {};
        targetBarHtml = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <div><span class="badge cyan">${esc(an.consensus_rating || 'CONSENSUS')}</span> <span class="mono muted" style="font-size:11.5px; margin-left:6px;">평균 목표가 ${fmtPx(an.target_mean)} (${fmtPct(an.analyst_upside_pct)})</span></div>
            <span class="mono muted" style="font-size:11px;">StrongBuy ${rec.strong_buy || 0} · Buy ${rec.buy || 0} · Hold ${rec.hold || 0} · Sell ${(rec.sell || 0) + (rec.strong_sell || 0)}</span>
          </div>
          <div class="sigma-ruler" style="height:8px;">
            <div class="sigma-ruler-dot" style="left:${meanPct}%; background:var(--tl-cyan);" title="평균 목표가"></div>
            <div class="sigma-ruler-dot" style="left:${curPct}%; background:var(--tl-crimson);" title="현재가"></div>
          </div>
          <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11px;">
            <span>최저 ${fmtPx(an.target_low)}</span>
            <span>현재가 ${fmtPx(d.price)} (● Crimson) / 평균 ${fmtPx(an.target_mean)} (● Cyan)</span>
            <span>최고 ${fmtPx(an.target_high)}</span>
          </div>
        `;
      }

      body.innerHTML = `
        <div class="falsification-box" style="margin-bottom:16px;">
          <div class="falsification-kicker">
            <span>FALSIFICATION · 가설 기각 조건 자동 감시</span>
            ${falsifBadgeHtml(f.status, f.triggered_count)}
          </div>
          <p style="margin:8px 0 12px; font-size:13px;">${esc(f.line_summary || '')}</p>
          <div class="table-wrap" style="margin-bottom:12px;">
            <table class="tl-table">
              <thead><tr><th>점검 항목</th><th>기각 기준선 (Line)</th><th>현재 상태</th><th>판정</th></tr></thead>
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
          <div class="muted" style="font-size:11px; margin-bottom:4px;">내 투자 가설 및 기각 메모 (브라우저 자동 저장)</div>
          <div style="display:flex; gap:8px;">
            <input id="customThesisInput" class="tl-input" style="flex:1;" value="${esc(savedCustom)}" placeholder="이 종목을 보유하는 핵심 전제와 기각 조건을 기록하세요..." />
            <button class="tl-btn crimson-btn" type="button" onclick="window.TL.saveCustomThesis('${esc(d.ticker)}')">저장</button>
          </div>
        </div>

        <div class="card-sm" style="margin-bottom:16px;">
          <div class="section-kicker" style="margin-bottom:8px;">WALL STREET CONSENSUS &amp; TARGET RANGE</div>
          ${targetBarHtml}
        </div>

        <div class="grid-2">
          <div class="card-sm">
            <div class="section-kicker pos" style="margin-bottom:8px;">BULL CASE · 강세 근거</div>
            <ul style="margin:0; padding-left:18px; font-size:12.5px; display:flex; flex-direction:column; gap:6px;">
              ${(nar.bull_case || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li class="muted">없음</li>'}
            </ul>
          </div>
          <div class="card-sm">
            <div class="section-kicker crimson" style="margin-bottom:8px;">BEAR CASE · 리스크 요인</div>
            <ul style="margin:0; padding-left:18px; font-size:12.5px; display:flex; flex-direction:column; gap:6px;">
              ${(nar.bear_case || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li class="muted">없음</li>'}
            </ul>
          </div>
        </div>
      `;
      return;
    }

    // Subtab 03: Financials, IR, Insiders, 13F
    const ann = (d.financials && d.financials.annual) || [];
    const ir = d.ir_filings || [];
    const ins = d.insiders || { summary_90d: {}, transactions: [] };
    const gurus = d.superinvestors || [];
    body.innerHTML = `
      <div class="section-kicker" style="margin-bottom:8px;">SEC EDGAR ANNUAL FINANCIALS ($M)</div>
      <div class="table-wrap" style="margin-bottom:16px;">
        <table class="tl-table">
          <thead><tr><th>연도</th><th class="num">매출 ($M)</th><th class="num">YoY</th><th class="num">영업이익</th><th class="num">영업이익률</th><th class="num">FCF</th><th class="num">ROIC</th></tr></thead>
          <tbody>
            ${ann.map((r) => `
              <tr>
                <td class="mono">${esc(r.year)}</td>
                <td class="num mono">${fmtNum(r.revenue_m, 0)}</td>
                <td class="num mono ${r.revenue_yoy_pct >= 0 ? 'pos' : 'neg'}">${r.revenue_yoy_pct != null ? fmtPct(r.revenue_yoy_pct) : '—'}</td>
                <td class="num mono">${fmtNum(r.ebit_m, 0)}</td>
                <td class="num mono">${r.op_margin_pct != null ? r.op_margin_pct.toFixed(1) + '%' : '—'}</td>
                <td class="num mono">${fmtNum(r.fcf_m, 0)}</td>
                <td class="num mono">${r.roic_pct != null ? r.roic_pct.toFixed(1) + '%' : '—'}</td>
              </tr>
            `).join('') || '<tr><td colspan="7" class="muted">재무제표 없음 (ETF/크립토 또는 수집 대기)</td></tr>'}
          </tbody>
        </table>
      </div>
      <div class="grid-3">
        <div class="card-sm">
          <div class="section-kicker" style="margin-bottom:8px;">SEC IR FILINGS</div>
          ${ir.slice(0, 6).map((f) => `<div style="display:flex; justify-content:space-between; padding:5px 0; border-bottom:1px solid var(--tl-border); font-size:12px;">
            <a href="${esc(f.url)}" target="_blank" rel="noopener" style="color:var(--tl-cyan); text-decoration:none;"><strong>${esc(f.form)}</strong> ${esc(f.description)}</a>
            <span class="mono muted">${esc(f.date)}</span>
          </div>`).join('') || '<div class="muted" style="font-size:12px;">공시 없음</div>'}
        </div>
        <div class="card-sm">
          <div class="section-kicker" style="margin-bottom:8px;">FORM 4 INSIDERS (90D: ${fmtMoneyCompact(ins.summary_90d && ins.summary_90d.net_usd)})</div>
          ${(ins.transactions || []).slice(0, 5).map((t) => `<div style="display:flex; justify-content:space-between; padding:5px 0; border-bottom:1px solid var(--tl-border); font-size:11.5px;">
            <span><span class="badge ${t.action === 'BUY' ? 'pos' : 'neg'}">${esc(t.action)}</span> ${esc(t.insider)}</span>
            <span class="mono">${fmtMoneyCompact(t.value_usd)}</span>
          </div>`).join('') || '<div class="muted" style="font-size:12px;">최근 Form 4 거래 없음</div>'}
        </div>
        <div class="card-sm">
          <div class="section-kicker" style="margin-bottom:8px;">13F SUPERINVESTORS</div>
          ${gurus.map((g) => `<div style="display:flex; justify-content:space-between; padding:5px 0; border-bottom:1px solid var(--tl-border); font-size:11.5px;">
            <span><strong>${esc(g.fund)}</strong><br/><span class="muted">${esc(g.manager)}</span></span>
            <span class="mono" style="text-align:right;"><span class="badge ${g.action === 'NEW' || g.action === 'ADDED' ? 'pos' : 'amber'}">${esc(g.action)}</span><br/>비중 ${g.portfolio_weight_pct}%</span>
          </div>`).join('') || '<div class="muted" style="font-size:12px;">추적 거장 보유 내역 없음</div>'}
        </div>
      </div>
    `;
  }

  function drawIntradayCanvas(d, hoverIdx = -1) {
    const canvas = $('intradayCanvas');
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const w = rect.width, h = rect.height;
    const pad = { t: 28, r: 78, b: 24, l: 14 };
    const cw = w - pad.l - pad.r, ch = h - pad.t - pad.b;

    const bars = d.intraday_30m || [];
    const sg = d.sigma_gex || {};
    ctx.clearRect(0, 0, w, h);
    if (!bars.length) {
      ctx.fillStyle = getCssVar('--tl-muted');
      ctx.font = '12px JetBrains Mono';
      ctx.fillText('30분봉 시세 데이터 없음', 20, 48);
      return;
    }

    let prices = [];
    bars.forEach((b) => { prices.push(b.h, b.l); });
    if (STATE.chartOverlays.sigma && sg.upper_1s && sg.lower_1s) prices.push(sg.upper_1s, sg.lower_1s);
    if (STATE.chartOverlays.gex1 && sg.gex_s1 && sg.gex_r1) prices.push(sg.gex_s1, sg.gex_r1);
    if (STATE.chartOverlays.gex2 && sg.gex_s2 && sg.gex_r2) prices.push(sg.gex_s2, sg.gex_r2);
    const minP = Math.min(...prices) * 0.996;
    const maxP = Math.max(...prices) * 1.004;
    const yOf = (p) => pad.t + ch - ((p - minP) / (maxP - minP || 1)) * ch;

    // Subtle grid
    ctx.strokeStyle = getCssVar('--tl-border');
    ctx.lineWidth = 0.7;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ch / 4) * i;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      const pv = maxP - ((maxP - minP) / 4) * i;
      ctx.fillStyle = getCssVar('--tl-muted');
      ctx.font = '10px JetBrains Mono';
      ctx.fillText(fmtPx(pv), w - pad.r + 6, y + 3);
    }

    // Horizontal overlays
    const drawHLine = (val, label, color, dashed = true) => {
      if (val == null || val < minP || val > maxP) return;
      const y = yOf(val);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.1;
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = '10px JetBrains Mono';
      ctx.fillText(`${label} ${fmtPx(val)}`, pad.l + 4, y - 4);
      ctx.restore();
    };

    if (STATE.chartOverlays.sigma) {
      drawHLine(sg.upper_1s, '+1σ', '#9B8CF2', true);
      drawHLine(sg.lower_1s, '-1σ', '#9B8CF2', true);
      drawHLine(sg.anchor_price, 'ANCHOR', getCssVar('--tl-muted'), true);
    }
    if (STATE.chartOverlays.gex1) {
      drawHLine(sg.gex_r1, 'GEX R1', '#D14D4E', false);
      drawHLine(sg.gex_s1, 'GEX S1', '#34A87F', false);
    }
    if (STATE.chartOverlays.zg) drawHLine(sg.zero_gamma, 'ZERO Γ', '#D9A043', true);
    if (STATE.chartOverlays.gex2) {
      drawHLine(sg.gex_r2, 'R2', '#9E2A2B', true);
      drawHLine(sg.gex_s2, 'S2', '#216C91', true);
    }

    const stepX = cw / Math.max(1, bars.length);
    if (STATE.chartMode === 'line') {
      ctx.strokeStyle = getCssVar('--tl-text');
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      bars.forEach((b, i) => {
        const x = pad.l + (i + 0.5) * stepX;
        const y = yOf(b.c);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    } else {
      const bw = Math.max(2, stepX * 0.58);
      bars.forEach((b, i) => {
        const x = pad.l + (i + 0.5) * stepX;
        const up = b.c >= b.o;
        const col = up ? getCssVar('--tl-pos') : getCssVar('--tl-neg');
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, yOf(b.h)); ctx.lineTo(x, yOf(b.l)); ctx.stroke();
        const yTop = yOf(Math.max(b.o, b.c));
        const yBot = yOf(Math.min(b.o, b.c));
        ctx.fillRect(x - bw / 2, yTop, bw, Math.max(1.5, yBot - yTop));
      });
    }

    // Hover crosshair & OHLC readout
    const ro = $('intradayOhlcReadout');
    const activeIdx = (hoverIdx >= 0 && hoverIdx < bars.length) ? hoverIdx : bars.length - 1;
    const hb = bars[activeIdx];
    if (hoverIdx >= 0 && hoverIdx < bars.length) {
      const hx = pad.l + (hoverIdx + 0.5) * stepX;
      const hy = yOf(hb.c);
      ctx.save();
      ctx.strokeStyle = getCssVar('--tl-stroke');
      ctx.lineWidth = 0.9;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, pad.t + ch); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad.l, hy); ctx.lineTo(w - pad.r, hy); ctx.stroke();
      ctx.restore();
    }
    if (ro && hb) {
      ro.innerHTML = `${esc(hb.t)} &nbsp; O <strong>${fmtPx(hb.o)}</strong> · H <strong>${fmtPx(hb.h)}</strong> · L <strong>${fmtPx(hb.l)}</strong> · C <strong>${fmtPx(hb.c)}</strong>`;
    }

    if (!canvas._tlHoverBound) {
      canvas._tlHoverBound = true;
      canvas.addEventListener('mousemove', (ev) => {
        const cur = STATE.detailCache[STATE.activeModalTicker];
        if (!cur || !cur.intraday_30m || !cur.intraday_30m.length) return;
        const r2 = canvas.getBoundingClientRect();
        const mx = ev.clientX - r2.left;
        const cW = r2.width - pad.l - pad.r;
        const idx = Math.floor(((mx - pad.l) / Math.max(1, cW)) * cur.intraday_30m.length);
        if (idx >= 0 && idx < cur.intraday_30m.length) drawIntradayCanvas(cur, idx);
      });
      canvas.addEventListener('mouseleave', () => {
        const cur = STATE.detailCache[STATE.activeModalTicker];
        if (cur) drawIntradayCanvas(cur, -1);
      });
    }
  }

  function renderGexProfileSvg(prof, spot) {
    const el = $('gexProfileSvg');
    if (!el) return;
    if (!prof.length) { el.innerHTML = '<div class="muted" style="font-size:12px;">GEX 분포 없음</div>'; return; }
    const maxAbs = Math.max(...prof.map((p) => Math.abs(p.net_gex_m))) || 1;
    el.innerHTML = prof.map((p) => {
      const wPct = Math.max(2, (Math.abs(p.net_gex_m) / maxAbs) * 48);
      const pos = p.net_gex_m >= 0;
      const isNear = Math.abs(p.strike - spot) / spot < 0.015;
      return `
        <div class="mono" style="display:grid; grid-template-columns:64px 1fr 54px; align-items:center; gap:6px; font-size:10.5px; padding:2px 0; ${isNear ? 'color:var(--tl-text); font-weight:600;' : 'color:var(--tl-muted);'}">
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

  // ---------- TAB 02: DAMODARAN 2-STAGE FCFF VALUATION DESK ----------
  function computeDcfJS(price, inp) {
    const rev0 = inp.base_rev_m, ebit0 = inp.base_ebit_m, cash = inp.cash_m, debt = inp.debt_m, sh = inp.shares_m;
    const g5 = inp.rev_growth_5y_pct / 100, mTgt = inp.target_op_margin_pct / 100, s2c = Math.max(0.5, inp.sales_to_capital);
    const wacc = inp.wacc_pct / 100, tg = inp.terminal_growth_pct / 100, tax = inp.tax_rate_pct / 100, tRoic = Math.max(wacc, inp.terminal_roic_pct / 100);
    if (sh <= 0 || rev0 <= 0 || wacc <= tg + 0.004) return null;

    const curM = Math.max(-0.2, Math.min(0.7, ebit0 / rev0));
    let prevR = rev0, pv1 = 0;
    const proj = [];
    for (let yr = 1; yr <= 5; yr++) {
      const fade = yr / 5;
      const g = g5 * (1 - 0.3 * fade) + tg * (0.3 * fade);
      const rev = prevR * (1 + g);
      const m = curM + (mTgt - curM) * fade;
      const ebit = rev * m;
      const nopat = ebit * (1 - tax);
      const reinv = Math.max(0, (rev - prevR) / s2c);
      const fcff = nopat - reinv;
      pv1 += fcff / Math.pow(1 + wacc, yr);
      proj.push({ year: `Y+${yr}`, revenue_m: rev, fcff_m: fcff });
      prevR = rev;
    }
    const rev6 = prevR * (1 + tg);
    const nopat6 = rev6 * mTgt * (1 - tax);
    const reinvTerm = Math.min(0.75, Math.max(0, tg / tRoic));
    const fcff6 = nopat6 * (1 - reinvTerm);
    const tv = fcff6 / (wacc - tg);
    const pvTv = tv / Math.pow(1 + wacc, 5);
    const ev = pv1 + pvTv;
    const eq = Math.max(0, ev + cash - debt);
    const iv = eq / sh;
    const mos = ((iv / price) - 1) * 100;
    return { intrinsic_value: iv, margin_of_safety_pct: mos, ev, eq, pv1, pvTv, proj };
  }

  async function renderValuationTab() {
    const sym = STATE.activeValTicker;
    const d = await getTickerDetail(sym);
    if (!d || !d.valuation || !d.valuation.inputs_default) {
      $('valSliders').innerHTML = '<div class="muted" style="font-size:12.5px;">해당 종목의 SEC 10-K 기반 DCF 기본 데이터가 아직 없습니다 (신규 상장 또는 ETF).</div>';
      $('valWaccBreakdown').innerHTML = '';
      $('valSummaryStrip').innerHTML = d ? `
        <div class="card-sm"><div class="section-kicker">현재 주가</div><div class="mono" style="font-size:20px; font-weight:600; margin-top:4px;">${fmtPx(d.price)}</div></div>
        <div class="card-sm"><div class="section-kicker">다모다란 내재가치</div><div class="mono muted" style="font-size:20px; font-weight:600; margin-top:4px;">—</div></div>
        <div class="card-sm"><div class="section-kicker">안전마진 (MoS)</div><div class="mono muted" style="font-size:20px; font-weight:600; margin-top:4px;">—</div></div>
        <div class="card-sm"><div class="section-kicker">월가 평균 목표가</div><div class="mono" style="font-size:20px; font-weight:600; margin-top:4px;">${fmtPx(d.analyst && d.analyst.target_mean)}</div></div>
      ` : '';
      $('valProjectionChart').innerHTML = '<div class="muted" style="font-size:12px;">연간 재무제표 공시 후 자동 활성화됩니다.</div>';
      $('valSensitivityTable').innerHTML = '<div class="muted" style="font-size:12px;">민감도 데이터 없음</div>';
      $('valMultiplesBlock').innerHTML = '<div class="muted" style="font-size:12px;">상대가치 데이터 없음</div>';
      return;
    }
    const baseInp = { ...d.valuation.inputs_default };
    const slidersDef = [
      { key: 'rev_growth_5y_pct', label: '5년 매출 성장률 (%)', min: 0, max: 45, step: 0.5 },
      { key: 'target_op_margin_pct', label: '목표 영업이익률 (%)', min: 5, max: 65, step: 0.5 },
      { key: 'sales_to_capital', label: 'Sales-to-Capital 비율', min: 0.8, max: 4.0, step: 0.05 },
      { key: 'wacc_pct', label: '자본비용 WACC (%)', min: 6.0, max: 15.0, step: 0.1 },
      { key: 'terminal_growth_pct', label: '영구 성장률 (%)', min: 1.0, max: 4.5, step: 0.1 },
      { key: 'tax_rate_pct', label: '실효 세율 (%)', min: 10, max: 30, step: 0.5 },
      { key: 'terminal_roic_pct', label: '영구 ROIC (%)', min: 8, max: 35, step: 0.5 },
    ];

    const liveInp = { ...baseInp };
    $('valSliders').innerHTML = slidersDef.map((s) => `
      <div class="slider-row">
        <div class="slider-label">
          <span class="muted">${s.label}</span>
          <strong class="mono" id="slv_${s.key}">${Number(liveInp[s.key]).toFixed(s.step < 0.2 ? 2 : 1)}</strong>
        </div>
        <input class="tl-range" type="range" id="sl_${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${liveInp[s.key]}" />
      </div>
    `).join('');

    const wb = d.valuation.wacc_breakdown || {};
    $('valWaccBreakdown').innerHTML = `
      <div class="section-kicker" style="margin-bottom:6px;">WACC BREAKDOWN (${esc(wb.synthetic_rating || 'A')})</div>
      <div class="mono muted" style="display:grid; grid-template-columns:1fr 1fr; gap:4px;">
        <span>Rf: ${wb.rf_pct}%</span><span>ERP: ${wb.erp_pct}%</span>
        <span>Beta: ${wb.beta}</span><span>Ke: ${wb.cost_of_equity_pct}%</span>
        <span>Kd(세전): ${wb.cost_of_debt_pretax_pct}%</span><span>기본 WACC: ${wb.wacc_pct}%</span>
      </div>
    `;

    function recalc() {
      const res = computeDcfJS(d.price, liveInp);
      if (!res) return;
      STATE.valOverrides[sym] = {
        intrinsic_value: Number(res.intrinsic_value.toFixed(2)),
        margin_of_safety_pct: Number(res.margin_of_safety_pct.toFixed(1)),
      };
      renderScreener();

      const mosCls = res.margin_of_safety_pct >= 15 ? 'pos' : (res.margin_of_safety_pct <= -15 ? 'neg' : '');
      const an = d.analyst || {};
      $('valSummaryStrip').innerHTML = `
        <div class="card-sm"><div class="section-kicker">현재 주가</div><div class="mono" style="font-size:20px; font-weight:600; margin-top:4px;">${fmtPx(d.price)}</div></div>
        <div class="card-sm"><div class="section-kicker">다모다란 내재가치</div><div class="mono cyan" style="font-size:20px; font-weight:600; margin-top:4px;">${fmtPx(res.intrinsic_value)}</div></div>
        <div class="card-sm"><div class="section-kicker">안전마진 (MoS)</div><div class="mono ${mosCls}" style="font-size:20px; font-weight:600; margin-top:4px;">${fmtPct(res.margin_of_safety_pct)}</div></div>
        <div class="card-sm"><div class="section-kicker">월가 평균 목표가</div><div class="mono" style="font-size:20px; font-weight:600; margin-top:4px;">${fmtPx(an.target_mean)}</div></div>
      `;

      // 5Y Projection SVG bars
      const maxRev = Math.max(...res.proj.map((p) => p.revenue_m)) || 1;
      $('valProjectionChart').innerHTML = `
        <div style="display:flex; align-items:flex-end; justify-content:space-around; height:170px; padding-top:16px; border-bottom:1px solid var(--tl-border);">
          ${res.proj.map((p) => {
            const rh = Math.max(8, (p.revenue_m / maxRev) * 135);
            const fh = Math.max(4, (Math.max(0, p.fcff_m) / maxRev) * 135);
            return `
              <div style="text-align:center; width:17%;">
                <div style="display:flex; align-items:flex-end; justify-content:center; gap:4px; height:140px;">
                  <div style="width:16px; height:${rh}px; background:var(--tl-border); border-radius:2px 2px 0 0;" title="Rev $${fmtNum(p.revenue_m,0)}M"></div>
                  <div style="width:16px; height:${fh}px; background:var(--tl-cyan); border-radius:2px 2px 0 0;" title="FCFF $${fmtNum(p.fcff_m,0)}M"></div>
                </div>
                <div class="mono muted" style="font-size:10.5px; margin-top:6px;">${p.year}</div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="mono muted" style="font-size:11px; margin-top:8px; display:flex; justify-content:space-between;">
          <span>■ 매출 (회색) / ■ FCFF (시안)</span>
          <span>5년 PV: $${fmtNum(res.pv1,0)}M · 영구 PV: $${fmtNum(res.pvTv,0)}M</span>
        </div>
      `;

      // 5x5 Sensitivity Matrix
      const wSteps = [-1.0, -0.5, 0, 0.5, 1.0].map((x) => Number((liveInp.wacc_pct + x).toFixed(2)));
      const tgSteps = [-0.5, -0.25, 0, 0.25, 0.5].map((x) => Math.max(0.5, Number((liveInp.terminal_growth_pct + x).toFixed(2))));
      $('valSensitivityTable').innerHTML = `
        <table class="tl-table">
          <thead><tr><th>WACC \\ g</th>${tgSteps.map((g) => `<th class="num">${g.toFixed(2)}%</th>`).join('')}</tr></thead>
          <tbody>
            ${wSteps.map((w) => `<tr><td class="mono muted">${w.toFixed(2)}%</td>${tgSteps.map((g) => {
              const r2 = computeDcfJS(d.price, { ...liveInp, wacc_pct: w, terminal_growth_pct: g });
              if (!r2) return '<td class="num muted">—</td>';
              const under = r2.intrinsic_value >= d.price * 1.1;
              const over = r2.intrinsic_value <= d.price * 0.9;
              const isMid = w === Number(liveInp.wacc_pct.toFixed(2)) && g === Number(liveInp.terminal_growth_pct.toFixed(2));
              return `<td class="num mono ${under ? 'pos' : (over ? 'neg' : '')}" style="${isMid ? 'background:var(--tl-surface-hover); font-weight:600;' : ''}">${fmtPx(r2.intrinsic_value)}</td>`;
            }).join('')}</tr>`).join('')}
          </tbody>
        </table>
      `;

      const mult = d.valuation.multiples || {};
      $('valMultiplesBlock').innerHTML = `
        <div class="grid-4">
          <div class="card-sm"><div class="muted" style="font-size:11px;">P/E vs 업종 중앙값</div><div class="mono" style="font-size:15px; margin-top:4px;">${fmtNum(mult.pe, 1)}x <span class="muted">/ ${fmtNum(mult.industry_median_pe, 1)}x</span></div></div>
          <div class="card-sm"><div class="muted" style="font-size:11px;">EV/EBITDA vs 업종</div><div class="mono" style="font-size:15px; margin-top:4px;">${fmtNum(mult.ev_ebitda, 1)}x <span class="muted">/ ${fmtNum(mult.industry_median_ev_ebitda, 1)}x</span></div></div>
          <div class="card-sm"><div class="muted" style="font-size:11px;">EV/Sales vs 업종</div><div class="mono" style="font-size:15px; margin-top:4px;">${fmtNum(mult.ev_sales, 2)}x <span class="muted">/ ${fmtNum(mult.industry_median_ev_sales, 1)}x</span></div></div>
          <div class="card-sm"><div class="muted" style="font-size:11px;">FCF 수익률 / 배당수익률</div><div class="mono" style="font-size:15px; margin-top:4px;">${mult.fcf_yield_pct != null ? mult.fcf_yield_pct.toFixed(2) + '%' : '—'} <span class="muted">/ ${(an.dividend_yield_pct || 0).toFixed(2)}%</span></div></div>
        </div>
      `;
    }

    slidersDef.forEach((s) => {
      const inpEl = $('sl_' + s.key);
      inpEl.addEventListener('input', () => {
        liveInp[s.key] = Number(inpEl.value);
        $('slv_' + s.key).textContent = liveInp[s.key].toFixed(s.step < 0.2 ? 2 : 1);
        recalc();
      });
    });

    $('valResetBtn').onclick = () => {
      delete STATE.valOverrides[sym];
      renderValuationTab();
    };
    recalc();
  }

  // ---------- TAB 03: GLOBAL MACRO & 13F SUPERINVESTORS ----------
  function renderMacroTab() {
    const m = STATE.macro || {};
    const reg = m.regime || { current_regime: 'GOLDILOCKS', trajectory_4m: [], playbook: {} };
    $('macroRegimeBadge').textContent = (reg.playbook && reg.playbook.label_ko) || reg.current_regime;

    // 4-Quadrant SVG
    const traj = reg.trajectory_4m || [];
    const W = 420, H = 220, cx = W / 2, cy = H / 2;
    const xOf = (gz) => Math.max(20, Math.min(W - 20, cx + gz * 85));
    const yOf = (iz) => Math.max(20, Math.min(H - 20, cy - iz * 48));
    const polyPts = traj.map((p) => `${xOf(p.growth_z).toFixed(1)},${yOf(p.inflation_z).toFixed(1)}`).join(' ');

    $('macroQuadrantSvg').innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px;">
        <line x1="${cx}" y1="12" x2="${cx}" y2="${H - 12}" stroke="var(--tl-border)" stroke-dasharray="3,3" />
        <line x1="12" y1="${cy}" x2="${W - 12}" y2="${cy}" stroke="var(--tl-border)" stroke-dasharray="3,3" />
        <text x="18" y="24" fill="var(--tl-crimson)" font-size="10" font-family="JetBrains Mono">STAGFLATION (성장↓ 물가↑)</text>
        <text x="${W - 155}" y="24" fill="var(--tl-amber)" font-size="10" font-family="JetBrains Mono">REFLATION (성장↑ 물가↑)</text>
        <text x="18" y="${H - 12}" fill="var(--tl-cyan)" font-size="10" font-family="JetBrains Mono">SLOWDOWN (성장↓ 물가↓)</text>
        <text x="${W - 165}" y="${H - 12}" fill="var(--tl-pos)" font-size="10" font-family="JetBrains Mono">GOLDILOCKS (성장↑ 물가↓)</text>
        ${polyPts ? `<polyline fill="none" stroke="var(--tl-stroke)" stroke-width="1.6" points="${polyPts}" />` : ''}
        ${traj.map((p, idx) => {
          const isLast = idx === traj.length - 1;
          return `<circle cx="${xOf(p.growth_z).toFixed(1)}" cy="${yOf(p.inflation_z).toFixed(1)}" r="${isLast ? 5.5 : 3.2}" fill="${isLast ? 'var(--tl-crimson)' : 'var(--tl-surface)'}" stroke="var(--tl-stroke)" stroke-width="1.3" />` +
            `<text x="${(xOf(p.growth_z) + 7).toFixed(1)}" y="${(yOf(p.inflation_z) + 3).toFixed(1)}" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${p.month.slice(5)}</text>`;
        }).join('')}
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

    // US Treasury Yield Curve SVG
    const yc = m.yield_curve || [];
    if (yc.length >= 2) {
      const vals = yc.flatMap((y) => [y.current, y.three_months_ago]);
      const minY = Math.min(...vals) - 0.25, maxY = Math.max(...vals) + 0.25;
      const sx = (i) => 36 + (i / (yc.length - 1)) * (W - 60);
      const sy = (v) => H - 30 - ((v - minY) / (maxY - minY || 1)) * (H - 54);
      const curPts = yc.map((y, i) => `${sx(i).toFixed(1)},${sy(y.current).toFixed(1)}`).join(' ');
      const agoPts = yc.map((y, i) => `${sx(i).toFixed(1)},${sy(y.three_months_ago).toFixed(1)}`).join(' ');
      $('yieldCurveSvg').innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px;">
          <polyline fill="none" stroke="var(--tl-muted)" stroke-width="1.3" stroke-dasharray="4,3" points="${agoPts}" />
          <polyline fill="none" stroke="var(--tl-cyan)" stroke-width="2" points="${curPts}" />
          ${yc.map((y, i) => `
            <circle cx="${sx(i).toFixed(1)}" cy="${sy(y.current).toFixed(1)}" r="3.5" fill="var(--tl-cyan)" />
            <text x="${sx(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="var(--tl-muted)" font-size="10" font-family="JetBrains Mono">${y.tenor}</text>
            <text x="${sx(i).toFixed(1)}" y="${(sy(y.current) - 8).toFixed(1)}" text-anchor="middle" fill="var(--tl-text)" font-size="9.5" font-family="JetBrains Mono">${y.current.toFixed(2)}%</text>
          `).join('')}
        </svg>
      `;
    }
    const ind = m.indicators || {};
    const prox = m.market_proxies || {};
    $('macroSpreadStats').innerHTML = `
      <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11.5px; flex-wrap:wrap; gap:8px;">
        <span>연준 기준금리(Fed Funds): <strong style="color:var(--tl-text);">${ind.FEDFUNDS ? ind.FEDFUNDS.latest + '%' : '—'}</strong></span>
        <span>10Y-2Y 스프레드: <strong style="color:var(--tl-text);">${ind.T10Y2Y ? ind.T10Y2Y.latest + '%' : '—'}</strong></span>
        <span>하이일드 OAS: <strong style="color:var(--tl-text);">${ind.BAMLH0A0HYM2 ? ind.BAMLH0A0HYM2.latest + '%' : '—'}</strong></span>
        <span>VIX: <strong style="color:var(--tl-text);">${prox.vix ? prox.vix.latest : '—'}</strong> · DXY: <strong style="color:var(--tl-text);">${prox.dxy ? prox.dxy.latest : '—'}</strong></span>
      </div>
    `;

    // Macro indicator sparkline grid (6 core FRED + Fed Funds + M2 + VIX + DXY)
    const coreKeys = ['CPIAUCSL', 'PCEPILFE', 'UNRATE', 'PAYEMS', 'INDPRO', 'FEDFUNDS', 'M2SL', 'UMCSENT'];
    const fredCards = coreKeys
      .filter((k) => ind[k])
      .map((k) => {
        const v = ind[k];
        return {
          title: v.name,
          main: v.yoy_pct != null ? `${v.yoy_pct > 0 ? '+' : ''}${v.yoy_pct}% YoY` : `${v.latest}${v.unit}`,
          sub: `기준일 ${v.as_of}`,
          spark: v.sparkline,
        };
      });
    const cardList = [
      ...(fredCards.length ? fredCards : Object.entries(ind).slice(0, 6).map(([k, v]) => ({
        title: v.name, main: v.yoy_pct != null ? `${v.yoy_pct > 0 ? '+' : ''}${v.yoy_pct}% YoY` : `${v.latest}${v.unit}`,
        sub: `기준일 ${v.as_of}`, spark: v.sparkline,
      }))),
      ...(prox.vix ? [{ title: 'CBOE VIX (변동성)', main: String(prox.vix.latest), sub: `전일 ${prox.vix.prev}`, spark: prox.vix.sparkline }] : []),
      ...(prox.dxy ? [{ title: 'US Dollar Index (DXY)', main: String(prox.dxy.latest), sub: `전일 ${prox.dxy.prev}`, spark: prox.dxy.sparkline }] : []),
    ];
    $('macroIndicatorsGrid').innerHTML = cardList.map((c) => `
      <div class="card-sm">
        <div class="muted" style="font-size:11.5px;">${esc(c.title)}</div>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:6px;">
          <div>
            <div class="mono" style="font-size:17px; font-weight:600;">${esc(c.main)}</div>
            <div class="mono muted" style="font-size:10.5px;">${esc(c.sub)}</div>
          </div>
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
          <div>
            <strong style="font-size:14px;">${esc(g.name)}</strong>
            <div class="muted" style="font-size:11.5px;">${esc(g.manager)} · ${esc(g.style || '')}</div>
          </div>
          <span class="mono muted" style="font-size:10.5px;">${esc(g.filing_date || '')}</span>
        </div>
        <table class="tl-table">
          <thead><tr><th>티커</th><th>변동</th><th class="num">비중</th></tr></thead>
          <tbody>
            ${(g.positions || []).slice(0, 6).map((p) => `
              <tr class="clickable" onclick="window.TL.openTicker('${esc(p.ticker)}')">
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

  // ---------- TAB 04: MY TRUTHLINE (PORTFOLIO CORRELATION · MDD · SHARPE · BETA · DIVIDEND) ----------
  function computeWeeklyReturnMap(seriesArr) {
    const map = {};
    const dates = [];
    for (let i = 1; i < seriesArr.length; i++) {
      const p0 = seriesArr[i - 1].c, p1 = seriesArr[i].c;
      const d = seriesArr[i].d;
      if (d && p0 > 0) {
        map[d] = (p1 - p0) / p0;
        dates.push(d);
      }
    }
    return { map, dates };
  }

  function pearsonCorrByDate(mapA, mapB) {
    const a = [], b = [];
    for (const d of Object.keys(mapA)) {
      if (Object.prototype.hasOwnProperty.call(mapB, d)) {
        a.push(mapA[d]);
        b.push(mapB[d]);
      }
    }
    const n = a.length;
    if (n < 4) return 0;
    let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < n; i++) {
      const xa = a[i] - ma, xb = b[i] - mb;
      num += xa * xb; da += xa * xa; db += xb * xb;
    }
    const den = Math.sqrt(da * db);
    return den > 1e-12 ? num / den : 0;
  }

  function renderPortfolioTab() {
    const snapMap = Object.fromEntries((STATE.snapshot.tickers || []).map((t) => [t.ticker, t]));
    const seriesMap = (STATE.portfolioSeries && STATE.portfolioSeries.series) || {};
    const rfAnnual = ((STATE.macro && STATE.macro.us10y_yield) || 4.25) / 100;

    let totalVal = 0, totalCost = 0, totalDivUsd = 0;
    const enriched = STATE.portfolio.map((h) => {
      const s = snapMap[h.ticker];
      const px = s ? s.price : h.avg;
      const val = px * h.qty;
      const cost = h.avg * h.qty;
      const pnlPct = cost > 0 ? ((val / cost) - 1) * 100 : 0;
      const divY = (s && s.dividend_yield_pct) || 0;
      const divUsd = val * (divY / 100);
      totalVal += val; totalCost += cost; totalDivUsd += divUsd;

      let gexAlert = '—';
      if (s && s.gex_s1 && Math.abs(px - s.gex_s1) / px <= 0.045) gexAlert = `S1 근접 (${fmtPx(s.gex_s1)})`;
      else if (s && s.gex_r1 && Math.abs(px - s.gex_r1) / px <= 0.045) gexAlert = `R1 근접 (${fmtPx(s.gex_r1)})`;

      return { ...h, snap: s, px, val, cost, pnlPct, divY, divUsd, gexAlert };
    });

    // Portfolio 52-week date-aligned weekly return curve & risk metrics
    const spySeries = seriesMap['SPY'] || [];
    const qqqSeries = seriesMap['QQQ'] || [];
    const spyObj = computeWeeklyReturnMap(spySeries);
    const retLookup = {};
    let longestDates = spyObj.dates;
    enriched.forEach((e) => {
      if (seriesMap[e.ticker] && seriesMap[e.ticker].length >= 5) {
        const rm = computeWeeklyReturnMap(seriesMap[e.ticker]);
        retLookup[e.ticker] = rm.map;
        if (rm.dates.length > longestDates.length) longestDates = rm.dates;
      }
    });
    const refDates = spyObj.dates.length >= 4 ? spyObj.dates : longestDates;
    const weights = enriched.map((e) => (totalVal > 0 ? e.val / totalVal : 0));

    const portRets = [];
    const alignedSpyRets = [];
    for (const dt of refDates) {
      let rSum = 0, wSum = 0;
      enriched.forEach((e, idx) => {
        const m = retLookup[e.ticker];
        if (m && Object.prototype.hasOwnProperty.call(m, dt)) {
          rSum += weights[idx] * m[dt];
          wSum += weights[idx];
        }
      });
      if (wSum > 0) {
        portRets.push(rSum / wSum);
        if (Object.prototype.hasOwnProperty.call(spyObj.map, dt)) alignedSpyRets.push(spyObj.map[dt]);
        else alignedSpyRets.push(0);
      }
    }

    // Equity curve, Annualized Return, Volatility, Sharpe, MDD, Beta vs SPY
    let eq = [100], peak = 100, mdd = 0;
    portRets.forEach((r) => {
      const nxt = eq[eq.length - 1] * (1 + r);
      eq.push(nxt);
      if (nxt > peak) peak = nxt;
      const dd = (nxt / peak - 1) * 100;
      if (dd < mdd) mdd = dd;
    });
    const nW = portRets.length;
    const meanW = portRets.reduce((a, b) => a + b, 0) / Math.max(1, nW);
    const varW = nW > 1 ? portRets.reduce((a, b) => a + Math.pow(b - meanW, 2), 0) / (nW - 1) : 0;
    const annVol = Math.sqrt(varW) * Math.sqrt(52) * 100;
    const cumRetPct = (eq[eq.length - 1] / 100 - 1) * 100;
    const annRet = nW >= 4 ? (Math.pow(eq[eq.length - 1] / 100, 52 / nW) - 1) * 100 : cumRetPct;
    const sharpe = annVol > 0 ? (annRet / 100 - rfAnnual) / (annVol / 100) : 0;

    // Beta vs SPY (date-aligned)
    let cov = 0, varSpy = 0;
    const meanSpy = alignedSpyRets.reduce((a, b) => a + b, 0) / Math.max(1, alignedSpyRets.length);
    for (let i = 0; i < nW; i++) {
      cov += (portRets[i] - meanW) * (alignedSpyRets[i] - meanSpy);
      varSpy += Math.pow(alignedSpyRets[i] - meanSpy, 2);
    }
    const beta = varSpy > 1e-12 ? cov / varSpy : 1.0;
    const totalPnlPct = totalCost > 0 ? ((totalVal / totalCost) - 1) * 100 : 0;
    const portDivYield = totalVal > 0 ? (totalDivUsd / totalVal) * 100 : 0;

    $('portKpiStrip').innerHTML = `
      <div class="card-sm">
        <div class="section-kicker">총 평가액 · 수익률</div>
        <div class="mono" style="font-size:18px; font-weight:600; margin-top:4px;">${fmtMoneyCompact(totalVal)}</div>
        <div class="mono ${totalPnlPct >= 0 ? 'pos' : 'neg'}" style="font-size:11.5px;">${fmtPct(totalPnlPct)} (매입 ${fmtMoneyCompact(totalCost)})</div>
      </div>
      <div class="card-sm">
        <div class="section-kicker">연환산 변동성 · 샤프비율</div>
        <div class="mono" style="font-size:18px; font-weight:600; margin-top:4px;">${annVol.toFixed(1)}% <span class="muted" style="font-size:13px;">/ Sharpe ${sharpe.toFixed(2)}</span></div>
        <div class="mono muted" style="font-size:11px;">무위험금리 US10Y ${(rfAnnual * 100).toFixed(2)}% 기준</div>
      </div>
      <div class="card-sm">
        <div class="section-kicker">1년 최대낙폭(MDD) · 베타</div>
        <div class="mono neg" style="font-size:18px; font-weight:600; margin-top:4px;">${mdd.toFixed(1)}% <span class="muted" style="font-size:13px;">/ β ${beta.toFixed(2)}</span></div>
        <div class="mono muted" style="font-size:11px;">SPY 대비 포트폴리오 민감도</div>
      </div>
      <div class="card-sm">
        <div class="section-kicker">예상 연간 배당 · 배당률</div>
        <div class="mono pos" style="font-size:18px; font-weight:600; margin-top:4px;">${fmtMoneyCompact(totalDivUsd)}</div>
        <div class="mono muted" style="font-size:11px;">포트폴리오 평균 배당률 ${portDivYield.toFixed(2)}%</div>
      </div>
    `;

    // 1Y Performance Comparison SVG
    const normCurve = (s) => (!s.length ? [] : s.map((x) => (x.c / s[0].c) * 100));
    const spyEq = normCurve(spySeries);
    const qqqEq = normCurve(qqqSeries);
    const allV = [...eq, ...spyEq, ...qqqEq];
    const minE = Math.min(...allV) - 3, maxE = Math.max(...allV) + 3;
    const W = 440, H = 200;
    const mkLine = (arr) => arr.map((v, i) => `${(18 + (i / Math.max(1, arr.length - 1)) * (W - 36)).toFixed(1)},${(H - 22 - ((v - minE) / (maxE - minE || 1)) * (H - 40)).toFixed(1)}`).join(' ');
    $('portPerfChart').innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px;">
        ${spyEq.length ? `<polyline fill="none" stroke="var(--tl-muted)" stroke-width="1.3" stroke-dasharray="3,3" points="${mkLine(spyEq)}" />` : ''}
        ${qqqEq.length ? `<polyline fill="none" stroke="var(--tl-cyan)" stroke-width="1.4" points="${mkLine(qqqEq)}" />` : ''}
        <polyline fill="none" stroke="var(--tl-crimson)" stroke-width="2.1" points="${mkLine(eq)}" />
      </svg>
      <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11px; margin-top:8px;">
        <span><strong style="color:var(--tl-crimson);">━ 내 포트폴리오</strong> (${fmtPct(annRet)})</span>
        <span><strong style="color:var(--tl-cyan);">━ QQQ</strong> (${qqqEq.length ? fmtPct(qqqEq[qqqEq.length - 1] - 100) : '—'})</span>
        <span>┄ SPY (${spyEq.length ? fmtPct(spyEq[spyEq.length - 1] - 100) : '—'})</span>
      </div>
    `;

    // Correlation Matrix Heatmap
    const validHoldings = enriched.filter((e) => retLookup[e.ticker]).slice(0, 8);
    if (validHoldings.length >= 2) {
      $('portCorrMatrix').innerHTML = `
        <table class="tl-table">
          <thead><tr><th></th>${validHoldings.map((h) => `<th class="num" style="text-align:center;">${esc(h.ticker)}</th>`).join('')}</tr></thead>
          <tbody>
            ${validHoldings.map((rowH) => `<tr><td class="mono"><strong>${esc(rowH.ticker)}</strong></td>${validHoldings.map((colH) => {
              const c = rowH.ticker === colH.ticker ? 1.0 : pearsonCorrByDate(retLookup[rowH.ticker], retLookup[colH.ticker]);
              const bg = c >= 0.75 ? 'rgba(158,42,43,0.28)' : (c >= 0.45 ? 'rgba(217,160,67,0.18)' : (c <= 0.15 ? 'rgba(52,168,127,0.18)' : 'transparent'));
              return `<td class="corr-cell" style="background:${bg};">${c.toFixed(2)}</td>`;
            }).join('')}</tr>`).join('')}
          </tbody>
        </table>
      `;
    } else {
      $('portCorrMatrix').innerHTML = '<div class="muted" style="font-size:12px;">상관계수 분석을 위해 커버리지 종목 2개 이상이 필요합니다.</div>';
    }

    // Holdings Table
    $('portTableWrap').innerHTML = `
      <div class="table-wrap">
        <table class="tl-table">
          <thead><tr><th>티커</th><th class="num">수량</th><th class="num">평단 / 현재</th><th class="num">수익률</th><th>GEX 근접</th><th>기각</th><th></th></tr></thead>
          <tbody>
            ${enriched.map((e, idx) => `
              <tr class="clickable" onclick="window.TL.openTicker('${esc(e.ticker)}')">
                <td class="mono"><strong>${esc(e.ticker)}</strong></td>
                <td class="num mono">${e.qty}</td>
                <td class="num mono muted">${fmtPx(e.avg)} / <span style="color:var(--tl-text);">${fmtPx(e.px)}</span></td>
                <td class="num mono ${e.pnlPct >= 0 ? 'pos' : 'neg'}">${fmtPct(e.pnlPct)}</td>
                <td class="mono" style="font-size:11px;">${esc(e.gexAlert)}</td>
                <td>${e.snap ? falsifBadgeHtml(e.snap.falsification_status, e.snap.falsification_triggers) : '—'}</td>
                <td><button class="tl-btn" type="button" style="padding:2px 6px;" title="삭제" onclick="event.stopPropagation(); window.TL.removeHolding(${idx});">×</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    $('portBulkInput').value = STATE.portfolio.map((h) => `${h.ticker} ${h.qty} ${h.avg}`).join('\n');
    updateLeverageCalc();
    updateObsidianPreview();
  }

  function updateLeverageCalc() {
    const pairs = STATE.snapshot.leverage_pairs || [];
    const idx = Number($('levPairSelect').value || 0);
    const p = pairs[idx];
    const target = Number($('levTargetPrice').value || 0);
    if (!p || !p.base_price || !target) {
      $('levCalcResult').innerHTML = '<div class="muted" style="font-size:12px;">목표가를 입력하세요.</div>';
      return;
    }
    const chg = (target / p.base_price) - 1;
    const estBull = p.bull_price ? p.bull_price * (1 + chg * p.factor) : null;
    const estBear = p.bear_price ? p.bear_price * (1 - chg * p.factor) : null;
    $('levCalcResult').innerHTML = `
      <div class="mono" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; font-size:12px; padding:10px; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px;">
        <div><span class="muted">${esc(p.base)} 변화</span><br/><strong class="${chg >= 0 ? 'pos' : 'neg'}">${fmtPct(chg * 100)}</strong></div>
        <div><span class="muted">${esc(p.bull)} (${p.factor}x)</span><br/><strong>${fmtPx(estBull)}</strong></div>
        <div><span class="muted">${esc(p.bear)} (-${p.factor}x)</span><br/><strong>${fmtPx(estBear)}</strong></div>
      </div>
    `;
  }

  function buildObsidianMarkdown(d) {
    const sg = d.sigma_gex || {};
    const val = d.valuation || {};
    const f = d.falsification || {};
    const an = d.analyst || {};
    const todayStr = (STATE.snapshot.generated_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    return [
      '---',
      `ticker: ${d.ticker}`,
      `name: "${d.name}"`,
      `date: ${todayStr}`,
      `price: ${d.price}`,
      `z_score: ${sg.z_score ?? 'null'}`,
      `gamma_regime: ${sg.gamma_regime || 'N/A'}`,
      `intrinsic_value: ${val.intrinsic_value ?? 'null'}`,
      `margin_of_safety_pct: ${val.margin_of_safety_pct ?? 'null'}`,
      `falsification_status: ${f.status || 'INTACT'}`,
      'tags: [truthline, equity-research, sigma-os]',
      '---',
      '',
      `# ${d.ticker} — TRUTHLINE Snapshot (${todayStr})`,
      '> Set the Line. — by JM',
      '',
      '## 1. 옵션 · 수급 기준선',
      `- 현재가: ${fmtPx(d.price)} (${fmtPct(d.change_pct)}) | Z-Score: ${fmtZ(sg.z_score)}`,
      `- 주간 ±1σ: ${fmtPx(sg.lower_1s)} ~ ${fmtPx(sg.upper_1s)} | GEX S1: ${fmtPx(sg.gex_s1)} / R1: ${fmtPx(sg.gex_r1)} (${sg.gamma_regime})`,
      '',
      '## 2. 가치평가 & 컨센서스',
      `- 다모다란 내재가치: ${fmtPx(val.intrinsic_value)} (안전마진 ${val.margin_of_safety_pct != null ? fmtPct(val.margin_of_safety_pct) : 'N/A'})`,
      `- 월가 평균 목표가: ${fmtPx(an.target_mean)} (${an.consensus_rating || 'N/A'})`,
      '',
      '## 3. FALSIFICATION · 가설 기각 조건',
      `- 현재 판정: **${f.status || 'INTACT'}** — ${f.line_summary || ''}`,
      ...(f.conditions || []).map((c) => `- [${c.state}] ${c.label}: ${c.current} (기준: ${c.threshold})`),
    ].join('\n');
  }

  async function updateObsidianPreview() {
    const sym = $('obsTickerSelect').value;
    const d = await getTickerDetail(sym);
    if (!d) return;
    $('obsPreview').textContent = buildObsidianMarkdown(d);
  }

  // ---------- Event Wiring & Public API ----------
  function switchTab(tabId) {
    document.querySelectorAll('.nav-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tabId));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tabId));
  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $('themeToggle').addEventListener('click', () => applyTheme(STATE.theme === 'dark' ? 'light' : 'dark'));
    $('langToggle').addEventListener('click', () => applyLang(STATE.lang === 'KR' ? 'EN' : 'KR'));

    $('tzKstBtn').addEventListener('click', () => { STATE.tz = 'KST'; $('tzKstBtn').classList.add('active'); $('tzEtBtn').classList.remove('active'); renderCalendar(); });
    $('tzEtBtn').addEventListener('click', () => { STATE.tz = 'ET'; $('tzEtBtn').classList.add('active'); $('tzKstBtn').classList.remove('active'); renderCalendar(); });

    $('sectorFilter').addEventListener('change', (e) => { STATE.sectorFilter = e.target.value; renderScreener(); });
    $('sortSelect').addEventListener('change', (e) => { STATE.sortBy = e.target.value; renderScreener(); });
    $('viewListBtn').addEventListener('click', () => { STATE.viewMode = 'list'; $('viewListBtn').classList.add('active'); $('viewCardBtn').classList.remove('active'); renderScreener(); });
    $('viewCardBtn').addEventListener('click', () => { STATE.viewMode = 'card'; $('viewCardBtn').classList.add('active'); $('viewListBtn').classList.remove('active'); renderScreener(); });

    $('valTickerSelect').addEventListener('change', (e) => { STATE.activeValTicker = e.target.value; renderValuationTab(); });
    $('guruSelect').addEventListener('change', renderGuruBoard);

    $('levPairSelect').addEventListener('change', () => {
      const p = (STATE.snapshot.leverage_pairs || [])[Number($('levPairSelect').value || 0)];
      if (p && p.base_price) $('levTargetPrice').value = (p.base_price * 0.95).toFixed(2);
      updateLeverageCalc();
    });
    $('levTargetPrice').addEventListener('input', updateLeverageCalc);
    $('obsTickerSelect').addEventListener('change', updateObsidianPreview);
    $('obsCopyBtn').addEventListener('click', () => {
      navigator.clipboard && navigator.clipboard.writeText($('obsPreview').textContent);
      $('obsCopyBtn').textContent = '복사 완료!';
      setTimeout(() => { $('obsCopyBtn').textContent = '마크다운 복사'; }, 1500);
    });

    const addBtn = $('portAddBtn');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const tk = ($('portAddTicker').value || '').trim().toUpperCase();
        const qty = Number($('portAddQty').value || 0);
        const avg = Number($('portAddAvg').value || 0);
        if (!tk || !(qty > 0) || !(avg > 0)) return;
        const existing = STATE.portfolio.find((h) => h.ticker === tk);
        if (existing) {
          const totalQ = existing.qty + qty;
          existing.avg = Number(((existing.qty * existing.avg + qty * avg) / totalQ).toFixed(2));
          existing.qty = Number(totalQ.toFixed(4));
        } else {
          STATE.portfolio.push({ ticker: tk, qty, avg });
        }
        localStorage.setItem('tl_portfolio_v4', JSON.stringify(STATE.portfolio));
        $('portAddTicker').value = '';
        $('portAddQty').value = '';
        $('portAddAvg').value = '';
        renderPortfolioTab();
      });
    }

    $('portBulkApplyBtn').addEventListener('click', () => {
      const lines = $('portBulkInput').value.split('\n').map((l) => l.trim()).filter(Boolean);
      const parsed = [];
      lines.forEach((l) => {
        const parts = l.split(/[\s,]+/);
        if (parts.length >= 3) {
          const tk = parts[0].toUpperCase(), qty = Number(parts[1]), avg = Number(parts[2]);
          if (tk && qty > 0 && avg > 0) parsed.push({ ticker: tk, qty, avg });
        }
      });
      if (parsed.length) {
        STATE.portfolio = parsed;
        localStorage.setItem('tl_portfolio_v4', JSON.stringify(parsed));
        renderPortfolioTab();
      }
    });
    $('portResetBtn').addEventListener('click', () => {
      STATE.portfolio = DEFAULT_PORTFOLIO.slice();
      localStorage.setItem('tl_portfolio_v4', JSON.stringify(STATE.portfolio));
      renderPortfolioTab();
    });
    $('portExportBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(STATE.portfolio, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'truthline-portfolio.json'; a.click();
    });

    // Modal controls & global keyboard shortcuts (ESC, /)
    let slashShortcutPending = false;
    $('modalCloseBtn').addEventListener('click', () => $('tickerModal').classList.remove('open'));
    $('tickerModal').addEventListener('click', (e) => { if (e.target.id === 'tickerModal') $('tickerModal').classList.remove('open'); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        $('tickerModal').classList.remove('open');
        $('searchResults').classList.remove('open');
      } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/i.test((document.activeElement && document.activeElement.tagName) || '')) {
        e.preventDefault();
        e.stopPropagation();
        slashShortcutPending = true;
        $('globalSearch').focus();
        setTimeout(() => { slashShortcutPending = false; }, 150);
      }
    }, true);
    const modalObsBtn = $('modalObsCopyBtn');
    if (modalObsBtn) {
      modalObsBtn.addEventListener('click', async () => {
        if (!STATE.activeModalTicker) return;
        const d = await getTickerDetail(STATE.activeModalTicker);
        if (!d) return;
        const md = buildObsidianMarkdown(d);
        if (navigator.clipboard) navigator.clipboard.writeText(md).catch(() => {});
        modalObsBtn.textContent = '복사 완료!';
        setTimeout(() => { modalObsBtn.textContent = 'Obsidian YAML'; }, 1500);
      });
    }
    $('modalJumpValBtn').addEventListener('click', () => {
      if (STATE.activeModalTicker) {
        STATE.activeValTicker = STATE.activeModalTicker;
        $('valTickerSelect').value = STATE.activeModalTicker;
        $('tickerModal').classList.remove('open');
        switchTab('valuation');
        renderValuationTab();
      }
    });
    document.querySelectorAll('[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        STATE.activeModalSubtab = btn.dataset.subtab;
        document.querySelectorAll('[data-subtab]').forEach((b) => b.classList.toggle('active', b === btn));
        const d = await getTickerDetail(STATE.activeModalTicker);
        if (d) renderModalSubtab(d);
      });
    });

    // Global Search
    const searchInput = $('globalSearch');
    const searchRes = $('searchResults');
    searchInput.addEventListener('input', () => {
      if (slashShortcutPending && searchInput.value.startsWith('/')) {
        searchInput.value = searchInput.value.slice(1);
        slashShortcutPending = false;
      }
      const q = searchInput.value.trim().toLowerCase();
      if (!q) { searchRes.classList.remove('open'); return; }
      const matches = (STATE.snapshot.tickers || []).filter((t) =>
        t.ticker.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)
      ).slice(0, 8);
      if (!matches.length) { searchRes.classList.remove('open'); return; }
      searchRes.innerHTML = matches.map((m) => `
        <div class="search-item" onclick="window.TL.openTicker('${esc(m.ticker)}'); document.getElementById('searchResults').classList.remove('open'); document.getElementById('globalSearch').value='';">
          <span><strong class="mono">${esc(m.ticker)}</strong> <span class="muted">${esc(m.name)}</span></span>
          <span class="mono">${fmtPx(m.price)} (${fmtZ(m.z_score)})</span>
        </div>
      `).join('');
      searchRes.classList.add('open');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-wrap')) searchRes.classList.remove('open');
    });
  }

  window.TL = {
    switchTab,
    openTicker,
    setGroup: (g) => { STATE.groupFilter = g; renderGroupChips(); renderScreener(); },
    setChartMode: async (m) => { STATE.chartMode = m; const d = await getTickerDetail(STATE.activeModalTicker); if (d) renderModalSubtab(d); },
    toggleOverlay: async (k) => { STATE.chartOverlays[k] = !STATE.chartOverlays[k]; const d = await getTickerDetail(STATE.activeModalTicker); if (d) renderModalSubtab(d); },
    saveCustomThesis: (sym) => {
      const el = $('customThesisInput');
      if (el) {
        localStorage.setItem('tl_thesis_' + sym, el.value);
        el.style.borderColor = 'var(--tl-pos)';
        setTimeout(() => { el.style.borderColor = ''; }, 900);
      }
    },
    removeHolding: (idx) => {
      if (idx >= 0 && idx < STATE.portfolio.length) {
        STATE.portfolio.splice(idx, 1);
        localStorage.setItem('tl_portfolio_v4', JSON.stringify(STATE.portfolio));
        renderPortfolioTab();
      }
    },
  };

  applyTheme(STATE.theme);
  applyLang(STATE.lang);
  bindEvents();
  initData();
})();
