/* =========================================================================
   TRUTHLINE v5 — AI Research Full-Page Workspace + Market Indicators + SigmaRange + Damodaran
   MACRO · FUNDAMENTALS · VALUATION | Set the Line. — by JM
========================================================================= */

(function () {
  'use strict';

  const FIXED_DENSITY = 100000;
  const FIXED_MOTION = 'active';
  const VALID_GLASS_TIERS = ['translucent', 'standard', 'opaque'];

  // Clear legacy density/motion overrides so engine always runs at 100K active
  try {
    localStorage.removeItem('tl_density');
    localStorage.removeItem('tl_density_v15');
    localStorage.removeItem('tl_motion');
    localStorage.removeItem('tl_motion_v15');
  } catch (_) {}

  const GLASS_MIGRATION_VER = '15.13';
  const CHART_MODE_MIGRATION_VER = '16.1';

  function resolveInitialQuoteChartMode() {
    try {
      if (localStorage.getItem('tl_quote_chart_ver') !== CHART_MODE_MIGRATION_VER) {
        localStorage.setItem('tl_quote_chart_ver', CHART_MODE_MIGRATION_VER);
        localStorage.setItem('tl_quote_chart_mode', 'tradingview');
        return 'tradingview';
      }
      const saved = localStorage.getItem('tl_quote_chart_mode');
      return (saved === 'truthline' || saved === 'tradingview') ? saved : 'tradingview';
    } catch (_) {
      return 'tradingview';
    }
  }

  function resolveInitialGlass() {
    try {
      if (localStorage.getItem('tl_glass_ver') !== GLASS_MIGRATION_VER) {
        localStorage.setItem('tl_glass_ver', GLASS_MIGRATION_VER);
        localStorage.setItem('tl_glass', 'standard');
        localStorage.setItem('tl_glass_v16', 'standard');
        return 'standard';
      }
      const saved = localStorage.getItem('tl_glass') || localStorage.getItem('tl_glass_v16');
      return VALID_GLASS_TIERS.includes(saved) ? saved : 'standard';
    } catch (_) {
      return 'standard';
    }
  }

  function resolveInitialAdminMode() {
    try {
      const qs = new URLSearchParams(window.location.search || '');
      if (qs.get('admin') === '1') {
        localStorage.setItem('tl_admin', '1');
        return true;
      }
      if (qs.get('admin') === '0') {
        localStorage.setItem('tl_admin', '0');
        return false;
      }
      return localStorage.getItem('tl_admin') === '1';
    } catch (_) {
      return false;
    }
  }

  const STATE = {
    mode: 'DEMO',
    theme: localStorage.getItem('tl_theme_v15') || 'dark',
    glass: resolveInitialGlass(),
    shaderMode: localStorage.getItem('tl_shader_v15') || 'nebula',
    adminMode: resolveInitialAdminMode(),
    density: FIXED_DENSITY,
    motion: FIXED_MOTION,
    tz: 'KST',
    viewMode: 'card',
    groupFilter: 'ALL',
    sectorFilter: 'ALL',
    sortBy: 'default',
    sortDir: 'desc',
    searchQuery: '',
    heatmapMode: 'change',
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
    summaryRange: '6M',
    summaryShowMa: false,
    summaryShowBands: false,
    summaryShowA1: true,
    summaryShowA2: true,
    finPeriod: 'annual',
    finStatement: 'IS',
    irFilter: 'ALL',
    insiderFilter: 'ALL',
    optChartMode: 'candle',
    optOverlays: { sigma: true, gex1: true, gex2: false, zg: true },
    indCategory: 'ALL',
    hiddenIndicators: JSON.parse(localStorage.getItem('tl_hidden_inds_v6') || '[]'),
    activePortSubtab: 'holdings',
    portChartTab: 'value',
    portStackMode: 'stacked',
    portTf: '1Y',
    selectedHoldingTicker: null,
    editingHoldingTicker: null,
    portCurrency: localStorage.getItem('tl_port_currency') || 'USD',
    usdKrw: Number(localStorage.getItem('tl_fx_usdkrw')) || 1337.9,
    fxSource: localStorage.getItem('tl_fx_source') || '서울외환 마감기준',
    fxUpdatedAt: localStorage.getItem('tl_fx_updated_at') || '2026-11-27',
    fxManual: localStorage.getItem('tl_fx_manual') === '1',
    drawerTab: 'overview',
    heroCollapsed: false,
    indCompactMode: false,
    portChartCollapsed: false,
    tmUni: 'ALL',
    tmSize: 'mcap',
    tmColor: 'change',
    activeNarrativePhase: 5,
    openWatchpointIdx: 0,
    marketColor: localStorage.getItem('tl_mkt_color_v10') || 'us',
    heroBoxMode: localStorage.getItem('tl_hero_box_v10') || 'benchmarks',
    tmZoomSector: null,
    guideMode: 'beginner',
    railTab: 'signals',
    quickDrawerTicker: null,
    fvPulseCollapsed: localStorage.getItem('tl_fv_pulse_col') === '1',
    fvLeftTab: localStorage.getItem('tl_fv_left_tab') || 'gainers',
    fvRightTab: localStorage.getItem('tl_fv_right_tab') || 'losers',
    // Phase 2: Multi-filter Screener + Groups
    fvFiltersOpen: false,
    fvFilters: {
      mcap: 'ALL',
      pe: 'ALL',
      upside: 'ALL',
      roic: 'ALL',
      pos: 'ALL',
      gamma: 'ALL',
      div: 'ALL',
      smart: 'ALL',
      short: 'ALL',
      earn_soon: 'ALL',
      ext: 'ALL',
    },
    groupsMetric: 'change',
    // Phase 3: Insider, News & Futures feeds
    insiderTabMode: 'insider',
    insiderBoardFilter: 'ALL',
    newsFilterTicker: '',
    newsCat: 'pick',
    newsSentiment: 'ALL',
    newsSearchQuery: '',
    newsLimit: 40,
    screenerLimit: 36,
    fvSnapFull: true,
    quoteChartMode: resolveInitialQuoteChartMode(),
    monetization: null,
    futuresFeed: null,
    newsFeed: null,
    insiderFeed: null,
  };

  // Phase 4: Non-intrusive Finviz-style Ad / Affiliate Slot Config (disabled by default until ready)
  window.TL_MONETIZATION = window.TL_MONETIZATION || {
    enabled: false,
    topBannerHtml: '',
    quoteFooterHtml: '',
  };

  let bgEngine = null;

  const DEFAULT_PORTFOLIO = [
    { ticker: 'NVDA', qty: 40, avg: 122.0 },
    { ticker: 'MSFT', qty: 15, avg: 418.0 },
    { ticker: 'GOOGL', qty: 35, avg: 175.0 },
    { ticker: 'TSM', qty: 25, avg: 172.0 },
    { ticker: 'QQQ', qty: 12, avg: 540.0 },
    { ticker: 'BTC-USD', qty: 0.12, avg: 78500.0 },
  ];

  const KO_TICKER_ALIASES = {"IWM": "러셀2000 러셀 중소형주", "TSLA": "테슬라 전기차 자율주행", "ZS": "지스케일러 제트스케일러 보안", "META": "메타 페이스북 인스타그램", "AXON": "액슨 액슨엔터프라이즈 테이저", "PLTR": "팔란티어 팔란티어테크놀로지스", "CHTR": "차터 차터커뮤니케이션", "NKE": "나이키", "CSGP": "코스타 코스타그룹", "SPY": "스파이 에스앤피500 S&P500", "NVDA": "엔비디아 지포스 블랙웰", "QCOM": "퀄컴 스냅드래곤", "PYPL": "페이팔", "MELI": "메르카도리브레 메르카도", "DIS": "디즈니 월트디즈니", "QQQ": "큐큐큐 나스닥100 나스닥", "V": "비자 비자카드", "AAPL": "애플 아이폰 맥북", "XLF": "금융섹터 금융ETF", "LIN": "린데 산업가스", "MA": "마스터카드 마스터", "AMGN": "암젠", "TQQQ": "티큐큐큐 나스닥3배 레버리지", "APP": "앱러빈 앱로빈", "SHOP": "쇼피파이", "FTNT": "포티넷 보안", "IONQ": "아이온큐 양자컴퓨터 양자", "CDW": "씨디더블유", "BABA": "알리바바", "PCAR": "파카 패카 트럭", "NFLX": "넷플릭스", "HON": "허니웰", "BA": "보잉 항공", "CTSH": "코그니전트", "REGN": "리제네론", "AZN": "아스트라제네카", "DASH": "도어대시", "SBUX": "스타벅스 스벅", "ADP": "에이디피 오토매틱데이터프로세싱", "TTWO": "테이크투 락스타 GTA", "GILD": "길리어드 길리어드사이언스", "SMH": "반도체ETF 반에크반도체", "ISRG": "인튜이티브서지컬 다빈치 로봇수술", "IDXX": "아이덱스 아이덱스랩스", "CSCO": "시스코 시스코시스템즈", "FAST": "패스널 패스트널", "TSM": "티에스엠씨 대만반도체 파운드리", "WMT": "월마트", "ADBE": "어도비 포토샵", "ROP": "로퍼 로퍼테크놀로지스", "CDNS": "케이던스 케이던스디자인", "JPM": "제이피모건 JP모건 제이피모간", "DXCM": "덱스콤", "MPWR": "모놀리식파워 모놀리식", "CSX": "씨에스엑스 철도", "BKR": "베이커휴즈", "GEHC": "지이헬스케어 GE헬스케어", "PDD": "핀둬둬 피디디 테무", "NXPI": "엔엑스피 NXP반도체", "CMCSA": "컴캐스트 콤캐스트", "ORLY": "오라일리 오라일리오토모티브", "CPRT": "코파트", "TTD": "트레이드데스크 더트레이드데스크", "BAC": "뱅크오브아메리카 보아", "INTC": "인텔", "RKLB": "로켓랩 우주", "MU": "마이크론 마이크론테크놀로지 HBM 메모리", "KLAC": "케이엘에이 클라 반도체장비", "ARM": "암 암홀딩스", "UBER": "우버", "SOFI": "소파이 소파이테크놀로지스", "TEAM": "아틀라시안 지라", "PAYX": "페이첵스", "KHC": "크래프트하인즈 하인즈", "ON": "온세미 온세미컨덕터", "HOOD": "로빈후드", "MRVL": "마벨 마블 마벨테크놀로지", "ROST": "로스스토어 로스", "CTAS": "신타스", "GE": "지에이에어로스페이스 GE에어로스페이스 제너럴일렉트릭", "GOOGL": "구글 알파벳 유튜브 제미나이", "TXN": "텍사스인스트루먼트 텍사스인스트루먼츠", "ABNB": "에어비앤비", "MAR": "메리어트 호텔", "ODFL": "올드도미니언 물류", "SOXX": "속스 반도체ETF 아이셰어즈반도체", "MCHP": "마이크로칩 마이크로칩테크놀로지", "XEL": "엑셀에너지 전력", "SMCI": "슈퍼마이크로 슈마컴", "NET": "클라우드플레어", "SNPS": "시놉시스", "LULU": "룰루레몬", "PEP": "펩시 펩시코", "BIIB": "바이오젠", "PANW": "팔로알토 팔로알토네트웍스 보안", "CRM": "세일즈포스", "FANG": "다이아몬드백 다이아몬드백에너지", "LLY": "일라이릴리 릴리 비만치료제", "GFS": "글로벌파운드리", "SPCX": "스페이스엑스 스페이스X 우주", "SOXL": "속슬 반도체3배 레버리지", "EXC": "엑셀론 전력", "UNH": "유나이티드헬스 유나이티드헬스그룹", "AMZN": "아마존 AWS", "AEP": "아메리칸일렉트릭파워 전력", "TMUS": "티모바일", "BKNG": "부킹홀딩스 부킹닷컴", "MDLZ": "몬델리즈 오레오", "VRTX": "버텍스 버텍스파마", "WDAY": "워크데이", "ASML": "에이에스엠엘 아스몰 노광장비", "CRWD": "크라우드스트라이크 크라우드 보안", "ORCL": "오라클", "AMAT": "어플라이드머티어리얼즈 어플라이드 반도체장비", "MNST": "몬스터 몬스터베버리지 에너지드링크", "DDOG": "데이터독", "COIN": "코인베이스", "SNOW": "스노우플레이크", "MSFT": "마이크로소프트 마소 윈도우 애저", "CCEP": "코카콜라유로퍼시픽 코카콜라", "LRCX": "램리서치 반도체장비", "XLE": "에너지섹터 에너지ETF", "ADSK": "오토데스크 오토캐드", "OKLO": "오클로 소형원전 SMR 원전", "AVGO": "브로드컴 아바고", "MSTR": "스트래티지 마이크로스트래티지 비트코인", "ANT": "앤트 앤트로픽 클로드", "KDP": "큐리그닥터페퍼 닥터페퍼", "HIMS": "힘스앤허스 힘스 원격의료", "VRSK": "베리스크 베리스크애널리틱스", "COST": "코스트코", "BTC-USD": "비트코인 비코 코인 크립토", "INTU": "인튜이트 터보택스", "CEG": "컨스텔레이션에너지 원전 원자력", "XOM": "엑슨모빌 엑손 정유", "AMD": "에이엠디 암드 라이젠", "ADI": "아날로그디바이스 아날로그디바이시스", "WBD": "워너브라더스 워너브라더스디스커버리", "EA": "일렉트로닉아츠 이에이 게임", "DIA": "다우존스 다우30 ETF", "VOO": "뱅가드S&P500 S&P500 ETF", "NVO": "노보노디스크 위고비 비만치료제", "SMR": "뉴스케일 뉴스케일파워 소형원전 원전", "RGTI": "리게티 리게티컴퓨팅 양자컴퓨터 양자", "QBTS": "디웨이브 디웨이브퀀텀 양자컴퓨터 양자", "ASTS": "AST스페이스모바일 위성 우주", "JOBY": "조비 조비에비에이션 도심항공 UAM", "CRWV": "코어위브 AI클라우드 GPU", "NBIS": "네비우스 네비우스그룹 AI인프라", "ALAB": "아스테라 아스테라랩스 AI반도체", "CLS": "셀레스티카 AI네트워킹", "FN": "패브리넷 광트랜시버", "TEM": "템퍼스 템퍼스AI AI헬스케어", "AFRM": "어펌 BNPL 핀테크", "NU": "누홀딩스 누뱅크 핀테크", "TOST": "토스트 레스토랑SaaS", "SPOT": "스포티파이 음원 스트리밍", "SE": "씨리미티드 쇼피 동남아", "DUOL": "듀오링고 에듀테크", "RBLX": "로블록스 게임 메타버스", "GRAB": "그랩 동남아 슈퍼앱"};

  function getKoPrimaryName(ticker) {
    const raw = KO_TICKER_ALIASES[String(ticker || '').toUpperCase()];
    return raw ? raw.split(' ')[0] : '';
  }

  function matchesTickerQuery(item, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!q) return true;
    const sym = String(item.ticker || '').toLowerCase();
    const name = String(item.name || '').toLowerCase().replace(/\s+/g, '');
    const sec = String(item.sector || '').toLowerCase().replace(/\s+/g, '');
    const ko = String(KO_TICKER_ALIASES[String(item.ticker || '').toUpperCase()] || '').toLowerCase().replace(/\s+/g, '');
    const m = v15SigMeta(v15SignalOf(item));
    const sigStr = (m.label + m.full).toLowerCase().replace(/\s+/g, '');
    return sym.includes(q) || name.includes(q) || sec.includes(q) || ko.includes(q) || sigStr.includes(q);
  }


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

  let toastTimer = null;
  function showToast(htmlMsg, durationMs = 3800) {
    const el = $('tl-toast');
    if (!el) return;
    el.innerHTML = htmlMsg;
    el.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('visible');
    }, durationMs);
  }

  async function fetchLiveFxRate(force = false) {
    if (STATE.fxManual && !force) return;
    const lastTs = Number(localStorage.getItem('tl_fx_fetch_ts') || 0);
    if (!force && Date.now() - lastTs < 30 * 60 * 1000 && localStorage.getItem('tl_fx_usdkrw')) {
      return;
    }
    const endpoints = [
      { url: 'https://open.er-api.com/v6/latest/USD', parse: (j) => j && j.rates && j.rates.KRW, label: '실시간 환율' },
      { url: 'https://api.frankfurter.app/latest?from=USD&to=KRW', parse: (j) => j && j.rates && j.rates.KRW, label: 'ECB 기준환율' },
    ];
    for (const ep of endpoints) {
      try {
        const res = await fetch(ep.url, { cache: 'no-store' });
        if (!res.ok) continue;
        const json = await res.json();
        const rate = Number(ep.parse(json));
        if (!isNaN(rate) && rate > 800 && rate < 2500) {
          STATE.usdKrw = Number(rate.toFixed(2));
          STATE.fxSource = ep.label;
          STATE.fxUpdatedAt = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
          STATE.fxManual = false;
          localStorage.setItem('tl_fx_usdkrw', String(STATE.usdKrw));
          localStorage.setItem('tl_fx_source', STATE.fxSource);
          localStorage.setItem('tl_fx_updated_at', STATE.fxUpdatedAt);
          localStorage.setItem('tl_fx_manual', '0');
          localStorage.setItem('tl_fx_fetch_ts', String(Date.now()));
          if (STATE.activeTab === 'portfolio') renderPortfolioTab();
          if (force) showToast(`환율 갱신 완료: <strong>$1 = ₩${STATE.usdKrw.toLocaleString('ko-KR')}</strong> (${STATE.fxSource})`);
          return;
        }
      } catch (_) {}
    }
    if (force) showToast(`오프라인 상태 — 저장된 기준환율 <strong>₩${STATE.usdKrw.toLocaleString('ko-KR')}</strong> 적용 중`);
  }

  function fmtKrwCompact(krw) {
    if (krw == null || isNaN(krw)) return '—';
    const sign = krw < 0 ? '-' : '';
    const a = Math.abs(krw);
    if (a >= 1e8) return sign + '₩' + (a / 1e8).toFixed(2) + '억';
    if (a >= 1e4) return sign + '₩' + Math.round(a / 1e4).toLocaleString('ko-KR') + '만';
    return sign + '₩' + Math.round(a).toLocaleString('ko-KR');
  }

  function fmtKrwExact(krw) {
    if (krw == null || isNaN(krw)) return '—';
    const sign = krw < 0 ? '-' : '';
    return sign + '₩' + Math.round(Math.abs(krw)).toLocaleString('ko-KR');
  }

  function fmtPortPx(usd) {
    if (usd == null || isNaN(usd)) return '—';
    const fx = STATE.usdKrw || 1337.9;
    if (STATE.portCurrency === 'KRW') return fmtKrwExact(usd * fx);
    if (STATE.portCurrency === 'BOTH') return `${fmtPx(usd)} <span class="muted" style="font-size:10.5px;">(${fmtKrwExact(usd * fx)})</span>`;
    return fmtPx(usd);
  }

  function fmtPortMoney(usd, signed = false) {
    if (usd == null || isNaN(usd)) return '—';
    const fx = STATE.usdKrw || 1337.9;
    const pfx = signed && usd > 0 ? '+' : '';
    if (STATE.portCurrency === 'KRW') return pfx + fmtKrwCompact(usd * fx);
    if (STATE.portCurrency === 'BOTH') return `${pfx}${fmtMoneyCompact(usd)} <span class="muted" style="font-size:10.5px;">(${pfx}${fmtKrwCompact(usd * fx)})</span>`;
    return pfx + fmtMoneyCompact(usd);
  }

  function syncPortfolioToWatchlist(saveStorage = true) {
    if (!Array.isArray(STATE.portfolio)) return;
    let changed = false;
    STATE.portfolio.forEach((p) => {
      if (p && p.ticker && !STATE.watchlist.includes(p.ticker)) {
        STATE.watchlist.push(p.ticker);
        changed = true;
      }
    });
    if (changed && saveStorage) {
      localStorage.setItem('tl_watchlist_v5', JSON.stringify(STATE.watchlist));
    }
  }

  const getCssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function applyV15EngineState(rerender = false) {
    if (!VALID_GLASS_TIERS.includes(STATE.glass)) STATE.glass = 'standard';
    STATE.density = FIXED_DENSITY;
    STATE.motion = FIXED_MOTION;

    const html = document.documentElement;
    html.setAttribute('data-theme', STATE.theme);
    html.setAttribute('data-glass', STATE.glass);
    html.setAttribute('data-market-color', STATE.marketColor);
    html.setAttribute('data-admin', STATE.adminMode ? '1' : '0');

    localStorage.setItem('tl_theme_v15', STATE.theme);
    localStorage.setItem('tl_glass_ver', GLASS_MIGRATION_VER);
    localStorage.setItem('tl_glass_v16', STATE.glass);
    localStorage.setItem('tl_glass', STATE.glass);
    localStorage.setItem('tl_glass_v15', STATE.glass);
    localStorage.setItem('tl_mkt_color_v10', STATE.marketColor);
    localStorage.setItem('tl_shader_v15', STATE.shaderMode);
    try { localStorage.setItem('tl_admin', STATE.adminMode ? '1' : '0'); } catch (_) {}

    if (bgEngine) {
      bgEngine.setTheme(STATE.theme);
      bgEngine.setMode(STATE.shaderMode);
      bgEngine.setDensity(FIXED_DENSITY);
      bgEngine.setMotion(FIXED_MOTION);
    }

    const shaderBar = $('shader-mode-bar');
    if (shaderBar) shaderBar.style.opacity = STATE.theme === 'dark' ? '1' : '0.48';

    const themeBtn = $('themeToggleBtn');
    if (themeBtn) {
      themeBtn.innerHTML = STATE.theme === 'dark'
        ? '<span class="tl-theme-ico">☀</span><span class="tl-theme-lbl">화이트</span>'
        : '<span class="tl-theme-ico">☾</span><span class="tl-theme-lbl">다크</span>';
      themeBtn.title = STATE.theme === 'dark' ? '화이트 테마로 전환' : '다크 테마로 전환';
    }

    const adminBtn = $('adminModeToggleBtn');
    if (adminBtn) {
      adminBtn.textContent = STATE.adminMode ? 'ON' : 'OFF';
      adminBtn.classList.toggle('active', !!STATE.adminMode);
    }

    document.querySelectorAll('[data-set-theme]').forEach((b) => b.classList.toggle('active', b.dataset.setTheme === STATE.theme));
    document.querySelectorAll('[data-set-glass]').forEach((b) => b.classList.toggle('active', b.dataset.setGlass === STATE.glass));
    document.querySelectorAll('[data-set-mkt]').forEach((b) => b.classList.toggle('active', b.dataset.setMkt === STATE.marketColor));
    document.querySelectorAll('[data-set-shader]').forEach((b) => b.classList.toggle('active', b.dataset.setShader === STATE.shaderMode));

    const fav = $('faviconLink');
    if (fav) fav.href = `./assets/png/truthline-favicon-64x64-${STATE.theme === 'light' ? 'white' : 'dark'}.png`;

    if (rerender && STATE.snapshot) {
      renderMarketTab();
      if (STATE.activeTab === 'quote') {
        renderQuoteWorkspace();
        const d = STATE.detailCache[STATE.activeQuoteTicker];
        if (d) {
          if (STATE.activeQuoteSubtab === 'summary' && STATE.quoteChartMode !== 'tradingview') setTimeout(() => drawSummaryChart(d), 20);
          if (STATE.activeQuoteSubtab === 'options') setTimeout(() => drawOptionsCanvas(d), 20);
          if (STATE.activeQuoteSubtab === 'narrative') setTimeout(() => drawTimelineNarrativeCanvas(d), 20);
        }
      }
      if (STATE.activeTab === 'portfolio') renderPortfolioTab();
      if (STATE.quickDrawerTicker) openQuickDrawer(STATE.quickDrawerTicker);
    }
  }

  function applyTheme(theme) {
    STATE.theme = theme === 'light' ? 'light' : 'dark';
    applyV15EngineState(true);
  }

  function applyMarketColor(mc) {
    STATE.marketColor = mc === 'kr' ? 'kr' : 'us';
    applyV15EngineState(true);
  }

  function getMarketColorHex(isPositive) {
    const isLight = STATE.theme === 'light';
    if (STATE.marketColor === 'kr') {
      return isPositive ? (isLight ? '#B91C1C' : '#F87171') : (isLight ? '#1D4ED8' : '#60A5FA');
    }
    return isPositive ? (isLight ? '#047857' : '#34D399') : (isLight ? '#B91C1C' : '#F87171');
  }

  function posOf(obj) {
    return Math.round((tlRangeOf(obj) - 50) * 2);
  }

  function formatPosV15(pos) {
    if (pos <= -25) return { text: `눌림 ${pos}`, cls: 'up-txt' };
    if (pos >= 35) return { text: `과열 +${pos}`, cls: 'down-txt' };
    return { text: `중립 ${pos > 0 ? '+' + pos : pos}`, cls: 'flat-txt' };
  }

  function fairValueOf(row) {
    if (!row) return null;
    if (row.truthline_target != null && typeof row.truthline_target === 'object') {
      return row.truthline_target.target_price != null ? Number(row.truthline_target.target_price) : null;
    }
    if (row.truthline_target != null && !isNaN(row.truthline_target)) return Number(row.truthline_target);
    if (row.intrinsic_value != null && !isNaN(row.intrinsic_value)) return Number(row.intrinsic_value);
    return null;
  }

  function upsideOf(row) {
    if (!row) return null;
    if (row.truthline_upside_pct != null && !isNaN(row.truthline_upside_pct)) return Number(row.truthline_upside_pct);
    if (row.truthline_target && typeof row.truthline_target === 'object' && row.truthline_target.upside_pct != null) {
      return Number(row.truthline_target.upside_pct);
    }
    if (row.margin_of_safety_pct != null && !isNaN(row.margin_of_safety_pct)) return Number(row.margin_of_safety_pct);
    const fv = fairValueOf(row);
    const px = Number(row.price || 0);
    if (fv != null && px > 0) return ((fv - px) / px) * 100;
    return null;
  }

  function v15SignalOf(row) {
    if (!row) return 'cruise';
    const trig = Number(
      row.falsification_triggers != null
        ? row.falsification_triggers
        : (row.falsification && row.falsification.triggered_count != null ? row.falsification.triggered_count : 0)
    );
    if (trig >= 2) return 'falsified';
    if (trig === 1) return 'watch';
    const pos = posOf(row);
    const up = upsideOf(row);
    if (row.tl_state === 'LINE_LOCK' || row.truthline_signal === 'STRONG_LINE_LOCK' || (pos <= -35 && up != null && up >= 15)) {
      return 'lock';
    }
    return 'cruise';
  }

  function renderSigIcon(sig, size = 14) {
    if (sig === 'lock') {
      return `<svg class="sig-svg-lock" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="display:inline-block;vertical-align:-0.18em;flex-shrink:0;"><polygon points="12.0,1.4 14.7,8.3 22.1,8.7 16.4,13.4 18.2,20.6 12.0,16.6 5.8,20.6 7.6,13.4 1.9,8.7 9.3,8.3" fill="none" stroke="url(#tl-lock-prism)" stroke-width="1.4" stroke-linejoin="round"/><polygon points="12.0,6.9 13.3,10.2 16.9,10.4 14.1,12.7 15.0,16.1 12.0,14.2 9.0,16.1 9.9,12.7 7.1,10.4 10.7,10.2" fill="url(#tl-lock-prism)"/></svg>`;
    }
    if (sig === 'cruise') return '◎';
    if (sig === 'watch') return '△';
    return '✕';
  }

  function v15SigMeta(sig) {
    switch (sig) {
      case 'lock': return { icon: renderSigIcon('lock', 13), label: '락온', full: `${renderSigIcon('lock', 13)} 락온`, pulse: 'prism', order: 0 };
      case 'cruise': return { icon: '◎', label: '순항', full: '◎ 정상 순항', pulse: 'cyan', order: 1 };
      case 'watch': return { icon: '△', label: '주의', full: '△ 주의 관찰', pulse: 'amber', order: 2 };
      default: return { icon: '✕', label: '기각', full: '✕ 가설 기각', pulse: 'crimson', order: 3 };
    }
  }

  function mcapOf(row) {
    if (!row) return 0;
    const raw = row.market_cap_m ?? row.market_cap ?? row.mcap ?? 0;
    const n = Number(raw);
    return (!isNaN(n) && n > 0) ? n : 0;
  }

  function daysAgoNorm(dateStr, maxDays = 90) {
    if (!dateStr) return null;
    const refStr = (STATE.snapshot && STATE.snapshot.generated_at) || '2026-11-28';
    const refMs = Date.parse(refStr.slice(0, 10));
    const dtMs = Date.parse(String(dateStr).slice(0, 10));
    if (isNaN(refMs) || isNaN(dtMs)) return null;
    const diffDays = Math.max(0, (refMs - dtMs) / 86400000);
    return Math.max(0.05, Math.min(0.95, 1 - diffDays / maxDays));
  }

  function getSparklineFor(row) {
    const sym = row && row.ticker;
    // 1) If full detail daily_1y is cached, use real 65 trading days (3M)
    const det = sym && STATE.detailCache[sym];
    if (det && Array.isArray(det.daily_1y) && det.daily_1y.length >= 25) {
      const tail65 = det.daily_1y.slice(-65).map((b) => Number(b.c ?? b.close)).filter((v) => !isNaN(v));
      if (tail65.length >= 10) return tail65;
    }
    // 2) If portfolio_series has weekly closes, take last 14 weeks (~3M / 65D) + live price
    const rawSeries = sym && STATE.portfolioSeries && STATE.portfolioSeries.series && STATE.portfolioSeries.series[sym];
    if (Array.isArray(rawSeries) && rawSeries.length >= 6) {
      const tail3m = rawSeries.slice(-14).map((p) => Number(typeof p === 'object' ? p.c : p)).filter((v) => !isNaN(v));
      if (tail3m.length >= 4) {
        if (row.price != null && Math.abs(tail3m[tail3m.length - 1] - Number(row.price)) > 0.001) {
          tail3m.push(Number(row.price));
        }
        return tail3m;
      }
    }
    // 3) Synthesize a 3M (26-node representing 65D) trajectory anchored through A2(Earnings) -> A1(OpEx) -> Spot Price
    const px = Number((row && row.price) || 100);
    const opex = Number((row && (row.opex_anchor_price || row.anchor_price)) || px);
    const earn = Number((row && row.earnings_anchor_price) || opex);
    const a2Pos = daysAgoNorm(row && row.earnings_anchor_date, 90) ?? 0.35;
    const a1Pos = daysAgoNorm(row && row.opex_anchor_date, 90) ?? 0.85;
    const idxA2 = Math.max(2, Math.min(20, Math.round(a2Pos * 25)));
    const idxA1 = Math.max(idxA2 + 2, Math.min(23, Math.round(a1Pos * 25)));

    let seed = 0;
    const key = String(sym || 'TL');
    for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) % 997;

    const N = 26;
    const startPx = earn * (1 + Math.sin(seed) * 0.025);
    return Array.from({ length: N }, (_, i) => {
      if (i === N - 1) return px;
      if (i === idxA2) return earn;
      if (i === idxA1) return opex;
      let base;
      if (i < idxA2) {
        const t = i / idxA2;
        base = startPx + (earn - startPx) * t;
      } else if (i < idxA1) {
        const t = (i - idxA2) / (idxA1 - idxA2);
        base = earn + (opex - earn) * t;
      } else {
        const t = (i - idxA1) / (N - 1 - idxA1);
        base = opex + (px - opex) * t;
      }
      const wave = Math.sin(i * 0.85 + seed) * Math.abs(px) * 0.012;
      return Math.max(0.01, base + wave);
    });
  }

  function buildAmbientSparklineSvg(history, opexOrRow, isPositive, uid) {
    const isRowObj = opexOrRow && typeof opexOrRow === 'object';
    const row = isRowObj ? opexOrRow : null;
    const pts = history && history.length > 1 ? history : [100, 102, 101, 104];
    const refOpex = isRowObj
      ? (row.opex_anchor_price ?? row.anchor_price ?? null)
      : (opexOrRow != null && !isNaN(opexOrRow) ? Number(opexOrRow) : null);
    const refEarn = isRowObj && row.earnings_anchor_price != null && !isNaN(row.earnings_anchor_price)
      ? Number(row.earnings_anchor_price)
      : null;
    const lo1s = isRowObj && row.lower_1s != null && !isNaN(row.lower_1s) ? Number(row.lower_1s) : null;
    const hi1s = isRowObj && row.upper_1s != null && !isNaN(row.upper_1s) ? Number(row.upper_1s) : null;

    const allVals = [...pts];
    if (refOpex != null) allVals.push(refOpex);
    if (refEarn != null) allVals.push(refEarn);
    const min = Math.min(...allVals) * 0.990;
    const max = Math.max(...allVals) * 1.010;
    const range = Math.max(max - min, 0.0001);
    const W = 240, H = 78;
    const yOf = (v) => H - 8 - ((v - min) / range) * (H - 18);

    const coords = pts.map((v, i) => {
      const x = (i / (pts.length - 1)) * (W - 10) + 5;
      return [x, yOf(v)];
    });
    const linePath = coords.map((c, i) => (i === 0 ? `M${c[0].toFixed(1)},${c[1].toFixed(1)}` : `L${c[0].toFixed(1)},${c[1].toFixed(1)}`)).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${H} L${coords[0][0].toFixed(1)},${H} Z`;
    const opexY = refOpex != null ? yOf(refOpex) : null;
    const earnY = refEarn != null ? yOf(refEarn) : null;

    // Anchor 1 OpEx Expected Range shaded band (clamped within SVG viewport)
    let a1BandHtml = '';
    if (lo1s != null && hi1s != null && hi1s > lo1s) {
      const yTop = Math.max(2, Math.min(H - 4, yOf(hi1s)));
      const yBot = Math.max(yTop + 4, Math.min(H - 2, yOf(lo1s)));
      a1BandHtml = `<rect x="0" y="${yTop.toFixed(1)}" width="${W}" height="${(yBot - yTop).toFixed(1)}" fill="rgba(139, 92, 246, 0.11)" />`;
    }

    // Anchor 1 OpEx Vertical Date Dashed Line + Horizontal Reference Line + Dot
    let a1LinesHtml = '';
    if (opexY !== null) {
      const normA1 = isRowObj ? (daysAgoNorm(row && row.opex_anchor_date, 90) ?? 0.85) : null;
      const a1X = normA1 != null ? Math.max(14, Math.min(W - 10, 5 + normA1 * (W - 10))) : null;
      a1LinesHtml = `
        ${a1X != null ? `<line x1="${a1X.toFixed(1)}" y1="2" x2="${a1X.toFixed(1)}" y2="${H}" stroke="#A78BFA" stroke-opacity="0.44" stroke-dasharray="2.5 2.5" stroke-width="1"/>` : ''}
        <line x1="${a1X != null ? a1X.toFixed(1) : '0'}" y1="${opexY.toFixed(1)}" x2="${W}" y2="${opexY.toFixed(1)}" stroke="#A78BFA" stroke-opacity="0.52" stroke-dasharray="3 3" stroke-width="1.05"/>
        ${a1X != null ? `<circle cx="${a1X.toFixed(1)}" cy="${opexY.toFixed(1)}" r="2.8" fill="#A78BFA" stroke="rgba(10,12,22,0.85)" stroke-width="0.8"/>` : ''}
      `;
    }

    // Anchor 2 Earnings Vertical Date Dashed Line + Horizontal Reference Line + Diamond
    let a2Html = '';
    if (earnY != null && earnY >= 2 && earnY <= H - 2) {
      const normA2 = daysAgoNorm(row && row.earnings_anchor_date, 90) ?? 0.35;
      const a2X = Math.max(12, Math.min(W - 18, 5 + normA2 * (W - 10)));
      const dSize = 3.6;
      const diamondPts = `${a2X.toFixed(1)},${(earnY - dSize).toFixed(1)} ${(a2X + dSize).toFixed(1)},${earnY.toFixed(1)} ${a2X.toFixed(1)},${(earnY + dSize).toFixed(1)} ${(a2X - dSize).toFixed(1)},${earnY.toFixed(1)}`;
      a2Html = `
        <line x1="${a2X.toFixed(1)}" y1="2" x2="${a2X.toFixed(1)}" y2="${H}" stroke="#F59E0B" stroke-opacity="0.42" stroke-dasharray="2.5 2.5" stroke-width="1"/>
        <line x1="${a2X.toFixed(1)}" y1="${earnY.toFixed(1)}" x2="${W}" y2="${earnY.toFixed(1)}" stroke="#F59E0B" stroke-opacity="0.54" stroke-dasharray="2.5 2.5" stroke-width="1.05"/>
        <polygon points="${diamondPts}" fill="#F59E0B" stroke="rgba(10,12,22,0.85)" stroke-width="0.8"/>
      `;
    }

    const last = coords[coords.length - 1];
    const stroke = getMarketColorHex(isPositive);
    const safeId = String(uid || 'sp').replace(/[^a-zA-Z0-9_-]/g, '_');
    const gid = `sg_${safeId}`;

    return `
      <svg class="card-ambient-chart ambient-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${stroke}" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="${stroke}" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${a1BandHtml}
        ${a1LinesHtml}
        ${a2Html}
        <path d="${areaPath}" fill="url(#${gid})"/>
        <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.2" fill="${stroke}"/>
        <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="6.5" fill="${stroke}" fill-opacity="0.26"/>
      </svg>
    `;
  }

  const DIAL_META_KO = {
    vix_buy_sell: {
      ko: '매수 낙관 지수',
      en: 'BUY & SELL',
      left: '매도',
      right: '매수',
      desc: '시장 전반의 매수세 vs 매도세 우위 강도 (50 이상 매수 우위)',
    },
    buy_sell: {
      ko: '매수 낙관 지수',
      en: 'BUY & SELL',
      left: '매도',
      right: '매수',
      desc: '시장 전반의 매수세 vs 매도세 우위 강도 (50 이상 매수 우위)',
    },
    fear_greed_composite: {
      ko: '공포·탐욕 지수',
      en: 'FEAR & GREED',
      left: '공포',
      right: '탐욕',
      desc: '시장 투자 심리 온도 (0 극단적 공포 ~ 100 극단적 탐욕)',
    },
    fear_greed: {
      ko: '공포·탐욕 지수',
      en: 'FEAR & GREED',
      left: '공포',
      right: '탐욕',
      desc: '시장 투자 심리 온도 (0 극단적 공포 ~ 100 극단적 탐욕)',
    },
    credit_liquidity: {
      ko: '신용·유동성 지수',
      en: 'CREDIT & LIQ',
      left: '긴축',
      right: '확장',
      desc: '회사채 스프레드·시중 유동성 환경 (높을수록 위험자산 우호)',
    },
    credit_liq: {
      ko: '신용·유동성 지수',
      en: 'CREDIT & LIQ',
      left: '긴축',
      right: '확장',
      desc: '회사채 스프레드·시중 유동성 환경 (높을수록 위험자산 우호)',
    },
    soxx_us10y: {
      ko: '반도체·금리 모멘텀',
      en: 'SOXX × 10Y',
      left: '약세',
      right: '강세',
      desc: '반도체 상대강도 × 미 국채 10년물 금리 조합 (AI 주도주 체력)',
    },
    soxx_10y: {
      ko: '반도체·금리 모멘텀',
      en: 'SOXX × 10Y',
      left: '약세',
      right: '강세',
      desc: '반도체 상대강도 × 미 국채 10년물 금리 조합 (AI 주도주 체력)',
    },
  };

  function getDialMetaKo(ind) {
    const id = String((ind && ind.id) || '').toLowerCase();
    if (DIAL_META_KO[id]) return DIAL_META_KO[id];
    const t = String((ind && ind.title) || '').toUpperCase();
    if (t.includes('BUY') && t.includes('SELL')) return DIAL_META_KO.buy_sell;
    if (t.includes('FEAR') || t.includes('GREED')) return DIAL_META_KO.fear_greed;
    if (t.includes('CREDIT') || t.includes('LIQ')) return DIAL_META_KO.credit_liq;
    if (t.includes('SOXX') || t.includes('10Y')) return DIAL_META_KO.soxx_10y;
    return {
      ko: (ind && ind.title) || '시장 지표',
      en: (ind && ind.title) || '',
      left: '약세',
      right: '강세',
      desc: (ind && ind.subtitle) || '0~100 시장 정량 지표',
    };
  }

  function getDialZoneKo(val, meta) {
    if (val >= 75) return { label: `강한 ${meta.right} 구간`, cls: 'zone-pos' };
    if (val >= 58) return { label: `${meta.right} 우위`, cls: 'zone-pos' };
    if (val >= 42) return { label: '중립 균형', cls: 'zone-neutral' };
    if (val >= 25) return { label: `${meta.left} 경계`, cls: 'zone-warn' };
    return { label: `극단적 ${meta.left}`, cls: 'zone-neg' };
  }

  function showDialTip(e, id) {
    const tip = $('hm-tooltip');
    if (!tip || !STATE.snapshot) return;
    const ind = (STATE.snapshot.market_indicators || []).find((x) => x.id === id);
    if (!ind) return;
    const val = Math.max(0, Math.min(100, Number(ind.score ?? ind.value ?? 50)));
    const meta = getDialMetaKo(ind);
    const zone = getDialZoneKo(val, meta);
    tip.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:5px;">
        <strong style="font-size:12.5px;">${esc(meta.ko)}</strong>
        <span class="mono" style="font-size:10px; color:var(--brand-soft);">${esc(meta.en)}</span>
      </div>
      <div style="font-size:11.5px; line-height:1.5; color:var(--ink-2); margin-bottom:6px;">${esc(meta.desc)}</div>
      <div class="mono" style="font-size:11px; padding-top:5px; border-top:1px solid var(--divider); display:flex; justify-content:space-between; gap:8px;">
        <span>현재 점수: <strong>${val}/100</strong></span>
        <span class="${zone.cls}" style="font-weight:700;">${esc(zone.label)}</span>
      </div>
    `;
    tip.classList.add('visible');
    moveTreemapTip(e);
  }

  function buildAnalogDialHtml(ind) {
    const val = Math.max(0, Math.min(100, Number(ind.score ?? ind.value ?? 50)));
    const angleDeg = -90 + (val / 100) * 180;
    const cx = 60, cy = 54, r = 42;
    const polar = (deg, rad) => {
      const a = (deg - 90) * Math.PI / 180;
      return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
    };
    const arc = (d1, d2, col) => {
      const [x1, y1] = polar(d1, r);
      const [x2, y2] = polar(d2, r);
      return `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 0,1 ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="${col}" stroke-width="6.5" stroke-linecap="butt"/>`;
    };
    const ticks = [-90, -60, -30, 0, 30, 60, 90].map((d) => {
      const [x1, y1] = polar(d, r - 6);
      const [x2, y2] = polar(d, r - 1);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.1"/>`;
    }).join('');
    const [nx, ny] = polar(angleDeg, r - 6);
    const meta = getDialMetaKo(ind);
    const zone = getDialZoneKo(val, meta);

    return `
      <div class="dial-card"
        onclick="window.TL.hideTmTip(); window.TL.openIndicatorModal('${esc(ind.id)}')"
        onmouseenter="window.TL.showDialTip(event,'${esc(ind.id)}')"
        onmousemove="window.TL.moveTmTip(event)"
        onmouseleave="window.TL.hideTmTip()"
        data-pulse-color="violet">
        <div class="dial-title">
          <span>${esc(meta.ko)}</span>
          <span class="dial-help-dot" aria-label="지표 해설">?</span>
        </div>
        <svg class="dial-svg" viewBox="0 0 120 66" aria-hidden="true">
          ${arc(-90, -45, '#DC2626')}
          ${arc(-43, -2, '#D97706')}
          ${arc(2, 43, '#7C3AED')}
          ${arc(45, 90, '#059669')}
          ${ticks}
          <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--ink-1)" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="${cx}" cy="${cy}" r="4.5" fill="var(--brand-soft)" stroke="var(--ink-1)" stroke-width="1.3"/>
        </svg>
        <div class="dial-poles"><span>${esc(meta.left)}</span><span>${esc(meta.right)}</span></div>
        <div class="dial-val">${val}</div>
        <div class="dial-sub ${zone.cls}">${esc(zone.label)}</div>
      </div>
    `;
  }

  function miniSparkSvg(arr, w = 100, h = 26, color = 'var(--tl-stroke)') {
    if (!arr || arr.length < 2) return '';
    const min = Math.min(...arr), max = Math.max(...arr), span = max - min || 1;
    const pts = arr.map((v, i) => `${((i / (arr.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`).join(' ');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;"><polyline fill="none" stroke="${color}" stroke-width="1.5" points="${pts}"/></svg>`;
  }

  // Real Company Brand Logo Tile (Free Parqet SVG CDN + Artistic Monogram Fallback)
  function brandLogoHtml(ticker, sizeClass = '') {
    const raw = String(ticker || 'TL').toUpperCase();
    const sym = raw === 'BTC-USD' ? 'BTC' : raw.replace(/[^A-Z0-9.-]/g, '');
    const palette = ['#9E2A2B', '#2563EB', '#059669', '#7C3AED', '#B45309', '#0F766E', '#334155', '#BE123C'];
    let h = 0;
    for (let i = 0; i < raw.length; i++) h = (h * 31 + raw.charCodeAt(i)) % palette.length;
    const bg = palette[Math.abs(h) % palette.length];
    const mono = sym.slice(0, 3);
    const url = `https://assets.parqet.com/logos/symbol/${encodeURIComponent(sym)}?format=svg`;
    return `<span class="brand-logo-tile ${sizeClass}" title="${esc(raw)}"><img src="${url}" alt="${esc(raw)}" loading="lazy" onerror="this.parentElement.classList.add('is-fallback')" /><span class="brand-logo-fallback" style="background:${bg};">${esc(mono)}</span></span>`;
  }

  function tlRangeOf(obj) {
    if (!obj) return 50;
    if (obj.tl_range != null && !isNaN(obj.tl_range)) return Math.round(Number(obj.tl_range));
    return Math.round(50 + Number(obj.z_score || 0) * 50);
  }

  function tlSymbolBadgeHtml(sym, st, lbl) {
    const stateKey = st || 'ON_LINE';
    const iconHtml = stateKey === 'LINE_LOCK'
      ? renderSigIcon('lock', 12)
      : esc(sym || (stateKey === 'FALSIFIED' ? '✕' : (stateKey === 'DRIFT' ? '△' : '◎')));
    const text = lbl || (stateKey === 'LINE_LOCK' ? 'LOCK' : (stateKey === 'FALSIFIED' ? '기각' : (stateKey === 'DRIFT' ? 'DRIFT' : 'ON LINE')));
    return `<span class="tl-sym-badge ${esc(stateKey)}">${iconHtml} ${esc(text)}</span>`;
  }

  function buildTlThermoHtml(tlRange, showTicks = true) {
    const v = Math.round(Number(tlRange == null ? 50 : tlRange));
    // Map -25..125 onto 0%..100% so <0 breaches left of green 0-line and >100 breaches right of red 100-line
    const pct = Math.max(2, Math.min(98, ((v + 25) / 150) * 100));
    const pinCol = v > 100 ? 'var(--tl-red)' : (v <= 20 ? 'var(--tl-green)' : 'var(--tl-blue)');
    const valCls = v > 100 ? 'neg' : (v <= 20 ? 'pos' : '');
    return `
      <div class="tl-thermo">
        <div class="tl-thermo-track" title="TL-Range ${v} (0=월간 하단, 50=OpEx 앵커, 100=월간 상단)">
          <div class="tl-thermo-env"></div>
          <div class="tl-thermo-mid"></div>
          <div class="tl-thermo-pin" style="left:${pct.toFixed(1)}%; background:${pinCol};"></div>
        </div>
        ${showTicks ? `<div class="tl-thermo-labels"><span>0</span><span>OpEx 50</span><strong class="${valCls}" style="font-size:10.5px;">TL ${v}</strong><span>100</span></div>` : ''}
      </div>
    `;
  }

  function buildTlMicroHtml(tlRange) {
    const v = Math.round(Number(tlRange == null ? 50 : tlRange));
    const pct = Math.max(2, Math.min(98, ((v + 25) / 150) * 100));
    const pinCol = v > 100 ? 'var(--tl-red)' : (v <= 20 ? 'var(--tl-green)' : 'var(--tl-blue)');
    const valCls = v > 100 ? 'neg' : (v <= 20 ? 'pos' : '');
    return `
      <span class="tl-micro-gauge" title="TL-Range ${v} (0=월간 하단, 50=OpEx 앵커, 100=월간 상단)">
        <span class="tl-micro-track">
          <span class="tl-micro-env"></span>
          <span class="tl-micro-mid"></span>
          <span class="tl-micro-pin" style="left:${pct.toFixed(1)}%; background:${pinCol};"></span>
        </span>
        <span class="tl-micro-val ${valCls}">${v}</span>
      </span>
    `;
  }

  function tacticalBadgeHtml(sig) {
    if (sig === 'STRONG_LINE_LOCK') return '<span class="badge lock">STRONG LINE LOCK</span>';
    if (sig === 'ACCUMULATE') return '<span class="badge pos">분할매수</span>';
    if (sig === 'FALSIFIED') return '<span class="badge crimson">기각 할인</span>';
    if (sig === 'TRIM_OVERVALUED') return '<span class="badge neg">고평가 경계</span>';
    if (sig === 'HOLD_FAIR') return '<span class="badge">적정 구간</span>';
    return '';
  }

  function falsifBadgeHtml(status, triggers) {
    const cnt = Number(triggers != null ? triggers : (status === 'TRIGGERED' ? 1 : 0));
    if (cnt >= 2) return `<span class="sig-badge falsified">✕ 가설 기각 (${cnt})</span>`;
    if (cnt === 1 || status === 'WARNING') return `<span class="sig-badge watch">△ 주의 관찰${cnt === 1 ? ' (1)' : ''}</span>`;
    return `<span class="sig-badge valid">✓ 기준선 유효</span>`;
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

  let _demoLoadPromise = null;
  function loadDemoDataFallback() {
    if (window.TRUTHLINE_DEMO) return Promise.resolve(window.TRUTHLINE_DEMO);
    if (_demoLoadPromise) return _demoLoadPromise;
    _demoLoadPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = './demo_data.js';
      s.async = true;
      s.onload = () => resolve(window.TRUTHLINE_DEMO || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
    return _demoLoadPromise;
  }

  let _portSeriesPromise = null;
  function ensurePortfolioSeries() {
    if (STATE.portfolioSeries) return Promise.resolve(STATE.portfolioSeries);
    if (STATE.mode !== 'LIVE') return Promise.resolve(STATE.portfolioSeries || { series: {} });
    if (_portSeriesPromise) return _portSeriesPromise;
    _portSeriesPromise = fetchJsonSafe('./data/portfolio_series.json').then((res) => {
      STATE.portfolioSeries = res || { series: {} };
      return STATE.portfolioSeries;
    });
    return _portSeriesPromise;
  }

  let _macroExtrasPromise = null;
  function ensureMacroExtras() {
    if (STATE.superinvestors && STATE.futuresFeed) return Promise.resolve(true);
    if (STATE.mode !== 'LIVE') return Promise.resolve(true);
    if (_macroExtrasPromise) return _macroExtrasPromise;
    _macroExtrasPromise = Promise.all([
      STATE.superinvestors ? Promise.resolve(STATE.superinvestors) : fetchJsonSafe('./data/superinvestors.json'),
      STATE.futuresFeed ? Promise.resolve(STATE.futuresFeed) : fetchJsonSafe('./data/futures_macro.json'),
    ]).then(([sup, fut]) => {
      STATE.superinvestors = sup || { gurus: [] };
      STATE.futuresFeed = fut || { assets: [] };
      populateGuruSelector();
      return true;
    });
    return _macroExtrasPromise;
  }

  let _insiderFeedPromise = null;
  function ensureInsiderFeed() {
    if (STATE.insiderFeed) return Promise.resolve(STATE.insiderFeed);
    if (STATE.mode !== 'LIVE') return Promise.resolve(STATE.insiderFeed || { transactions: [] });
    if (_insiderFeedPromise) return _insiderFeedPromise;
    _insiderFeedPromise = fetchJsonSafe('./data/insider_feed.json').then((res) => {
      STATE.insiderFeed = res || { transactions: [] };
      return STATE.insiderFeed;
    });
    return _insiderFeedPromise;
  }

  async function initData() {
    const [liveSnap, liveNews, liveMacro, liveBriefing, liveCal, liveMon] = await Promise.all([
      fetchJsonSafe('./data/market_snapshot.json'),
      fetchJsonSafe('./data/news_feed.json'),
      fetchJsonSafe('./data/macro.json'),
      fetchJsonSafe('./data/daily_briefing.json'),
      fetchJsonSafe('./data/calendar.json'),
      fetchJsonSafe('./data/monetization.json'),
    ]);

    if (liveSnap && Array.isArray(liveSnap.tickers) && liveSnap.tickers.length > 0) {
      STATE.mode = 'LIVE';
      STATE.snapshot = liveSnap;
      STATE.newsFeed = liveNews;
      STATE.macro = liveMacro || {};
      STATE.briefing = liveBriefing || {};
      STATE.calendar = liveCal || { macro_events: [], earnings_events: [] };
      STATE.monetization = liveMon;
      if (!STATE.snapshot.market_indicators || !STATE.snapshot.market_indicators.length) {
        const demo = await loadDemoDataFallback();
        if (demo && demo.snapshot && demo.snapshot.market_indicators) {
          STATE.snapshot.market_indicators = demo.snapshot.market_indicators;
        }
      }
    } else {
      const demo = await loadDemoDataFallback();
      STATE.mode = 'DEMO';
      STATE.snapshot = (demo && demo.snapshot) || { tickers: [], benchmarks: [], market_indicators: [] };
      STATE.briefing = (demo && demo.briefing) || {};
      STATE.macro = (demo && demo.macro) || {};
      STATE.calendar = (demo && demo.calendar) || { macro_events: [], earnings_events: [] };
      STATE.superinvestors = (demo && demo.superinvestors) || { gurus: [] };
      STATE.portfolioSeries = (demo && demo.portfolio_series) || { series: {} };
      if (demo && demo.details) Object.assign(STATE.detailCache, demo.details);
    }

    const totalCnt = STATE.snapshot.universe_count || (STATE.snapshot.tickers || []).length;
    const liveDot = $('live-dot');
    const liveLbl = $('live-label');
    if (liveDot && liveLbl) {
      liveDot.classList.toggle('live', STATE.mode === 'LIVE');
      liveLbl.textContent = STATE.mode === 'LIVE' ? `LIVE · ${totalCnt}종목` : `DEMO · ${totalCnt}종목`;
    } else if ($('dataModeBadge')) {
      $('dataModeBadge').innerHTML = STATE.mode === 'LIVE'
        ? `<span class="tl-status-dot live"></span>LIVE · ${totalCnt}종목`
        : `<span class="tl-status-dot"></span>DEMO · ${totalCnt}종목`;
    }
    const asOfEl = $('asOfLabel');
    if (asOfEl) asOfEl.textContent = `UPDATED: ${(STATE.snapshot.generated_at || '').replace('T', ' ').replace('Z', ' UTC')} · ${totalCnt} SYMBOLS`;
    if ($('tmUniAll')) $('tmUniAll').textContent = `전체 ${totalCnt}`;
    if ($('railCoverageSub')) $('railCoverageSub').textContent = `${totalCnt}종목 자동화 파이프라인이 생성한 시그널 요약, 경제 일정(KST/ET), 장 마감 브리핑`;
    if ($('footerSymbolMeta')) $('footerSymbolMeta').textContent = `DARK 100K NEBULA FLUX · LIGHT CONTOUR+AURORA · ${totalCnt} SYMBOLS LIVE`;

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
    syncPortfolioToWatchlist(true);
    fetchLiveFxRate(false);

    populateSelectors();
    renderMarketTab();
    applyMonetizationSlots();
    window.dispatchEvent(new CustomEvent('tl:ready'));

    // Respect URL hash routing: #quote/NVDA/summary, #news, #compare/NVDA,AMD, #earnings, etc.
    handleHashRoute();

    // Phase 4: Optional free Cloudflare Worker silent live quote enhancement (100% static fallback when unset)
    refreshLiveBenchmarksFromWorker();
  }

  function getWorkerBaseUrl() {
    try {
      const override = (localStorage.getItem('tl_worker_url') || '').trim();
      if (override && /^https?:\/\//i.test(override)) return override.replace(/\/+$/, '');
    } catch (_) {}
    const w = STATE.monetization && STATE.monetization.worker;
    if (w && w.enabled && typeof w.url === 'string' && /^https?:\/\//i.test(w.url.trim())) {
      return w.url.trim().replace(/\/+$/, '');
    }
    return '';
  }

  async function fetchWorkerJson(path, timeoutMs = 4500) {
    const base = getWorkerBaseUrl();
    if (!base) return null;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(`${base}${path}`, {
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function refreshLiveBenchmarksFromWorker() {
    const base = getWorkerBaseUrl();
    if (!base || !STATE.snapshot) return;
    const wCfg = (STATE.monetization && STATE.monetization.worker) || {};
    if (wCfg.live_quotes === false) return;
    const bms = (STATE.snapshot.benchmarks || []).map((b) => b.ticker).filter(Boolean);
    if (!bms.length) return;
    const data = await fetchWorkerJson(`/api/quotes?tickers=${encodeURIComponent(bms.join(','))}`);
    if (!data || !data.ok || !data.quotes) return;
    let changed = false;
    (STATE.snapshot.benchmarks || []).forEach((b) => {
      const q = data.quotes[b.ticker];
      if (q && q.price != null) {
        b.price = q.price;
        b.change_pct = q.change_pct;
        changed = true;
      }
    });
    (STATE.snapshot.tickers || []).forEach((t) => {
      const q = data.quotes[t.ticker];
      if (q && q.price != null) {
        t.price = q.price;
        t.change_pct = q.change_pct;
      }
    });
    const liveLbl = $('live-label');
    if (liveLbl && !liveLbl.textContent.includes('EDGE')) {
      liveLbl.textContent = `${liveLbl.textContent} · EDGE`;
    }
    if (changed) renderBenchmarks();
  }

  function synthesizeOnDemandDossier(raw) {
    if (!raw || !raw.ok || !raw.ticker || raw.price == null) return null;
    const fs = raw.finviz_stats || {};
    const px = Number(raw.price);
    const ma20 = fs.ma20 || px;
    const ma50 = fs.ma50 || ma20;
    const ma200 = fs.ma200 || ma50;
    let chartScore = 50;
    if (px > ma20) chartScore += 15; else chartScore -= 15;
    if (px > ma50) chartScore += 15; else chartScore -= 15;
    if (px > ma200) chartScore += 10; else chartScore -= 10;
    chartScore = Math.max(10, Math.min(95, chartScore));

    return {
      ticker: raw.ticker,
      name: raw.name || raw.ticker,
      type: raw.type || 'Equity',
      index_group: 'ON_DEMAND',
      sector: raw.exchange || 'US Equity',
      theme: 'On-Demand Live Lookup',
      price: px,
      prev_close: raw.prev_close ?? px,
      change_pct: raw.change_pct ?? 0,
      hv20_pct: null,
      on_demand: true,
      fast_info: { year_high: raw.year_high, year_low: raw.year_low, last_volume: fs.volume },
      company_profile: {
        industry: `${raw.exchange || 'US'} · 온디맨드 실시간 조회 종목`,
        country: 'United States',
        summary: `${raw.name || raw.ticker} (${raw.ticker}) — 기본 560종목 외 미등록 종목으로 Cloudflare Worker 무료 Edge 중계를 통해 실시간 시세·1년 일봉·핵심 통계·최신 뉴스를 조회했습니다.`,
      },
      finviz_stats: fs,
      earnings_surprises: { next_earnings_date: null, next_eps_estimate: null, history: [] },
      news: Array.isArray(raw.news) ? raw.news : [],
      deep_research: null,
      daily_1y: Array.isArray(raw.daily_1y) ? raw.daily_1y : [],
      intraday_30m: [],
      yearly_weekly_closes: [],
      analyst: { upgrades_downgrades: [], recommendations: {}, estimates: [] },
      sigma_gex: {
        option_source: 'ON_DEMAND_EDGE',
        anchor_price: px,
        opex_anchor_price: px,
        upper_1s: Number((px * 1.08).toFixed(2)),
        lower_1s: Number((px * 0.92).toFixed(2)),
        band_width_pct: 8.0,
        z_score: 0,
        tl_range: 50,
        tl_range_zone: 'CRUISE',
        gamma_regime: 'LONG_GAMMA',
        gex_s1: Number((px * 0.94).toFixed(2)),
        gex_r1: Number((px * 1.06).toFixed(2)),
        zero_gamma: px,
        gex_profile: [],
      },
      technicals: {
        chart_score: chartScore,
        rsi14: null,
        rsi_divergence: 'NONE',
        ma20,
        ma50,
        ma200,
      },
      valuation: null,
      financials: { annual: [], quarterly: [] },
      ir_filings: [],
      insiders: { summary_90d: {}, transactions: [] },
      superinvestors: [],
      falsification: { status: 'INTACT', triggered_count: 0, conditions: [] },
      snowflake: { value: 3, future: 3, past: 3, health: 3, dividend: 1, total: 13 },
      narrative: {
        verdict_summary: '미등록 소형주 온디맨드 실시간 조회 모드입니다. 상단 TradingView 실시간 차트와 72지표 OHLCV 통계를 함께 활용해 보세요.',
        bull_case: ['실시간 가격·1년 일봉·거래량 및 52주 위치 즉시 확보'],
        bear_case: ['기본 560종목 정적 DB 외 종목으로 SEC 10년 XBRL·옵션 GEX는 미수집'],
      },
      updated_at: raw.updated_at || '',
    };
  }

  async function getTickerDetail(sym) {
    const cleanSym = String(sym || '').trim().toUpperCase();
    if (!cleanSym) return null;
    if (STATE.detailCache[cleanSym]) return STATE.detailCache[cleanSym];
    if (STATE.mode === 'LIVE') {
      const live = await fetchJsonSafe(`./data/tickers/${encodeURIComponent(cleanSym)}.json`);
      if (live) {
        STATE.detailCache[cleanSym] = live;
        return live;
      }
    }
    if (window.TRUTHLINE_DEMO && window.TRUTHLINE_DEMO.details[cleanSym]) {
      STATE.detailCache[cleanSym] = window.TRUTHLINE_DEMO.details[cleanSym];
      return STATE.detailCache[cleanSym];
    }
    const row = (STATE.snapshot.tickers || []).find((t) => t.ticker === cleanSym);
    if (!row) {
      // Phase 4: Unlisted ticker on-demand lookup via optional Cloudflare Worker (graceful null fallback if unset)
      const wCfg = (STATE.monetization && STATE.monetization.worker) || {};
      if (getWorkerBaseUrl() && wCfg.ondemand_lookup !== false) {
        const od = await fetchWorkerJson(`/api/quote?ticker=${encodeURIComponent(cleanSym)}`, 6000);
        const synthOd = synthesizeOnDemandDossier(od);
        if (synthOd) {
          STATE.detailCache[cleanSym] = synthOd;
          return synthOd;
        }
      }
      return null;
    }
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

  function populateGuruSelector() {
    const sel = $('guruSelect');
    if (!sel) return;
    const prev = sel.value || 'ALL';
    const gurus = (STATE.superinvestors && STATE.superinvestors.gurus) || [];
    sel.innerHTML = `<option value="ALL">전체 거장 (${gurus.length}개 펀드)</option>` +
      gurus.map((g, idx) => `<option value="${idx}">${esc(g.name)} (${esc(g.manager)})</option>`).join('');
    if (prev && Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
  }

  function populateSelectors() {
    const tickers = STATE.snapshot.tickers || [];
    const sectors = ['ALL', ...Array.from(new Set(tickers.map((t) => t.sector))).sort()];
    $('sectorFilter').innerHTML = sectors.map((s) => `<option value="${esc(s)}">${s === 'ALL' ? '섹터: 전체' : esc(s)}</option>`).join('');

    const sortedAll = [...tickers].sort((a, b) => a.ticker.localeCompare(b.ticker));
    $('quoteTickerSelect').innerHTML = sortedAll.map((t) => `<option value="${esc(t.ticker)}">${esc(t.ticker)} — ${esc(t.name)}</option>`).join('');
    $('quoteTickerSelect').value = STATE.activeQuoteTicker;

    // Portfolio Tools selectors are populated dynamically when Tools subtab renders
    populateGuruSelector();
  }

  // =========================================================================
  // 0. KINETIC ANIMATED HOME HERO ENGINE (60fps Reactive Canvas + Marquee)
  // =========================================================================
  let HERO_RAF = null;
  const HERO_MOUSE = { x: 0.5, y: 0.5, active: false };

  function initHeroCanvas() {
    const canvas = $('tlHeroCanvas');
    const stage = $('tlHeroStage');
    if (!canvas || !stage) return;
    if (HERO_RAF) cancelAnimationFrame(HERO_RAF);

    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    function resize() {
      const rect = stage.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(320, rect.width);
      H = Math.max(200, rect.height);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);
    stage.addEventListener('mousemove', (e) => {
      const r = stage.getBoundingClientRect();
      HERO_MOUSE.x = (e.clientX - r.left) / Math.max(1, r.width);
      HERO_MOUSE.y = (e.clientY - r.top) / Math.max(1, r.height);
      HERO_MOUSE.active = true;
    });
    stage.addEventListener('mouseleave', () => { HERO_MOUSE.active = false; });

    // Organic Shader-Reminder inspired breathing warm mesh orbs
    const orbs = [
      { bx: 0.16, by: 0.25, r: 0.56, sp: 0.35, ph: 0.0, col: 'rgba(238, 168, 118, 0.52)' },
      { bx: 0.52, by: 0.78, r: 0.62, sp: 0.28, ph: 1.7, col: 'rgba(130, 26, 36, 0.62)' },
      { bx: 0.84, by: 0.22, r: 0.50, sp: 0.41, ph: 3.1, col: 'rgba(224, 114, 88, 0.48)' },
      { bx: 0.35, by: 0.45, r: 0.42, sp: 0.24, ph: 4.5, col: 'rgba(255, 212, 168, 0.28)' },
    ];

    let t = 0;
    function frame() {
      HERO_RAF = requestAnimationFrame(frame);
      if (STATE.activeTab !== 'market' || STATE.heroCollapsed) return;
      t += 0.0085;
      ctx.clearRect(0, 0, W, H);

      // Rich Terracotta-Crimson Editorial Base
      const base = ctx.createLinearGradient(0, 0, W, H);
      base.addColorStop(0, '#9E2A2B');
      base.addColorStop(0.52, '#AE533D');
      base.addColorStop(1, '#7A2429');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, W, H);

      // Soft fluid shader blobs (smooth organic drift + gentle cursor attraction)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      orbs.forEach((o) => {
        const mx = HERO_MOUSE.active ? (HERO_MOUSE.x - 0.5) * W * 0.08 : 0;
        const my = HERO_MOUSE.active ? (HERO_MOUSE.y - 0.5) * H * 0.08 : 0;
        const cx = W * (o.bx + Math.sin(t * o.sp + o.ph) * 0.11) + mx;
        const cy = H * (o.by + Math.cos(t * o.sp * 0.85 + o.ph) * 0.14) + my;
        const rad = Math.max(W, H) * o.r;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        g.addColorStop(0, o.col);
        g.addColorStop(0.55, o.col.replace(/[\d.]+\)$/, '0.16)'));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      });
      ctx.restore();

      // Delicate luminous hairline ribbon wave (subtle TRUTHLINE signature line)
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 14) {
        const y = H * 0.62 + Math.sin(x * 0.0045 + t * 1.4) * 16 + Math.cos(x * 0.002 - t) * 10;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
    frame();
  }

  function renderHomeHero() {
    const tickers = STATE.snapshot.tickers || [];
    const br = (STATE.briefing && STATE.briefing.briefing) || {};
    const reg = (STATE.macro && STATE.macro.regime) || {};
    const regLbl = (reg.playbook && reg.playbook.label_ko) || reg.current_regime || '리플레이션 (성장↑ · 물가↑)';

    const regEl = $('heroRegimeTag');
    if (regEl) regEl.textContent = regLbl;
    const briefEl = $('heroBriefLine');
    if (briefEl) {
      if (br.headline) {
        briefEl.textContent = br.headline;
      } else {
        const within1s = tickers.length ? ((tickers.filter((t) => Math.abs(Number(t.z_score || 0)) <= 1.0).length / tickers.length) * 100).toFixed(1) : '90.0';
        const avgZ = tickers.length ? (tickers.reduce((s, t) => s + Number(t.z_score || 0), 0) / tickers.length) : 0;
        briefEl.textContent = `${tickers.length}개 커버리지 평균 ${avgZ >= 0 ? '+' : ''}${avgZ.toFixed(2)}σ · 1σ 내부 ${within1s}% · 거시 레짐 ${regLbl}`;
      }
    }

    // 1-Row Compact Signal KPI Buttons (2+ 이탈 시 기각 규율)
    const counts = { lock: 0, cruise: 0, watch: 0, falsified: 0 };
    tickers.forEach((t) => {
      const sig = v15SignalOf(t);
      counts[sig] = (counts[sig] || 0) + 1;
    });

    const kpiRow = $('kpi-row');
    if (kpiRow) {
      const activeKey = STATE.groupFilter === 'LINE_LOCK' ? 'lock'
        : (STATE.groupFilter === 'ON_LINE' ? 'cruise'
        : (STATE.groupFilter === 'DRIFT' ? 'watch'
        : (STATE.groupFilter === 'FALSIF' ? 'falsified' : null)));
      const kpiItems = [
        { key: 'lock', grp: 'LINE_LOCK', icon: renderSigIcon('lock', 14), label: '락온', pulse: 'prism' },
        { key: 'cruise', grp: 'ON_LINE', icon: '◎', label: '순항', pulse: 'cyan' },
        { key: 'watch', grp: 'DRIFT', icon: '△', label: '주의', pulse: 'amber' },
        { key: 'falsified', grp: 'FALSIF', icon: '✕', label: '기각', pulse: 'crimson' },
      ];
      kpiRow.innerHTML = kpiItems.map((it) => `
        <button class="kpi-pill ${it.key} ${activeKey === it.key ? 'active-filter' : ''}" type="button"
          data-kpi-group="${it.grp}" data-pulse-color="${it.pulse}">
          <span class="kpi-name">${it.icon} ${it.label}</span>
          <span class="kpi-val">${counts[it.key]}</span>
        </button>
      `).join('');
    }

    // Permanent 30px Live Ticker Tape (duplicate 2x for seamless marquee loop)
    const tapeTickers = [
      ...(STATE.snapshot.benchmarks || []),
      ...tickers.filter((t) => !['SPY', 'QQQ', 'SOXX', 'BTC-USD'].includes(t.ticker)).slice(0, 18),
    ];
    const mkTapeItem = (t) => {
      const sig = v15SignalOf(t);
      const m = v15SigMeta(sig);
      const cls = Number(t.change_pct || 0) >= 0 ? 'up-txt' : 'down-txt';
      return `<span class="tape-item" onclick="window.TL.openQuickDrawer('${esc(t.ticker)}')" data-pulse-color="${m.pulse}">
        <span>${m.icon}</span><strong>${esc(t.ticker)}</strong>
        <span class="mono">${fmtPx(t.price)}</span>
        <span class="mono ${cls}">${fmtPct(t.change_pct)}</span>
      </span>`;
    };
    const tapeHtml = tapeTickers.map(mkTapeItem).join('');
    const track = $('heroMarqueeTrack');
    if (track) track.innerHTML = tapeHtml + tapeHtml;

    // Split 4x3 Bento Quick Launcher (Core 12)
    const bentoEl = $('logoBentoGrid');
    if (bentoEl) {
      const preferred = ['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META', 'TSLA', 'TSM', 'AVGO', 'PLTR', 'AMD', 'NFLX'];
      const byTicker = Object.fromEntries(tickers.map((t) => [t.ticker, t]));
      let pick = preferred.map((s) => byTicker[s]).filter(Boolean);
      if (pick.length < 12) {
        const seen = new Set(pick.map((x) => x.ticker));
        for (const t of tickers) {
          if (pick.length >= 12) break;
          if (!seen.has(t.ticker) && t.type === 'Equity') { pick.push(t); seen.add(t.ticker); }
        }
      }
      bentoEl.innerHTML = pick.slice(0, 12).map((t) => {
        const sig = v15SignalOf(t);
        const m = v15SigMeta(sig);
        const up = Number(t.change_pct || 0) >= 0;
        return `
          <div class="launch-tile" role="button" tabindex="0" data-pulse-color="${m.pulse}"
            onclick="window.TL.openQuickDrawer('${esc(t.ticker)}')">
            <div class="launch-left">
              <span class="ticker-direct-link" onclick="window.TL.openQuoteDirect(event,'${esc(t.ticker)}')" title="${esc(t.ticker)} 7-탭 풀 리서치 직행" data-pulse-color="${m.pulse}">
                ${brandLogoHtml(t.ticker, 'sm')}
                <span class="launch-sym">${esc(t.ticker)}</span>
                <span class="direct-arrow">↗</span>
              </span>
              <span style="font-size:10.5px; color:var(--ink-3); white-space:nowrap;">${m.icon} ${m.label}</span>
            </div>
            <div class="launch-chg ${up ? 'up-txt' : 'down-txt'}">${fmtPct(t.change_pct)}</div>
          </div>
        `;
      }).join('');
    }
  }

  // =========================================================================
  // 1. 4 ANALOG NEEDLE DIAL INDICATORS & BENCHMARKS IN DAILY SNAPSHOT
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

  function renderIndicatorCategories() {
    const all = STATE.snapshot.market_indicators || [];
    const visCount = all.filter((x) => !STATE.hiddenIndicators.includes(x.id)).length;
    const cats = [
      { id: 'ALL', label: `전체 표시 (${visCount}/${all.length})` },
      { id: 'volatility', label: 'VIX 매수·매도' },
      { id: 'rates_semi', label: 'SOXX × 10Y' },
      { id: 'sentiment', label: '공포 · 탐욕' },
      { id: 'macro', label: '신용 · 금리차' },
      { id: 'internals', label: '시장내부 · 감마' },
    ];
    const row = $('indCategoryRow');
    if (row) {
      row.innerHTML = cats.map((c) => `<button class="chip ${STATE.indCategory === c.id ? 'active' : ''}" type="button" onclick="window.TL.setIndCategory('${c.id}')">${esc(c.label)}</button>`).join('');
    }
  }

  function openIndicatorCustomizer() {
    const all = STATE.snapshot.market_indicators || [];
    $('indCustomList').innerHTML = all.map((ind) => {
      const checked = !STATE.hiddenIndicators.includes(ind.id);
      return `
        <label class="ind-custom-row" style="cursor:pointer;">
          <span>
            <input type="checkbox" ${checked ? 'checked' : ''} onchange="window.TL.toggleIndicatorVis('${esc(ind.id)}')" style="margin-right:8px; accent-color:var(--brand-soft);" />
            <strong>${esc(ind.title)}</strong>
            <span class="muted" style="font-size:11.5px; margin-left:6px;">${esc(ind.subtitle || '')}</span>
          </span>
          <span class="badge ${ind.signal === 'BUY' ? 'pos' : (ind.signal === 'SELL' ? 'neg' : 'amber')}">${ind.score}/100</span>
        </label>
      `;
    }).join('');
    $('indCustomModal').classList.add('open');
  }

  function renderMarketIndicators() {
    const grid = $('dials-grid');
    if (!grid) return;
    const all = (STATE.snapshot.market_indicators || []).slice(0, 4);
    const list = all.filter((x) => !STATE.hiddenIndicators.includes(x.id));
    if (!list.length) {
      grid.innerHTML = '<div class="muted" style="grid-column:1/-1; font-size:12px; padding:12px; text-align:center;">표시 중인 인디케이터가 없습니다.</div>';
      return;
    }
    grid.innerHTML = list.map(buildAnalogDialHtml).join('');
  }

  function openIndicatorModal(idOrIdx) {
    const all = STATE.snapshot.market_indicators || [];
    const ind = typeof idOrIdx === 'number' ? all[idOrIdx] : all.find((x) => x.id === idOrIdx);
    if (!ind) return;
    $('indModalTitle').textContent = `${ind.title} — ${ind.score}/100 (${ind.signal})`;
    $('indModalSub').textContent = ind.subtitle || '';
    let regimeChartHtml = '';
    const cs = ind.chart_series || [];
    if (cs.length >= 6) {
      const CW = 700, CH = 200, pL = 48, pR = 12, pT = 16, pB = 22;
      const cw = CW - pL - pR, ch = CH - pT - pB;
      const pxs = cs.map((c) => c.px);
      const minP = Math.min(...pxs) * 0.985, maxP = Math.max(...pxs) * 1.015;
      const xOf = (i) => pL + (i / Math.max(1, cs.length - 1)) * cw;
      const yOf = (p) => pT + ch - ((p - minP) / (maxP - minP || 1)) * ch;
      const bandW = cw / Math.max(1, cs.length - 1);
      const bands = cs.map((c, i) => {
        if (c.zone === 'NEUTRAL') return '';
        const col = c.zone === 'BUY' ? 'rgba(59, 214, 147, 0.20)' : 'rgba(240, 101, 103, 0.20)';
        return `<rect x="${(xOf(i) - bandW * 0.5).toFixed(1)}" y="${pT}" width="${(bandW + 0.8).toFixed(1)}" height="${ch}" fill="${col}" />`;
      }).join('');
      const linePts = cs.map((c, i) => `${xOf(i).toFixed(1)},${yOf(c.px).toFixed(1)}`).join(' ');
      const titleLbl = ind.id === 'soxx_us10y' ? 'SOXX 주가 + 20D 상관 레짐 음영 (녹색: 동행 / 적색: 금리압박)' : 'SPY 주가 + VIX BUY(≥20 녹색) / SELL(≤15 적색) 구간 음영';
      regimeChartHtml = `
        <div class="card-sm" style="margin-bottom:14px;">
          <div class="section-kicker" style="margin-bottom:8px;">${esc(titleLbl)}</div>
          <svg viewBox="0 0 ${CW} ${CH}" style="width:100%; height:auto; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px; display:block;">
            ${bands}
            ${[0, 0.5, 1].map((f) => { const v = maxP - (maxP - minP) * f, y = yOf(v); return `<line x1="${pL}" y1="${y}" x2="${CW - pR}" y2="${y}" stroke="var(--tl-border)" stroke-width="0.7"/><text x="${pL - 6}" y="${y + 3}" text-anchor="end" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${fmtPx(v)}</text>`; }).join('')}
            <polyline fill="none" stroke="var(--tl-text)" stroke-width="1.8" points="${linePts}" />
            <text x="${pL}" y="${CH - 5}" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${esc(cs[0].d)}</text>
            <text x="${CW - pR}" y="${CH - 5}" text-anchor="end" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${esc(cs[cs.length - 1].d)}</text>
          </svg>
        </div>
      `;
    }

    $('indModalBody').innerHTML = `
      ${regimeChartHtml}
      <div class="card-sm" style="margin-bottom:14px;">
        <div class="section-kicker" style="margin-bottom:8px;">CONFIRMATION BREAKDOWN (${esc(ind.confirm_text)})</div>
        ${(ind.rows || []).map((r) => `
          <div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--tl-border); font-size:13px;">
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
        <div class="mono muted" style="font-size:11.5px; margin-top:10px; padding-top:8px; border-top:1px solid var(--tl-border);">${esc(ind.stat_note || '')}</div>
      </div>
    `;
    $('indicatorModal').classList.add('open');
  }

  // =========================================================================
  // 2. TAB 01: MARKET MONITOR (Benchmarks, Briefing, Calendar, Screener)
  // =========================================================================

  // =========================================================================
  // FINVIZ PHASE 1: MARKET BREADTH + 2-COL SIGNALS SCANNER + HOVER MINI-CHART
  // =========================================================================
  function buildHoverMiniChartSvg(row) {
    const pts = getSparklineFor(row);
    const isUp = Number(row.change_pct || 0) >= 0;
    const stroke = getMarketColorHex(isUp);
    const refOpex = row.opex_anchor_price ?? row.anchor_price ?? null;
    const refEarn = row.earnings_anchor_price ?? null;
    const lo1s = row.lower_1s ?? null;
    const hi1s = row.upper_1s ?? null;

    const allVals = [...pts];
    if (refOpex != null && !isNaN(refOpex)) allVals.push(Number(refOpex));
    if (refEarn != null && !isNaN(refEarn)) allVals.push(Number(refEarn));
    const min = Math.min(...allVals) * 0.988;
    const max = Math.max(...allVals) * 1.012;
    const range = Math.max(max - min, 0.0001);
    const W = 256, H = 86;
    const yOf = (v) => H - 10 - ((v - min) / range) * (H - 20);
    const coords = pts.map((v, i) => [6 + (i / Math.max(1, pts.length - 1)) * (W - 14), yOf(v)]);
    const linePath = coords.map((c, i) => (i === 0 ? `M${c[0].toFixed(1)},${c[1].toFixed(1)}` : `L${c[0].toFixed(1)},${c[1].toFixed(1)}`)).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${H - 4} L${coords[0][0].toFixed(1)},${H - 4} Z`;

    let a1Band = '';
    if (lo1s != null && hi1s != null && Number(hi1s) > Number(lo1s)) {
      const yt = Math.max(2, Math.min(H - 6, yOf(Number(hi1s))));
      const yb = Math.max(yt + 3, Math.min(H - 4, yOf(Number(lo1s))));
      a1Band = `<rect x="0" y="${yt.toFixed(1)}" width="${W}" height="${(yb - yt).toFixed(1)}" fill="rgba(139,92,246,0.14)"/>`;
    }

    let a1Svg = '';
    if (refOpex != null && !isNaN(refOpex)) {
      const y1 = yOf(Number(refOpex));
      const x1 = 6 + (daysAgoNorm(row.opex_anchor_date, 90) ?? 0.85) * (W - 14);
      a1Svg = `
        <line x1="${x1.toFixed(1)}" y1="2" x2="${x1.toFixed(1)}" y2="${H - 4}" stroke="#A78BFA" stroke-opacity="0.58" stroke-dasharray="2.5 2.5" stroke-width="1"/>
        <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${W - 4}" y2="${y1.toFixed(1)}" stroke="#A78BFA" stroke-opacity="0.72" stroke-dasharray="3 3" stroke-width="1.15"/>
        <circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="3" fill="#A78BFA" stroke="#0F1222" stroke-width="0.9"/>
      `;
    }

    let a2Svg = '';
    if (refEarn != null && !isNaN(refEarn)) {
      const y2 = yOf(Number(refEarn));
      const x2 = 6 + (daysAgoNorm(row.earnings_anchor_date, 90) ?? 0.35) * (W - 14);
      const d = 3.5;
      const dPts = `${x2.toFixed(1)},${(y2 - d).toFixed(1)} ${(x2 + d).toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${(y2 + d).toFixed(1)} ${(x2 - d).toFixed(1)},${y2.toFixed(1)}`;
      a2Svg = `
        <line x1="${x2.toFixed(1)}" y1="2" x2="${x2.toFixed(1)}" y2="${H - 4}" stroke="#F59E0B" stroke-opacity="0.55" stroke-dasharray="2.5 2.5" stroke-width="1"/>
        <line x1="${x2.toFixed(1)}" y1="${y2.toFixed(1)}" x2="${W - 4}" y2="${y2.toFixed(1)}" stroke="#F59E0B" stroke-opacity="0.72" stroke-dasharray="2.5 2.5" stroke-width="1.15"/>
        <polygon points="${dPts}" fill="#F59E0B" stroke="#0F1222" stroke-width="0.8"/>
      `;
    }

    const last = coords[coords.length - 1];
    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:88px; display:block; background:var(--fv-chart-bg); border:1px solid var(--divider); border-radius:8px; margin:7px 0;">
        <defs>
          <linearGradient id="fvPopGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${stroke}" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="${stroke}" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${a1Band}
        ${a1Svg}
        ${a2Svg}
        <path d="${areaPath}" fill="url(#fvPopGrad)"/>
        <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.4" fill="${stroke}"/>
        <text x="6" y="12" fill="var(--ink-3)" font-size="8.5" font-family="JetBrains Mono">3M(65D) · ● A1 OpEx · ◆ A2 실적</text>
      </svg>
    `;
  }

  function showHoverChartTip(e, ticker) {
    const tip = $('hm-tooltip');
    if (!tip || !STATE.snapshot) return;
    const t = (STATE.snapshot.tickers || []).find((x) => x.ticker === ticker);
    if (!t) return;
    const sig = v15SignalOf(t);
    const sm = v15SigMeta(sig);
    const posObj = formatPosV15(posOf(t));
    const fv = fairValueOf(t);
    const up = upsideOf(t);
    const ko = getKoPrimaryName(t.ticker);
    const isUp = Number(t.change_pct || 0) >= 0;

    tip.innerHTML = `
      <div style="width:264px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            <strong class="mono" style="font-size:13.5px;">${esc(t.ticker)}</strong>
            ${ko ? `<span style="font-size:11.5px; font-weight:700; margin-left:4px;">${esc(ko)}</span>` : ''}
          </div>
          <span class="sig-badge ${sig}" style="padding:2px 7px; font-size:10px;">${sm.icon} ${sm.label}</span>
        </div>
        <div class="mono" style="display:flex; justify-content:space-between; align-items:baseline; margin-top:3px; font-size:12px;">
          <span class="muted" style="font-size:10.5px; max-width:140px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(t.name)}</span>
          <span><strong>${fmtPx(t.price)}</strong> <span class="${isUp ? 'up-txt' : 'down-txt'}" style="font-weight:700;">${fmtPct(t.change_pct)}</span></span>
        </div>
        ${buildHoverMiniChartSvg(t)}
        <div class="mono" style="display:grid; grid-template-columns:1fr 1fr; gap:3px 10px; font-size:10.5px; color:var(--ink-2);">
          <div>단기: <strong class="${posObj.cls}">${posObj.text}</strong></div>
          <div>실적후: <strong class="${(t.earnings_drift_pct || 0) >= 0 ? 'up-txt' : 'down-txt'}">${t.earnings_drift_pct != null ? fmtPct(t.earnings_drift_pct) : '—'}</strong></div>
          <div>적정가: <strong>${fv != null ? fmtPx(fv) : '—'}</strong>${up != null ? ` (${up >= 0 ? '+' : ''}${up.toFixed(0)}%)` : ''}</div>
          <div>감마: <strong class="${t.gamma_regime === 'LONG_GAMMA' ? 'up-txt' : 'down-txt'}">${t.gamma_regime === 'LONG_GAMMA' ? 'LONG' : 'SHORT'}</strong> · S1 ${fmtPx(t.gex_s1)}</div>
        </div>
      </div>
    `;
    tip.classList.add('visible');
    moveHoverChartTip(e);
  }

  function moveHoverChartTip(e) {
    const tip = $('hm-tooltip');
    if (!tip || !tip.classList.contains('visible')) return;
    const tipW = 296, tipH = 215;
    const left = (e.clientX + 18 + tipW > window.innerWidth) ? Math.max(8, e.clientX - tipW - 14) : e.clientX + 18;
    const top = Math.min(window.innerHeight - tipH - 10, Math.max(10, e.clientY - 24));
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function renderFinvizPulse() {
    const bodyEl = $('fv-pulse-body');
    const toggleBtn = $('fvPulseToggleBtn');
    if (bodyEl) bodyEl.style.display = STATE.fvPulseCollapsed ? 'none' : 'block';
    if (toggleBtn) toggleBtn.textContent = STATE.fvPulseCollapsed ? '▼ 펼치기' : '▲ 접기';
    if (STATE.fvPulseCollapsed || !STATE.snapshot) return;

    const tickers = STATE.snapshot.tickers || [];
    const total = Math.max(1, tickers.length);

    // 1. Market Breadth 4-Bar Strip
    const advCnt = tickers.filter((t) => Number(t.change_pct || 0) > 0).length;
    const decCnt = tickers.filter((t) => Number(t.change_pct || 0) < 0).length;
    const flatCnt = total - advCnt - decCnt;

    const bullTrend = tickers.filter((t) => Number(t.chart_score ?? 50) >= 60).length;
    const midTrend = tickers.filter((t) => { const s = Number(t.chart_score ?? 50); return s >= 40 && s < 60; }).length;
    const bearTrend = total - bullTrend - midTrend;

    const longG = tickers.filter((t) => t.gamma_regime === 'LONG_GAMMA').length;
    const shortG = total - longG;

    const okSig = tickers.filter((t) => { const sg = v15SignalOf(t); return sg === 'lock' || sg === 'cruise'; }).length;
    const watchSig = tickers.filter((t) => v15SignalOf(t) === 'watch').length;
    const falsSig = total - okSig - watchSig;

    const mkBreadthCard = (title, leftLbl, leftCnt, midCnt, rightLbl, rightCnt, cLeft, cMid, cRight) => {
      const pL = (leftCnt / total) * 100;
      const pM = (midCnt / total) * 100;
      const pR = Math.max(0, 100 - pL - pM);
      return `
        <div class="fv-breadth-card">
          <div class="fv-breadth-top">
            <span class="fv-breadth-title">${title}</span>
            <span class="mono" style="font-size:10.5px;">
              <strong style="color:${cLeft};">${leftLbl} ${leftCnt} (${pL.toFixed(0)}%)</strong>
              <span class="muted"> / </span>
              <strong style="color:${cRight};">${rightLbl} ${rightCnt} (${pR.toFixed(0)}%)</strong>
            </span>
          </div>
          <div class="fv-breadth-track">
            <div style="width:${pL.toFixed(1)}%; background:${cLeft};"></div>
            ${pM > 0.2 ? `<div style="width:${pM.toFixed(1)}%; background:${cMid};"></div>` : ''}
            <div style="width:${pR.toFixed(1)}%; background:${cRight};"></div>
          </div>
        </div>
      `;
    };

    const brEl = $('fv-breadth-row');
    if (brEl) {
      brEl.innerHTML = [
        mkBreadthCard('상승 / 하락 (Adv · Dec)', '상승', advCnt, flatCnt, '하락', decCnt, 'var(--up)', 'rgba(148,163,184,0.38)', 'var(--down)'),
        mkBreadthCard('추세 체력 (차트점수)', '강세', bullTrend, midTrend, '약세', bearTrend, 'var(--up)', 'rgba(217,119,6,0.55)', 'var(--down)'),
        mkBreadthCard('옵션 감마 구조 (GEX)', 'Long', longG, 0, 'Short', shortG, '#38BDF8', 'transparent', '#F43F5E'),
        mkBreadthCard('시그널 건전성', '락온·순항', okSig, watchSig, '기각', falsSig, '#8B5CF6', '#D97706', '#EF4444'),
      ].join('');
    }

    // 2. Dual-Column Top Signals & MarketWatch/Finviz Movers Scanner (v16.3 Extended Hours, Short Squeeze & Earnings Soon)
    const hasExtHours = tickers.some((t) => t.pre_market_pct != null || t.post_market_pct != null);
    const refDateStr = ((STATE.snapshot && STATE.snapshot.generated_at) || new Date().toISOString()).slice(0, 10);
    const refMs = Date.parse(refDateStr + 'T00:00:00Z');
    const daysUntilEarn = (t) => {
      if (!t || !t.next_earnings_date) return null;
      const ms = Date.parse(String(t.next_earnings_date).slice(0, 10) + 'T00:00:00Z');
      if (isNaN(ms) || isNaN(refMs)) return null;
      return Math.round((ms - refMs) / 86400000);
    };
    const extVal = (t) => (t.post_market_pct != null ? Number(t.post_market_pct) : (t.pre_market_pct != null ? Number(t.pre_market_pct) : null));

    const leftTabs = [
      { id: 'gainers', label: '🔥 급등', metricHead: '단기 위치' },
      { id: 'short_squeeze', label: '🩳 숏스퀴즈', metricHead: '공매도·거래량' },
      { id: 'earn_soon', label: '📅 실적 임박', metricHead: '발표 예정일' },
      { id: 'rel_vol', label: '🔊 거래량 폭증', metricHead: '상대 거래량' },
      { id: 'new_high', label: '🏔 52주 신고가', metricHead: '52주 고점 대비' },
      { id: 'upside', label: '💎 저평가', metricHead: '적정가 여력' },
      { id: 'oversold', label: '🎯 OpEx 눌림', metricHead: '단기 위치' },
      { id: 'earn_up', label: '📈 실적 강세', metricHead: '실적 후' },
    ];
    if (hasExtHours) {
      leftTabs.splice(1, 0, { id: 'ext_up', label: '🌙 시간외 급등', metricHead: '시간외 등락' });
    }
    const rightTabs = [
      { id: 'losers', label: '🔻 급락', metricHead: '단기 위치' },
      { id: 'short_float', label: '🩳 공매도 상위', metricHead: 'Short Float' },
      { id: 'new_low', label: '📉 52주 신저가', metricHead: '52주 저점 대비' },
      { id: 'alerts', label: '✕ 기각·주의', metricHead: '기각 이탈' },
      { id: 'smart', label: '🏦 내부자·거장', metricHead: '13F · 내부자' },
      { id: 'overheat', label: '⚡ 과열', metricHead: '단기 위치' },
    ];
    if (hasExtHours) {
      rightTabs.splice(1, 0, { id: 'ext_down', label: '🌙 시간외 급락', metricHead: '시간외 등락' });
    }

    const getScannerRows = (tabId) => {
      const pool = [...tickers];
      if (tabId === 'gainers') return pool.sort((a, b) => Number(b.change_pct || -999) - Number(a.change_pct || -999)).slice(0, 8);
      if (tabId === 'losers') return pool.sort((a, b) => Number(a.change_pct || 999) - Number(b.change_pct || 999)).slice(0, 8);
      if (tabId === 'rel_vol') return pool.filter((t) => Number(t.rel_volume || 0) > 0).sort((a, b) => Number(b.rel_volume || 0) - Number(a.rel_volume || 0)).slice(0, 8);
      if (tabId === 'new_high') return pool.filter((t) => t.dist_52w_high_pct != null).sort((a, b) => Number(b.dist_52w_high_pct) - Number(a.dist_52w_high_pct)).slice(0, 8);
      if (tabId === 'new_low') return pool.filter((t) => t.dist_52w_low_pct != null).sort((a, b) => Number(a.dist_52w_low_pct) - Number(b.dist_52w_low_pct)).slice(0, 8);
      if (tabId === 'short_float') return pool.filter((t) => Number(t.short_float_pct || 0) > 0).sort((a, b) => Number(b.short_float_pct || 0) - Number(a.short_float_pct || 0)).slice(0, 8);
      if (tabId === 'short_squeeze') {
        return pool.filter((t) => Number(t.short_float_pct || 0) >= 10)
          .sort((a, b) => {
            const sa = Number(a.short_float_pct || 0) * (1 + Math.max(0, Number(a.change_pct || 0)) * 0.25) * Math.max(0.8, Math.min(3, Number(a.rel_volume || 1)));
            const sb = Number(b.short_float_pct || 0) * (1 + Math.max(0, Number(b.change_pct || 0)) * 0.25) * Math.max(0.8, Math.min(3, Number(b.rel_volume || 1)));
            return sb - sa;
          }).slice(0, 8);
      }
      if (tabId === 'earn_soon') {
        return pool.filter((t) => { const d = daysUntilEarn(t); return d != null && d >= 0 && d <= 45; })
          .sort((a, b) => (daysUntilEarn(a) - daysUntilEarn(b)) || (mcapOf(b) - mcapOf(a))).slice(0, 8);
      }
      if (tabId === 'ext_up' || tabId === 'ext_hours') {
        return pool.filter((t) => extVal(t) != null).sort((a, b) => extVal(b) - extVal(a)).slice(0, 8);
      }
      if (tabId === 'ext_down') {
        return pool.filter((t) => extVal(t) != null).sort((a, b) => extVal(a) - extVal(b)).slice(0, 8);
      }
      if (tabId === 'upside') return pool.filter((t) => upsideOf(t) != null).sort((a, b) => upsideOf(b) - upsideOf(a)).slice(0, 8);
      if (tabId === 'oversold') return pool.sort((a, b) => posOf(a) - posOf(b)).slice(0, 8);
      if (tabId === 'overheat') return pool.sort((a, b) => posOf(b) - posOf(a)).slice(0, 8);
      if (tabId === 'earn_up') return pool.filter((t) => t.earnings_drift_pct != null).sort((a, b) => Number(b.earnings_drift_pct) - Number(a.earnings_drift_pct)).slice(0, 8);
      if (tabId === 'alerts') {
        return pool.filter((t) => { const s = v15SignalOf(t); return s === 'falsified' || s === 'watch'; })
          .sort((a, b) => (Number(b.falsification_triggers || 0) - Number(a.falsification_triggers || 0)) || (mcapOf(b) - mcapOf(a))).slice(0, 8);
      }
      // smart: insider cluster buys first, then 13F guru count
      return pool.filter((t) => t.insider_cluster_buy || Number(t.guru_count || 0) > 0)
        .sort((a, b) => (Number(!!b.insider_cluster_buy) - Number(!!a.insider_cluster_buy)) || (Number(b.guru_count || 0) - Number(a.guru_count || 0)) || (mcapOf(b) - mcapOf(a))).slice(0, 8);
    };

    const renderMetricCell = (r, tabId) => {
      if (tabId === 'rel_vol') {
        const rv = Number(r.rel_volume || 0);
        return `<span class="mono ${rv >= 2.0 ? 'up-txt' : ''}" style="font-weight:700;">${rv > 0 ? rv.toFixed(2) + 'x' : '—'}</span>`;
      }
      if (tabId === 'new_high') {
        const dh = r.dist_52w_high_pct;
        return `<span class="mono ${dh >= -2.5 ? 'up-txt' : ''}" style="font-weight:700;">${dh != null ? fmtPct(dh) : '—'}</span>`;
      }
      if (tabId === 'new_low') {
        const dl = r.dist_52w_low_pct;
        return `<span class="mono ${dl <= 5.0 ? 'down-txt' : ''}" style="font-weight:700;">${dl != null ? fmtPct(dl) : '—'}</span>`;
      }
      if (tabId === 'short_float') {
        const sf = Number(r.short_float_pct || 0);
        return `<span class="mono ${sf >= 15 ? 'down-txt' : ''}" style="font-weight:700;">${sf > 0 ? sf.toFixed(1) + '%' : '—'}</span>`;
      }
      if (tabId === 'short_squeeze') {
        const sf = Number(r.short_float_pct || 0);
        const rv = Number(r.rel_volume || 0);
        return `<span class="mono" style="font-weight:700;"><span class="down-txt">${sf.toFixed(1)}%</span>${rv >= 1.2 ? ` <span class="muted">(${rv.toFixed(1)}x)</span>` : ''}</span>`;
      }
      if (tabId === 'earn_soon') {
        const d = daysUntilEarn(r);
        const dt = String(r.next_earnings_date || '').slice(5, 10);
        return `<span class="mono" style="font-weight:700;">${esc(dt)} <span class="badge ${d != null && d <= 7 ? 'amber' : 'cyan'}" style="font-size:9.5px; padding:1px 5px; margin-left:3px;">${d === 0 ? 'TODAY' : 'D-' + d}</span></span>`;
      }
      if (tabId === 'ext_up' || tabId === 'ext_down' || tabId === 'ext_hours') {
        const ev = r.post_market_pct != null ? r.post_market_pct : r.pre_market_pct;
        const tag = r.post_market_pct != null ? '장후' : '장전';
        return `<span class="mono ${ev >= 0 ? 'up-txt' : 'down-txt'}" style="font-weight:700;">${tag} ${fmtPct(ev)}</span>`;
      }
      if (tabId === 'upside') {
        const up = upsideOf(r);
        return `<span class="mono ${up >= 0 ? 'up-txt' : 'down-txt'}" style="font-weight:700;">${up != null ? fmtPct(up) : '—'}</span>`;
      }
      if (tabId === 'earn_up') {
        const ed = r.earnings_drift_pct;
        return `<span class="mono ${ed >= 0 ? 'up-txt' : 'down-txt'}" style="font-weight:700;">${ed != null ? fmtPct(ed) : '—'}</span>`;
      }
      if (tabId === 'alerts') {
        const cnt = Number(r.falsification_triggers || 0);
        return `<span class="mono ${cnt >= 2 ? 'down-txt' : ''}" style="font-weight:700;">${cnt}건 이탈</span>`;
      }
      if (tabId === 'smart') {
        const g = Number(r.guru_count || 0);
        return `<span class="mono">${r.insider_cluster_buy ? '<span class="up-txt" style="font-weight:800;">클러스터</span> ' : ''}${g > 0 ? `거장 ${g}` : ''}</span>`;
      }
      const pObj = formatPosV15(posOf(r));
      return `<span class="mono ${pObj.cls}" style="font-weight:700;">${pObj.text}</span>`;
    };

    const buildHalfTable = (side, tabs, activeTab) => {
      const tabObj = tabs.find((x) => x.id === activeTab) || tabs[0];
      const rows = getScannerRows(tabObj.id);
      return `
        <div class="fv-scan-box">
          <div class="fv-scan-tabs">
            ${tabs.map((tb) => `<button class="fv-scan-tab ${tb.id === tabObj.id ? 'active' : ''}" type="button" onclick="window.TL.setFvTab('${side}','${tb.id}')">${tb.label}</button>`).join('')}
          </div>
          <div class="fv-scan-table-wrap">
            <table class="fv-scan-table">
              <thead>
                <tr>
                  <th>티커 / 종목</th>
                  <th class="num">현재가</th>
                  <th class="num">등락률</th>
                  <th class="num">${tabObj.metricHead}</th>
                  <th class="num">상태</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((r) => {
                  const sig = v15SignalOf(r);
                  const sm = v15SigMeta(sig);
                  const isUp = Number(r.change_pct || 0) >= 0;
                  const ko = getKoPrimaryName(r.ticker);
                  return `
                    <tr class="fv-scan-row"
                      onmouseenter="window.TL.showHoverChartTip(event,'${esc(r.ticker)}')"
                      onmousemove="window.TL.moveHoverChartTip(event)"
                      onmouseleave="window.TL.hideTmTip()"
                      onclick="window.TL.hideTmTip(); window.TL.openQuickDrawer('${esc(r.ticker)}')">
                      <td>
                        <div class="fv-scan-ticker-cell">
                          <span class="fv-scan-sym" onclick="window.TL.openQuoteDirect(event,'${esc(r.ticker)}')" title="${esc(r.ticker)} 풀 리서치 직행">${esc(r.ticker)}</span>
                          <span class="fv-scan-ko">${esc(ko || r.name)}</span>
                        </div>
                      </td>
                      <td class="num mono" style="font-weight:700;">${fmtPx(r.price)}</td>
                      <td class="num mono ${isUp ? 'up-txt' : 'down-txt'}" style="font-weight:700;">${fmtPct(r.change_pct)}</td>
                      <td class="num">${renderMetricCell(r, tabObj.id)}</td>
                      <td class="num"><span class="sig-badge ${sig}" style="padding:2px 7px; font-size:10px;">${sm.icon} ${sm.label}</span></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    };

    const dualEl = $('fv-dual-grid');
    if (dualEl) {
      dualEl.innerHTML = buildHalfTable('left', leftTabs, STATE.fvLeftTab) + buildHalfTable('right', rightTabs, STATE.fvRightTab);
    }
  }

  function renderMarketTab() {
    renderHomeHero();
    renderMarketIndicators();
    renderBenchmarks();
    renderMarketPickStrip();
    renderFinvizPulse();
    renderFinvizTreemap();
    renderRightRail();
    renderGroupChips();
    renderScreener();
  }

  function finvizAreaSvg(arr, isUp) {
    if (!arr || arr.length < 2) return '';
    const W = 260, H = 62, pad = 3;
    const min = Math.min(...arr), max = Math.max(...arr), span = max - min || 1;
    const pts = arr.map((v, i) => {
      const x = pad + (i / (arr.length - 1)) * (W - pad * 2);
      const y = H - pad - ((v - min) / span) * (H - pad * 2 - 4);
      return [x, y];
    });
    const linePts = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const areaPts = `${linePts} ${(W - pad).toFixed(1)},${H} ${pad},${H}`;
    const strokeCol = isUp ? 'var(--tl-pos)' : 'var(--tl-neg)';
    const fillCol = isUp ? 'var(--tl-pos-bg)' : 'var(--tl-neg-bg)';
    const baseY = pts[0][1].toFixed(1);
    return `
      <svg viewBox="0 0 ${W} ${H}" class="fv-bm-chart" preserveAspectRatio="none">
        <line x1="0" y1="${baseY}" x2="${W}" y2="${baseY}" stroke="var(--tl-border)" stroke-width="0.9" stroke-dasharray="3,3" />
        <polygon points="${areaPts}" fill="${fillCol}" />
        <polyline fill="none" stroke="${strokeCol}" stroke-width="1.8" points="${linePts}" />
      </svg>
    `;
  }

  function renderBenchmarks() {
    const grid = $('bench-grid');
    if (!grid) return;
    const bms = (STATE.snapshot.benchmarks || []).slice(0, 4);
    grid.innerHTML = bms.map((b) => {
      const pos = posOf(b);
      const posObj = formatPosV15(pos);
      const isUp = Number(b.change_pct || 0) >= 0;
      const opex = b.opex_anchor_price || b.anchor_price || b.price;
      const labelSym = b.ticker === 'BTC-USD' ? 'BTC' : b.ticker;
      return `
        <div class="bench-card" onclick="window.TL.openQuickDrawer('${esc(b.ticker)}')" ondblclick="window.TL.openQuote('${esc(b.ticker)}', 'options')" data-pulse-color="violet">
          ${buildAmbientSparklineSvg(getSparklineFor(b), opex, isUp, 'b_' + b.ticker)}
          <div class="bench-inner">
            <div class="bench-top">
              <span>${esc(labelSym)}</span>
              <span class="mono ${isUp ? 'up-txt' : 'down-txt'}">${fmtPct(b.change_pct)}</span>
            </div>
            <div class="bench-price">${fmtPx(b.price)}</div>
            <div class="bench-meta">
              <span>OpEx ${fmtPx(opex)}</span>
              <span class="${posObj.cls}">${posObj.text}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // FINVIZ-STYLE 2-STAGE SQUARIFIED TREEMAP (Bruls–Huizing–van Wijk)
  // =========================================================================
  function heatmapTileBgV15(row) {
    const sig = v15SignalOf(row);
    if (STATE.heatmapMode === 'signal') {
      if (sig === 'lock') return 'linear-gradient(125deg, #6D28D9 0%, #8B5CF6 34%, #C084FC 52%, #EC4899 74%, #38BDF8 100%)';
      if (sig === 'cruise') return 'linear-gradient(145deg, rgba(23,37,84,0.92), rgba(30,58,138,0.82))';
      if (sig === 'watch') return 'linear-gradient(145deg, rgba(113,63,18,0.92), rgba(161,98,7,0.80))';
      return 'linear-gradient(145deg, rgba(127,29,29,0.94), rgba(185,28,28,0.82))';
    }
    const metric = STATE.heatmapMode === 'upside'
      ? upsideOf(row)
      : (STATE.heatmapMode === 'earn'
        ? (row.earnings_drift_pct != null ? Number(row.earnings_drift_pct) : null)
        : Number(row.change_pct || 0));
    if (metric == null || isNaN(metric)) return '#2B3245';
    const scale = STATE.heatmapMode === 'upside' ? 30 : (STATE.heatmapMode === 'earn' ? 15 : 3.0);
    const t = Math.max(-1, Math.min(1, metric / scale));
    if (Math.abs(t) < 0.08) return '#333B4D';
    const mag = Math.abs(t);
    const isPos = t >= 0;
    if (STATE.marketColor === 'kr') {
      // KR: Up=Red, Down=Blue
      if (isPos) {
        if (mag > 0.68) return '#B91C1C';
        if (mag > 0.34) return '#991B1B';
        return '#6E262E';
      }
      if (mag > 0.68) return '#1D4ED8';
      if (mag > 0.34) return '#1E40AF';
      return '#263B6B';
    }
    // US: Up=Emerald/Green, Down=Red
    if (isPos) {
      if (mag > 0.68) return '#047857';
      if (mag > 0.34) return '#065F46';
      return '#1D4B43';
    }
    if (mag > 0.68) return '#B91C1C';
    if (mag > 0.34) return '#991B1B';
    return '#6E262E';
  }

  function squarifyLayout(items, x, y, w, h) {
    if (!items || !items.length || w <= 0 || h <= 0) return [];
    const totalVal = items.reduce((s, it) => s + Math.max(0.0001, it.val), 0);
    if (totalVal <= 0) return [];
    const totalArea = w * h;
    const scaled = [...items]
      .sort((a, b) => b.val - a.val)
      .map((it) => ({ ...it, area: (Math.max(0.0001, it.val) / totalVal) * totalArea }));

    const result = [];
    let rx = x, ry = y, rw = w, rh = h;
    let idx = 0;

    function worstRatio(row, sideLen) {
      if (!row.length || sideLen <= 0) return Infinity;
      let sum = 0, maxA = 0, minA = Infinity;
      for (const r of row) {
        sum += r.area;
        if (r.area > maxA) maxA = r.area;
        if (r.area < minA) minA = r.area;
      }
      if (minA <= 0 || sum <= 0) return Infinity;
      const s2 = sideLen * sideLen;
      const sum2 = sum * sum;
      return Math.max((s2 * maxA) / sum2, sum2 / (s2 * minA));
    }

    function commitRow(row) {
      const sum = row.reduce((s, r) => s + r.area, 0);
      if (rw >= rh) {
        const colW = rh > 0 ? sum / rh : 0;
        let cy = ry;
        for (const r of row) {
          const itemH = colW > 0 ? r.area / colW : 0;
          result.push({ ...r, x: rx, y: cy, w: colW, h: itemH });
          cy += itemH;
        }
        rx += colW;
        rw = Math.max(0, rw - colW);
      } else {
        const rowH = rw > 0 ? sum / rw : 0;
        let cx = rx;
        for (const r of row) {
          const itemW = rowH > 0 ? r.area / rowH : 0;
          result.push({ ...r, x: cx, y: ry, w: itemW, h: rowH });
          cx += itemW;
        }
        ry += rowH;
        rh = Math.max(0, rh - rowH);
      }
    }

    while (idx < scaled.length && rw > 0.1 && rh > 0.1) {
      const side = Math.min(rw, rh);
      const row = [scaled[idx++]];
      while (idx < scaled.length) {
        const candidate = scaled[idx];
        const currWorst = worstRatio(row, side);
        const nextWorst = worstRatio([...row, candidate], side);
        if (nextWorst <= currWorst) {
          row.push(candidate);
          idx++;
        } else {
          break;
        }
      }
      commitRow(row);
    }
    return result;
  }

  function renderHeatmapLegend() {
    const leg = $('hm-legend-bar');
    if (!leg) return;
    if (STATE.heatmapMode === 'signal') {
      leg.innerHTML = `
        <span>시그널 범례</span>
        <div class="hm-legend-steps">
          <span class="hm-legend-step" style="background:linear-gradient(125deg,#6D28D9,#C084FC,#EC4899,#38BDF8);">★ 락온</span>
          <span class="hm-legend-step" style="background:#1E3A8A;">◎ 순항</span>
          <span class="hm-legend-step" style="background:#92400E;">△ 주의</span>
          <span class="hm-legend-step" style="background:#991B1B;">✕ 기각</span>
        </div>
      `;
      return;
    }
    const isKr = STATE.marketColor === 'kr';
    const cols = isKr
      ? ['#1D4ED8', '#1E40AF', '#263B6B', '#333B4D', '#6E262E', '#991B1B', '#B91C1C']
      : ['#B91C1C', '#991B1B', '#6E262E', '#333B4D', '#1D4B43', '#065F46', '#047857'];
    const labels = STATE.heatmapMode === 'upside'
      ? ['-30%', '-20%', '-10%', '0%', '+10%', '+20%', '+30%']
      : (STATE.heatmapMode === 'earn'
        ? ['-15%', '-10%', '-5%', '0%', '+5%', '+10%', '+15%']
        : ['-3%', '-2%', '-1%', '0%', '+1%', '+2%', '+3%']);
    const legTitle = STATE.heatmapMode === 'upside'
      ? '적정가 괴리율'
      : (STATE.heatmapMode === 'earn' ? '실적 기준선 대비 등락률' : (isKr ? 'KR 적/청 등락률' : 'US 녹/적 등락률'));
    leg.innerHTML = `
      <span>${legTitle}</span>
      <div class="hm-legend-steps">
        ${labels.map((lb, i) => `<span class="hm-legend-step" style="background:${cols[i]};">${lb}</span>`).join('')}
      </div>
    `;
  }

  function renderTreemapTileHtml(rect) {
    const s = rect.item;
    const sig = v15SignalOf(s);
    const m = v15SigMeta(sig);
    const up = upsideOf(s);
    const tw = rect.w;
    const th = rect.h;
    const mainVal = STATE.heatmapMode === 'change'
      ? fmtPct(s.change_pct)
      : (STATE.heatmapMode === 'upside'
        ? (up != null ? fmtPct(up) : '—')
        : (STATE.heatmapMode === 'earn'
          ? (s.earnings_drift_pct != null ? fmtPct(s.earnings_drift_pct) : '—')
          : m.label));

    let innerHtml = '';
    if (tw >= 115 && th >= 76) {
      const symSize = Math.max(15, Math.min(24, Math.round(Math.min(tw * 0.17, th * 0.27))));
      const chgSize = Math.max(11, Math.min(14, Math.round(symSize * 0.64)));
      const sigIcon = sig === 'lock' ? renderSigIcon('lock', 11) : m.icon;
      innerHtml = `
        <span class="fv-tile-sig">${sigIcon}</span>
        <div class="fv-tile-sym" style="font-size:${symSize}px;">${esc(s.ticker)}</div>
        <div class="fv-tile-chg" style="font-size:${chgSize}px;">${mainVal}</div>
      `;
    } else if (tw >= 62 && th >= 42) {
      const symSize = Math.max(11, Math.min(14, Math.round(Math.min(tw * 0.19, th * 0.29))));
      const sigIcon = tw >= 78 ? (sig === 'lock' ? renderSigIcon('lock', 10) : m.icon) : '';
      innerHtml = `
        ${sigIcon ? `<span class="fv-tile-sig">${sigIcon}</span>` : ''}
        <div class="fv-tile-sym" style="font-size:${symSize}px;">${esc(s.ticker)}</div>
        <div class="fv-tile-chg" style="font-size:10px;">${mainVal}</div>
      `;
    } else if (tw >= 34 && th >= 22) {
      const symSize = Math.max(9, Math.min(11, Math.round(tw * 0.22)));
      innerHtml = `<div class="fv-tile-sym" style="font-size:${symSize}px;">${esc(s.ticker)}</div>`;
    }

    const isLockSig = STATE.heatmapMode === 'signal' && sig === 'lock';
    return `
      <div class="fv-tile ${isLockSig ? 'is-lock-signal' : ''}"
        style="left:${rect.x.toFixed(2)}px; top:${rect.y.toFixed(2)}px; width:${Math.max(1, tw).toFixed(2)}px; height:${Math.max(1, th).toFixed(2)}px; background:${heatmapTileBgV15(s)};"
        data-pulse-color="${m.pulse}"
        onmouseenter="window.TL.showTmTip(event,'${esc(s.ticker)}')"
        onmousemove="window.TL.moveTmTip(event)"
        onmouseleave="window.TL.hideTmTip()"
        onclick="window.TL.hideTmTip(); window.TL.openQuickDrawer('${esc(s.ticker)}')"
        ondblclick="window.TL.hideTmTip(); window.TL.openQuote('${esc(s.ticker)}','summary')">
        ${innerHtml}
      </div>
    `;
  }

  function showTreemapTip(e, ticker) {
    const tip = $('hm-tooltip');
    if (!tip || !STATE.snapshot) return;
    const t = (STATE.snapshot.tickers || []).find((x) => x.ticker === ticker);
    if (!t) return;
    const sig = v15SignalOf(t);
    const m = v15SigMeta(sig);
    const posObj = formatPosV15(posOf(t));
    const fv = fairValueOf(t);
    const up = upsideOf(t);
    const mc = mcapOf(t);
    tip.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:6px;">
        <strong>${esc(t.ticker)} · ${esc(t.name)}</strong>
        <span class="sig-badge ${sig}">${m.icon} ${m.label}</span>
      </div>
      <div class="mono" style="font-size:11.5px; display:grid; gap:3px; color:var(--ink-2);">
        <div>현재가: <strong>${fmtPx(t.price)}</strong> (<span class="${t.change_pct >= 0 ? 'up-txt' : 'down-txt'}">${fmtPct(t.change_pct)}</span>)${mc > 0 ? ` · 시총 <strong>${fmtM(mc)}</strong>` : ''}</div>
        <div>단기 위치: <strong class="${posObj.cls}">${posObj.text}</strong> · 실적 후 <strong>${t.earnings_drift_pct != null ? fmtPct(t.earnings_drift_pct) : '—'}</strong></div>
        <div>12M 적정가: <strong>${fv != null ? fmtPx(fv) : '—'}</strong> (${up != null ? fmtPct(up) : '—'})</div>
      </div>
    `;
    tip.classList.add('visible');
    moveTreemapTip(e);
  }

  function moveTreemapTip(e) {
    const tip = $('hm-tooltip');
    if (!tip || !tip.classList.contains('visible')) return;
    const left = Math.min(window.innerWidth - 270, e.clientX + 16);
    const top = Math.min(window.innerHeight - 140, e.clientY + 16);
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
  }

  function hideTreemapTip() {
    const tip = $('hm-tooltip');
    if (tip) tip.classList.remove('visible');
  }

  let hmResizeObserver = null;
  let hmResizeRaf = 0;

  function renderFinvizTreemap() {
    const container = $('heatmap-grid');
    if (!container || !STATE.snapshot) return;

    const all = STATE.snapshot.tickers || [];
    let rows = all;
    if (STATE.tmUni === 'NDX') {
      const ndxOnly = all.filter((t) => t.type === 'Equity' && t.index_group === 'NASDAQ100');
      if (ndxOnly.length >= 6) rows = ndxOnly;
    }

    const uniN = $('tmUniNdx'), uniA = $('tmUniAll');
    if (uniN) uniN.classList.toggle('active', STATE.tmUni === 'NDX');
    if (uniA) uniA.classList.toggle('active', STATE.tmUni === 'ALL');
    const szM = $('tmSizeMcap'), szE = $('tmSizeEqual');
    if (szM) szM.classList.toggle('active', STATE.tmSize === 'mcap');
    if (szE) szE.classList.toggle('active', STATE.tmSize === 'equal');
    document.querySelectorAll('[data-hm-mode]').forEach((b) => b.classList.toggle('active', b.dataset.hmMode === STATE.heatmapMode));

    const W = container.clientWidth || 1180;
    const H = container.clientHeight || 560;
    const bc = $('hm-breadcrumb');

    const tileWeightOf = (r) => {
      if (STATE.tmSize === 'equal') return 1;
      const mc = mcapOf(r);
      return mc > 0 ? mc : 45000;
    };

    if (STATE.tmZoomSector) {
      const zoomed = rows.filter((r) => (r.sector || '기타') === STATE.tmZoomSector);
      if (zoomed.length) {
        if (bc) {
          bc.style.display = 'flex';
          bc.innerHTML = `
            <div>
              <span style="color:var(--ink-3); cursor:pointer;" onclick="window.TL.zoomSector(null)">전체 시장</span>
              <span style="margin:0 6px; color:var(--ink-3);">›</span>
              <span style="color:var(--brand-bright);">${esc(STATE.tmZoomSector.toUpperCase())}</span>
              <span class="mono muted" style="font-size:11px; margin-left:6px;">(${zoomed.length}종목)</span>
            </div>
            <button type="button" onclick="window.TL.zoomSector(null)">← 전체 시장 복귀</button>
          `;
        }
        const rects = squarifyLayout(zoomed.map((s) => ({ item: s, val: tileWeightOf(s) })), 0, 0, W, H);
        container.innerHTML = rects.map(renderTreemapTileHtml).join('');
        renderHeatmapLegend();
        return;
      }
      STATE.tmZoomSector = null;
    }

    if (bc) bc.style.display = 'none';

    const bySector = {};
    rows.forEach((r) => {
      const sec = r.sector || '기타';
      if (!bySector[sec]) bySector[sec] = [];
      bySector[sec].push(r);
    });

    const sectorItems = Object.entries(bySector).map(([secName, list]) => {
      const totalVal = list.reduce((acc, s) => acc + tileWeightOf(s), 0);
      const avgChg = list.reduce((acc, s) => acc + Number(s.change_pct || 0), 0) / Math.max(1, list.length);
      return { secName, list, val: totalVal, avgChg };
    });

    const sectorRects = squarifyLayout(sectorItems, 0, 0, W, H);
    const HEAD_H = 19;

    container.innerHTML = sectorRects.map((sr) => {
      const hasHead = sr.h >= 34 && sr.w >= 46;
      const bodyY = hasHead ? HEAD_H : 0;
      const bodyH = Math.max(1, sr.h - bodyY);
      const stockRects = squarifyLayout(
        sr.list.map((s) => ({ item: s, val: tileWeightOf(s) })),
        0,
        bodyY,
        sr.w,
        bodyH
      );
      const avgCls = sr.avgChg >= 0 ? 'up-txt' : 'down-txt';
      return `
        <div class="fv-sector" style="left:${sr.x.toFixed(2)}px; top:${sr.y.toFixed(2)}px; width:${Math.max(1, sr.w).toFixed(2)}px; height:${Math.max(1, sr.h).toFixed(2)}px;">
          ${hasHead ? `
            <div class="fv-sector-head" onclick="window.TL.zoomSector('${esc(sr.secName)}')" title="${esc(sr.secName)} (${sr.list.length}종목) 클릭하여 확대">
              <span class="fv-sector-head-name">${esc(sr.secName)} (${sr.list.length})</span>
              ${sr.w >= 135 ? `<span class="${avgCls}">${fmtPct(sr.avgChg)}</span>` : ''}
            </div>
          ` : ''}
          ${stockRects.map(renderTreemapTileHtml).join('')}
        </div>
      `;
    }).join('');

    renderHeatmapLegend();

    if (!hmResizeObserver && typeof ResizeObserver !== 'undefined') {
      hmResizeObserver = new ResizeObserver(() => {
        if (hmResizeRaf) cancelAnimationFrame(hmResizeRaf);
        hmResizeRaf = requestAnimationFrame(() => {
          if (STATE.activeTab === 'market' && STATE.snapshot) renderFinvizTreemap();
        });
      });
      hmResizeObserver.observe(container);
    }
  }

  function formatEventTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const tz = STATE.tz === 'KST' ? 'Asia/Seoul' : 'America/New_York';
    return d.toLocaleString('ko-KR', { timeZone: tz, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function renderRightRail() {
    document.querySelectorAll('.rail-tab').forEach((b) => b.classList.toggle('active', b.dataset.rail === STATE.railTab));
    const el = $('railBody');
    if (!el) return;

    if (STATE.railTab === 'signals') {
      const cards = STATE.snapshot.todays_cards || {};
      const mkPills = (list, fmtFn, cls) => (list && list.length)
        ? list.slice(0, 8).map((x) => `<button class="badge ${cls}" style="cursor:pointer;" onclick="window.TL.openQuickDrawer('${esc(x.ticker)}')">${fmtFn(x)}</button>`).join(' ')
        : '<span class="muted" style="font-size:11px;">금일 해당 종목 없음</span>';
      el.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:13px;">
          <div>
            <div class="mono" style="font-size:10.5px; font-weight:700; margin-bottom:6px; color:#C084FC; display:flex; align-items:center; gap:5px;">${renderSigIcon('lock', 12)} LINE LOCK · 3중 공명 매수 후보</div>
            <div class="chip-row">${mkPills(cards.strong_line_locks, (x) => `${x.ticker} · ${fmtPx(x.target_price)} (+${x.upside_pct}%)`, 'lock')}</div>
          </div>
          <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
            <div class="mono" style="font-size:10.5px; font-weight:700; margin-bottom:6px; color:var(--tl-crimson);">✕ FALSIFICATION · 가설 기각 경보</div>
            <div class="chip-row">${mkPills(cards.falsification_alerts, (x) => `${x.ticker} · 기각 ${x.triggered_count}`, 'crimson')}</div>
          </div>
          <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
            <div class="mono muted" style="font-size:10.5px; font-weight:600; margin-bottom:6px;">OpEx 하단 + GEX S1 지지 중첩</div>
            <div class="chip-row">${mkPills(cards.sigma_gex_confluence, (x) => `${x.ticker} · S1 ${fmtPx(x.gex_s1)}`, 'cyan')}</div>
          </div>
          <div style="border-top:1px solid var(--tl-border); padding-top:10px;">
            <div class="mono muted" style="font-size:10.5px; font-weight:600; margin-bottom:6px;">90일 내부자 클러스터 매수 (Form 4)</div>
            <div class="chip-row">${mkPills(cards.insider_cluster_buys, (x) => `${x.ticker} · ${fmtMoneyCompact(x.net_90d_usd)}`, 'pos')}</div>
          </div>
        </div>
      `;
      return;
    }

    if (STATE.railTab === 'calendar') {
      const cal = STATE.calendar || { macro_events: [], earnings_events: [] };
      el.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <span class="section-kicker">MACRO &amp; EARNINGS</span>
          <div class="tl-seg">
            <button type="button" class="${STATE.tz === 'KST' ? 'active' : ''}" onclick="window.TL.setTz('KST')">KST</button>
            <button type="button" class="${STATE.tz === 'ET' ? 'active' : ''}" onclick="window.TL.setTz('ET')">ET</button>
          </div>
        </div>
        <div class="mono muted" style="font-size:10px; margin-bottom:5px;">미국 주요 거시지표</div>
        ${(cal.macro_events || []).slice(0, 6).map((e) => `
          <div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--tl-border); font-size:11.5px;">
            <span><span class="badge ${e.impact === 'HIGH' ? 'crimson' : 'amber'}" style="margin-right:4px;">${esc(e.impact)}</span>${esc(e.title)}</span>
            <span class="mono muted" style="flex-shrink:0;">${esc(formatEventTime(e.date_iso))}</span>
          </div>
        `).join('') || '<div class="muted" style="font-size:11.5px;">예정 없음</div>'}
        <div class="mono muted" style="font-size:10px; margin:12px 0 5px;">커버리지 실적 발표</div>
        ${(cal.earnings_events || []).slice(0, 5).map((e) => `
          <div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--tl-border); font-size:11.5px; cursor:pointer;" onclick="window.TL.openQuickDrawer('${esc(e.ticker)}')">
            <span><strong class="mono">${esc(e.ticker)}</strong> <span class="muted">${esc(e.name)}</span></span>
            <span class="mono muted">${esc(e.date)}</span>
          </div>
        `).join('') || '<div class="muted" style="font-size:11.5px;">예정 없음</div>'}
      `;
      return;
    }

    const br = (STATE.briefing && STATE.briefing.briefing) || {};
    el.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span class="section-kicker">DAILY QUANT BRIEFING</span>
        <span class="badge">${esc((br.engine || 'RULE').toUpperCase())}</span>
      </div>
      <div style="font-size:13px; font-weight:600; margin-bottom:10px; line-height:1.45;">${esc(br.headline || 'Set the Line.')}</div>
      <ul style="margin:0; padding-left:16px; display:flex; flex-direction:column; gap:6px; font-size:12px; color:var(--tl-muted); line-height:1.55;">
        ${(br.summary_bullets || []).map((b) => `<li>${esc(b)}</li>`).join('')}
      </ul>
      <div class="falsification-box" style="margin-top:12px;">
        <div class="falsification-kicker"><span>FALSIFICATION</span><span>SET THE LINE.</span></div>
        <div class="muted" style="font-size:11.5px; margin-top:5px;">${esc(br.risk_note || '매수 논리보다 이 가설이 틀릴 조건을 먼저 점검합니다.')}</div>
      </div>
    `;
  }

  function renderGroupChips() {
    const tickers = STATE.snapshot.tickers || [];
    const deepCnt = tickers.filter((t) => t.has_deep_research).length;
    const groups = [
      { id: 'ALL', html: `전체 (${tickers.length})`, pulse: 'violet' },
      ...(deepCnt > 0 ? [{ id: 'DEEP_RESEARCH', html: `🧠 AI심층리서치 (${deepCnt})`, pulse: 'prism' }] : []),
      { id: 'LINE_LOCK', html: `${renderSigIcon('lock', 12)} 락온 (${tickers.filter((t) => v15SignalOf(t) === 'lock').length})`, pulse: 'prism' },
      { id: 'ON_LINE', html: `◎ 순항 (${tickers.filter((t) => v15SignalOf(t) === 'cruise').length})`, pulse: 'cyan' },
      { id: 'DRIFT', html: `△ 주의 (${tickers.filter((t) => v15SignalOf(t) === 'watch').length})`, pulse: 'amber' },
      { id: 'FALSIF', html: `✕ 기각 (${tickers.filter((t) => v15SignalOf(t) === 'falsified').length})`, pulse: 'crimson' },
      { id: 'PORTFOLIO', html: `💼 보유 (${(STATE.portfolio || []).length})`, pulse: 'violet' },
      { id: 'WATCHLIST', html: `★ 관심 (${STATE.watchlist.length})`, pulse: 'violet' },
      { id: 'ETF', html: `ETF·크립토 (${tickers.filter((t) => t.type !== 'Equity').length})`, pulse: 'violet' },
      { id: 'NASDAQ100', html: `나스닥100 (${tickers.filter((t) => t.index_group === 'NASDAQ100').length})`, pulse: 'violet' },
    ];
    const row = $('groupFilterRow');
    if (row) {
      row.innerHTML = groups.map((g) => `<button class="filter-pill ${STATE.groupFilter === g.id ? 'active' : ''}" type="button" data-pulse-color="${g.pulse}" onclick="window.TL.setGroup('${g.id}')">${g.html}</button>`).join('');
    }
  }

  function getFilteredTickers() {
    let rows = (STATE.snapshot.tickers || []).map((r) => {
      const ov = STATE.valOverrides[r.ticker];
      return ov ? { ...r, intrinsic_value: ov.intrinsic_value, margin_of_safety_pct: ov.margin_of_safety_pct, truthline_target: ov.truthline_target ?? r.truthline_target, truthline_upside_pct: ov.truthline_upside_pct ?? r.truthline_upside_pct } : r;
    });
    if (STATE.groupFilter === 'DEEP_RESEARCH') {
      rows = rows.filter((r) => r.has_deep_research);
    } else if (STATE.groupFilter === 'PORTFOLIO') {
      const heldSet = new Set((STATE.portfolio || []).map((p) => p.ticker));
      rows = rows.filter((r) => heldSet.has(r.ticker));
    } else if (STATE.groupFilter === 'WATCHLIST') rows = rows.filter((r) => STATE.watchlist.includes(r.ticker));
    else if (STATE.groupFilter === 'ETF') rows = rows.filter((r) => r.type !== 'Equity');
    else if (STATE.groupFilter === 'NASDAQ100') rows = rows.filter((r) => r.index_group === 'NASDAQ100');
    else if (STATE.groupFilter === 'NON_NDX_HIGHVOL') rows = rows.filter((r) => r.index_group === 'NON_NDX_HIGHVOL');
    else if (STATE.groupFilter === 'LINE_LOCK') rows = rows.filter((r) => v15SignalOf(r) === 'lock');
    else if (STATE.groupFilter === 'ON_LINE') rows = rows.filter((r) => v15SignalOf(r) === 'cruise');
    else if (STATE.groupFilter === 'DRIFT') rows = rows.filter((r) => v15SignalOf(r) === 'watch');
    else if (STATE.groupFilter === 'CONFLUENCE') rows = rows.filter((r) => r.sigma_gex_confluence);
    else if (STATE.groupFilter === 'VAL_OVERSOLD') rows = rows.filter((r) => r.value_oversold_confluence);
    else if (STATE.groupFilter === 'FALSIF') rows = rows.filter((r) => v15SignalOf(r) === 'falsified');
    if (STATE.sectorFilter !== 'ALL') rows = rows.filter((r) => r.sector === STATE.sectorFilter);

    if (STATE.searchQuery && STATE.searchQuery.trim()) {
      rows = rows.filter((r) => matchesTickerQuery(r, STATE.searchQuery));
    }

    // Phase 2: Finviz Multi-Filter Matrix
    const ff = STATE.fvFilters || {};
    if (ff.mcap && ff.mcap !== 'ALL') {
      rows = rows.filter((r) => {
        const mc = mcapOf(r);
        if (ff.mcap === 'mega') return mc >= 200000;
        if (ff.mcap === 'large') return mc >= 50000 && mc < 200000;
        if (ff.mcap === 'mid') return mc > 0 && mc < 50000;
        return true;
      });
    }
    if (ff.pe && ff.pe !== 'ALL') {
      rows = rows.filter((r) => {
        const pe = r.pe != null ? Number(r.pe) : null;
        if (pe == null || isNaN(pe) || pe <= 0) return false;
        if (ff.pe === 'u15') return pe <= 15;
        if (ff.pe === 'u25') return pe <= 25;
        if (ff.pe === 'u40') return pe <= 40;
        if (ff.pe === 'o40') return pe > 40;
        return true;
      });
    }
    if (ff.upside && ff.upside !== 'ALL') {
      rows = rows.filter((r) => {
        const up = upsideOf(r);
        if (up == null) return false;
        if (ff.upside === 'o20') return up >= 20;
        if (ff.upside === 'o10') return up >= 10;
        if (ff.upside === 'o0') return up >= 0;
        if (ff.upside === 'u_15') return up <= -15;
        return true;
      });
    }
    if (ff.roic && ff.roic !== 'ALL') {
      rows = rows.filter((r) => {
        const roic = r.roic_pct != null ? Number(r.roic_pct) : null;
        if (roic == null) return false;
        if (ff.roic === 'o25') return roic >= 25;
        if (ff.roic === 'o15') return roic >= 15;
        if (ff.roic === 'o0') return roic > 0;
        return true;
      });
    }
    if (ff.pos && ff.pos !== 'ALL') {
      rows = rows.filter((r) => {
        const p = posOf(r);
        if (ff.pos === 'pullback') return p <= -25;
        if (ff.pos === 'neutral') return p > -25 && p < 35;
        if (ff.pos === 'overheat') return p >= 35;
        return true;
      });
    }
    if (ff.gamma && ff.gamma !== 'ALL') {
      rows = rows.filter((r) => r.gamma_regime === ff.gamma);
    }
    if (ff.div && ff.div !== 'ALL') {
      rows = rows.filter((r) => {
        const dv = Number(r.dividend_yield_pct || 0);
        if (ff.div === 'o1') return dv >= 1.0;
        if (ff.div === 'o2') return dv >= 2.0;
        if (ff.div === 'o3') return dv >= 3.0;
        return true;
      });
    }
    if (ff.smart && ff.smart !== 'ALL') {
      rows = rows.filter((r) => {
        if (ff.smart === 'cluster') return !!r.insider_cluster_buy;
        if (ff.smart === 'ins_buy') return Number(r.insider_net_90d_usd || 0) > 0;
        if (ff.smart === 'guru3') return Number(r.guru_count || 0) >= 3;
        if (ff.smart === 'conf') return !!r.sigma_gex_confluence;
        return true;
      });
    }
    if (ff.short && ff.short !== 'ALL') {
      rows = rows.filter((r) => {
        const sf = Number(r.short_float_pct || 0);
        if (ff.short === 'o10') return sf >= 10;
        if (ff.short === 'o15') return sf >= 15;
        if (ff.short === 'o20') return sf >= 20;
        return true;
      });
    }
    if (ff.earn_soon && ff.earn_soon !== 'ALL') {
      const refStr = ((STATE.snapshot && STATE.snapshot.generated_at) || new Date().toISOString()).slice(0, 10);
      const rMs = Date.parse(refStr + 'T00:00:00Z');
      const maxD = ff.earn_soon === 'd7' ? 7 : (ff.earn_soon === 'd14' ? 14 : 30);
      rows = rows.filter((r) => {
        if (!r.next_earnings_date) return false;
        const ms = Date.parse(String(r.next_earnings_date).slice(0, 10) + 'T00:00:00Z');
        if (isNaN(ms) || isNaN(rMs)) return false;
        const diff = Math.round((ms - rMs) / 86400000);
        return diff >= 0 && diff <= maxD;
      });
    }
    if (ff.ext && ff.ext !== 'ALL') {
      rows = rows.filter((r) => {
        const ev = r.post_market_pct != null ? Number(r.post_market_pct) : (r.pre_market_pct != null ? Number(r.pre_market_pct) : null);
        if (ev == null) return false;
        if (ff.ext === 'up1') return ev >= 1.0;
        if (ff.ext === 'dn1') return ev <= -1.0;
        return true;
      });
    }

    const dir = STATE.sortDir === 'asc' ? 1 : -1;
    const cmpNullLast = (va, vb) => {
      const aNull = va == null || isNaN(va);
      const bNull = vb == null || isNaN(vb);
      if (aNull && bNull) return 0;
      if (aNull) return 1;
      if (bNull) return -1;
      return (va - vb) * dir;
    };

    const sorters = {
      default: (a, b) => {
        const aLock = v15SignalOf(a) === 'lock' ? 0 : 1;
        const bLock = v15SignalOf(b) === 'lock' ? 0 : 1;
        if (aLock !== bLock) return aLock - bLock;
        return (mcapOf(a) - mcapOf(b)) * dir || a.ticker.localeCompare(b.ticker);
      },
      mcap: (a, b) => (mcapOf(a) - mcapOf(b)) * dir || a.ticker.localeCompare(b.ticker),
      change: (a, b) => cmpNullLast(a.change_pct != null ? Number(a.change_pct) : null, b.change_pct != null ? Number(b.change_pct) : null),
      tl_pos: (a, b) => (posOf(a) - posOf(b)) * dir,
      upside: (a, b) => cmpNullLast(upsideOf(a), upsideOf(b)),
      earn_drift: (a, b) => cmpNullLast(a.earnings_drift_pct != null ? Number(a.earnings_drift_pct) : null, b.earnings_drift_pct != null ? Number(b.earnings_drift_pct) : null),
      signal: (a, b) => {
        const oa = v15SigMeta(v15SignalOf(a)).order;
        const ob = v15SigMeta(v15SignalOf(b)).order;
        // desc = Lock(0) -> Cruise(1) -> Watch(2) -> Falsified(3); asc = reverse
        const ordCmp = STATE.sortDir === 'desc' ? (oa - ob) : (ob - oa);
        return ordCmp || (mcapOf(b) - mcapOf(a));
      },
      ticker: (a, b) => (STATE.sortDir === 'asc' ? a.ticker.localeCompare(b.ticker) : b.ticker.localeCompare(a.ticker)),
    };
    rows.sort(sorters[STATE.sortBy] || sorters.default);
    return rows;
  }

  function countActiveFvFilters() {
    return Object.values(STATE.fvFilters || {}).filter((v) => v && v !== 'ALL').length;
  }

  function renderScreenerMatrix() {
    const el = $('fvScreenerMatrix');
    const btn = $('fvFilterToggleBtn');
    const activeCnt = countActiveFvFilters();
    if (btn) {
      btn.textContent = activeCnt > 0 ? `🎛 다중 필터 (${activeCnt})` : '🎛 다중 필터';
      btn.classList.toggle('active', STATE.fvFiltersOpen || activeCnt > 0);
    }
    if (!el) return;
    el.style.display = STATE.fvFiltersOpen ? 'block' : 'none';
    if (!STATE.fvFiltersOpen) return;

    const defs = [
      { key: 'mcap', label: '시가총액', opts: [['ALL', '전체'], ['mega', '메가캡 ($200B↑)'], ['large', '대형주 ($50B~$200B)'], ['mid', '중형주 ($50B↓)']] },
      { key: 'pe', label: 'PER (TTM)', opts: [['ALL', '전체'], ['u15', '15x 이하 (저PER)'], ['u25', '25x 이하'], ['u40', '40x 이하'], ['o40', '40x 초과']] },
      { key: 'upside', label: '적정가 여력', opts: [['ALL', '전체'], ['o20', '+20% 이상 저평가'], ['o10', '+10% 이상 저평가'], ['o0', '적정가 이하 (0%↑)'], ['u_15', '-15% 이하 고평가']] },
      { key: 'roic', label: '투하자본 ROIC', opts: [['ALL', '전체'], ['o25', '25% 이상 (초우량)'], ['o15', '15% 이상'], ['o0', '0% 초과 (흑자)']] },
      { key: 'pos', label: 'OpEx 단기위치', opts: [['ALL', '전체'], ['pullback', '눌림 구간 (-25↓)'], ['neutral', '중립 구간'], ['overheat', '과열 구간 (+35↑)']] },
      { key: 'gamma', label: '감마 레짐', opts: [['ALL', '전체'], ['LONG_GAMMA', 'LONG GAMMA (안정)'], ['SHORT_GAMMA', 'SHORT GAMMA (변동)']] },
      { key: 'div', label: '배당수익률', opts: [['ALL', '전체'], ['o1', '1% 이상'], ['o2', '2% 이상'], ['o3', '3% 이상 (고배당)']] },
      { key: 'smart', label: '스마트머니·지지', opts: [['ALL', '전체'], ['cluster', '내부자 클러스터 매수'], ['ins_buy', '90일 내부자 순매수'], ['guru3', '13F 거장 3+ 보유'], ['conf', '1σ+GEX S1 지지 중첩']] },
      { key: 'short', label: '공매도 비율', opts: [['ALL', '전체'], ['o10', '10% 이상'], ['o15', '15% 이상 (숏스퀴즈)'], ['o20', '20% 이상 (초고숏)']] },
      { key: 'earn_soon', label: '실적 발표 임박', opts: [['ALL', '전체'], ['d7', '7일 이내 발표'], ['d14', '14일 이내 발표'], ['d30', '30일 이내 발표']] },
      { key: 'ext', label: '시간외 등락', opts: [['ALL', '전체'], ['up1', '시간외 +1% 이상 급등'], ['dn1', '시간외 -1% 이하 급락']] },
    ];
    const ff = STATE.fvFilters || {};
    el.innerHTML = `
      <div class="fv-matrix-head">
        <span class="mono" style="font-size:11px; font-weight:800; color:var(--brand-soft);">FINVIZ MULTI-FILTER SCREENER · ${activeCnt}개 조건 적용 중</span>
        <div class="chip-row">
          <button class="tl-btn" type="button" style="padding:4px 10px; font-size:11px;" onclick="window.TL.resetScreenerFilters()">초기화</button>
          <button class="tl-btn primary" type="button" style="padding:4px 10px; font-size:11px;" onclick="window.TL.copyScreenerUrl()">🔗 이 조건 링크 복사</button>
        </div>
      </div>
      <div class="fv-matrix-grid">
        ${defs.map((d) => `
          <label class="fv-matrix-cell">
            <span>${d.label}</span>
            <select class="tl-select fv-matrix-select ${ff[d.key] && ff[d.key] !== 'ALL' ? 'is-set' : ''}" onchange="window.TL.setFvFilter('${d.key}', this.value)">
              ${d.opts.map(([val, lbl]) => `<option value="${val}" ${ff[d.key] === val ? 'selected' : ''}>${lbl}</option>`).join('')}
            </select>
          </label>
        `).join('')}
      </div>
    `;
  }

  function renderScreener() {
    renderScreenerMatrix();
    const dirBtn = $('sortDirBtn');
    if (dirBtn) dirBtn.textContent = STATE.sortDir === 'asc' ? '↑ 오름차순' : '↓ 내림차순';
    const sortSel = $('sortSelect');
    if (sortSel && sortSel.value !== STATE.sortBy) sortSel.value = STATE.sortBy;
    if ($('viewCardBtn')) $('viewCardBtn').classList.toggle('active', STATE.viewMode === 'card');
    if ($('viewListBtn')) $('viewListBtn').classList.toggle('active', STATE.viewMode === 'list');
    if ($('viewChartsBtn')) $('viewChartsBtn').classList.toggle('active', STATE.viewMode === 'charts');

    const rows = getFilteredTickers();
    const totalRows = rows.length;
    const limit = Math.max(36, Number(STATE.screenerLimit || 36));
    const visibleRows = rows.slice(0, limit);
    const remaining = Math.max(0, totalRows - visibleRows.length);
    const countEl = $('board-count');
    if (countEl) {
      countEl.textContent = remaining > 0
        ? `표시 ${visibleRows.length} / ${totalRows}종목`
        : `${totalRows}종목 표시 중`;
    }
    const el = $('screenerContainer');
    if (!el) return;
    if (!rows.length) {
      const qSym = (STATE.searchQuery || '').trim().toUpperCase();
      const isTickerLike = /^[A-Z0-9.\-]{1,8}$/.test(qSym);
      const hasWorker = Boolean(getWorkerBaseUrl());
      const tvSym = toTradingViewSymbol(qSym);
      const tvHref = buildTradingViewUrl(`https://www.tradingview.com/symbols/${encodeURIComponent(tvSym)}/`);
      el.innerHTML = `
        <div class="card" style="text-align:center; padding:32px 20px;">
          <div style="font-size:14.5px; font-weight:700; margin-bottom:8px;">기본 커버리지(560종목)에서 일치하는 종목이 없습니다.</div>
          ${isTickerLike ? `
            <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-top:12px;">
              ${hasWorker
                ? `<button class="tl-ad-cta" type="button" onclick="window.TL.openQuote('${esc(qSym)}','summary')">⚡ ${esc(qSym)} 미등록 종목 실시간 온디맨드 조회 →</button>`
                : `<a class="tl-ad-cta" href="${esc(tvHref)}" target="_blank" rel="noopener sponsored">📈 TradingView에서 ${esc(qSym)} 무료 실시간 차트 보기 ↗</a>`
              }
            </div>
            ${!hasWorker ? `<div class="muted" style="font-size:11.5px; margin-top:10px;">무료 Cloudflare Worker(<code>workers/truthline-proxy/</code>)를 연결하면 미등록 소형주도 포털 내에서 즉시 온디맨드 조회할 수 있습니다.</div>` : ''}
          ` : '<div class="muted" style="font-size:12px;">검색어나 필터 조건을 조정해 보세요.</div>'}
        </div>
      `;
      return;
    }

    const pagerHtml = remaining > 0
      ? `
        <div class="tl-screener-pager">
          <div class="mono muted" style="font-size:11.5px;">현재 <strong>${visibleRows.length}</strong> / ${totalRows}종목 표시 중 · 검색·정렬·필터는 전체 ${totalRows}종목 기준</div>
          <div class="tl-screener-pager-btns">
            <button class="tl-btn primary" type="button" onclick="window.TL.loadMoreScreener()">+ ${Math.min(36, remaining)}종목 더 보기 (남은 ${remaining}종목)</button>
            <button class="tl-btn" type="button" onclick="window.TL.showAllScreener()">전체 ${totalRows}종목 보기</button>
          </div>
        </div>
      `
      : (totalRows > 36
        ? `
          <div class="tl-screener-pager">
            <div class="mono muted" style="font-size:11.5px;">전체 ${totalRows}종목 표시 완료</div>
            <button class="tl-btn" type="button" onclick="window.TL.collapseScreener()">▲ 36종목으로 접기</button>
          </div>
        `
        : '');

    if (STATE.viewMode === 'card') {
      el.innerHTML = `<div class="tl-board-grid">${visibleRows.map((r) => {
        const sig = v15SignalOf(r);
        const m = v15SigMeta(sig);
        const isUp = Number(r.change_pct || 0) >= 0;
        const posObj = formatPosV15(posOf(r));
        const earnPct = r.earnings_drift_pct;
        const earnCls = earnPct == null ? 'flat-txt' : (earnPct >= 0 ? 'up-txt' : 'down-txt');
        const up = upsideOf(r);
        const upCls = up == null ? 'flat-txt' : (up >= 0 ? 'up-txt' : 'down-txt');
        const valTag = up == null ? '—' : (up >= 0 ? `저평가 +${up.toFixed(0)}%` : `고평가 ${up.toFixed(0)}%`);
        const opex = r.opex_anchor_price || r.anchor_price || r.price;

        return `
          <article class="stock-card ${sig === 'lock' ? 'is-lock' : ''} ${STATE.quickDrawerTicker === r.ticker ? 'row-focused' : ''}"
            data-pulse-color="${m.pulse}"
            onclick="window.TL.openQuickDrawer('${esc(r.ticker)}')">
            ${buildAmbientSparklineSvg(getSparklineFor(r), r, isUp, 's_' + r.ticker)}
            <div class="card-content">
              <div class="card-tier-1">
                <div class="ticker-direct-link" onclick="window.TL.openQuoteDirect(event,'${esc(r.ticker)}')" title="${esc(r.ticker)} 7-탭 풀 리서치 직행" data-pulse-color="${m.pulse}">
                  ${brandLogoHtml(r.ticker)}
                  <span class="card-ticker">${STATE.watchlist.includes(r.ticker) ? '★ ' : ''}${esc(r.ticker)}</span>${(STATE.portfolio || []).some((p) => p.ticker === r.ticker) ? '<span class="held-mini-tag">보유</span>' : ''}${r.has_deep_research ? '<span class="tl-deep-badge" title="운영자 선별 AI 교차분석 심층 리서치 포함">AI리서치</span>' : ''}
                  <span class="direct-arrow">↗</span>
                </div>
                <span class="sig-badge ${sig}">${m.full}</span>
              </div>
              <div class="card-tier-2">
                <div style="min-width:0;">
                  <div class="card-name" title="${esc(r.name)}">${esc(r.name)}</div>
                  <div class="mono muted" style="font-size:10.5px; margin-top:2px;">${mcapOf(r) > 0 ? fmtM(mcapOf(r)) : esc(r.sector || '')}</div>
                </div>
                <div class="card-price-col">
                  <div class="card-price">${fmtPx(r.price)}</div>
                  <div class="card-chg ${isUp ? 'up-txt' : 'down-txt'}">${fmtPct(r.change_pct)}</div>
                </div>
              </div>
              <div class="card-tier-3">
                <span class="card-metric" title="월간 OpEx 0 중심 단기 위치"><strong class="${posObj.cls}">${posObj.text}</strong></span>
                <span class="dot-sep">·</span>
                <span class="card-metric" title="직전 실적/분기 기준선 대비">실적 <strong class="${earnCls}">${earnPct != null ? fmtPct(earnPct) : '—'}</strong></span>
                <span class="dot-sep">·</span>
                <span class="card-metric" title="12M 수렴 적정가 대비"><strong class="${upCls}">${valTag}</strong></span>
              </div>
            </div>
          </article>
        `;
      }).join('')}</div>${pagerHtml}`;
      return;
    }

    if (STATE.viewMode === 'charts') {
      el.innerHTML = `<div class="fv-charts-grid">${visibleRows.map((r) => {
        const sig = v15SignalOf(r);
        const m = v15SigMeta(sig);
        const isUp = Number(r.change_pct || 0) >= 0;
        const posObj = formatPosV15(posOf(r));
        const fv = fairValueOf(r);
        const up = upsideOf(r);
        const ko = getKoPrimaryName(r.ticker);
        return `
          <article class="fv-chart-card ${sig === 'lock' ? 'is-lock' : ''}" data-pulse-color="${m.pulse}" onclick="window.TL.openQuickDrawer('${esc(r.ticker)}')">
            <div class="fv-chart-top">
              <div class="ticker-direct-link" onclick="window.TL.openQuoteDirect(event,'${esc(r.ticker)}')" title="${esc(r.ticker)} 풀 리서치 직행">
                ${brandLogoHtml(r.ticker, 'sm')}
                <strong class="mono card-ticker" style="font-size:15px;">${esc(r.ticker)}</strong>
                ${ko ? `<span class="muted" style="font-size:11px; font-weight:600;">${esc(ko)}</span>` : ''}
                <span class="direct-arrow">↗</span>
              </div>
              <div style="text-align:right;">
                <span class="mono" style="font-weight:800; font-size:13.5px;">${fmtPx(r.price)}</span>
                <span class="mono ${isUp ? 'up-txt' : 'down-txt'}" style="font-weight:700; font-size:11.5px; margin-left:4px;">${fmtPct(r.change_pct)}</span>
              </div>
            </div>
            <div class="fv-chart-svg-wrap">${buildHoverMiniChartSvg(r)}</div>
            <div class="fv-chart-foot mono">
              <span class="sig-badge ${sig}" style="padding:2px 7px; font-size:10px;">${m.icon} ${m.label}</span>
              <span class="${posObj.cls}" style="font-weight:700;">${posObj.text}</span>
              <span>실적 <strong class="${(r.earnings_drift_pct || 0) >= 0 ? 'up-txt' : 'down-txt'}">${r.earnings_drift_pct != null ? fmtPct(r.earnings_drift_pct) : '—'}</strong></span>
              <span>적정가 <strong>${fv != null ? fmtPx(fv) : '—'}</strong>${up != null ? ` (${up >= 0 ? '+' : ''}${up.toFixed(0)}%)` : ''}</span>
            </div>
          </article>
        `;
      }).join('')}</div>${pagerHtml}`;
      return;
    }

    el.innerHTML = `
      <div class="table-wrap">
        <table class="tl-table">
          <thead>
            <tr>
              <th>상태 (${renderSigIcon('lock', 11)}◎△✕)</th><th>티커 / 종목명</th><th class="num">현재가 / 등락</th><th>단기 위치 (0 중심)</th>
              <th class="num">실적·분기 대비</th><th>감마 · GEX S1</th><th class="num">TRUTHLINE 수렴주가</th>
              <th class="num">DCF 안전마진</th><th class="num">ROIC</th>
            </tr>
          </thead>
          <tbody>
            ${visibleRows.map((r) => {
              const sig = v15SignalOf(r);
              const m = v15SigMeta(sig);
              const posObj = formatPosV15(posOf(r));
              const fv = fairValueOf(r);
              const up = upsideOf(r);
              return `
              <tr class="clickable ${STATE.quickDrawerTicker === r.ticker ? 'row-focused' : ''}" data-pulse-color="${m.pulse}" onmouseenter="window.TL.showHoverChartTip(event,'${esc(r.ticker)}')" onmousemove="window.TL.moveHoverChartTip(event)" onmouseleave="window.TL.hideTmTip()" onclick="window.TL.hideTmTip(); window.TL.openQuickDrawer('${esc(r.ticker)}')" ondblclick="window.TL.hideTmTip(); window.TL.openQuote('${esc(r.ticker)}','summary')">
                <td><span class="sig-badge ${sig}">${m.full}</span></td>
                <td><div style="display:flex; align-items:center; gap:9px;">${brandLogoHtml(r.ticker, 'sm')}<div><strong class="mono" style="font-size:13px;">${STATE.watchlist.includes(r.ticker) ? '★ ' : ''}${esc(r.ticker)}</strong>${r.has_deep_research ? '<span class="tl-deep-badge">AI리서치</span>' : ''}<div class="muted" style="font-size:11px; max-width:165px; overflow:hidden; text-overflow:ellipsis;">${esc(r.name)}</div></div></div></td>
                <td class="num mono"><strong style="font-size:13.5px;">${fmtPx(r.price)}</strong> <span class="${r.change_pct >= 0 ? 'up-txt' : 'down-txt'}" style="font-size:11.5px; margin-left:4px;">${fmtPct(r.change_pct)}</span></td>
                <td><span class="mono ${posObj.cls}" style="font-weight:700;">${posObj.text}</span> <span class="muted mono" style="font-size:10.5px;">(TL ${tlRangeOf(r)})</span></td>
                <td class="num mono ${(r.earnings_drift_pct || 0) >= 0 ? 'up-txt' : 'down-txt'}">${r.earnings_drift_pct != null ? fmtPct(r.earnings_drift_pct) : '—'}</td>
                <td>
                  <span class="badge ${r.gamma_regime === 'LONG_GAMMA' ? 'pos' : 'neg'}">${r.gamma_regime === 'LONG_GAMMA' ? 'LONG' : 'SHORT'}</span>
                  <span class="mono muted" style="font-size:11px; margin-left:4px;">S1 ${fmtPx(r.gex_s1)}</span>
                  ${r.sigma_gex_confluence ? '<span class="badge violet" style="margin-left:4px;">중첩</span>' : ''}
                </td>
                <td class="num mono">
                  ${fv != null ? `<strong>${fmtPx(fv)}</strong> <span class="${up != null && up >= 15 ? 'up-txt' : (up != null && up <= -15 ? 'down-txt' : 'muted')}">(${up != null ? fmtPct(up) : '—'})</span>` : '<span class="muted">—</span>'}
                </td>
                <td class="num mono ${r.margin_of_safety_pct >= 15 ? 'up-txt' : (r.margin_of_safety_pct <= -15 ? 'down-txt' : '')}">${r.margin_of_safety_pct != null ? fmtPct(r.margin_of_safety_pct) : '—'}</td>
                <td class="num mono muted">${r.roic_pct != null ? r.roic_pct.toFixed(1) + '%' : '—'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      ${pagerHtml}
    `;
  }

  // =========================================================================
  // 3. TAB 02: AI RESEARCH FULL-PAGE STOCK WORKSPACE (7 TABS)
  // =========================================================================
  async function openQuote(sym, subtab = 'summary', pushHash = true) {
    STATE.activeQuoteTicker = sym;
    STATE.activeQuoteSubtab = subtab || 'summary';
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

    // Update Watchlist button & TRUTH OS note deep link
    const isHeld = (STATE.portfolio || []).some((p) => p.ticker === sym);
    const isWatched = STATE.watchlist.includes(sym) || isHeld;
    $('quoteWatchBtn').textContent = isHeld ? '💼 보유 · 관심종목' : (isWatched ? '★ 관심종목 등록됨' : '☆ 관심종목 추가');
    $('quoteWatchBtn').classList.toggle('active', isWatched);
    const tosLink = $('quoteTruthOsLink');
    if (tosLink) tosLink.href = `https://exon6.github.io/sigma-os/?q=${encodeURIComponent(sym)}`;

    // Sync Valley 7-tab active state
    document.querySelectorAll('#valleyTabBar .quote-side-item').forEach((b) => {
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

    // Simply Wall St Iconic Left Sticky Sidebar (Curved Snowflake + Meta)
    const sfObj = d.snowflake || { value: 3, future: 3, past: 3, health: 4, dividend: 1, total: 14 };
    const sideTop = $('quoteSidebarTop');
    if (sideTop) {
      sideTop.innerHTML = `
        <div style="text-align:center; margin-bottom:10px;">${buildSnowflakeSvg(sfObj, 178, true)}</div>
        <div style="font-size:15.5px; font-weight:600; line-height:1.3;">${esc(d.name)}</div>
        <div class="mono muted" style="font-size:11px; margin-top:3px;">US:${esc(d.ticker)} Stock Report</div>
        <div class="mono muted" style="font-size:11.5px; margin-top:6px;">Market Cap: <strong style="color:var(--tl-text);">${mcap}</strong></div>
        <div class="mono muted" style="font-size:11px; margin-top:8px; padding-top:8px; border-top:1px solid var(--tl-border); display:flex; justify-content:space-between;">
          <span>Snowflake</span><strong style="color:var(--tl-text);">${sfObj.total} / 30</strong>
        </div>
      `;
    }

    const snapRowForQuote = (STATE.snapshot && STATE.snapshot.tickers || []).find((x) => x.ticker === sym) || d;
    const qSig = v15SignalOf({ ...snapRowForQuote, falsification: f, falsification_triggers: f.triggered_count });
    const qSigM = v15SigMeta(qSig);
    const qPosObj = formatPosV15(posOf(sg.tl_range != null ? sg : snapRowForQuote));

    // Persistent AI Stock Masthead
    $('quoteMasthead').innerHTML = `
      <div class="quote-masthead-top">
        <div>
          <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            ${brandLogoHtml(d.ticker, 'lg')}
            <span style="font-size:23px; font-weight:700;">${esc(d.name)}</span>
            <span class="mono muted" style="font-size:15px;">${esc(d.ticker)}:US</span>
            <span class="badge">${esc(d.sector)}</span>
            <span class="badge">${esc(d.theme)}</span>
            ${d.on_demand ? '<span class="badge cyan">⚡ 온디맨드 실시간 조회</span>' : ''}
            ${sg.sigma_gex_confluence ? '<span class="badge violet">1σ+GEX 지지 중첩</span>' : ''}
            ${falsifBadgeHtml(f.status, f.triggered_count)}
          </div>
          <div style="margin-top:6px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="sig-badge ${qSig}">${qSigM.full}</span>
            <span class="mono muted" style="font-size:11.5px;">단기 위치 <strong class="${qPosObj.cls}">${qPosObj.text}</strong> (TL ${tlRangeOf(sg)}/100) · 옵션 소스 ${esc(sg.option_source || d.ticker)} · 월간 예상범위 [${fmtPx(sg.lower_1s)} – ${fmtPx(sg.upper_1s)}]</span>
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
        <div class="quote-kpi-item"><div class="k">TRUTHLINE 수렴주가</div><div class="v ${(d.truthline_target && d.truthline_target.upside_pct >= 15) ? 'pos' : ((d.truthline_target && d.truthline_target.upside_pct <= -15) ? 'neg' : 'cyan')}">${d.truthline_target ? `${fmtPx((ov && ov.truthline_target) || d.truthline_target.target_price)} <span style="font-size:11px;">(${fmtPct((ov && ov.truthline_upside_pct) ?? d.truthline_target.upside_pct)})</span> <span class="grade-chip ${esc(d.truthline_target.confidence_grade)}">${esc(d.truthline_target.confidence_grade)}</span>` : '<span class="muted" title="ETF·크립토 또는 이번 주 XBRL 재무 미수집 종목은 DCF 산출 제외 (우측 월가 목표가 참고)">— (미산출)</span>'}</div></div>
        <div class="quote-kpi-item"><div class="k">다모다란 내재가치</div><div class="v ${mos >= 15 ? 'pos' : (mos <= -15 ? 'neg' : '')}">${iv ? `${fmtPx(iv)} <span style="font-size:11px;">(${mos != null ? fmtPct(mos) : '—'})</span>` : '<span class="muted" title="ETF·크립토 또는 XBRL 현금흐름 미제공 종목">—</span>'}</div></div>
        <div class="quote-kpi-item"><div class="k">월가 목표가 · 시총</div><div class="v">${an.target_mean ? fmtPx(an.target_mean) : '—'} <span class="muted" style="font-size:11px;">/ ${mcap}</span></div></div>
        <div class="quote-kpi-item"><div class="k">TL-Range (0~100)</div><div class="v">TL ${tlRangeOf(sg)} <span class="muted" style="font-size:11px;">(${sg.gamma_regime === 'LONG_GAMMA' ? 'LONG GAMMA' : 'SHORT GAMMA'})</span></div></div>
        <div class="quote-kpi-item"><div class="k">GEX S1 / R1</div><div class="v">${fmtPx(sg.gex_s1)} <span class="muted">/</span> ${fmtPx(sg.gex_r1)}</div></div>
        <div class="quote-kpi-item"><div class="k">FALSIFICATION 판정</div><div class="v">${falsifBadgeHtml(f.status, f.triggered_count)}</div></div>
      </div>
      <div class="dual-anchor-strip">
        <div class="dual-anchor-cell">
          <span class="muted">ANCHOR 1 · 월간 OpEx (${esc(sg.opex_anchor_date || '3rd Fri')})</span>
          <span><strong>${fmtPx(sg.opex_anchor_price || sg.anchor_price)}</strong> <span class="muted">(TL 50 기준)</span></span>
        </div>
        <div class="dual-anchor-cell">
          <span class="muted">ANCHOR 2 · ${esc(sg.earnings_anchor_label || '직전 실적 기준선')} (${esc(sg.earnings_anchor_date || '—')})</span>
          <span><strong>${fmtPx(sg.earnings_anchor_price)}</strong> <span class="${(sg.earnings_drift_pct || 0) >= 0 ? 'pos' : 'neg'}" style="font-weight:700; margin-left:4px;">${sg.earnings_drift_pct != null ? fmtPct(sg.earnings_drift_pct) : '—'}</span></span>
        </div>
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
      { label: 'Bear DCF',   px: base * 0.78, w: 34, col: '#9E2A2B' },
      { label: 'Wall St Low',px: an.target_low || base * 0.85, w: 46, col: '#B5456D' },
      { label: 'Base DCF',   px: base, w: 94, col: '#C74B8B' },
      { label: 'Wall St Mean', px: an.target_mean || base * 1.06, w: 88, col: '#C74B8B' },
      { label: 'Bull DCF',   px: base * 1.24, w: 58, col: '#B5456D' },
      { label: 'Wall St High', px: an.target_high || base * 1.35, w: 32, col: '#8E3A63' },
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
                <div class="fv-hist-bar" style="height:${b.w}%; background:${isNear ? 'var(--tl-blue)' : b.col};"></div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="mono" style="display:flex; justify-content:space-between; font-size:11px; padding-top:6px;">
          ${buckets.map((b) => `<span style="flex:1; text-align:center;">${fmtPx(b.px)}</span>`).join('')}
        </div>
        <div class="mono muted" style="font-size:11px; margin-top:8px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <span><strong style="color:var(--tl-text);">┃ Last Share Price: ${fmtPx(d.price)}</strong></span>
          <span>Valuation Range: <strong style="color:var(--tl-text);">${fmtPx(lo)} – ${fmtPx(hi)}</strong></span>
        </div>
      </div>
    `;
  }

  function fmtCompactInt(n) {
    if (n == null || isNaN(n)) return '—';
    const v = Number(n);
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return (v / 1e3).toFixed(1) + 'K';
    return String(Math.round(v));
  }

  function renderSafeMarkdownLite(md) {
    if (!md) return '';
    const lines = String(md).split(/\r?\n/);
    let htmlOut = '';
    let inList = false;
    const inlineFmt = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i].trim();
      if (!ln) {
        if (inList) { htmlOut += '</ul>'; inList = false; }
        continue;
      }
      if (ln.startsWith('### ') || ln.startsWith('## ') || ln.startsWith('# ')) {
        if (inList) { htmlOut += '</ul>'; inList = false; }
        htmlOut += `<h4>${inlineFmt(ln.replace(/^#+\s*/, ''))}</h4>`;
      } else if (/^[-*]\s+/.test(ln) || /^\d+\.\s+/.test(ln)) {
        if (!inList) { htmlOut += '<ul>'; inList = true; }
        htmlOut += `<li>${inlineFmt(ln.replace(/^(?:[-*]|\d+\.)\s+/, ''))}</li>`;
      } else {
        if (inList) { htmlOut += '</ul>'; inList = false; }
        htmlOut += `<p style="margin:4px 0 8px;">${inlineFmt(ln)}</p>`;
      }
    }
    if (inList) htmlOut += '</ul>';
    return htmlOut;
  }

  function buildDeepResearchCardHtml(d) {
    const dr = d.deep_research;
    if (!dr) return '';
    const tr = dr.target_range || {};
    const bear = tr.bear, base = tr.base, bull = tr.bull;
    let rangeHtml = '';
    if (bear != null && base != null && bull != null && bull > bear) {
      const minV = Math.min(bear, d.price) * 0.94;
      const maxV = Math.max(bull, d.price) * 1.04;
      const span = Math.max(1, maxV - minV);
      const posOfV = (v) => Math.max(2, Math.min(98, ((v - minV) / span) * 100));
      const baseUp = d.price > 0 ? ((base / d.price) - 1) * 100 : null;
      rangeHtml = `
        <div class="tl-dr-range-box">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:11.5px;">
            <span class="mono muted">AI 교차분석 평균 목표가 밴드 (Bear · Base · Bull vs 현재가)</span>
            <span class="mono"><strong>평균 Base ${fmtPx(base)}</strong> ${baseUp != null ? `<span class="${baseUp >= 0 ? 'up-txt' : 'down-txt'}" style="font-weight:700;">(${fmtPct(baseUp)})</span>` : ''}</span>
          </div>
          <div class="tl-dr-range-bar">
            <div class="tl-dr-range-pin" style="left:${posOfV(bear)}%; background:#F43F5E;" title="Bear ${fmtPx(bear)}"></div>
            <div class="tl-dr-range-pin" style="left:${posOfV(base)}%; background:#8B5CF6; width:14px; height:14px;" title="Base ${fmtPx(base)}"></div>
            <div class="tl-dr-range-pin" style="left:${posOfV(bull)}%; background:#10B981;" title="Bull ${fmtPx(bull)}"></div>
            <div class="tl-dr-range-pin" style="left:${posOfV(d.price)}%; background:#38BDF8; border-radius:3px;" title="현재가 ${fmtPx(d.price)}"></div>
          </div>
          <div class="mono muted" style="display:flex; justify-content:space-between; font-size:10.5px; flex-wrap:wrap; gap:6px;">
            <span style="color:#FB7185;">Bear ${fmtPx(bear)}</span>
            <span style="color:#38BDF8;">■ 현재가 ${fmtPx(d.price)}</span>
            <span style="color:#C4B5FD;">● Base ${fmtPx(base)}</span>
            <span style="color:#34D399;">Bull ${fmtPx(bull)}</span>
          </div>
        </div>
      `;
    }

    const sources = Array.isArray(dr.sources) ? dr.sources : [];
    const bullList = Array.isArray(dr.bull_case) ? dr.bull_case : [];
    const bearList = Array.isArray(dr.bear_case) ? dr.bear_case : [];
    const falsList = Array.isArray(dr.falsification_triggers) ? dr.falsification_triggers : [];

    return `
      <section class="tl-dr-card" id="deepResearchCard">
        <div class="tl-dr-head">
          <div>
            <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
              <span class="tl-pick-live-pill">🧠 AI 종합 심층 리서치</span>
              ${dr.is_sample ? '<span class="badge amber" style="font-size:10px;">샘플 템플릿 · notes/research/ 편집 가능</span>' : '<span class="badge cyan" style="font-size:10px;">운영자 선별 · AI 교차분석</span>'}
              <span class="mono muted" style="font-size:11px;">${esc(dr.curated_by || '')}</span>
            </div>
            <h3 class="tl-dr-title">${esc(dr.title)}</h3>
          </div>
          <div class="mono muted" style="font-size:11px; text-align:right;">
            <div>UPDATED: ${esc(dr.updated_at || '—')}</div>
            <div>선별 출처 ${sources.length}건 평균화</div>
          </div>
        </div>

        ${dr.consensus_thesis ? `<div class="tl-dr-thesis"><span class="tl-impact-tag">핵심 컨센서스</span><div>${esc(dr.consensus_thesis)}</div></div>` : ''}

        ${rangeHtml}

        ${(bullList.length || bearList.length) ? `
          <div class="tl-dr-grid">
            <div class="tl-dr-box">
              <div class="mono up-txt" style="font-size:11px; font-weight:800;">▲ BULL CASE (상승 핵심 근거)</div>
              <ul>${bullList.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
            </div>
            <div class="tl-dr-box">
              <div class="mono down-txt" style="font-size:11px; font-weight:800;">▼ BEAR CASE (리스크 · 반론)</div>
              <ul>${bearList.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
            </div>
          </div>
        ` : ''}

        ${falsList.length ? `
          <div class="tl-dr-falsif">
            <div class="mono down-txt" style="font-size:11px; font-weight:800; margin-bottom:5px;">✕ FALSIFICATION TRIGGERS (가설 기각 조건)</div>
            <ul style="margin:0; padding-left:17px; font-size:12px; line-height:1.55; color:var(--ink-1);">
              ${falsList.map((x) => `<li>${esc(x)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        ${sources.length ? `
          <div class="tl-dr-sources">
            ${sources.map((s) => {
              const stLow = (s.stance || '').toLowerCase();
              const sCls = stLow.includes('bull') ? 'bullish' : (stLow.includes('bear') ? 'bearish' : 'neutral');
              return `<span class="tl-dr-src-chip">
                <span class="tl-sent-pill ${sCls}" style="padding:1px 6px; font-size:9.5px;">${esc(s.stance || 'Neutral')}</span>
                <span>${esc(s.name)}</span>
                ${s.target ? `<strong class="mono">${esc(s.target)}</strong>` : ''}
                ${s.weight ? `<span class="mono muted">(${esc(s.weight)})</span>` : ''}
              </span>`;
            }).join('')}
          </div>
        ` : ''}

        ${dr.body_md ? `
          <details class="tl-dr-details">
            <summary>📄 교차분석 심층 본문 펼치기 / 접기</summary>
            <div class="tl-dr-md-body">${renderSafeMarkdownLite(dr.body_md)}</div>
          </details>
        ` : ''}
      </section>
    `;
  }

  function buildFinvizSnapshotTableHtml(d) {
    const snapRow = (STATE.snapshot && STATE.snapshot.tickers || []).find((x) => x.ticker === d.ticker) || d;
    const prof = d.company_profile || {};
    const fs = d.finviz_stats || {};
    const val = d.valuation || {};
    const mult = val.multiples || {};
    const wb = val.wacc_breakdown || {};
    const sg = d.sigma_gex || {};
    const tech = d.technicals || {};
    const an = d.analyst || {};
    const ins90 = (d.insiders && d.insiders.summary_90d) || {};
    const ann = (d.financials && d.financials.annual) || [];
    const latestFin = ann[ann.length - 1] || {};
    const ov = STATE.valOverrides[d.ticker];

    const mcapVal = val.market_cap_m ? fmtM(val.market_cap_m) : (snapRow.market_cap_m ? fmtM(snapRow.market_cap_m) : fmtMoneyCompact(d.fast_info && d.fast_info.market_cap));
    const evVal = val.enterprise_value_m ? fmtM(val.enterprise_value_m) : '—';
    const peVal = mult.pe ?? fs.trailing_pe ?? snapRow.pe;
    const fwdPeVal = fs.forward_pe ?? prof.forward_pe;
    const evEbVal = mult.ev_ebitda ?? fs.ev_ebitda_yf ?? snapRow.ev_ebitda;
    const evSalesVal = mult.ev_sales ?? fs.ev_rev;
    const fcfYVal = mult.fcf_yield_pct ?? snapRow.fcf_yield_pct;
    const roicVal = latestFin.roic_pct ?? snapRow.roic_pct;
    const roeVal = latestFin.roe_pct ?? fs.roe_pct_yf;
    const revYoyVal = latestFin.revenue_yoy_pct ?? fs.rev_growth_pct ?? snapRow.revenue_yoy_pct;
    const opMVal = latestFin.op_margin_pct ?? fs.op_margin_pct_yf;
    const netMVal = latestFin.net_margin_pct ?? fs.profit_margin_pct_yf;
    const gmVal = fs.gross_margin_pct ?? (latestFin.gross_profit_m && latestFin.revenue_m ? (latestFin.gross_profit_m / latestFin.revenue_m) * 100 : null);
    const divVal = an.dividend_yield_pct ?? snapRow.dividend_yield_pct;
    const betaVal = fs.beta ?? prof.beta ?? wb.beta;

    const tlPx = (ov && ov.truthline_target) ?? (d.truthline_target && d.truthline_target.target_price) ?? snapRow.truthline_target;
    const tlUp = (ov && ov.truthline_upside_pct) ?? (d.truthline_target && d.truthline_target.upside_pct) ?? snapRow.truthline_upside_pct;
    const ivVal = (ov && ov.intrinsic_value) ?? val.intrinsic_value ?? snapRow.intrinsic_value;
    const mosVal = (ov && ov.margin_of_safety_pct) ?? val.margin_of_safety_pct ?? snapRow.margin_of_safety_pct;

    const posObj = formatPosV15(posOf(sg.tl_range != null ? sg : snapRow));
    const opexPx = sg.opex_anchor_price ?? sg.anchor_price ?? snapRow.opex_anchor_price;
    const earnDrift = sg.earnings_drift_pct ?? snapRow.earnings_drift_pct;
    const gammaReg = sg.gamma_regime || snapRow.gamma_regime;
    const rsiVal = tech.rsi14 ?? snapRow.rsi14;
    const chartSc = tech.chart_score ?? snapRow.chart_score;
    const insNet = ins90.net_usd ?? snapRow.insider_net_90d_usd;
    const guruCnt = Array.isArray(d.superinvestors) && d.superinvestors.length ? d.superinvestors.length : (snapRow.guru_count || 0);
    const shortRatio = fs.short_ratio ?? prof.short_ratio;
    const pbVal = fs.p_b ?? prof.price_to_book;
    const pctCls = (v) => (v == null || isNaN(v) ? '' : (Number(v) > 0 ? 'up-txt' : (Number(v) < 0 ? 'down-txt' : '')));

    const allCells = [
      // Row 1: Valuation Core
      { k: '시가총액', v: mcapVal },
      { k: '기업가치(EV)', v: evVal },
      { k: 'PER (TTM)', v: peVal != null ? fmtNum(peVal, 1) + 'x' : '—', cls: peVal != null && peVal > 0 && peVal <= 18 ? 'up-txt' : (peVal > 50 ? 'down-txt' : '') },
      { k: 'Fwd PER', v: fwdPeVal != null ? fmtNum(fwdPeVal, 1) + 'x' : '—' },
      { k: 'PEG', v: fs.peg != null ? fmtNum(fs.peg, 2) : '—', cls: fs.peg != null && fs.peg > 0 && fs.peg <= 1.2 ? 'up-txt' : '' },
      { k: 'P / S', v: fs.p_s != null ? fmtNum(fs.p_s, 2) + 'x' : '—' },
      // Row 2: Valuation Multiples
      { k: 'P / B', v: pbVal != null ? fmtNum(pbVal, 2) + 'x' : '—' },
      { k: 'P / C (현금)', v: fs.p_c != null ? fmtNum(fs.p_c, 1) + 'x' : '—' },
      { k: 'P / FCF', v: mult.p_fcf != null ? fmtNum(mult.p_fcf, 1) + 'x' : '—' },
      { k: 'EV / EBITDA', v: evEbVal != null ? fmtNum(evEbVal, 1) + 'x' : '—' },
      { k: 'EV / Sales', v: evSalesVal != null ? fmtNum(evSalesVal, 2) + 'x' : '—' },
      { k: 'FCF 수익률', v: fcfYVal != null ? Number(fcfYVal).toFixed(2) + '%' : '—', cls: fcfYVal >= 5 ? 'up-txt' : (fcfYVal < 0 ? 'down-txt' : '') },
      // Row 3: Profitability & Growth
      { k: '최근 매출', v: latestFin.revenue_m != null ? fmtM(latestFin.revenue_m) : '—' },
      { k: '매출 YoY', v: revYoyVal != null ? fmtPct(revYoyVal) : '—', cls: revYoyVal != null ? (revYoyVal >= 10 ? 'up-txt' : (revYoyVal < 0 ? 'down-txt' : '')) : '' },
      { k: '매출총이익률', v: gmVal != null ? Number(gmVal).toFixed(1) + '%' : '—', cls: gmVal >= 50 ? 'up-txt' : '' },
      { k: '영업이익률', v: opMVal != null ? Number(opMVal).toFixed(1) + '%' : '—', cls: opMVal >= 20 ? 'up-txt' : (opMVal < 0 ? 'down-txt' : '') },
      { k: '순이익률', v: netMVal != null ? Number(netMVal).toFixed(1) + '%' : '—' },
      { k: 'ROIC', v: roicVal != null ? Number(roicVal).toFixed(1) + '%' : '—', cls: roicVal >= 18 ? 'up-txt' : (roicVal < 0 ? 'down-txt' : '') },
      // Row 4: Balance Sheet & Returns
      { k: 'ROE', v: roeVal != null ? Number(roeVal).toFixed(1) + '%' : '—' },
      { k: 'ROA', v: fs.roa_pct != null ? Number(fs.roa_pct).toFixed(1) + '%' : '—' },
      { k: '유동비율', v: fs.current_ratio != null ? fmtNum(fs.current_ratio, 2) : '—' },
      { k: '당좌비율', v: fs.quick_ratio != null ? fmtNum(fs.quick_ratio, 2) : '—' },
      { k: '부채비율(D/E)', v: fs.debt_to_eq != null ? fmtNum(fs.debt_to_eq, 2) : '—', cls: fs.debt_to_eq != null && fs.debt_to_eq > 2 ? 'down-txt' : '' },
      { k: '배당수익률', v: divVal != null ? Number(divVal).toFixed(2) + '%' : '—' },
      // Row 5: TRUTHLINE Valuation & Wall St
      { k: '12M 수렴주가', v: tlPx != null ? `${fmtPx(tlPx)}${tlUp != null ? ' (' + (tlUp >= 0 ? '+' : '') + Number(tlUp).toFixed(0) + '%)' : ''}` : '—', cls: tlUp >= 15 ? 'up-txt' : (tlUp <= -15 ? 'down-txt' : '') },
      { k: '다모다란 DCF', v: ivVal != null ? fmtPx(ivVal) : '—' },
      { k: '안전마진 MoS', v: mosVal != null ? fmtPct(mosVal) : '—', cls: mosVal >= 15 ? 'up-txt' : (mosVal <= -15 ? 'down-txt' : '') },
      { k: '월가 목표가', v: an.target_mean != null ? fmtPx(an.target_mean) : '—' },
      { k: '월가 여력', v: an.analyst_upside_pct != null ? fmtPct(an.analyst_upside_pct) : '—', cls: an.analyst_upside_pct >= 15 ? 'up-txt' : (an.analyst_upside_pct < 0 ? 'down-txt' : '') },
      { k: '투자의견', v: an.consensus_rating || '—' },
      // Row 6: TRUTHLINE Dual Anchor & GEX
      { k: 'A1 OpEx 기준', v: opexPx != null ? fmtPx(opexPx) : '—' },
      { k: '월간 예상폭', v: sg.band_width_pct != null ? `±${Number(sg.band_width_pct).toFixed(1)}%` : '—' },
      { k: '단기 위치', v: posObj.text, cls: posObj.cls },
      { k: 'A2 실적 대비', v: earnDrift != null ? fmtPct(earnDrift) : '—', cls: pctCls(earnDrift) },
      { k: '감마 레짐', v: gammaReg === 'LONG_GAMMA' ? 'LONG' : (gammaReg === 'SHORT_GAMMA' ? 'SHORT' : '—'), cls: gammaReg === 'LONG_GAMMA' ? 'up-txt' : (gammaReg === 'SHORT_GAMMA' ? 'down-txt' : '') },
      { k: 'GEX S1 / R1', v: `${fmtPx(sg.gex_s1)} / ${fmtPx(sg.gex_r1)}` },
      // Row 7: Finviz Performance Multi-Horizon
      { k: 'Perf Week', v: fs.perf_w_pct != null ? fmtPct(fs.perf_w_pct) : '—', cls: pctCls(fs.perf_w_pct) },
      { k: 'Perf Month', v: fs.perf_m_pct != null ? fmtPct(fs.perf_m_pct) : '—', cls: pctCls(fs.perf_m_pct) },
      { k: 'Perf Quarter', v: fs.perf_q_pct != null ? fmtPct(fs.perf_q_pct) : '—', cls: pctCls(fs.perf_q_pct) },
      { k: 'Perf Half Y', v: fs.perf_half_pct != null ? fmtPct(fs.perf_half_pct) : '—', cls: pctCls(fs.perf_half_pct) },
      { k: 'Perf Year', v: fs.perf_y_pct != null ? fmtPct(fs.perf_y_pct) : '—', cls: pctCls(fs.perf_y_pct) },
      { k: 'Perf YTD', v: fs.perf_ytd_pct != null ? fmtPct(fs.perf_ytd_pct) : '—', cls: pctCls(fs.perf_ytd_pct) },
      // Row 8: Moving Averages & 52W Range
      { k: 'SMA20 괴리', v: fs.sma20_gap_pct != null ? fmtPct(fs.sma20_gap_pct) : '—', cls: pctCls(fs.sma20_gap_pct) },
      { k: 'SMA50 괴리', v: fs.sma50_gap_pct != null ? fmtPct(fs.sma50_gap_pct) : '—', cls: pctCls(fs.sma50_gap_pct) },
      { k: 'SMA200 괴리', v: fs.sma200_gap_pct != null ? fmtPct(fs.sma200_gap_pct) : '—', cls: pctCls(fs.sma200_gap_pct) },
      { k: '52주 고점 대비', v: fs.dist_52w_high_pct != null ? fmtPct(fs.dist_52w_high_pct) : '—', cls: fs.dist_52w_high_pct != null && fs.dist_52w_high_pct >= -3 ? 'up-txt' : '' },
      { k: '52주 저점 대비', v: fs.dist_52w_low_pct != null ? fmtPct(fs.dist_52w_low_pct) : '—', cls: fs.dist_52w_low_pct != null && fs.dist_52w_low_pct <= 5 ? 'down-txt' : '' },
      { k: '차기 실적일', v: fs.next_earnings_date || (d.earnings_surprises && d.earnings_surprises.next_earnings_date) || '—' },
      // Row 9: Short Interest & Ownership
      { k: 'Short Float', v: fs.short_float_pct != null ? Number(fs.short_float_pct).toFixed(2) + '%' : '—', cls: fs.short_float_pct >= 10 ? 'down-txt' : '' },
      { k: 'Short Ratio', v: shortRatio != null ? fmtNum(shortRatio, 2) + 'd' : '—' },
      { k: '내부자 지분', v: fs.insider_own_pct != null ? Number(fs.insider_own_pct).toFixed(2) + '%' : '—' },
      { k: '기관 지분', v: fs.inst_own_pct != null ? Number(fs.inst_own_pct).toFixed(1) + '%' : '—' },
      { k: '발행주식수', v: fmtCompactInt(fs.shares_out || (d.fast_info && d.fast_info.shares)) },
      { k: '유통주식수', v: fmtCompactInt(fs.shares_float) },
      // Row 10: EPS & Cash / Debt
      { k: 'EPS (TTM)', v: fs.eps_ttm != null ? fmtPx(fs.eps_ttm) : '—' },
      { k: 'EPS (Fwd)', v: fs.eps_fwd != null ? fmtPx(fs.eps_fwd) : '—' },
      { k: 'EPS 성장률', v: fs.eps_growth_pct != null ? fmtPct(fs.eps_growth_pct) : '—', cls: pctCls(fs.eps_growth_pct) },
      { k: '현금성 자산', v: latestFin.cash_m != null ? fmtM(latestFin.cash_m) : '—' },
      { k: '순차입금', v: latestFin.net_debt_m != null ? fmtM(latestFin.net_debt_m) : '—', cls: latestFin.net_debt_m != null && latestFin.net_debt_m < 0 ? 'up-txt' : '' },
      { k: '배당성향', v: fs.payout_ratio_pct != null ? Number(fs.payout_ratio_pct).toFixed(1) + '%' : '—' },
      // Row 11: Volume & Volatility
      { k: '일간 거래량', v: fmtCompactInt(fs.volume || (d.fast_info && d.fast_info.last_volume)) },
      { k: '평균 거래량(3M)', v: fmtCompactInt(fs.avg_vol_3m || fs.avg_vol_10d) },
      { k: '상대 거래량', v: fs.rel_volume != null ? Number(fs.rel_volume).toFixed(2) + 'x' : '—', cls: fs.rel_volume >= 2.0 ? 'up-txt' : '' },
      { k: 'ATR (14)', v: fs.atr14 != null ? `${fmtPx(fs.atr14)}${fs.atr14_pct != null ? ' (' + fs.atr14_pct.toFixed(1) + '%)' : ''}` : '—' },
      { k: '변동성 (W / M)', v: (fs.vol_w_pct != null && fs.vol_m_pct != null) ? `${fs.vol_w_pct.toFixed(1)}% / ${fs.vol_m_pct.toFixed(1)}%` : '—' },
      { k: '실현변동성 HV20', v: d.hv20_pct != null ? Number(d.hv20_pct).toFixed(1) + '%' : '—' },
      // Row 12: Technicals & Smart Money
      { k: 'Zero Gamma', v: sg.zero_gamma != null ? fmtPx(sg.zero_gamma) : '—' },
      { k: '차트 점수', v: chartSc != null ? `${chartSc} / 100` : '—', cls: chartSc >= 70 ? 'up-txt' : (chartSc <= 35 ? 'down-txt' : '') },
      { k: 'RSI (14)', v: rsiVal != null ? Number(rsiVal).toFixed(1) : '—', cls: rsiVal != null ? (rsiVal <= 32 ? 'up-txt' : (rsiVal >= 70 ? 'down-txt' : '')) : '' },
      { k: '베타 (Beta)', v: betaVal != null ? fmtNum(betaVal, 2) : '—' },
      { k: '내부자 90D', v: insNet != null && insNet !== 0 ? fmtMoneyCompact(insNet) : '—', cls: insNet > 0 ? 'up-txt' : (insNet < -10000000 ? 'down-txt' : '') },
      { k: '13F 거장수', v: guruCnt > 0 ? `${guruCnt}개 펀드` : '—', cls: guruCnt >= 5 ? 'up-txt' : '' },
    ];

    const shown = STATE.fvSnapFull ? allCells : allCells.slice(0, 36);
    const filledCnt = shown.filter((c) => c.v && c.v !== '—' && c.v !== '— / —').length;

    return `
      <div class="fv-snap-box" style="margin-bottom:16px;">
        <div class="fv-snap-head">
          <div>
            <span class="section-kicker">FINVIZ-STYLE SNAPSHOT MATRIX · ${shown.length} KEY METRICS (${filledCnt}건 확보)</span>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="mono muted" style="font-size:10.5px;">밸류 · 수익률(W~YTD) · 공매도 · 지분 · ATR · 거래량 · 듀얼 앵커 · GEX</span>
            <button class="chip-btn" type="button" onclick="window.TL.toggleFvSnapFull()" style="padding:3px 9px; font-size:10.5px;">${STATE.fvSnapFull ? '핵심 36지표만 보기' : '전체 72지표 펼치기'}</button>
          </div>
        </div>
        <div class="fv-snap-grid">
          ${shown.map((c) => `
            <div class="fv-snap-cell">
              <span class="fv-snap-k">${esc(c.k)}</span>
              <span class="fv-snap-v mono ${c.cls || ''}">${esc(c.v)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function buildEarningsSurpriseCardHtml(d) {
    const es = d.earnings_surprises || {};
    const hist = Array.isArray(es.history) ? es.history : [];
    const nextDt = es.next_earnings_date || (d.finviz_stats && d.finviz_stats.next_earnings_date);
    const nextEst = es.next_eps_estimate ?? (d.finviz_stats && d.finviz_stats.next_eps_estimate);
    const beats = hist.filter((r) => r.verdict === 'BEAT').length;

    return `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
          <div>
            <span class="section-kicker">EARNINGS SURPRISES · 분기 EPS 서프라이즈</span>
            ${hist.length ? `<div class="mono muted" style="font-size:11px; margin-top:2px;">최근 ${hist.length}분기 중 <strong class="up-txt">${beats}회 Beat</strong></div>` : ''}
          </div>
          ${nextDt ? `<span class="badge cyan">차기 실적 ${esc(nextDt)}${nextEst != null ? ' · Est ' + fmtPx(nextEst) : ''}</span>` : ''}
        </div>
        ${hist.length ? `
          <div class="table-wrap">
            <table class="tl-table">
              <thead>
                <tr><th>발표일</th><th class="num">추정 EPS</th><th class="num">실제 EPS</th><th class="num">서프라이즈</th><th>판정</th></tr>
              </thead>
              <tbody>
                ${hist.slice(0, 6).map((r) => {
                  const sp = r.surprise_pct;
                  const vd = (r.verdict || 'MET').toLowerCase();
                  return `
                    <tr>
                      <td class="mono muted">${esc(r.date)}</td>
                      <td class="num mono">${r.eps_estimate != null ? fmtPx(r.eps_estimate) : '—'}</td>
                      <td class="num mono" style="font-weight:700;">${r.eps_actual != null ? fmtPx(r.eps_actual) : '—'}</td>
                      <td class="num mono ${sp > 0 ? 'up-txt' : (sp < 0 ? 'down-txt' : 'muted')}" style="font-weight:700;">${sp != null ? fmtPct(sp) : '—'}</td>
                      <td><span class="tl-beat-pill ${esc(vd)}">${esc(r.verdict || 'MET')}</span></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="muted" style="font-size:12px; padding:12px 0;">분기 EPS 서프라이즈 이력 대기 중 (ETF·크립토 제외, 일간 파이프라인 자동 수집)</div>'}
      </div>
    `;
  }

  function buildAnalystUpgradesCardHtml(d) {
    const uds = (d.analyst && Array.isArray(d.analyst.upgrades_downgrades)) ? d.analyst.upgrades_downgrades : [];
    return `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
          <span class="section-kicker">WALL ST. RATINGS · 애널리스트 목표가 · 의견 변동</span>
          <span class="mono muted" style="font-size:10.5px;">최근 ${uds.length}건</span>
        </div>
        ${uds.length ? `
          <div class="table-wrap" style="max-height:278px; overflow-y:auto;">
            <table class="tl-table">
              <thead>
                <tr><th>일자</th><th>기관 (Firm)</th><th>구분</th><th>투자의견</th><th class="num">목표가</th></tr>
              </thead>
              <tbody>
                ${uds.slice(0, 10).map((u) => {
                  const a = (u.action || '').toLowerCase();
                  const pta = (u.pt_action || '').toLowerCase();
                  const sentCls = (a === 'up' || pta.includes('raise')) ? 'bullish' : ((a === 'down' || pta.includes('lower') || pta.includes('cut')) ? 'bearish' : 'neutral');
                  const gradeStr = u.from_grade && u.to_grade && u.from_grade !== u.to_grade
                    ? `${u.from_grade} → ${u.to_grade}`
                    : (u.to_grade || u.from_grade || '—');
                  let ptStr = '—';
                  if (u.pt_current != null && u.pt_prior != null && u.pt_prior !== u.pt_current) {
                    ptStr = `${fmtPx(u.pt_prior)} → ${fmtPx(u.pt_current)}`;
                  } else if (u.pt_current != null) {
                    ptStr = fmtPx(u.pt_current);
                  }
                  return `
                    <tr>
                      <td class="mono muted" style="font-size:11px;">${esc(u.date)}</td>
                      <td style="font-weight:600; font-size:12px;">${esc(u.firm)}</td>
                      <td><span class="tl-sent-pill ${sentCls}" style="font-size:10px; padding:1px 7px;">${esc(u.action_ko || u.action)}</span></td>
                      <td style="font-size:11.5px;">${esc(gradeStr)}</td>
                      <td class="num mono" style="font-size:11.5px; font-weight:700;">${esc(ptStr)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="muted" style="font-size:12px; padding:12px 0;">최근 월가 애널리스트 의견 변동 이력 대기 중 (일간 파이프라인 자동 수집)</div>'}
      </div>
    `;
  }

  function buildTickerNewsCardHtml(d) {
    // Merge dossier.news + live STATE.newsFeed matches dynamically so newly fetched RSS always appears!
    const baseNews = Array.isArray(d.news) ? d.news : [];
    const liveFeed = (STATE.newsFeed && Array.isArray(STATE.newsFeed.items)) ? STATE.newsFeed.items : [];
    const matchedLive = liveFeed.filter((n) => (n.tickers || []).includes(d.ticker));
    const seen = new Set();
    const combined = [];
    const pushItem = (n) => {
      if (!n || !n.url || !n.title) return;
      const key = String(n.title).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48);
      if (seen.has(key)) return;
      seen.add(key);
      combined.push(n);
    };
    matchedLive.forEach(pushItem);
    baseNews.forEach(pushItem);

    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:11px; gap:8px; flex-wrap:wrap;">
          <div>
            <span class="section-kicker">STOCK NEWS TIMELINE · ${esc(d.ticker)} 최신 개별 뉴스 (${combined.length}건)</span>
          </div>
          <button class="chip-btn" type="button" onclick="window.TL.openNewsForTicker('${esc(d.ticker)}')" style="font-size:11px;">속보 뉴스룸에서 ${esc(d.ticker)} 모아보기 →</button>
        </div>
        ${combined.length ? `
          <div class="tl-ticker-news-list">
            ${combined.slice(0, 10).map((n) => {
              const sent = n.sentiment || 'neutral';
              const sentKo = n.sentiment_ko || (sent === 'bullish' ? '호재' : (sent === 'bearish' ? '악재' : '중립'));
              const hasKo = Boolean(n.title_ko);
              return `
                <div class="tl-ticker-news-row">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                      ${n.is_pick ? '<span class="badge violet" style="font-size:9.5px; padding:1px 6px;">★ PICK</span>' : ''}
                      ${hasKo ? `<span class="tl-sent-pill ${esc(sent)}" style="font-size:9.5px; padding:1px 6px;">${esc(sentKo)}</span>` : ''}
                      <span class="mono muted" style="font-size:10.5px;"><strong>${esc(n.source || 'Yahoo Finance')}</strong></span>
                    </div>
                    <span class="mono muted" style="font-size:10.5px;">${esc(n.published_kst || n.published || '')}</span>
                  </div>
                  <a class="tl-ticker-news-title" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(hasKo ? n.title_ko : n.title)} ↗</a>
                  ${hasKo && n.summary_ko ? `<div style="font-size:11.5px; color:var(--ink-2); margin-top:3px;">${esc(n.summary_ko)}</div>` : ''}
                  ${hasKo ? `<div class="muted" style="font-size:11px; margin-top:2px;">원제: ${esc(n.title)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        ` : '<div class="muted" style="font-size:12px; padding:8px 0;">수집된 개별 뉴스가 아직 없습니다. 속보 크론 또는 일간 파이프라인 실행 시 자동 채워집니다.</div>'}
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

    // 5Y Financial Snapshot Bars (Unified Unit Normalization + Clamped 2~100% + Overflow Containment)
    const fin5 = ann.slice(-5);
    const normM = (v) => {
      if (v == null || isNaN(v)) return null;
      const n = Number(v);
      return Math.abs(n) > 1e8 ? n / 1e6 : n; // Guard raw USD vs $M
    };
    const finRows = fin5.map((a) => {
      const revRaw = normM(a.revenue_m);
      const gpRaw = normM(a.gross_profit_m);
      const niRaw = normM(a.net_income_m);
      const fcfRaw = normM(a.fcf_m);
      const ocfRaw = normM(a.ocf_m);
      return {
        year: a.year,
        rev: revRaw != null ? revRaw : gpRaw,
        revFallback: revRaw == null && gpRaw != null,
        ni: niRaw,
        fcf: fcfRaw != null ? fcfRaw : ocfRaw,
        fcfFallback: fcfRaw == null && ocfRaw != null,
      };
    });
    const allFinVals = finRows.flatMap((r) => [r.rev, r.ni, r.fcf].filter((v) => v != null && !isNaN(v)));
    const maxVal = Math.max(1, ...allFinVals.map((v) => Math.abs(v)));
    const hasRevFallback = finRows.some((r) => r.revFallback);
    const hasFcfFallback = finRows.some((r) => r.fcfFallback);

    const mkBar = (val, bgColor, label) => {
      if (val == null || isNaN(val)) {
        return `<div class="fin5-bar is-empty" title="${esc(label)}: 데이터 없음"></div>`;
      }
      const pct = Math.min(100, Math.max(2, (Math.abs(val) / maxVal) * 100));
      const isNeg = val < 0;
      return `<div class="fin5-bar ${isNeg ? 'is-neg' : ''}" style="height:${pct.toFixed(1)}%; background:${isNeg ? 'var(--down)' : bgColor};" title="${esc(label)} ${fmtM(val)}${isNeg ? ' (적자/유출)' : ''}"></div>`;
    };

    const finChartHtml = finRows.length ? `
      <div class="fin5-plot">
        ${finRows.map((r) => `
          <div class="fin5-col">
            <div class="fin5-bars">
              ${mkBar(r.rev, 'rgba(148, 163, 184, 0.78)', r.revFallback ? '매출총이익(매출 미공시)' : '매출')}
              ${mkBar(r.ni, 'var(--tl-green)', '순이익')}
              ${mkBar(r.fcf, 'var(--tl-blue)', r.fcfFallback ? '영업현금흐름(FCF 미공시)' : 'FCF')}
            </div>
            <div class="fin5-yr">${esc(r.year)}</div>
          </div>
        `).join('')}
      </div>
      <div class="mono muted" style="font-size:10.5px; margin-top:8px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
        <span>■ ${hasRevFallback ? '매출/매출총이익' : '매출'} · <span style="color:var(--tl-green);">■ 순이익</span> · <span style="color:var(--tl-blue);">■ ${hasFcfFallback ? 'FCF/OCF' : 'FCF'}</span></span>
        <span>최댓값 ${fmtM(maxVal)}</span>
      </div>
    ` : '<div class="muted" style="font-size:12px;">재무 시계열 없음 (ETF/크립토)</div>';

    $('quoteWorkspaceBody').innerHTML = `
      ${buildDeepResearchCardHtml(d)}

      <!-- Price Chart Card (TradingView Free Realtime Widget Default <-> Minimal TRUTHLINE Anchor Chart) -->
      <div class="card" style="margin-bottom:16px;">
        <div class="chip-row" style="justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; flex-wrap:wrap;">
          <div class="seg-group" title="차트 엔진 전환 (TradingView 무료 실시간 차트 / TRUTHLINE 미니멀 앵커 차트)">
            <button class="seg-btn ${STATE.quoteChartMode === 'tradingview' ? 'active' : ''}" type="button" data-chart-engine="tradingview" onclick="window.TL.setQuoteChartMode('tradingview')">📈 TradingView 실시간 차트</button>
            <button class="seg-btn ${STATE.quoteChartMode !== 'tradingview' ? 'active' : ''}" type="button" data-chart-engine="truthline" onclick="window.TL.setQuoteChartMode('truthline')">📐 TRUTHLINE 앵커 차트</button>
          </div>
          ${STATE.quoteChartMode === 'tradingview' ? `
            <span class="mono muted" style="font-size:11px;">TradingView 공식 무료 위젯 · ${esc(toTradingViewSymbol(d.ticker))} · ${STATE.theme === 'light' ? '화이트' : '다크'} 테마 자동 연동</span>
          ` : `
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <div class="chip-row">
                ${['5D', '1M', '3M', '6M', '1Y'].map((r) => `<button class="chip ${STATE.summaryRange === r ? 'active' : ''}" type="button" onclick="window.TL.setSummaryRange('${r}')">${r === '5D' ? '5D (30분봉)' : r}</button>`).join('')}
              </div>
              <div class="chip-row">
                <button class="tl-btn ${STATE.summaryShowA1 ? 'active' : ''}" type="button" onclick="window.TL.toggleSummaryOpt('a1')">A1 OpEx</button>
                <button class="tl-btn ${STATE.summaryShowA2 ? 'active' : ''}" type="button" onclick="window.TL.toggleSummaryOpt('a2')">A2 실적</button>
                <button class="tl-btn ${STATE.summaryShowMa ? 'active' : ''}" type="button" onclick="window.TL.toggleSummaryOpt('ma')">MA 20/50</button>
                <button class="tl-btn ${STATE.summaryShowBands ? 'active' : ''}" type="button" onclick="window.TL.toggleSummaryOpt('bands')">±1σ · GEX</button>
              </div>
            </div>
          `}
        </div>
        ${STATE.quoteChartMode !== 'tradingview' ? `
          <div class="mono muted" style="display:flex; align-items:center; gap:12px; flex-wrap:wrap; font-size:11px; padding:6px 10px; margin-bottom:8px; border-radius:9px; background:var(--fv-panel-inner); border:1px solid var(--divider);">
            <span>현재가 <strong style="color:var(--ink-1);">${fmtPx(d.price)}</strong></span>
            ${STATE.summaryShowA1 && (d.sigma_gex && (d.sigma_gex.opex_anchor_price || d.sigma_gex.anchor_price)) ? `<span style="color:#A78BFA;">● A1 OpEx ${fmtPx(d.sigma_gex.opex_anchor_price || d.sigma_gex.anchor_price)} <span class="muted">(${esc(String(d.sigma_gex.opex_anchor_date || '').slice(5) || '월간')})</span></span>` : ''}
            ${STATE.summaryShowA2 && (d.sigma_gex && d.sigma_gex.earnings_anchor_price) ? `<span style="color:#F59E0B;">◆ A2 실적 ${fmtPx(d.sigma_gex.earnings_anchor_price)} ${d.sigma_gex.earnings_drift_pct != null ? '(' + fmtPct(d.sigma_gex.earnings_drift_pct) + ')' : ''}</span>` : ''}
            ${STATE.summaryShowMa ? `<span style="color:#38BDF8;">— MA20</span><span style="color:#EAB308;">— MA50</span>` : ''}
            ${STATE.summaryShowBands && d.sigma_gex ? `<span style="color:#10B981;">┄ GEX S1 ${fmtPx(d.sigma_gex.gex_s1)}</span><span style="color:#F43F5E;">┄ GEX R1 ${fmtPx(d.sigma_gex.gex_r1)}</span>` : ''}
          </div>
        ` : ''}
        ${STATE.quoteChartMode === 'tradingview'
          ? `<div id="tvAdvancedChartContainer" class="tl-tv-wrap"></div>`
          : `<div class="chart-canvas-wrap" style="height:320px;"><canvas id="summaryPriceCanvas" class="tl-canvas"></canvas></div>`
        }
        <div style="margin-top:12px; padding-top:10px; border-top:1px solid var(--tl-border);">
          <div class="mono muted" style="display:flex; justify-content:space-between; font-size:11px; margin-bottom:4px;">
            <span>52주 최저 ${fmtPx(yLo)}</span>
            <span>52주 가격 위치 (${yPct.toFixed(0)}%)</span>
            <span>52주 최고 ${fmtPx(yHi)}</span>
          </div>
          <div class="sigma-ruler" style="margin:4px 0;"><div class="sigma-ruler-dot" style="left:${yPct}%; background:var(--tl-crimson);"></div></div>
        </div>
        ${buildTradingViewPartnerCtaHtml(d)}
      </div>

      ${buildFinvizSnapshotTableHtml(d)}

      <!-- Phase 2: Quarterly Earnings Surprises + Wall St Upgrades/Downgrades -->
      <div class="grid-2" style="margin-bottom:16px;">
        ${buildEarningsSurpriseCardHtml(d)}
        ${buildAnalystUpgradesCardHtml(d)}
      </div>

      <!-- Phase 2: Per-Ticker News Timeline -->
      ${buildTickerNewsCardHtml(d)}

      <!-- Simply Wall St Stock Report Blocks: RISK ANALYSIS & REWARDS + LAST EARNINGS CALL + FAIR VALUE DISTRIBUTION -->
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
        <div class="card fin5-card"><div class="section-kicker" style="margin-bottom:8px;">5-YEAR FINANCIAL SUMMARY</div>${finChartHtml}</div>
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
    if (STATE.quoteChartMode === 'tradingview') {
      setTimeout(() => mountTradingViewChart(d), 20);
    } else {
      setTimeout(() => drawSummaryChart(d), 20);
    }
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
    const pad = { t: 16, r: 102, b: 28, l: 12 };
    const cw = Math.max(80, w - pad.l - pad.r);
    const ch = Math.max(80, h - pad.t - pad.b);

    const range = STATE.summaryRange;
    let bars = [];
    if (range === '5D') {
      bars = (d.intraday_30m || []).map((b) => ({ d: b.t, o: b.o, h: b.h, l: b.l, c: b.c }));
    } else {
      const full = d.daily_1y || [];
      const sliceMap = { '1M': 22, '3M': 65, '6M': 126, '1Y': 252 };
      bars = full.slice(-(sliceMap[range] || 126));
    }
    ctx.clearRect(0, 0, w, h);
    if (!bars.length) {
      ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '12px JetBrains Mono';
      ctx.fillText('가격 시계열 데이터 없음', 20, 40); return;
    }

    const sg = d.sigma_gex || {};
    const opexPx = sg.opex_anchor_price || sg.anchor_price || d.opex_anchor_price || d.anchor_price;
    const earnPx = sg.earnings_anchor_price || d.earnings_anchor_price;
    const prices = bars.map((b) => b.c);
    if (STATE.summaryShowA1 && opexPx != null) prices.push(Number(opexPx));
    if (STATE.summaryShowA2 && earnPx != null) prices.push(Number(earnPx));
    if (STATE.summaryShowBands) {
      if (sg.gex_s1 != null) prices.push(Number(sg.gex_s1));
      if (sg.gex_r1 != null) prices.push(Number(sg.gex_r1));
    }
    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const spanP = Math.max(rawMax - rawMin, rawMax * 0.02, 0.5);
    const minP = rawMin - spanP * 0.08;
    const maxP = rawMax + spanP * 0.08;
    const yOf = (p) => pad.t + ch - ((p - minP) / (maxP - minP || 1)) * ch;
    const xOf = (i) => pad.l + (i / Math.max(1, bars.length - 1)) * cw;
    const isLight = STATE.theme === 'light';

    // 1) Minimal dotted horizontal grid + clean right-axis base ticks
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ch / 4) * i;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = isLight ? 'rgba(71, 85, 105, 0.72)' : 'rgba(148, 163, 184, 0.65)';
      ctx.font = '10px JetBrains Mono';
      ctx.fillText(fmtPx(maxP - ((maxP - minP) / 4) * i), w - pad.r + 8, y + 3);
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 2) Clean bottom date ticks (5 evenly spaced)
    ctx.save();
    ctx.fillStyle = isLight ? 'rgba(71, 85, 105, 0.75)' : 'rgba(148, 163, 184, 0.68)';
    ctx.font = '10px JetBrains Mono';
    ctx.textAlign = 'center';
    const tickCount = Math.min(5, bars.length);
    for (let tIdx = 0; tIdx < tickCount; tIdx++) {
      const idx = Math.round((tIdx / Math.max(1, tickCount - 1)) * (bars.length - 1));
      const dRaw = String(bars[idx].d || '');
      const lbl = range === '5D' ? dRaw.slice(5, 16) : dRaw.slice(5, 10);
      const tx = Math.max(pad.l + 22, Math.min(w - pad.r - 22, xOf(idx)));
      ctx.fillText(lbl, tx, h - 8);
    }
    ctx.restore();

    // Collect right-rail pill tags to resolve vertical collisions cleanly (zero overlap!)
    const rightTags = [];
    const findDateX = (isoDate) => {
      if (!isoDate || bars.length < 2) return null;
      let bestIdx = -1;
      for (let i = 0; i < bars.length; i++) {
        const bd = String(bars[i].d || '').slice(0, 10);
        if (bd && bd <= isoDate) bestIdx = i;
      }
      return bestIdx >= 0 ? xOf(bestIdx) : null;
    };

    // 3) Subtle Anchor 1 (Monthly OpEx range wash + thin horizontal line, zero floating text over candles)
    if (STATE.summaryShowA1 && opexPx != null) {
      ctx.save();
      const a1X = findDateX(String(sg.opex_anchor_date || d.opex_anchor_date || '').slice(0, 10));
      const startX = a1X != null ? a1X : pad.l;
      if (sg.upper_1s != null && sg.lower_1s != null) {
        const yTop = Math.max(pad.t, Math.min(pad.t + ch, yOf(Number(sg.upper_1s))));
        const yBot = Math.max(pad.t, Math.min(pad.t + ch, yOf(Number(sg.lower_1s))));
        if (yBot > yTop + 2) {
          ctx.fillStyle = isLight ? 'rgba(124, 58, 237, 0.06)' : 'rgba(139, 92, 246, 0.09)';
          ctx.fillRect(startX, yTop, (w - pad.r) - startX, yBot - yTop);
        }
      }
      const yOpex = yOf(Number(opexPx));
      if (yOpex >= pad.t && yOpex <= pad.t + ch) {
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.78)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(startX, yOpex); ctx.lineTo(w - pad.r, yOpex); ctx.stroke();
        ctx.setLineDash([]);
        if (a1X != null) {
          ctx.fillStyle = '#8B5CF6';
          ctx.beginPath(); ctx.arc(a1X, yOpex, 3.6, 0, Math.PI * 2); ctx.fill();
        }
        rightTags.push({ y: yOpex, label: `A1 ${fmtPx(opexPx)}`, bg: '#7C3AED', fg: '#FFFFFF', priority: 2 });
      }
      ctx.restore();
    }

    // 4) Subtle Anchor 2 (Latest Earnings horizontal reference + small diamond pin, zero box over candles)
    if (STATE.summaryShowA2 && earnPx != null) {
      ctx.save();
      const a2X = findDateX(String(sg.earnings_anchor_date || d.earnings_anchor_date || '').slice(0, 10));
      const startX = a2X != null ? a2X : pad.l;
      const yEarn = yOf(Number(earnPx));
      if (yEarn >= pad.t && yEarn <= pad.t + ch) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(startX, yEarn); ctx.lineTo(w - pad.r, yEarn); ctx.stroke();
        ctx.setLineDash([]);
        if (a2X != null) {
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.moveTo(a2X, yEarn - 4); ctx.lineTo(a2X + 4, yEarn); ctx.lineTo(a2X, yEarn + 4); ctx.lineTo(a2X - 4, yEarn);
          ctx.closePath(); ctx.fill();
        }
        rightTags.push({ y: yEarn, label: `A2 ${fmtPx(earnPx)}`, bg: '#D97706', fg: '#FFFFFF', priority: 2 });
      }
      ctx.restore();
    }

    // 5) Optional ±1σ / GEX overlays (all labels routed to collision-free right price rail!)
    if (STATE.summaryShowBands) {
      const drawLevel = (val, shortLbl, col) => {
        if (val == null || val < minP || val > maxP) return;
        const y = yOf(val);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.68;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
        ctx.restore();
        rightTags.push({ y, label: `${shortLbl} ${fmtPx(val)}`, bg: col, fg: '#FFFFFF', priority: 1 });
      };
      drawLevel(sg.gex_s1, 'S1', '#10B981');
      drawLevel(sg.gex_r1, 'R1', '#F43F5E');
      drawLevel(sg.upper_1s, '+1σ', '#8B5CF6');
      drawLevel(sg.lower_1s, '-1σ', '#8B5CF6');
    }

    // 6) Smooth Area Fill + Crisp Price Curve
    const lastBar = bars[bars.length - 1];
    const isUp = lastBar.c >= bars[0].c;
    const lineCol = isUp ? getCssVar('--tl-pos') : getCssVar('--tl-neg');
    const lastX = xOf(bars.length - 1);
    const lastY = yOf(lastBar.c);

    ctx.save();
    ctx.beginPath();
    bars.forEach((b, i) => {
      const x = xOf(i), y = yOf(b.c);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineTo(lastX, pad.t + ch);
    ctx.lineTo(xOf(0), pad.t + ch);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + ch);
    grad.addColorStop(0, isUp ? (isLight ? 'rgba(5, 150, 105, 0.16)' : 'rgba(16, 185, 129, 0.22)') : (isLight ? 'rgba(225, 29, 72, 0.14)' : 'rgba(244, 63, 94, 0.2)'));
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Optional Moving Averages (MA20 / MA50) behind price line
    if (STATE.summaryShowMa && bars.length >= 20) {
      const drawMa = (period, col) => {
        ctx.save();
        ctx.beginPath(); let started = false;
        for (let i = period - 1; i < bars.length; i++) {
          let sum = 0; for (let k = i - period + 1; k <= i; k++) sum += bars[k].c;
          const x = xOf(i), y = yOf(sum / period);
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = col; ctx.globalAlpha = 0.85; ctx.lineWidth = 1.25; ctx.stroke();
        ctx.restore();
      };
      drawMa(20, '#38BDF8');
      if (bars.length >= 50) drawMa(50, '#EAB308');
    }

    // Main Price Line + End-Point Dot
    ctx.save();
    ctx.beginPath();
    bars.forEach((b, i) => {
      const x = xOf(i), y = yOf(b.c);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2.15;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.fillStyle = lineCol;
    ctx.beginPath(); ctx.arc(lastX, lastY, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isLight ? '#FFFFFF' : '#0B0F1A';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 7) Right-Rail Price Tags with Automatic Vertical Collision Avoidance (minGap = 17px)
    rightTags.push({ y: lastY, label: fmtPx(lastBar.c), bg: lineCol, fg: '#FFFFFF', priority: 3 });
    rightTags.sort((a, b) => a.y - b.y);
    const minGap = 17;
    for (let i = 1; i < rightTags.length; i++) {
      if (rightTags[i].y - rightTags[i - 1].y < minGap) {
        rightTags[i].y = rightTags[i - 1].y + minGap;
      }
    }
    const maxTagY = pad.t + ch - 7;
    if (rightTags.length && rightTags[rightTags.length - 1].y > maxTagY) {
      rightTags[rightTags.length - 1].y = maxTagY;
      for (let i = rightTags.length - 2; i >= 0; i--) {
        if (rightTags[i + 1].y - rightTags[i].y < minGap) {
          rightTags[i].y = Math.max(pad.t + 7, rightTags[i + 1].y - minGap);
        }
      }
    }

    ctx.save();
    ctx.font = 'bold 9.5px JetBrains Mono';
    rightTags.forEach((tg) => {
      const boxW = Math.min(pad.r - 8, ctx.measureText(tg.label).width + 10);
      const boxH = 15;
      const bx = w - pad.r + 5;
      const by = Math.max(pad.t - 2, Math.min(pad.t + ch - boxH + 2, tg.y - boxH / 2));
      ctx.fillStyle = tg.bg;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, boxW, boxH, 4);
      else ctx.rect(bx, by, boxW, boxH);
      ctx.fill();
      ctx.fillStyle = tg.fg;
      ctx.fillText(tg.label, bx + 5, by + 10.8);
    });
    ctx.restore();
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

    // Right side detail panel content for Timeline Narrative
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
    }

    // Causal Watchpoints Accordion + SVG Branching Flowchart (image_047a48)
    const watchpointsHtml = wps.map((wp, idx) => {
      const isOpen = STATE.openWatchpointIdx === idx;
      const n0 = wp.nodes[0] || { date: '', label: '' };
      const n1 = wp.nodes[1] || { date: '', label: '' };
      const n2 = wp.nodes[2] || { date: '', label: '' };
      return `
        <div class="wp-card">
          <button class="wp-head" type="button" onclick="window.TL.toggleWatchpoint(${idx})">
            <span>${esc(wp.question)}</span>
            <span class="mono muted">${isOpen ? '▲' : '▼'}</span>
          </button>
          ${isOpen ? `
            <div class="wp-body">
              <div class="wp-flow-box">
                <svg viewBox="0 0 920 186" style="width:100%; min-width:680px; height:auto; display:block;">
                  <defs>
                    <marker id="arrG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#7D8CA3"/></marker>
                    <marker id="arrB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#2294FF"/></marker>
                    <marker id="arrPos" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#3BD693"/></marker>
                    <marker id="arrNeg" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#F06567"/></marker>
                  </defs>
                  <!-- Node 1 -->
                  <rect x="8" y="56" width="180" height="72" rx="10" fill="var(--tl-surface)" stroke="var(--tl-border)" stroke-width="1.2"/>
                  <text x="98" y="82" text-anchor="middle" fill="var(--tl-muted)" font-size="11" font-family="JetBrains Mono">${esc(n0.date)}</text>
                  <text x="98" y="106" text-anchor="middle" fill="var(--tl-text)" font-size="12" font-weight="600">${esc(n0.label.slice(0, 17))}</text>
                  <line x1="188" y1="92" x2="226" y2="92" stroke="#7D8CA3" stroke-width="1.4" marker-end="url(#arrG)"/>

                  <!-- Node 2 -->
                  <rect x="232" y="56" width="180" height="72" rx="10" fill="var(--tl-surface)" stroke="var(--tl-border)" stroke-width="1.2"/>
                  <text x="322" y="82" text-anchor="middle" fill="var(--tl-muted)" font-size="11" font-family="JetBrains Mono">${esc(n1.date)}</text>
                  <text x="322" y="106" text-anchor="middle" fill="var(--tl-text)" font-size="12" font-weight="600">${esc(n1.label.slice(0, 17))}</text>
                  <line x1="412" y1="92" x2="450" y2="92" stroke="#2294FF" stroke-width="1.6" marker-end="url(#arrB)"/>

                  <!-- Node 3 (Active Verification Node) -->
                  <rect x="456" y="52" width="194" height="80" rx="10" fill="rgba(103,194,232,0.10)" stroke="#2294FF" stroke-width="1.6"/>
                  <text x="553" y="80" text-anchor="middle" fill="#2294FF" font-size="11.5" font-weight="600" font-family="JetBrains Mono">● ${esc(n2.date)}</text>
                  <text x="553" y="106" text-anchor="middle" fill="var(--tl-text)" font-size="12" font-weight="600">${esc(n2.label.slice(0, 21))}</text>

                  <!-- Branching Dashed Arrows to Bull & Bear -->
                  <path d="M 650 86 C 682 86, 682 44, 712 44" fill="none" stroke="#3BD693" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#arrPos)"/>
                  <path d="M 650 98 C 682 98, 682 142, 712 142" fill="none" stroke="#F06567" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#arrNeg)"/>

                  <!-- Bull Scenario Box -->
                  <rect x="718" y="10" width="194" height="68" rx="10" fill="rgba(59,214,147,0.10)" stroke="#3BD693" stroke-width="1.3" stroke-dasharray="4,3"/>
                  <text x="815" y="34" text-anchor="middle" fill="#3BD693" font-size="11" font-weight="700" font-family="JetBrains Mono">${esc(wp.bull_branch.tag)}</text>
                  <text x="815" y="56" text-anchor="middle" fill="var(--tl-text)" font-size="11.5">${esc(wp.bull_branch.title.slice(0, 22))}</text>

                  <!-- Bear Scenario Box -->
                  <rect x="718" y="108" width="194" height="68" rx="10" fill="rgba(240,101,103,0.10)" stroke="#F06567" stroke-width="1.3" stroke-dasharray="4,3"/>
                  <text x="815" y="132" text-anchor="middle" fill="#F06567" font-size="11" font-weight="700" font-family="JetBrains Mono">${esc(wp.bear_branch.tag)}</text>
                  <text x="815" y="154" text-anchor="middle" fill="var(--tl-text)" font-size="11.5">${esc(wp.bear_branch.title.slice(0, 22))}</text>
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
      <!-- 1. Interactive Timeline Narrative Graph (image_047742) -->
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
                <span class="tn-phase-num" style="background:${up ? 'rgba(59,214,147,0.18)' : 'rgba(240,101,103,0.18)'}; color:${up ? '#3BD693' : '#F06567'};">${p.id}</span>
                <div class="tn-phase-title">${esc(p.title)}</div>
                <div class="tn-phase-ret ${up ? 'pos' : 'neg'}">${fmtPct(p.return_pct)}</div>
              </button>
            `;
          }).join('')}
          <button class="tn-phase-card ${STATE.activeNarrativePhase === 'future' ? 'active' : ''}" type="button" onclick="window.TL.selectNarPhase('future')">
            <span class="tn-phase-num" style="background:rgba(103,194,232,0.18); color:#2294FF;">→</span>
            <div class="tn-phase-title">전문가 · DCF 기반<br/>미래 시나리오</div>
            <div class="tn-phase-ret cyan">${fut.bull_upside_pct != null ? fmtPct(fut.bull_upside_pct) : '12M Fan'}</div>
          </button>
        </div>

        <div class="tn-body-grid">
          <div class="chart-canvas-wrap" style="height:360px;"><canvas id="timelineNarrativeCanvas" class="tl-canvas"></canvas></div>
          <div class="tn-side-panel">${sidePanelHtml}</div>
        </div>
      </div>

      <!-- 2. Causal Key Watchpoints Flowchart (image_047a48) -->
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
    const histW = cw * 0.80; // Left 80% historical, right 20% Future Scenario Fan!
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
        ctx.fillStyle = up ? 'rgba(59, 214, 147, 0.14)' : 'rgba(240, 101, 103, 0.14)';
        ctx.fillRect(x0, pad.t, Math.max(8, x1 - x0), ch);
        ctx.strokeStyle = up ? '#3BD693' : '#F06567';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0, pad.t); ctx.lineTo(x0, pad.t + ch); ctx.moveTo(x1, pad.t); ctx.lineTo(x1, pad.t + ch); ctx.stroke();
      }
      // Numbered Trend Arrow above phase
      const p0y = Math.max(pad.t + 16, yOf(p.start_px) - 24);
      const p1y = Math.max(pad.t + 16, yOf(p.end_px) - 24);
      const col = p.return_pct >= 0 ? '#3BD693' : '#F06567';
      ctx.strokeStyle = col; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x0 + 6, p0y); ctx.lineTo(x1 - 6, p1y); ctx.stroke();
      // Badge circle with phase number
      const mx = (x0 + x1) / 2, my = (p0y + p1y) / 2 - 11;
      ctx.fillStyle = getCssVar('--tl-surface'); ctx.strokeStyle = col; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(mx, my, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col; ctx.font = 'bold 9.5px JetBrains Mono'; ctx.textAlign = 'center';
      ctx.fillText(String(p.id), mx, my + 3.5);
      ctx.textAlign = 'left';
    });

    // Future Scenario Fan (Bull green cone + Bear crimson cone) on right 20%
    const lastPx = series[series.length - 1].c;
    const yNow = yOf(lastPx);
    if (fut.bull_target && fut.bear_target) {
      const yBull = yOf(fut.bull_target), yBase = yOf(fut.base_target || lastPx), yBear = yOf(fut.bear_target);
      ctx.fillStyle = STATE.activeNarrativePhase === 'future' ? 'rgba(59, 214, 147, 0.28)' : 'rgba(59, 214, 147, 0.14)';
      ctx.beginPath(); ctx.moveTo(fanStartX, yNow); ctx.lineTo(fanEndX, yBull); ctx.lineTo(fanEndX, yBase); ctx.closePath(); ctx.fill();
      ctx.fillStyle = STATE.activeNarrativePhase === 'future' ? 'rgba(240, 101, 103, 0.28)' : 'rgba(240, 101, 103, 0.14)';
      ctx.beginPath(); ctx.moveTo(fanStartX, yNow); ctx.lineTo(fanEndX, yBase); ctx.lineTo(fanEndX, yBear); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2294FF'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(fanStartX, yNow); ctx.lineTo(fanEndX, yBase); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '9.5px JetBrains Mono';
      ctx.fillText('12M 후', fanEndX - 30, h - 8);
    }

    // Beta-Adjusted Benchmark Line (dashed cyan)
    ctx.strokeStyle = '#2294FF'; ctx.lineWidth = 1.3; ctx.setLineDash([3, 3]);
    ctx.beginPath();
    let bStarted = false;
    series.forEach((s, i) => {
      if (s.beta_idx == null) return;
      const x = xOfIdx(i), y = yOf(s.beta_idx);
      if (!bStarted) { ctx.moveTo(x, y); bStarted = true; } else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.setLineDash([]);

    // Actual Stock Price Line (solid high-contrast)
    ctx.strokeStyle = getCssVar('--tl-text'); ctx.lineWidth = 2.0;
    ctx.beginPath();
    series.forEach((s, i) => {
      const x = xOfIdx(i), y = yOf(s.c);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Bottom Date Labels & Event Dots
    [0, Math.floor(series.length * 0.33), Math.floor(series.length * 0.66), series.length - 1].forEach((idx) => {
      ctx.fillStyle = getCssVar('--tl-muted'); ctx.font = '9.5px JetBrains Mono';
      ctx.fillText((series[idx].d || '').slice(2, 7), xOfIdx(idx) - 10, h - 8);
    });
    // Legend top-left
    ctx.fillStyle = getCssVar('--tl-text'); ctx.font = '10px JetBrains Mono';
    ctx.fillText('━ 주가', pad.l + 4, 15);
    ctx.fillStyle = '#2294FF';
    ctx.fillText('┄ 베타 조정 지수(SPY)', pad.l + 56, 15);
  }

  // --- Research Tab 3: 밸류에이션 (Embedded Damodaran DCF + Football Field) ---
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

        <div style="display:flex; flex-direction:column; gap:16px;">
          <div id="qValSummary" class="grid-4"></div>
          <div id="qTruthlineBreakdown" class="tl-target-card"></div>
          <div class="card">
            <div class="section-kicker" style="margin-bottom:8px;">VALUATION FOOTBALL FIELD (현재가 기준선 vs DCF · 월가 · 52주)</div>
            <div id="qValFootball"></div>
          </div>
          <div class="grid-2">
            <div class="card"><div class="section-kicker" style="margin-bottom:8px;">5-YEAR REVENUE &amp; FCFF PROJECTION</div><div id="qValProj"></div></div>
            <div class="card"><div class="section-kicker" style="margin-bottom:8px;">WACC × TERMINAL GROWTH MATRIX</div><div id="qValSens"></div></div>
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

      // Live TRUTHLINE Convergence Target recalculation synced with DCF slider!
      const tBase = d.truthline_target;
      let liveTlPx = null, liveTlUp = null, liveBaseEns = null;
      if (tBase && tBase.models && tBase.weights && tBase.multipliers) {
        const clipDcf = Math.max(d.price * 0.40, Math.min(d.price * 1.80, res.intrinsic_value));
        const liveModels = { ...tBase.models, dcf: Number(clipDcf.toFixed(2)) };
        let sumV = 0, sumW = 0;
        ['dcf', 'rel', 'street', 'fcf'].forEach((k) => {
          const w = Number(tBase.weights[k] || 0);
          if (w > 0 && liveModels[k] != null) { sumV += liveModels[k] * w; sumW += w; }
        });
        liveBaseEns = sumW > 0 ? sumV / sumW : clipDcf;
        liveTlPx = Number((liveBaseEns * tBase.multipliers.combined).toFixed(2));
        liveTlUp = Number((((liveTlPx / d.price) - 1) * 100).toFixed(1));

        const tbEl = $('qTruthlineBreakdown');
        if (tbEl) {
          const m = tBase.multipliers;
          tbEl.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px;">
              <div>
                <div class="section-kicker" style="color:var(--tl-blue);">TRUTHLINE 12M CONVERGENCE TARGET · ${esc(tBase.profile_label_ko)}</div>
                <div class="mono" style="margin-top:6px; display:flex; align-items:baseline; gap:10px; flex-wrap:wrap;">
                  <strong style="font-size:24px;">${fmtPx(liveTlPx)}</strong>
                  <span class="${liveTlUp >= 15 ? 'pos' : (liveTlUp <= -15 ? 'neg' : '')}" style="font-size:14px; font-weight:700;">${fmtPct(liveTlUp)}</span>
                  <span class="grade-chip ${esc(tBase.confidence_grade)}" title="모델 분산 ${tBase.model_dispersion_pct}%">신뢰 ${esc(tBase.confidence_grade)}</span>
                  ${tacticalBadgeHtml(tBase.tactical_signal)}
                </div>
              </div>
              <div class="mono muted" style="font-size:11px; text-align:right;">
                신뢰구간: <strong style="color:var(--tl-text);">${fmtPx(tBase.bear_target)} – ${fmtPx(tBase.bull_target)}</strong><br/>
                모델 분산도: ${tBase.model_dispersion_pct}% (낮을수록 합의 강함)
              </div>
            </div>
            <div class="tl-model-grid">
              <div class="tl-model-cell"><div class="mono muted" style="font-size:10px;">① 다모다란 DCF (${tBase.weights.dcf}%)</div><div class="mono" style="font-size:15px; font-weight:700; margin-top:3px; color:var(--tl-blue);">${fmtPx(liveModels.dcf)}</div></div>
              <div class="tl-model-cell"><div class="mono muted" style="font-size:10px;">② 상대 멀티플 (${tBase.weights.rel}%)</div><div class="mono" style="font-size:15px; font-weight:700; margin-top:3px;">${fmtPx(liveModels.rel)}</div></div>
              <div class="tl-model-cell"><div class="mono muted" style="font-size:10px;">③ 월가 보정×0.95 (${tBase.weights.street}%)</div><div class="mono" style="font-size:15px; font-weight:700; margin-top:3px;">${fmtPx(liveModels.street)}</div></div>
              <div class="tl-model-cell"><div class="mono muted" style="font-size:10px;">④ FCF 수익률 역산 (${tBase.weights.fcf}%)</div><div class="mono" style="font-size:15px; font-weight:700; margin-top:3px;">${fmtPx(liveModels.fcf)}</div></div>
            </div>
            <div class="tl-mult-strip">
              <span>1단계 앙상블 기초가 <strong>${fmtPx(liveBaseEns)}</strong></span>
              <span>× 거시(<strong>${m.macro.toFixed(2)}</strong>) × 퀄리티(<strong>${m.quality.toFixed(2)}</strong>) × 기각보정(<strong class="${m.falsif < 1 ? 'neg' : 'pos'}">${m.falsif.toFixed(2)}</strong>) = <strong style="color:var(--tl-blue);">${fmtPx(liveTlPx)}</strong></span>
            </div>
          `;
        }
      }

      STATE.valOverrides[d.ticker] = {
        intrinsic_value: Number(res.intrinsic_value.toFixed(2)),
        margin_of_safety_pct: Number(res.margin_of_safety_pct.toFixed(1)),
        truthline_target: liveTlPx,
        truthline_upside_pct: liveTlUp,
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
        ...(tBase ? [{ label: 'TRUTHLINE 수렴구간', lo: tBase.bear_target, hi: tBase.bull_target, col: 'var(--tl-green)' }] : []),
        { label: '다모다란 DCF (Bear~Bull)', lo: bear ? bear.intrinsic_value : res.intrinsic_value * 0.85, hi: bull ? bull.intrinsic_value : res.intrinsic_value * 1.2, col: 'var(--tl-cyan)' },
        ...(an.target_low && an.target_high ? [{ label: '월가 목표가 (Low~High)', lo: an.target_low, hi: an.target_high, col: 'var(--tl-pos)' }] : []),
        { label: '52주 주가 레인지', lo: prof.year_low || d.price * 0.75, hi: prof.year_high || d.price * 1.15, col: 'var(--tl-muted)' },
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
      const maxRev = Math.max(1, ...res.proj.flatMap((p) => [Math.abs(p.revenue_m || 0), Math.abs(p.fcff_m || 0)]));
      $('qValProj').innerHTML = `
        <div style="display:flex; align-items:flex-end; justify-content:space-around; height:155px; padding-top:12px; border-bottom:1px solid var(--tl-border); overflow:hidden;">
          ${res.proj.map((p) => `
            <div style="text-align:center; width:17%;">
              <div style="display:flex; align-items:flex-end; justify-content:center; gap:4px; height:122px; overflow:hidden;">
                <div style="width:15px; height:${Math.min(118, Math.max(4, (Math.abs(p.revenue_m || 0) / maxRev) * 118)).toFixed(1)}px; background:rgba(148,163,184,0.72); border-radius:3px 3px 0 0;"></div>
                <div style="width:15px; height:${Math.min(118, Math.max(4, (Math.max(0, p.fcff_m || 0) / maxRev) * 118)).toFixed(1)}px; background:var(--tl-cyan); border-radius:3px 3px 0 0;"></div>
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
    const normFinM = (v) => {
      if (v == null || isNaN(v)) return null;
      const n = Number(v);
      return Math.abs(n) > 1e8 ? n / 1e6 : n;
    };
    const chartRows = rows.map((r) => {
      const rev = normFinM(r.revenue_m);
      const gp = normFinM(r.gross_profit_m);
      const ebit = normFinM(r.ebit_m);
      return {
        label: r[pKey],
        rev: rev != null ? rev : gp,
        revFallback: rev == null && gp != null,
        ebit,
      };
    });
    const maxFinVal = Math.max(
      1,
      ...chartRows.flatMap((c) => [c.rev, c.ebit].filter((v) => v != null && !isNaN(v)).map((v) => Math.abs(v)))
    );
    const barPx = (val) => {
      if (val == null || isNaN(val)) return 0;
      return Math.min(114, Math.max(3, (Math.abs(val) / maxFinVal) * 114));
    };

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
        <div class="card" style="margin-bottom:16px; overflow:hidden;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
            <span class="section-kicker">REVENUE &amp; OPERATING PROFIT TREND (${STATE.finPeriod.toUpperCase()})</span>
            <span class="mono muted" style="font-size:10.5px;">■ ${chartRows.some((c) => c.revFallback) ? '매출/매출총이익' : '매출'} · <span style="color:var(--tl-cyan);">■ 영업이익 (EBIT)</span> · 최대 ${fmtM(maxFinVal)}</span>
          </div>
          <div style="display:flex; align-items:flex-end; justify-content:space-around; height:152px; padding-top:10px; border-bottom:1px solid var(--tl-border); overflow:hidden;">
            ${chartRows.map((c) => {
              const hRev = barPx(c.rev);
              const hEbit = barPx(c.ebit);
              const ebitNeg = c.ebit != null && c.ebit < 0;
              return `
              <div style="text-align:center; flex:1; max-width:90px; min-width:0;">
                <div style="display:flex; align-items:flex-end; justify-content:center; gap:4px; height:118px; overflow:hidden;">
                  <div style="width:15px; height:${hRev > 0 ? hRev.toFixed(1) + 'px' : '2px'}; background:${hRev > 0 ? 'rgba(148,163,184,0.72)' : 'transparent'}; ${hRev === 0 ? 'border-top:1.5px dashed rgba(148,163,184,0.4);' : ''} border-radius:3px 3px 0 0;" title="${c.revFallback ? '매출총이익' : '매출'} ${c.rev != null ? fmtM(c.rev) : '미공시'}"></div>
                  <div style="width:15px; height:${hEbit > 0 ? hEbit.toFixed(1) + 'px' : '2px'}; background:${hEbit > 0 ? (ebitNeg ? 'var(--down)' : 'var(--tl-cyan)') : 'transparent'}; ${hEbit === 0 ? 'border-top:1.5px dashed rgba(148,163,184,0.4);' : ''} border-radius:3px 3px 0 0;" title="영업이익 ${c.ebit != null ? fmtM(c.ebit) : '미공시'}"></div>
                </div>
                <div class="mono muted" style="font-size:10px; margin-top:5px;">${esc(c.label)}</div>
              </div>`;
            }).join('')}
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
            <div style="display:flex; justify-content:space-between;"><span class="muted">순감마 (Net GEX)</span><strong>${sg.net_gex_m != null ? sg.net_gex_m + 'M' : '—'} (${sg.gamma_regime})</strong></div>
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

  function drawOptionsCanvas(d) {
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
    if (STATE.optOverlays.sigma) { drawH(sg.upper_1s, 'TL 100 (상단)', '#A586FF'); drawH(sg.lower_1s, 'TL 0 (하단)', '#A586FF'); drawH(sg.opex_anchor_price || sg.anchor_price, 'TL 50 (OpEx)', getCssVar('--tl-muted')); if (sg.earnings_anchor_price) drawH(sg.earnings_anchor_price, '실적 기준선', '#F5B027'); }
    if (STATE.optOverlays.gex1) { drawH(sg.gex_r1, 'GEX R1', '#D14D4E', false); drawH(sg.gex_s1, 'GEX S1', '#34A87F', false); }
    if (STATE.optOverlays.zg) drawH(sg.zero_gamma, 'Zero Gamma', '#D9A043');
    if (STATE.optOverlays.gex2) { drawH(sg.gex_r2, 'R2', '#9E2A2B'); drawH(sg.gex_s2, 'S2', '#216C91'); }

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

  // =========================================================================
  // PHASE 2: FINVIZ-STYLE GROUPS (SECTOR & THEME HORIZONTAL BAR RANKING)
  // =========================================================================
  function renderGroupsTab() {
    const body = $('groupsBoardBody');
    const bar = $('groupsMetricBar');
    if (!body || !STATE.snapshot) return;

    const metrics = [
      { id: 'change', label: '일간 등락률', fmt: (v) => fmtPct(v), unit: '%' },
      { id: 'earn', label: '실적 후 등락', fmt: (v) => fmtPct(v), unit: '%' },
      { id: 'upside', label: '평균 적정가 여력', fmt: (v) => fmtPct(v), unit: '%' },
      { id: 'pos', label: '단기 위치 (OpEx)', fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(0), unit: '' },
      { id: 'roic', label: '평균 ROIC', fmt: (v) => v.toFixed(1) + '%', unit: '%' },
      { id: 'pe', label: '평균 PER', fmt: (v) => v.toFixed(1) + 'x', unit: 'x' },
      { id: 'health', label: '락온·순항 비율', fmt: (v) => v.toFixed(0) + '%', unit: '%' },
    ];
    if (bar) {
      bar.innerHTML = metrics.map((m) => `<button class="seg-btn ${STATE.groupsMetric === m.id ? 'active' : ''}" type="button" onclick="window.TL.setGroupsMetric('${m.id}')">${m.label}</button>`).join('');
    }

    const tickers = STATE.snapshot.tickers || [];
    const bySec = {};
    tickers.forEach((t) => {
      const sec = t.sector || '기타';
      if (!bySec[sec]) bySec[sec] = [];
      bySec[sec].push(t);
    });

    const avgOf = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
    const rows = Object.entries(bySec).map(([sec, list]) => {
      const chgs = list.map((x) => Number(x.change_pct || 0));
      const earns = list.map((x) => x.earnings_drift_pct).filter((v) => v != null && !isNaN(v)).map(Number);
      const ups = list.map((x) => upsideOf(x)).filter((v) => v != null && !isNaN(v));
      const poss = list.map((x) => posOf(x));
      const roics = list.map((x) => x.roic_pct).filter((v) => v != null && !isNaN(v) && Math.abs(v) < 200).map(Number);
      const pes = list.map((x) => x.pe).filter((v) => v != null && !isNaN(v) && v > 0 && v < 150).map(Number);
      const okCnt = list.filter((x) => { const s = v15SignalOf(x); return s === 'lock' || s === 'cruise'; }).length;
      const lockCnt = list.filter((x) => v15SignalOf(x) === 'lock').length;
      const falsCnt = list.filter((x) => v15SignalOf(x) === 'falsified').length;
      const totMcap = list.reduce((a, x) => a + mcapOf(x), 0);
      const topTickers = [...list].sort((a, b) => mcapOf(b) - mcapOf(a)).slice(0, 4).map((x) => x.ticker);

      return {
        sector: sec,
        count: list.length,
        change: avgOf(chgs) ?? 0,
        earn: avgOf(earns),
        upside: avgOf(ups),
        pos: avgOf(poss) ?? 0,
        roic: avgOf(roics),
        pe: avgOf(pes),
        health: (okCnt / Math.max(1, list.length)) * 100,
        lockCnt,
        falsCnt,
        totMcap,
        topTickers,
      };
    });

    const mDef = metrics.find((x) => x.id === STATE.groupsMetric) || metrics[0];
    const sorted = [...rows].sort((a, b) => {
      const va = a[mDef.id], vb = b[mDef.id];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return vb - va;
    });
    const maxAbs = Math.max(1, ...sorted.map((r) => Math.abs(r[mDef.id] ?? 0)));
    const isDiverging = ['change', 'earn', 'upside', 'pos'].includes(mDef.id);

    body.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
          <span class="section-kicker">SECTOR HORIZONTAL BAR CHART · ${esc(mDef.label)} 순위 (막대 클릭 → 스크리너 즉시 필터)</span>
          <span class="mono muted" style="font-size:11px;">총 ${sorted.length}개 섹터 · ${tickers.length}종목 집계</span>
        </div>
        <div class="fv-groups-bars">
          ${sorted.map((r) => {
            const val = r[mDef.id];
            const pct = val != null ? Math.min(100, (Math.abs(val) / maxAbs) * 100) : 0;
            const isPos = val != null && val >= 0;
            const barCol = isDiverging
              ? (isPos ? 'var(--up)' : 'var(--down)')
              : (mDef.id === 'health' ? '#8B5CF6' : '#38BDF8');
            return `
              <div class="fv-group-row" onclick="window.TL.jumpToSector('${esc(r.sector)}')">
                <div class="fv-group-name">
                  <strong>${esc(r.sector)}</strong>
                  <span class="mono muted" style="font-size:10.5px;">(${r.count})</span>
                </div>
                <div class="fv-group-track ${isDiverging ? 'is-div' : ''}">
                  ${isDiverging ? `
                    <div class="fv-group-midline"></div>
                    <div class="fv-group-bar" style="${isPos ? `left:50%; width:${(pct / 2).toFixed(1)}%;` : `right:50%; width:${(pct / 2).toFixed(1)}%;`} background:${barCol};"></div>
                  ` : `
                    <div class="fv-group-bar" style="left:0; width:${pct.toFixed(1)}%; background:${barCol};"></div>
                  `}
                </div>
                <div class="fv-group-val mono ${isDiverging ? (isPos ? 'up-txt' : 'down-txt') : ''}">${val != null ? mDef.fmt(val) : '—'}</div>
                <div class="fv-group-leaders mono muted">${r.topTickers.join(' · ')}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="table-wrap">
        <table class="tl-table">
          <thead>
            <tr>
              <th>섹터 / 테마</th><th class="num">종목수</th><th class="num">일간 등락</th><th class="num">실적 후</th>
              <th class="num">평균 적정가 여력</th><th class="num">평균 PER</th><th class="num">평균 ROIC</th>
              <th class="num">락온 / 기각</th><th class="num">합산 시총</th>
            </tr>
          </thead>
          <tbody>
            ${sorted.map((r) => `
              <tr class="clickable" onclick="window.TL.jumpToSector('${esc(r.sector)}')">
                <td><strong>${esc(r.sector)}</strong><div class="mono muted" style="font-size:10.5px;">${r.topTickers.join(', ')}</div></td>
                <td class="num mono">${r.count}</td>
                <td class="num mono ${r.change >= 0 ? 'up-txt' : 'down-txt'}" style="font-weight:700;">${fmtPct(r.change)}</td>
                <td class="num mono ${(r.earn || 0) >= 0 ? 'up-txt' : 'down-txt'}">${r.earn != null ? fmtPct(r.earn) : '—'}</td>
                <td class="num mono ${(r.upside || 0) >= 0 ? 'up-txt' : 'down-txt'}">${r.upside != null ? fmtPct(r.upside) : '—'}</td>
                <td class="num mono">${r.pe != null ? r.pe.toFixed(1) + 'x' : '—'}</td>
                <td class="num mono">${r.roic != null ? r.roic.toFixed(1) + '%' : '—'}</td>
                <td class="num mono"><span style="color:#C084FC;">★${r.lockCnt}</span> / <span class="down-txt">✕${r.falsCnt}</span></td>
                <td class="num mono muted">${r.totMcap > 0 ? fmtM(r.totMcap) : '—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // =========================================================================
  // v16 PHASE 1: SAVETICKER-STYLE BREAKING NEWS · PICK STRIP & NEWSROOM (#news)
  // =========================================================================
  const NEWS_CAT_META = {
    macro: { label: '거시·연준', cls: 'cat-macro' },
    earnings: { label: '실적', cls: 'cat-earnings' },
    analyst: { label: '월가 의견', cls: 'cat-analyst' },
    sec_8k: { label: 'SEC 8-K', cls: 'cat-sec_8k' },
    market: { label: '시황·종목', cls: 'cat-market' },
  };

  function getSnapshotTickerMap() {
    const map = {};
    const list = (STATE.snapshot && STATE.snapshot.tickers) || [];
    for (let i = 0; i < list.length; i++) {
      map[list[i].ticker] = list[i];
    }
    return map;
  }

  function renderNewsTickerPill(tk, tMap) {
    const row = tMap[tk];
    if (row) {
      const chg = Number(row.change_pct || 0);
      const cls = chg >= 0 ? 'up-txt' : 'down-txt';
      const ko = getKoPrimaryName(tk);
      return `<button class="tl-news-tk-btn" type="button"
        onmouseenter="window.TL.showHoverChartTip(event,'${esc(tk)}')"
        onmousemove="window.TL.moveHoverChartTip(event)"
        onmouseleave="window.TL.hideTmTip()"
        onclick="event.stopPropagation(); window.TL.hideTmTip(); window.TL.openQuickDrawer('${esc(tk)}')"
        title="${esc(tk)}${ko ? ' (' + esc(ko) + ')' : ''} 퀵 인스펙터 열기">
        <span>${esc(tk)}</span><span class="${cls}">${fmtPct(chg)}</span>
      </button>`;
    }
    return `<span class="tl-news-tk-btn" style="cursor:default; opacity:0.8;">${esc(tk)}</span>`;
  }

  function formatNewsStars(imp) {
    const n = Math.max(1, Math.min(5, Number(imp || 3)));
    return '★'.repeat(n);
  }

  function renderMarketPickStrip() {
    const body = $('marketPickStripBody');
    const metaEl = $('marketPickMeta');
    const sec = $('market-pick-strip');
    if (!body) return;

    const feed = STATE.newsFeed;
    const picks = (feed && Array.isArray(feed.picks) && feed.picks.length)
      ? feed.picks
      : ((feed && Array.isArray(feed.items)) ? feed.items.slice(0, 5) : []);

    if (!picks.length) {
      if (sec) sec.style.display = 'none';
      return;
    }
    if (sec) sec.style.display = 'block';

    const st = (feed && feed.stats) || {};
    const tMap = getSnapshotTickerMap();
    if (metaEl) {
      const eng = feed && feed.translation_engine && feed.translation_engine !== 'rule-fallback'
        ? `AI 한글 번역 (${feed.translation_engine})`
        : '핵심 한글 요약';
      const ts = (feed && feed.generated_kst) || (feed && feed.generated_at ? feed.generated_at.replace('T', ' ').slice(0, 16) + ' UTC' : '');
      metaEl.textContent = `${st.active_sources || 20}개 무료 매체 · ${st.items_saved || picks.length}건 수집 · ${eng}${ts ? ' · ' + ts : ''}`;
    }

    body.innerHTML = picks.slice(0, 5).map((n) => {
      const sent = n.sentiment || 'neutral';
      const sentKo = n.sentiment_ko || (sent === 'bullish' ? '호재' : (sent === 'bearish' ? '악재' : '중립'));
      const cm = NEWS_CAT_META[n.category] || NEWS_CAT_META.market;
      const headline = n.title_ko || n.title || '';
      const subline = n.summary_ko || n.title || '';
      const tks = (n.tickers || []).slice(0, 3);
      return `
        <div class="tl-pick-row">
          <div class="tl-pick-row-badges">
            <span class="tl-sent-pill ${esc(sent)}">${esc(sentKo)}</span>
            <span class="tl-cat-pill ${esc(cm.cls)}">${esc(cm.label)}</span>
          </div>
          <div class="tl-pick-row-main">
            <a class="tl-pick-row-headline" href="${esc(n.url)}" target="_blank" rel="noopener" title="${esc(n.title || '')}">${esc(headline)}</a>
            <div class="tl-pick-row-sub" title="${esc(n.title || '')}">${esc(subline)}</div>
          </div>
          <div class="tl-pick-row-right">
            <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
              ${tks.map((tk) => renderNewsTickerPill(tk, tMap)).join('')}
            </div>
            <span class="mono muted" style="font-size:10.5px; white-space:nowrap;">${esc(n.published_kst || n.published || '')}</span>
            <a class="mono muted" href="${esc(n.url)}" target="_blank" rel="noopener" style="font-size:11px; text-decoration:none;" title="원문 열기 (${esc(n.source || '')})">↗</a>
          </div>
        </div>
      `;
    }).join('');
  }

  function getFilteredNewsPool() {
    const feed = STATE.newsFeed || {};
    const allItems = Array.isArray(feed.items) ? feed.items : [];
    const picks = Array.isArray(feed.picks) && feed.picks.length ? feed.picks : allItems.filter((x) => x.is_pick);
    const sec8k = Array.isArray(feed.sec_8k) && feed.sec_8k.length ? feed.sec_8k : allItems.filter((x) => x.category === 'sec_8k');
    const analyst = Array.isArray(feed.analyst_moves) && feed.analyst_moves.length ? feed.analyst_moves : allItems.filter((x) => x.category === 'analyst');

    let pool = [];
    if (STATE.newsCat === 'pick') pool = picks.length ? picks : allItems.slice(0, 20);
    else if (STATE.newsCat === 'sec_8k') pool = sec8k;
    else if (STATE.newsCat === 'analyst') pool = analyst;
    else if (STATE.newsCat === 'macro_earn') pool = allItems.filter((x) => x.category === 'macro' || x.category === 'earnings');
    else pool = allItems;

    if (STATE.newsSentiment && STATE.newsSentiment !== 'ALL') {
      pool = pool.filter((x) => (x.sentiment || 'neutral') === STATE.newsSentiment);
    }

    const rawQ = (STATE.newsSearchQuery || '').trim();
    if (rawQ) {
      const qLow = rawQ.toLowerCase();
      const qUp = rawQ.toUpperCase();
      // 한글 기업명으로 검색해도 해당 티커 뉴스를 찾아줌
      const matchedAliasTickers = new Set();
      Object.entries(KO_TICKER_ALIASES).forEach(([tk, koStr]) => {
        if (koStr.toLowerCase().includes(qLow)) matchedAliasTickers.add(tk);
      });
      pool = pool.filter((n) => {
        const tks = n.tickers || [];
        if (tks.some((tk) => tk === qUp || tk.includes(qUp) || matchedAliasTickers.has(tk))) return true;
        const hay = `${n.title_ko || ''} ${n.summary_ko || ''} ${n.title || ''} ${n.source || ''}`.toLowerCase();
        return hay.includes(qLow);
      });
    }
    return pool;
  }

  function renderNewsStreamOnly() {
    const streamEl = $('newsStreamContainer');
    const countEl = $('newsMatchCount');
    if (!streamEl) return;

    const pool = getFilteredNewsPool();
    const tMap = getSnapshotTickerMap();
    if (countEl) countEl.textContent = `표시 ${Math.min(pool.length, STATE.newsLimit)} / ${pool.length}건`;

    if (!pool.length) {
      streamEl.innerHTML = `
        <div class="card" style="text-align:center; padding:34px 20px;">
          <div style="font-size:15px; font-weight:700; margin-bottom:8px;">조건에 맞는 속보가 없습니다.</div>
          <div class="muted" style="font-size:12.5px; margin-bottom:14px;">카테고리를 '전체 실시간 속보'로 바꾸거나 검색어·감성 필터를 초기화해 보세요.</div>
          <button class="chip-btn" type="button" onclick="window.TL.resetNewsFilters()">필터 전체 초기화</button>
        </div>
      `;
      return;
    }

    const slice = pool.slice(0, STATE.newsLimit);
    const cardsHtml = slice.map((n, idx) => {
      const sent = n.sentiment || 'neutral';
      const sentKo = n.sentiment_ko || (sent === 'bullish' ? '호재' : (sent === 'bearish' ? '악재' : '중립'));
      const cm = NEWS_CAT_META[n.category] || NEWS_CAT_META.market;
      const isPick = !!n.is_pick || STATE.newsCat === 'pick';
      const tks = (n.tickers || []).slice(0, 5);
      const secItems = Array.isArray(n.sec_items) ? n.sec_items : [];
      const infeedSlot = (idx === 3)
        ? `<div id="tl-ad-news-infeed" class="tl-ad-slot" style="display:none; margin:2px 0;" aria-label="News Sponsor"></div>`
        : '';

      return `
        <article class="tl-pick-card ${isPick ? 'is-top-pick' : ''}">
          <div class="tl-pick-card-top">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              ${isPick ? `<span class="tl-pick-stars" title="중요도 ${Number(n.importance || 3)}/5 (${Number(n.score || 0)}점)">${formatNewsStars(n.importance)}</span>` : ''}
              <span class="tl-sent-pill ${esc(sent)}">${esc(sentKo)}</span>
              <span class="tl-cat-pill ${esc(cm.cls)}">${esc(cm.label)}</span>
              ${n.ai_translated ? '<span class="badge cyan" style="font-size:9.5px; padding:1px 6px;">AI 번역</span>' : ''}
              ${secItems.map((c) => `<span class="badge amber" style="font-size:9.5px; padding:1px 6px;">Item ${esc(c)}</span>`).join('')}
            </div>
            <div class="mono muted" style="font-size:11px; display:flex; align-items:center; gap:8px;">
              <strong>${esc(n.source || 'NEWS')}</strong>
              <span>·</span>
              <span>${esc(n.published_kst || n.published || '')}</span>
            </div>
          </div>

          <a class="tl-pick-title-ko" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title_ko || n.title)}</a>

          ${n.summary_ko ? `<div class="tl-pick-impact ${esc(sent)}"><span class="tl-impact-tag ${esc(sent)}">${sent === 'bullish' ? '▲ 호재 요약' : (sent === 'bearish' ? '▼ 악재 경고' : '◆ 핵심 요약')}</span><span>${esc(n.summary_ko)}</span></div>` : ''}

          <div class="tl-pick-orig-en">원제: ${esc(n.title || '')}</div>

          <div class="tl-pick-card-foot">
            <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
              ${tks.length ? tks.map((tk) => renderNewsTickerPill(tk, tMap)).join('') : '<span class="mono muted" style="font-size:10.5px;">시장 전반 · 거시 이슈</span>'}
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <button class="tl-share-mini-btn" type="button" onclick="window.TL.copyShareLink('${esc(tks.length ? '#news?cat=all&q=' + encodeURIComponent(tks[0]) : '#news?cat=' + encodeURIComponent(STATE.newsCat || 'pick'))}', '${esc(tks.length ? tks[0] + ' 관련 속보' : '오늘의 속보 PICK')}')" title="이 속보 링크 복사">🔗 공유</button>
              <a class="chip-btn" href="${esc(n.url)}" target="_blank" rel="noopener" style="text-decoration:none; padding:4px 10px; font-size:11px;">원문 기사 보기 ↗</a>
            </div>
          </div>
        </article>
        ${infeedSlot}
      `;
    }).join('');

    const moreHtml = pool.length > STATE.newsLimit
      ? `<div style="text-align:center; padding-top:4px;">
          <button class="tl-btn" type="button" onclick="window.TL.loadMoreNews()">더 보기 (+40건 · 남은 ${pool.length - STATE.newsLimit}건)</button>
        </div>`
      : '';

    streamEl.innerHTML = cardsHtml + moreHtml;
    renderAdSlot('news_infeed', $('tl-ad-news-infeed'));
  }

  function renderNewsTab() {
    const body = $('newsRoomBody');
    const headMeta = $('newsRoomHeaderMeta');
    if (!body) return;

    const feed = STATE.newsFeed;
    const st = (feed && feed.stats) || {};
    const allItems = (feed && Array.isArray(feed.items)) ? feed.items : [];
    const picks = (feed && Array.isArray(feed.picks)) ? feed.picks : [];
    const sec8k = (feed && Array.isArray(feed.sec_8k)) ? feed.sec_8k : [];
    const analyst = (feed && Array.isArray(feed.analyst_moves)) ? feed.analyst_moves : [];
    const macroEarnCount = allItems.filter((x) => x.category === 'macro' || x.category === 'earnings').length;
    const hotTickers = (feed && Array.isArray(feed.hot_tickers)) ? feed.hot_tickers : [];
    const sourcesSummary = (feed && Array.isArray(feed.sources_summary)) ? feed.sources_summary : [];

    if (headMeta) {
      const engLabel = feed && feed.translation_engine && feed.translation_engine !== 'rule-fallback'
        ? `AI 번역 (${feed.translation_engine})`
        : '결정론적 한글 요약';
      headMeta.innerHTML = `
        <span class="badge cyan">수집 ${st.items_saved || allItems.length}건</span>
        <span class="badge pos">★ PICK ${st.picks_count || picks.length}건</span>
        <span class="badge amber">매체 ${st.active_sources || sourcesSummary.filter((s) => s.ok).length}/${st.total_sources || sourcesSummary.length || 24}</span>
        <span class="badge">${esc(engLabel)}</span>
        <span class="mono muted" style="font-size:11px;">${esc((feed && feed.generated_kst) || '')}</span>
        ${getWorkerBaseUrl() ? '<button class="chip-btn" type="button" id="btnRefreshLiveNews" onclick="window.TL.refreshLiveNewsFromWorker()" style="padding:3px 9px; font-size:11px;">⚡ 실시간 속보 갱신</button>' : ''}
      `;
    }

    if (!allItems.length && !picks.length) {
      body.innerHTML = `
        <div class="card" style="padding:28px; text-align:center;">
          <strong style="font-size:15px;">실시간 뉴스 피드(data/news_feed.json) 대기 중</strong>
          <p class="muted" style="font-size:12.5px; margin:8px 0 0;">
            <code>python scripts/fetch_finviz_feeds.py --news-only</code> 실행 시 24개 무료 금융 RSS·SEC 8-K 속보와 중요 PICK 한글 요약이 자동 생성됩니다.
          </p>
        </div>
      `;
      return;
    }

    const tMap = getSnapshotTickerMap();
    const cal = STATE.calendar || { macro_events: [], earnings_events: [] };
    const cats = [
      { id: 'pick', label: `★ 중요 PICK (${picks.length})` },
      { id: 'all', label: `전체 속보 (${allItems.length})` },
      { id: 'sec_8k', label: `SEC 8-K 공시 (${sec8k.length})` },
      { id: 'analyst', label: `애널리스트 변동 (${analyst.length})` },
      { id: 'macro_earn', label: `거시 · 실적 (${macroEarnCount})` },
    ];
    const sents = [
      { id: 'ALL', label: '전체 감성' },
      { id: 'bullish', label: '호재' },
      { id: 'bearish', label: '악재' },
      { id: 'neutral', label: '중립' },
    ];

    body.innerHTML = `
      <div class="tl-news-toolbar">
        <div class="tl-news-toolbar-top">
          <div class="seg-group" id="newsCatBar">
            ${cats.map((c) => `<button class="seg-btn ${STATE.newsCat === c.id ? 'active' : ''}" type="button" data-news-cat="${c.id}" onclick="window.TL.setNewsCat('${c.id}')">${esc(c.label)}</button>`).join('')}
          </div>

          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <div class="seg-group" id="newsSentBar">
              ${sents.map((s) => `<button class="seg-btn ${STATE.newsSentiment === s.id ? 'active' : ''}" type="button" data-news-sent="${s.id}" onclick="window.TL.setNewsSentiment('${s.id}')">${esc(s.label)}</button>`).join('')}
            </div>
            <div style="position:relative; display:inline-flex; align-items:center; gap:6px;">
              <input id="newsSearchInput" class="tl-input" style="width:230px; padding:6px 11px; font-size:12px;" placeholder="티커·한글명·키워드 (예: NVDA, 엔비디아)..." value="${esc(STATE.newsSearchQuery)}" oninput="window.TL.setNewsSearch(this.value)" />
              <button class="chip-btn" type="button" onclick="window.TL.resetNewsFilters()" title="필터 초기화" style="padding:5px 9px; font-size:11px;">초기화</button>
            </div>
          </div>
        </div>

        ${hotTickers.length ? `
          <div class="tl-news-hot-row">
            <span class="mono muted" style="font-size:10.5px; font-weight:700;">🔥 오늘의 핫 티커:</span>
            ${hotTickers.slice(0, 10).map((ht) => {
              const isAct = STATE.newsSearchQuery.trim().toUpperCase() === ht.ticker;
              const ko = ht.ko_name || getKoPrimaryName(ht.ticker);
              return `<button class="tl-hot-tk-chip ${isAct ? 'active' : ''}" type="button" onclick="window.TL.toggleNewsHotTicker('${esc(ht.ticker)}')">
                <span class="mono">${esc(ht.ticker)}</span>${ko && ko !== ht.ticker ? `<span>${esc(ko)}</span>` : ''}<span class="mono" style="opacity:0.75;">(${ht.count})</span>
              </button>`;
            }).join('')}
            <span id="newsMatchCount" class="mono muted" style="margin-left:auto; font-size:11px;"></span>
          </div>
        ` : `<div style="display:flex; justify-content:flex-end;"><span id="newsMatchCount" class="mono muted" style="font-size:11px;"></span></div>`}
      </div>

      <div class="tl-news-layout">
        <div id="newsStreamContainer" class="tl-news-stream"></div>

        <aside class="tl-news-side">
          <div class="card">
            <div class="section-kicker" style="margin-bottom:10px;">🔥 뉴스 언급 급증 TOP 8 (클릭=뉴스 필터)</div>
            ${hotTickers.slice(0, 8).map((ht) => {
              const row = tMap[ht.ticker];
              const chg = row ? Number(row.change_pct || 0) : null;
              const ko = ht.ko_name || getKoPrimaryName(ht.ticker);
              return `
                <div class="tl-side-buzz-row" onclick="window.TL.toggleNewsHotTicker('${esc(ht.ticker)}')">
                  <div style="min-width:0;">
                    <strong class="mono">${esc(ht.ticker)}</strong>
                    ${ko && ko !== ht.ticker ? `<span style="font-size:11.5px; margin-left:4px;">${esc(ko)}</span>` : ''}
                    <span class="mono muted" style="font-size:10.5px; margin-left:4px;">${ht.count}건</span>
                  </div>
                  <div style="display:flex; align-items:center; gap:7px; flex-shrink:0;">
                    ${row ? `<span class="mono ${chg >= 0 ? 'up-txt' : 'down-txt'}" style="font-size:11.5px; font-weight:700;">${fmtPct(chg)}</span>` : ''}
                    ${row ? `<button class="chip-btn" type="button" style="padding:2px 6px; font-size:10px;" onclick="event.stopPropagation(); window.TL.openQuote('${esc(ht.ticker)}','summary')" title="종목 풀 리서치">↗</button>` : ''}
                  </div>
                </div>
              `;
            }).join('') || '<div class="muted" style="font-size:12px;">집계 대기 중</div>'}
          </div>

          <div class="card">
            <div class="section-kicker" style="margin-bottom:10px;">📅 주요 거시 · 실적 투자 캘린더</div>
            <div class="mono muted" style="font-size:10.5px; margin-bottom:5px;">거시경제 이벤트 (KST)</div>
            ${(cal.macro_events || []).slice(0, 5).map((e) => `
              <div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--divider); font-size:11.5px;">
                <span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><span class="badge ${e.impact === 'HIGH' ? 'crimson' : 'amber'}" style="margin-right:5px; font-size:9.5px;">${esc(e.impact)}</span>${esc(e.title)}</span>
                <span class="mono muted" style="flex-shrink:0; font-size:10.5px;">${esc(formatEventTime(e.date_iso))}</span>
              </div>
            `).join('') || '<div class="muted" style="font-size:11.5px;">예정된 거시 일정 없음</div>'}
            <div class="mono muted" style="font-size:10.5px; margin:12px 0 5px;">커버리지 실적 발표 예정</div>
            ${(cal.earnings_events || []).slice(0, 6).map((e) => `
              <div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--divider); font-size:11.5px; cursor:pointer;" onclick="window.TL.openQuickDrawer('${esc(e.ticker)}')">
                <span><strong class="mono">${esc(e.ticker)}</strong> <span class="muted">${esc(getKoPrimaryName(e.ticker) || e.name)}</span></span>
                <span class="mono muted" style="font-size:10.5px;">${esc(e.date)}</span>
              </div>
            `).join('') || '<div class="muted" style="font-size:11.5px;">예정된 실적 일정 없음</div>'}
          </div>

          <div class="card">
            <div class="section-kicker" style="margin-bottom:8px;">📡 무료 실시간 수집 소스 (${st.active_sources || sourcesSummary.filter((s) => s.ok).length}/${st.total_sources || sourcesSummary.length})</div>
            <div class="tl-source-grid">
              ${sourcesSummary.map((s) => `
                <span class="tl-source-pill">
                  <span class="tl-source-dot ${s.ok ? '' : 'off'}"></span>
                  <span>${esc(s.name)}</span>
                  <span class="mono muted">${s.count}</span>
                </span>
              `).join('')}
            </div>
            <div class="muted" style="font-size:10.5px; line-height:1.5; margin-top:9px;">
              100% 합법적 무료 공식 RSS · SEC EDGAR 8-K Atom 피드 · 미국 장중 30분 주기 자동 갱신.
            </div>
          </div>
        </aside>
      </div>
    `;

    renderNewsStreamOnly();
  }

  // =========================================================================
  // PHASE 3: FINVIZ-STYLE INSIDER & NEWS TAB + FUTURES/COMMODITIES/FOREX BOARD
  // =========================================================================
  function renderInsiderNewsTab() {
    const body = $('insiderNewsBody');
    if (!body || !STATE.snapshot) return;
    document.querySelectorAll('#insiderSubModeBar [data-ins-mode]').forEach((b) => b.classList.toggle('active', b.dataset.insMode === STATE.insiderTabMode));

    const tickers = STATE.snapshot.tickers || [];
    if (STATE.insiderTabMode === 'insider') {
      const hasRawFeed = STATE.insiderFeed && Array.isArray(STATE.insiderFeed.transactions) && STATE.insiderFeed.transactions.length > 0;
      let eqRows = tickers.filter((t) => t.type === 'Equity' && (t.insider_net_90d_usd != null || Number(t.guru_count || 0) > 0 || t.insider_cluster_buy));
      const f = STATE.insiderBoardFilter;
      if (f === 'CLUSTER') eqRows = eqRows.filter((t) => t.insider_cluster_buy);
      else if (f === 'NET_BUY') eqRows = eqRows.filter((t) => Number(t.insider_net_90d_usd || 0) > 0);
      else if (f === 'NET_SELL') eqRows = eqRows.filter((t) => Number(t.insider_net_90d_usd || 0) < 0);
      else if (f === 'GURU') eqRows = eqRows.filter((t) => Number(t.guru_count || 0) >= 3);

      eqRows.sort((a, b) => {
        if (f === 'GURU') return (Number(b.guru_count || 0) - Number(a.guru_count || 0)) || (mcapOf(b) - mcapOf(a));
        if (f === 'NET_SELL') return Number(a.insider_net_90d_usd || 0) - Number(b.insider_net_90d_usd || 0);
        return (Number(!!b.insider_cluster_buy) - Number(!!a.insider_cluster_buy))
          || (Number(b.insider_net_90d_usd || -1e15) - Number(a.insider_net_90d_usd || -1e15));
      });

      const txHtml = hasRawFeed ? `
        <div class="card" style="margin-bottom:16px;">
          <div class="section-kicker" style="margin-bottom:10px;">LATEST SEC FORM 4 FILINGS (전 종목 통합 최신 공시 ${STATE.insiderFeed.transactions.length}건)</div>
          <div class="table-wrap">
            <table class="tl-table">
              <thead><tr><th>일자</th><th>티커</th><th>임원 / 직책</th><th>구분</th><th class="num">단가</th><th class="num">거래 금액</th></tr></thead>
              <tbody>
                ${STATE.insiderFeed.transactions.slice(0, 25).map((tx) => `
                  <tr class="clickable" onmouseenter="window.TL.showHoverChartTip(event,'${esc(tx.ticker)}')" onmousemove="window.TL.moveHoverChartTip(event)" onmouseleave="window.TL.hideTmTip()" onclick="window.TL.hideTmTip(); window.TL.openQuote('${esc(tx.ticker)}','insiders')">
                    <td class="mono muted">${esc(tx.date)}</td>
                    <td class="mono"><strong>${esc(tx.ticker)}</strong></td>
                    <td><strong>${esc(tx.insider)}</strong> <span class="muted" style="font-size:11px;">(${esc(tx.role)})</span></td>
                    <td><span class="badge ${tx.action === 'BUY' ? 'pos' : 'neg'}">${esc(tx.action)}</span></td>
                    <td class="num mono">${fmtPx(tx.price)}</td>
                    <td class="num mono" style="font-weight:700;">${fmtMoneyCompact(tx.value_usd)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : '';

      body.innerHTML = `
        <div class="tl-board-toolbar">
          <div class="tl-filter-row">
            ${[
              ['ALL', `전체 (${tickers.filter((t) => t.type === 'Equity' && (t.insider_net_90d_usd != null || Number(t.guru_count || 0) > 0)).length})`],
              ['CLUSTER', `★ 클러스터 매수 (${tickers.filter((t) => t.insider_cluster_buy).length})`],
              ['NET_BUY', `90일 순매수 (${tickers.filter((t) => Number(t.insider_net_90d_usd || 0) > 0).length})`],
              ['NET_SELL', `대규모 순매도`],
              ['GURU', `13F 거장 3+ 보유`],
            ].map(([id, lbl]) => `<button class="filter-pill ${f === id ? 'active' : ''}" type="button" onclick="window.TL.setInsiderBoardFilter('${id}')">${lbl}</button>`).join('')}
          </div>
          <span class="mono muted" style="font-size:11px;">행 호버 = 3M 미니차트 · 클릭 = 내부자·13F 상세 탭</span>
        </div>

        ${txHtml}

        <div class="table-wrap">
          <table class="tl-table">
            <thead>
              <tr>
                <th>티커 / 기업명</th><th>시그널</th><th class="num">현재가 / 등락</th>
                <th class="num">90일 내부자 순매매</th><th>클러스터</th><th class="num">13F 거장 보유</th>
                <th class="num">적정가 여력</th>
              </tr>
            </thead>
            <tbody>
              ${eqRows.slice(0, 60).map((r) => {
                const sig = v15SignalOf(r);
                const sm = v15SigMeta(sig);
                const net = r.insider_net_90d_usd;
                const up = upsideOf(r);
                const ko = getKoPrimaryName(r.ticker);
                return `
                  <tr class="clickable"
                    onmouseenter="window.TL.showHoverChartTip(event,'${esc(r.ticker)}')"
                    onmousemove="window.TL.moveHoverChartTip(event)"
                    onmouseleave="window.TL.hideTmTip()"
                    onclick="window.TL.hideTmTip(); window.TL.openQuote('${esc(r.ticker)}','insiders')">
                    <td>
                      <div style="display:flex; align-items:center; gap:8px;">
                        ${brandLogoHtml(r.ticker, 'sm')}
                        <div>
                          <strong class="mono">${esc(r.ticker)}</strong> ${ko ? `<span style="font-size:12px; font-weight:700;">${esc(ko)}</span>` : ''}
                          <div class="muted" style="font-size:10.5px;">${esc(r.name)} · ${esc(r.sector)}</div>
                        </div>
                      </div>
                    </td>
                    <td><span class="sig-badge ${sig}" style="padding:2px 8px; font-size:10.5px;">${sm.icon} ${sm.label}</span></td>
                    <td class="num mono"><strong>${fmtPx(r.price)}</strong> <span class="${Number(r.change_pct || 0) >= 0 ? 'up-txt' : 'down-txt'}">${fmtPct(r.change_pct)}</span></td>
                    <td class="num mono ${net > 0 ? 'up-txt' : (net < 0 ? 'down-txt' : 'muted')}" style="font-weight:700;">${net != null && net !== 0 ? (net > 0 ? '+' : '') + fmtMoneyCompact(net) : '—'}</td>
                    <td>${r.insider_cluster_buy ? '<span class="badge pos">클러스터 매수</span>' : '<span class="muted">—</span>'}</td>
                    <td class="num mono"><strong>${r.guru_count || 0}</strong>개 펀드</td>
                    <td class="num mono ${(up || 0) >= 0 ? 'up-txt' : 'down-txt'}">${up != null ? fmtPct(up) : '—'}</td>
                  </tr>
                `;
              }).join('') || '<tr><td colspan="7" class="muted" style="text-align:center; padding:24px;">조건에 해당하는 내부자 데이터가 없습니다.</td></tr>'}
            </tbody>
          </table>
        </div>
      `;
      return;
    }

    // Sub-mode 2: News & SEC Filings Stream (synced with v16 Newsroom)
    const newsItems = (STATE.newsFeed && Array.isArray(STATE.newsFeed.items) && STATE.newsFeed.items.length)
      ? STATE.newsFeed.items
      : [];
    const qFilt = (STATE.newsFilterTicker || '').trim().toUpperCase();
    const filteredNews = qFilt
      ? newsItems.filter((n) => (n.tickers || []).includes(qFilt) || (n.title || '').toUpperCase().includes(qFilt) || (n.title_ko || '').toUpperCase().includes(qFilt))
      : newsItems;

    const br = (STATE.briefing && STATE.briefing.briefing) || {};
    const cal = STATE.calendar || { macro_events: [], earnings_events: [] };

    body.innerHTML = `
      <div class="card" style="margin-bottom:14px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:12px 16px;">
        <div>
          <strong style="font-size:13.5px;">★ 독립 <code>속보 · PICK</code> 뉴스룸에서 한글 요약 · SEC 8-K · 애널리스트 변동을 전용 뷰로 볼 수 있습니다.</strong>
        </div>
        <button class="chip-btn tl-pick-more-btn" type="button" onclick="window.TL.switchTab('news')">★ 속보 · PICK 뉴스룸 열기 →</button>
      </div>
      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
            <span class="section-kicker">LIVE FINANCIAL NEWS STREAM ${newsItems.length ? `(${filteredNews.length}건)` : '(RSS 수집 대기)'}</span>
            <input class="tl-input mono" style="width:170px; padding:5px 9px; font-size:11.5px;" placeholder="티커 필터 (예: NVDA)" value="${esc(STATE.newsFilterTicker)}" oninput="window.TL.setNewsFilter(this.value)" />
          </div>
          ${filteredNews.length ? `
            <div class="fv-news-list">
              ${filteredNews.slice(0, 35).map((n) => `
                <div class="fv-news-item">
                  <div class="fv-news-meta mono muted">
                    <span><span class="tl-sent-pill ${esc(n.sentiment || 'neutral')}" style="margin-right:5px;">${esc(n.sentiment_ko || '중립')}</span>${esc(n.published_kst || n.published || '')} · <strong>${esc(n.source || 'NEWS')}</strong></span>
                    <div class="chip-row">
                      ${(n.tickers || []).slice(0, 4).map((tk) => `<button class="badge cyan" style="cursor:pointer; padding:1px 6px; font-size:10px;" type="button" onclick="window.TL.openQuickDrawer('${esc(tk)}')">${esc(tk)}</button>`).join('')}
                    </div>
                  </div>
                  <a class="fv-news-link" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title_ko || n.title)} ↗</a>
                  ${n.title_ko && n.title ? `<div class="muted" style="font-size:11px; margin-top:2px;">${esc(n.title)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="card-sm" style="margin-bottom:12px;">
              <strong style="font-size:13.5px;">${esc(br.headline || 'TRUTHLINE 마감 브리핑')}</strong>
              <ul style="margin:8px 0 0; padding-left:18px; font-size:12.5px; line-height:1.65; color:var(--ink-2);">
                ${(br.summary_bullets || []).map((b) => `<li>${esc(b)}</li>`).join('')}
              </ul>
            </div>
            <div class="muted" style="font-size:12px; line-height:1.6;">
              <code>scripts/fetch_finviz_feeds.py</code>를 1회 실행하면 Yahoo Finance · CNBC · MarketWatch 무료 RSS 금융 뉴스가 티커 배지와 함께 자동 스트리밍됩니다.
            </div>
          `}
        </div>

        <div class="card">
          <div class="section-kicker" style="margin-bottom:10px;">UPCOMING EARNINGS &amp; MACRO CATALYSTS</div>
          <div class="mono muted" style="font-size:10.5px; margin-bottom:6px;">주요 거시경제 이벤트</div>
          ${(cal.macro_events || []).slice(0, 8).map((e) => `
            <div style="display:flex; justify-content:space-between; gap:8px; padding:7px 0; border-bottom:1px solid var(--divider); font-size:12px;">
              <span><span class="badge ${e.impact === 'HIGH' ? 'crimson' : 'amber'}" style="margin-right:6px;">${esc(e.impact)}</span>${esc(e.title)}</span>
              <span class="mono muted" style="flex-shrink:0;">${esc(formatEventTime(e.date_iso))}</span>
            </div>
          `).join('') || '<div class="muted" style="font-size:12px;">예정된 거시 일정 없음</div>'}
          <div class="mono muted" style="font-size:10.5px; margin:14px 0 6px;">커버리지 실적 발표 예정</div>
          ${(cal.earnings_events || []).slice(0, 8).map((e) => `
            <div style="display:flex; justify-content:space-between; gap:8px; padding:7px 0; border-bottom:1px solid var(--divider); font-size:12px; cursor:pointer;" onclick="window.TL.openQuickDrawer('${esc(e.ticker)}')">
              <span><strong class="mono">${esc(e.ticker)}</strong> <span class="muted">${esc(e.name)}</span></span>
              <span class="mono muted">${esc(e.date)}</span>
            </div>
          `).join('') || '<div class="muted" style="font-size:12px;">예정된 실적 일정 없음</div>'}
        </div>
      </div>
    `;
  }

  function renderFuturesForexGrid() {
    const grid = $('futuresForexGrid');
    const badge = $('futuresModeBadge');
    if (!grid) return;

    let items = [];
    if (STATE.futuresFeed && Array.isArray(STATE.futuresFeed.assets) && STATE.futuresFeed.assets.length) {
      items = STATE.futuresFeed.assets;
      if (badge) badge.textContent = `LIVE FEED · ${items.length}종목`;
    } else {
      // Seamless fallback from existing snapshot + macro + live FX rate
      const bms = (STATE.snapshot && STATE.snapshot.benchmarks) || [];
      const findBm = (tk) => bms.find((x) => x.ticker === tk);
      const spy = findBm('SPY'), qqq = findBm('QQQ'), soxx = findBm('SOXX'), btc = findBm('BTC-USD');
      const m = STATE.macro || {};
      const prox = m.market_proxies || {};
      const ind = m.indicators || {};
      const vixNow = prox.vix && prox.vix.latest;
      const vixPrev = prox.vix && prox.vix.prev;
      const dxyNow = prox.dxy && prox.dxy.latest;
      const dxyPrev = prox.dxy && prox.dxy.prev;
      const us10y = m.us10y_yield ?? (ind.DGS10 && ind.DGS10.latest);

      items = [
        { group: '지수 ETF', symbol: 'SPY', name: 'S&P 500', price: spy ? fmtPx(spy.price) : '—', change_pct: spy ? spy.change_pct : 0, spark: spy ? getSparklineFor(spy) : [] },
        { group: '지수 ETF', symbol: 'QQQ', name: '나스닥 100', price: qqq ? fmtPx(qqq.price) : '—', change_pct: qqq ? qqq.change_pct : 0, spark: qqq ? getSparklineFor(qqq) : [] },
        { group: '반도체', symbol: 'SOXX', name: '필라델피아 반도체', price: soxx ? fmtPx(soxx.price) : '—', change_pct: soxx ? soxx.change_pct : 0, spark: soxx ? getSparklineFor(soxx) : [] },
        { group: '크립토', symbol: 'BTC', name: '비트코인 (USD)', price: btc ? fmtPx(btc.price) : '—', change_pct: btc ? btc.change_pct : 0, spark: btc ? getSparklineFor(btc) : [] },
        { group: '환율', symbol: 'USD/KRW', name: '원/달러 환율', price: `₩${Number(STATE.usdKrw || 1337.9).toLocaleString('ko-KR')}`, change_pct: 0, spark: [] },
        { group: '달러', symbol: 'DXY', name: '달러 인덱스', price: dxyNow != null ? String(dxyNow) : '—', change_pct: (dxyNow && dxyPrev) ? ((dxyNow / dxyPrev) - 1) * 100 : 0, spark: (prox.dxy && prox.dxy.sparkline) || [] },
        { group: '변동성', symbol: 'VIX', name: 'CBOE 공포지수', price: vixNow != null ? String(vixNow) : '—', change_pct: (vixNow && vixPrev) ? ((vixNow / vixPrev) - 1) * 100 : 0, spark: (prox.vix && prox.vix.sparkline) || [] },
        { group: '금리', symbol: 'US10Y', name: '미국채 10년물', price: us10y != null ? `${Number(us10y).toFixed(2)}%` : '—', change_pct: 0, spark: (ind.DGS10 && ind.DGS10.sparkline) || [] },
      ];
      if (badge) badge.textContent = 'SNAPSHOT SYNC (선물·원자재 스크립트 연동 지원)';
    }

    grid.innerHTML = items.map((it) => {
      const chg = Number(it.change_pct || 0);
      const isUp = chg >= 0;
      const col = getMarketColorHex(isUp);
      const priceStr = typeof it.price === 'number'
        ? (it.prefix ? it.prefix + Number(it.price).toLocaleString('en-US', { maximumFractionDigits: 2 }) : fmtPx(it.price))
        : String(it.price || '—');
      return `
        <div class="fv-fut-tile">
          <div class="fv-fut-top">
            <span class="mono muted" style="font-size:9.5px; letter-spacing:0.06em;">${esc(it.group || 'GLOBAL')}</span>
            <span class="mono ${isUp ? 'up-txt' : 'down-txt'}" style="font-size:11px; font-weight:700;">${fmtPct(chg)}</span>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:8px; margin-top:4px;">
            <div>
              <div class="mono" style="font-size:13px; font-weight:800;">${esc(it.symbol)}</div>
              <div class="muted" style="font-size:10.5px;">${esc(it.name)}</div>
              <div class="mono" style="font-size:14.5px; font-weight:800; margin-top:4px;">${esc(priceStr)}</div>
            </div>
            <div>${miniSparkSvg(it.spark, 72, 26, col)}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // v16 PHASE 3: NON-INTRUSIVE GLASS AD SLOTS & TRADINGVIEW AFFILIATE ENGINE
  // =========================================================================
  function getMonetizationCfg() {
    return STATE.monetization || null;
  }

  function toTradingViewSymbol(ticker) {
    const sym = String(ticker || 'NVDA').trim().toUpperCase();
    if (sym === 'BTC-USD') return 'COINBASE:BTCUSD';
    if (sym === 'ETH-USD') return 'COINBASE:ETHUSD';
    if (sym.endsWith('-USD')) return 'COINBASE:' + sym.replace('-USD', 'USD');
    // Share classes like BRK-B / BF-B use dot on TradingView
    if (/^[A-Z]+-[A-Z]$/.test(sym)) return sym.replace('-', '.');
    return sym;
  }

  function buildTradingViewUrl(baseUrl) {
    const fallback = baseUrl || 'https://www.tradingview.com/pricing/';
    const cfg = getMonetizationCfg();
    const affId = String((cfg && cfg.tradingview && cfg.tradingview.aff_id) || '').trim();
    if (!affId) return fallback;
    try {
      const u = new URL(fallback);
      u.searchParams.set('aff_id', affId);
      return u.toString();
    } catch (_) {
      return fallback + (fallback.includes('?') ? '&' : '?') + 'aff_id=' + encodeURIComponent(affId);
    }
  }

  function mountTradingViewChart(d) {
    const wrap = $('tvAdvancedChartContainer');
    if (!wrap || !d) return;
    const tvSym = toTradingViewSymbol(d.ticker);
    const theme = STATE.theme === 'light' ? 'light' : 'dark';

    wrap.innerHTML = '';
    const outer = document.createElement('div');
    outer.className = 'tradingview-widget-container';
    outer.style.height = '100%';
    outer.style.width = '100%';

    const widgetDiv = document.createElement('div');
    widgetDiv.className = 'tradingview-widget-container__widget';
    widgetDiv.style.height = '100%';
    widgetDiv.style.width = '100%';
    outer.appendChild(widgetDiv);

    const sc = document.createElement('script');
    sc.type = 'text/javascript';
    sc.async = true;
    sc.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    sc.textContent = JSON.stringify({
      autosize: true,
      symbol: tvSym,
      interval: 'D',
      timezone: 'Asia/Seoul',
      theme,
      style: '1',
      locale: 'kr',
      allow_symbol_change: true,
      calendar: false,
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: false,
      support_host: 'https://www.tradingview.com',
    });
    outer.appendChild(sc);
    wrap.appendChild(outer);
  }

  function buildTradingViewPartnerCtaHtml(d) {
    const cfg = getMonetizationCfg();
    const tv = (cfg && cfg.tradingview) || {};
    if (cfg && tv.partner_cta_enabled === false) return '';

    const sym = esc(d.ticker);
    const tvSym = toTradingViewSymbol(d.ticker);
    const discLabel = (cfg && cfg.disclosure_label) || 'AD · 제휴 링크';
    const discNote = (cfg && cfg.disclosure_note) || '제휴 링크를 통해 가입·이용 시 TRUTHLINE 무료 포털 운영에 소정의 제휴 수수료가 발생할 수 있으며, 이용자에게 추가 비용은 발생하지 않습니다.';
    const title = String(tv.cta_title || 'TradingView 무료 실시간 차트로 {TICKER} 분봉 · 보조지표 정밀 분석하기').replace(/\{TICKER\}/g, d.ticker);
    const desc = String(tv.cta_desc || 'TRUTHLINE에서 듀얼 앵커·다모다란 DCF·기각 조건을 확인한 뒤, TradingView에서 실시간 호가·거래량 프로파일·가격 알림을 무료 계정으로 연동해 보세요.');
    const benefits = Array.isArray(tv.cta_benefits) && tv.cta_benefits.length ? tv.cta_benefits : [
      '미국주식·ETF·선물·크립토 실시간 차트 무료 계정 즉시 이용',
      '커스텀 Pine 스크립트 · 다중 차트 · 가격 돌파 알림 지원',
      '파트너 링크 가입 시 유료 플랜 전환 혜택(공식 프로모션 기준) 적용',
    ];
    const signupUrl = buildTradingViewUrl(tv.signup_base_url || 'https://www.tradingview.com/pricing/');
    const fullUrl = buildTradingViewUrl(`https://www.tradingview.com/symbols/${encodeURIComponent(tvSym)}/`);
    const btnMain = tv.cta_button_label || 'TradingView 무료 가입 · 혜택 확인 ↗';
    const btnSub = String(tv.fullscreen_button_label || 'TradingView {TICKER} 풀스크린 차트 ↗').replace(/\{TICKER\}/g, d.ticker);

    return `
      <aside class="tl-tv-cta-card" id="tvPartnerCtaCard" aria-label="TradingView Partner CTA">
        <div>
          <div class="tl-tv-cta-head">
            <span class="badge cyan" style="font-size:10px;">${esc(tv.cta_badge || 'TRADINGVIEW PARTNER')}</span>
            <span class="tl-ad-badge">${esc(discLabel)}</span>
            ${STATE.quoteChartMode !== 'tradingview' ? `<button class="chip-btn" type="button" style="padding:2px 8px; font-size:10.5px;" onclick="window.TL.setQuoteChartMode('tradingview')">여기서 바로 실시간 차트 켜기</button>` : ''}
          </div>
          <h4 class="tl-tv-cta-title">${esc(title)}</h4>
          <p class="tl-tv-cta-desc">${esc(desc)}</p>
          <ul class="tl-tv-benefits">
            ${benefits.map((b) => `<li>${esc(b)}</li>`).join('')}
          </ul>
        </div>
        <div class="tl-tv-cta-actions">
          <a class="tl-tv-btn-primary" href="${esc(signupUrl)}" target="_blank" rel="noopener sponsored">${esc(btnMain)}</a>
          <a class="tl-tv-btn-secondary" href="${esc(fullUrl)}" target="_blank" rel="noopener sponsored">${esc(btnSub)}</a>
        </div>
        <div class="tl-tv-disclosure">${esc(discLabel)}: ${esc(discNote)}</div>
      </aside>
    `;
  }

  function ensureExternalAdScript(kind, clientId) {
    if (kind === 'adsense' && clientId) {
      if (document.getElementById('tl-adsense-sdk')) return;
      const s = document.createElement('script');
      s.id = 'tl-adsense-sdk';
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
      document.head.appendChild(s);
    } else if (kind === 'adfit') {
      if (document.getElementById('tl-adfit-sdk')) return;
      const s = document.createElement('script');
      s.id = 'tl-adfit-sdk';
      s.async = true;
      s.charset = 'utf-8';
      s.src = 'https://t1.daumcdn.net/kas/static/ba.min.js';
      document.head.appendChild(s);
    }
  }

  function renderAdSlot(slotKey, el) {
    if (!el) return;
    const cfg = getMonetizationCfg();
    const legacy = window.TL_MONETIZATION;

    // Respect per-session user dismiss for non-intrusive UX
    try {
      if (sessionStorage.getItem('tl_ad_dismiss_' + slotKey) === '1') {
        el.style.display = 'none';
        return;
      }
    } catch (_) {}

    // Legacy window.TL_MONETIZATION override support
    if (!cfg && legacy && legacy.enabled) {
      const htmlMap = { top_banner: legacy.topBannerHtml, quote_footer: legacy.quoteFooterHtml };
      if (htmlMap[slotKey]) {
        el.innerHTML = htmlMap[slotKey];
        el.style.display = 'flex';
        return;
      }
    }

    const ads = (cfg && cfg.ads) || null;
    if (!ads || !ads.enabled) {
      el.style.display = 'none';
      return;
    }
    const slot = (ads.slots && ads.slots[slotKey]) || null;
    if (!slot || !slot.enabled) {
      el.style.display = 'none';
      return;
    }

    const adsenseClient = String(ads.adsense_client || '').trim();
    const adsenseSlot = String(slot.adsense_slot_id || '').trim();
    const adfitUnit = String(slot.adfit_unit_id || '').trim();
    const prov = String(slot.provider || 'auto').toLowerCase();

    // 1) Google AdSense (only when both client & slot ID are configured)
    if ((prov === 'adsense' || prov === 'auto') && adsenseClient && adsenseSlot) {
      ensureExternalAdScript('adsense', adsenseClient);
      el.innerHTML = `
        <div style="width:100%; padding:8px 12px; text-align:center;">
          <div style="font-size:9.5px; color:var(--ink-3); text-align:right; margin-bottom:4px;">AD</div>
          <ins class="adsbygoogle" style="display:block" data-ad-client="${esc(adsenseClient)}" data-ad-slot="${esc(adsenseSlot)}" data-ad-format="auto" data-full-width-responsive="true"></ins>
        </div>
      `;
      el.style.display = 'flex';
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
      return;
    }

    // 2) Kakao AdFit (only when unit ID is configured)
    if ((prov === 'adfit' || prov === 'auto') && adfitUnit) {
      ensureExternalAdScript('adfit', '');
      const w = Number(slot.adfit_width || 728);
      const h = Number(slot.adfit_height || 90);
      el.innerHTML = `
        <div style="width:100%; padding:6px 10px; display:flex; justify-content:center;">
          <ins class="kakao_ad_area" style="display:none;" data-ad-unit="${esc(adfitUnit)}" data-ad-width="${w}" data-ad-height="${h}"></ins>
        </div>
      `;
      el.style.display = 'flex';
      return;
    }

    // 3) Unconfigured -> hide cleanly if requested, otherwise show sleek glass fallback promo
    if (ads.hide_when_unconfigured || !slot.fallback_promo) {
      el.style.display = 'none';
      return;
    }

    const fp = slot.fallback_promo;
    const isInternal = Boolean(fp.internal_tab);
    const href = fp.use_tv_affiliate ? buildTradingViewUrl(fp.cta_href) : (fp.cta_href || '#');
    const ctaHtml = isInternal
      ? `<button class="tl-ad-cta" type="button" onclick="window.TL.switchTab('${esc(fp.internal_tab)}')">${esc(fp.cta_label || '보기 →')}</button>`
      : `<a class="tl-ad-cta" href="${esc(href)}" target="_blank" rel="noopener sponsored">${esc(fp.cta_label || '자세히 보기 ↗')}</a>`;

    el.innerHTML = `
      <div class="tl-ad-glass-inner">
        <div class="tl-ad-glass-copy">
          <span class="tl-ad-badge">${esc(fp.badge || 'AD · PARTNER')}</span>
          <div style="min-width:0;">
            <div class="tl-ad-title">${esc(fp.title || '')}</div>
            ${fp.sub ? `<div class="tl-ad-sub">${esc(fp.sub)}</div>` : ''}
          </div>
        </div>
        <div class="tl-ad-actions">
          ${ctaHtml}
          <button class="tl-ad-dismiss" type="button" title="이번 세션에서 숨기기" aria-label="배너 숨기기" onclick="window.TL.dismissAdSlot('${esc(slotKey)}')">✕</button>
        </div>
      </div>
    `;
    el.style.display = 'flex';
  }

  function applyMonetizationSlots() {
    renderAdSlot('top_banner', $('tl-ad-top-banner'));
    renderAdSlot('quote_footer', $('tl-ad-quote-footer'));
    renderAdSlot('news_infeed', $('tl-ad-news-infeed'));
  }

  function renderMacroTab() {
    renderFuturesForexGrid();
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
        <span>10Y-2Y: <strong style="color:var(--tl-text);">${ind.T10Y2Y ? ind.T10Y2Y.latest + '%' : '—'}</strong></span>
        <span>HY OAS: <strong style="color:var(--tl-text);">${ind.BAMLH0A0HYM2 ? ind.BAMLH0A0HYM2.latest + '%' : '—'}</strong></span>
        <span>VIX: <strong style="color:var(--tl-text);">${prox.vix ? prox.vix.latest : '—'}</strong> · DXY: <strong style="color:var(--tl-text);">${prox.dxy ? prox.dxy.latest : '—'}</strong></span>
      </div>
    `;
    const cardList = [
      ...Object.entries(ind).slice(0, 6).map(([k, v]) => ({ title: v.name, main: v.yoy_pct != null ? `${v.yoy_pct > 0 ? '+' : ''}${v.yoy_pct}% YoY` : `${v.latest}${v.unit}`, sub: `기준일 ${v.as_of}`, spark: v.sparkline })),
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
  // 5. TAB 04: FAITHFUL SIMPLY WALL ST PORTFOLIO DASHBOARD (v7)
  // =========================================================================
  function computeWeeklyReturns(arr) {
    const out = [];
    for (let i = 1; i < arr.length; i++) out.push(arr[i - 1].c > 0 ? (arr[i].c - arr[i - 1].c) / arr[i - 1].c : 0);
    return out;
  }
  function pearsonCorr(a, b) {
    const n = Math.min(a.length, b.length);
    if (n < 4) return 0;
    let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < n; i++) { const xa = a[i] - ma, xb = b[i] - mb; num += xa * xb; da += xa * xa; db += xb * xb; }
    const den = Math.sqrt(da * db); return den > 1e-12 ? num / den : 0;
  }

  // Smooth Organic Curved Snowflake Blob SVG (Catmull-Rom -> Cubic Bezier, exact SWS visual)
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
    // Warm SWS palette: Chartreuse Green (>=22), Golden Olive (15..21), Amber (10..14), Crimson (<10)
    const fillCol = total >= 22 ? '#8CC63F' : (total >= 15 ? '#C9AD34' : (total >= 10 ? '#D98A32' : '#C74446'));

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
    const palette = ['#3B82F6', '#36C282', '#D9A043', '#A855F7', '#EC4899', '#14B8A6', '#F97316', '#64748B'];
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

    // Build 52-week stacked dollar value history per holding
    const spySeries = seriesMap['SPY'] || [], qqqSeries = seriesMap['QQQ'] || [];
    const nPts = Math.max(2, spySeries.length || 52);
    const dates = spySeries.length ? spySeries.map((x) => x.d) : Array.from({ length: nPts }, (_, i) => `W${i + 1}`);
    const holdingValueSeries = enriched.map((e) => {
      const sArr = seriesMap[e.ticker];
      if (sArr && sArr.length === nPts) return sArr.map((p) => p.c * e.qty);
      return Array.from({ length: nPts }, (_, i) => e.cost + (e.val - e.cost) * (i / Math.max(1, nPts - 1)));
    });
    const totalValSeries = Array.from({ length: nPts }, (_, i) => holdingValueSeries.reduce((acc, arr) => acc + arr[i], 0));

    // Weekly returns & Risk metrics
    const spyRets = computeWeeklyReturns(spySeries), nW = spyRets.length;
    const retLookup = {};
    enriched.forEach((e) => { if (seriesMap[e.ticker] && seriesMap[e.ticker].length >= 10) retLookup[e.ticker] = computeWeeklyReturns(seriesMap[e.ticker]); });
    const portRets = [];
    for (let i = 0; i < nW; i++) {
      let rSum = 0, wSum = 0;
      enriched.forEach((e) => { const arr = retLookup[e.ticker]; if (arr && i < arr.length) { rSum += e.weight * arr[i]; wSum += e.weight; } });
      portRets.push(wSum > 0 ? rSum / wSum : 0);
    }
    let eq = [100], peak = 100, mdd = 0;
    portRets.forEach((r) => { const nxt = eq[eq.length - 1] * (1 + r); eq.push(nxt); if (nxt > peak) peak = nxt; const dd = (nxt / peak - 1) * 100; if (dd < mdd) mdd = dd; });
    const meanW = portRets.reduce((a, b) => a + b, 0) / Math.max(1, portRets.length);
    const varW = portRets.reduce((a, b) => a + Math.pow(b - meanW, 2), 0) / Math.max(1, portRets.length - 1);
    const annVol = Math.sqrt(varW) * Math.sqrt(52) * 100, annRet = (eq[eq.length - 1] / 100 - 1) * 100;
    const sharpe = annVol > 0 ? (annRet / 100 - rfAnnual) / (annVol / 100) : 0;
    let cov = 0, varSpy = 0; const meanSpy = spyRets.reduce((a, b) => a + b, 0) / Math.max(1, spyRets.length);
    for (let i = 0; i < nW; i++) { cov += (portRets[i] - meanW) * (spyRets[i] - meanSpy); varSpy += Math.pow(spyRets[i] - meanSpy, 2); }
    const beta = varSpy > 1e-12 ? cov / varSpy : 1.0;

    const eqWithMos = enriched.filter((e) => e.mos != null);
    const wMos = eqWithMos.length ? eqWithMos.reduce((a, b) => a + b.mos * b.weight, 0) / eqWithMos.reduce((a, b) => a + b.weight, 0) : null;

    // One-line SWS Snowflake Summary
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
          ${[0, 0.5, 1].map((f) => { const v = maxV - (maxV - minV) * f, y = yOf(v); return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--tl-border)" stroke-width="0.7"/><text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${(v - 100 >= 0 ? '+' : '') + (v - 100).toFixed(0)}%</text>`; }).join('')}
          ${sEq.length ? `<polyline fill="none" stroke="var(--tl-muted)" stroke-width="1.3" stroke-dasharray="4,3" points="${mkL(sEq)}" />` : ''}
          ${qEq.length ? `<polyline fill="none" stroke="var(--tl-blue)" stroke-width="1.5" points="${mkL(qEq)}" />` : ''}
          <polyline fill="none" stroke="var(--tl-green)" stroke-width="2.2" points="${mkL(pEq)}" />
        </svg>
      `;
    }

    // Value Over Time: Stacked Area Chart (matching image_a7cebb) or Combined Area
    const stackColors = ['#5B4B9E', '#A8558A', '#D97B43', '#499874', '#3B82C4', '#64748B'];
    const sliceTot = pm.totalValSeries.slice(startIdx);
    const maxY = Math.max(...sliceTot, pm.totalCost) * 1.08 || 1;
    const xOf = (i) => padL + (i / Math.max(1, sliceTot.length - 1)) * cw;
    const yOf = (v) => padT + ch - (v / maxY) * ch;

    let areasSvg = '';
    if (STATE.portStackMode === 'stacked' && pm.holdingValueSeries.length) {
      const cum = new Array(sliceTot.length).fill(0);
      pm.holdingValueSeries.slice(0, 6).forEach((arr, sIdx) => {
        const sl = arr.slice(startIdx);
        const top = sl.map((v, i) => cum[i] + v);
        const topPts = top.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
        const botPts = cum.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).reverse().join(' ');
        areasSvg += `<polygon points="${topPts} ${botPts}" fill="${stackColors[sIdx % stackColors.length]}" fill-opacity="0.78" />`;
        for (let i = 0; i < cum.length; i++) cum[i] = top[i];
      });
    } else {
      const topPts = sliceTot.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
      const botPts = `${xOf(sliceTot.length - 1).toFixed(1)},${(padT + ch).toFixed(1)} ${xOf(0).toFixed(1)},${(padT + ch).toFixed(1)}`;
      areasSvg = `<polygon points="${topPts} ${botPts}" fill="#36C282" fill-opacity="0.22" /><polyline fill="none" stroke="var(--tl-green)" stroke-width="2" points="${topPts}" />`;
    }
    const costY = yOf(pm.totalCost);
    const dSlice = pm.dates.slice(startIdx);
    const tickIdxs = [0, Math.floor(dSlice.length / 2), dSlice.length - 1];

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
        ${[0, 0.33, 0.66, 1].map((f) => { const v = maxY * (1 - f), y = yOf(v); return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--tl-border)" stroke-width="0.7"/><text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${fmtMoneyCompact(v)}</text>`; }).join('')}
        ${areasSvg}
        <line x1="${padL}" y1="${costY.toFixed(1)}" x2="${W - padR}" y2="${costY.toFixed(1)}" stroke="#E6EAF0" stroke-width="1.3" opacity="0.85" />
        ${tickIdxs.map((idx) => `<text x="${xOf(idx).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="var(--tl-muted)" font-size="9.5" font-family="JetBrains Mono">${esc((dSlice[idx] || '').slice(0, 7))}</text>`).join('')}
      </svg>
    `;
  }

  function renderPortfolioTab() {
    const pm = computePortfolioModel();
    if (!STATE.selectedHoldingTicker && pm.enriched.length) {
      STATE.selectedHoldingTicker = pm.enriched[0].ticker;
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

    // 1. Compact Sticky Left Sidebar (Total Value + USD/KRW Switcher + Curved Snowflake + Risk/Reward)
    const sbEl = $('portSidebarSummary');
    if (sbEl) {
      sbEl.innerHTML = `
        <div>
          <div class="section-kicker" style="display:flex; justify-content:space-between; align-items:center;">
            <span>MY TRUTHLINE</span>
            <span class="badge pos">${pm.enriched.length}종목</span>
          </div>
          <div class="mono" style="font-size:22px; font-weight:800; margin-top:6px; line-height:1.15;">${fmtPortMoney(pm.totalVal)}</div>
          <div class="mono" style="display:flex; justify-content:space-between; font-size:11.5px; margin-top:6px;">
            <span class="${pm.dayPnlUsd >= 0 ? 'pos' : 'neg'}">1D ${fmtPct(pm.dayPnlPct)}</span>
            <span class="${pm.totalPnlUsd >= 0 ? 'pos' : 'neg'}">총 ${fmtPct(pm.totalPnlPct)}</span>
          </div>

          <div class="fx-control-box">
            <div class="seg-group" style="width:100%; justify-content:space-between;" title="메리츠·국내증권 기준 원화/달러 환산 표시">
              <button class="seg-btn ${STATE.portCurrency === 'USD' ? 'active' : ''}" type="button" style="flex:1;" onclick="window.TL.setPortCurrency('USD')">$ USD</button>
              <button class="seg-btn ${STATE.portCurrency === 'KRW' ? 'active' : ''}" type="button" style="flex:1;" onclick="window.TL.setPortCurrency('KRW')">₩ KRW</button>
              <button class="seg-btn ${STATE.portCurrency === 'BOTH' ? 'active' : ''}" type="button" style="flex:1;" onclick="window.TL.setPortCurrency('BOTH')">병기</button>
            </div>
            <div class="fx-rate-row">
              <span class="mono muted" style="font-size:10.5px;">$1 = ₩</span>
              <input id="fxRateInput" class="fx-rate-input" type="number" step="0.1" value="${STATE.usdKrw}" onchange="window.TL.setManualFx(this.value)" title="환율 직접 수정 가능" />
              <button class="fx-refresh-btn" type="button" onclick="window.TL.refreshLiveFx()" title="실시간 환율 조회 (${esc(STATE.fxSource)} · ${esc(STATE.fxUpdatedAt)})">↻</button>
            </div>
            <div class="mono muted" style="font-size:9.5px; margin-top:3px; text-align:right;">${esc(STATE.fxSource)} (${esc(STATE.fxUpdatedAt)})</div>
          </div>

          <div style="margin:8px 0 6px;">${buildSnowflakeSvg(pm.portSf, 162, true)}</div>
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

    // --- Subtab 1: HOLDINGS (Signal Alert Strip + Inline Search Add + 5 Return Cards + Editable/Deletable Rows + Drawer) ---
    if (sub === 'holdings') {
      const selItem = pm.enriched.find((e) => e.ticker === STATE.selectedHoldingTicker) || null;
      const heldAlerts = pm.enriched.map((e) => ({ item: e, sig: v15SignalOf(e.snap || { ticker: e.ticker }) }))
        .filter((x) => x.sig === 'falsified' || x.sig === 'watch' || x.sig === 'lock');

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
              <div style="display:flex; justify-content:space-between;"><span class="muted">보유 수량</span><strong>${selItem.qty}주</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">평균 매입가</span><strong>${fmtPortPx(selItem.avg)}</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">현재 주가</span><strong>${fmtPortPx(selItem.px)}</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">평가 금액</span><strong>${fmtPortMoney(selItem.val)} (${(selItem.weight * 100).toFixed(1)}%)</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">평가 손익</span><strong class="${selItem.pnlUsd >= 0 ? 'pos' : 'neg'}">${fmtPortMoney(selItem.pnlUsd, true)} (${fmtPct(selItem.pnlPct)})</strong></div>
              <div style="display:flex; justify-content:space-between;"><span class="muted">예상 연 배당금</span><strong class="pos">${fmtPortMoney(selItem.divUsd)}</strong></div>
            </div>
            <div style="margin-top:14px; display:flex; gap:8px;">
              <button class="tl-btn" type="button" style="flex:1;" onclick="window.TL.startEditHolding('${esc(selItem.ticker)}')">✎ 수량·평단 수정</button>
              <button class="tl-btn" type="button" style="color:var(--down); border-color:var(--sig-falsified-border);" onclick="window.TL.removeHolding('${esc(selItem.ticker)}')">✕ 종목 삭제</button>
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
        <!-- Held Portfolio Signal Alert Strip -->
        ${heldAlerts.length ? `
          <div class="port-alert-strip">
            <span class="mono" style="font-size:11px; font-weight:800; color:var(--ink-2); flex-shrink:0;">보유종목 시그널</span>
            <div class="chip-row" style="flex:1;">
              ${heldAlerts.map(({ item, sig }) => {
                const sm = v15SigMeta(sig);
                return `<button class="sig-badge ${sig}" type="button" style="cursor:pointer;" onclick="window.TL.openQuickDrawer('${esc(item.ticker)}')">${sm.icon} ${esc(item.ticker)} · ${sm.label}</button>`;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Direct Inline Search & Immediate Add Bar (Auto-syncs Watchlist) -->
        <div class="port-add-bar">
          <div class="port-search-wrap">
            <input id="portSearchAddInput" class="tl-input" type="text" placeholder="티커·한글 기업명 검색 (예: 브로드컴, 엔비디아, 애플, AVGO)..." autocomplete="off"
              oninput="window.TL.filterPortSearch(this.value)"
              onfocus="window.TL.filterPortSearch(this.value)"
              onkeydown="window.TL.onPortSearchKey(event)" />
            <div id="portSearchDropdown" class="port-search-dropdown"></div>
          </div>
          <input id="portInlineQty" class="tl-input mono" type="number" step="any" min="0.0001" placeholder="수량 (기본 1)" style="width:110px;" />
          <input id="portInlineAvg" class="tl-input mono" type="number" step="any" min="0.0001" placeholder="평단$ (미입력=현재가)" style="width:155px;" />
          <button class="btn-primary" type="button" style="padding:8px 16px; font-size:12.5px; white-space:nowrap;" onclick="window.TL.submitInlinePortAdd()">+ 바로 추가</button>
        </div>

        <!-- 5 Return Breakdown Cards -->
        <div class="sws-return-strip">
          <div class="sws-ret-card ${pm.totalPnlUsd >= 0 ? 'tint-pos' : 'tint-neg'}">
            <div class="sws-ret-title"><span>평가 손익 (Unrealized)</span><span>ⓘ</span></div>
            <div class="sws-ret-val">${fmtPortMoney(pm.totalPnlUsd, true)}</div>
            <div class="sws-ret-sub ${pm.totalPnlPct >= 0 ? 'pos' : 'neg'}">${fmtPct(pm.totalPnlPct)}</div>
          </div>
          <div class="sws-ret-card">
            <div class="sws-ret-title"><span>총 매입원가 (Cost Basis)</span><span>ⓘ</span></div>
            <div class="sws-ret-val">${fmtPortMoney(pm.totalCost)}</div>
            <div class="sws-ret-sub muted">${pm.enriched.length}개 보유 · 관심 자동연동</div>
          </div>
          <div class="sws-ret-card tint-pos">
            <div class="sws-ret-title"><span>예상 연 배당금</span><span>ⓘ</span></div>
            <div class="sws-ret-val">${fmtPortMoney(pm.totalDivUsd)} <span class="muted" style="font-size:12px;">/yr</span></div>
            <div class="sws-ret-sub pos">${pm.portDivYield.toFixed(2)}% Yield</div>
          </div>
          <div class="sws-ret-card ${pm.mdd <= -15 ? 'tint-neg' : ''}">
            <div class="sws-ret-title"><span>리스크 (MDD / Beta)</span><span>ⓘ</span></div>
            <div class="sws-ret-val neg">${pm.mdd.toFixed(1)}%</div>
            <div class="sws-ret-sub muted">β ${pm.beta.toFixed(2)} · Vol ${pm.annVol.toFixed(1)}%</div>
          </div>
          <div class="sws-ret-card ${pm.wMos >= 10 ? 'tint-pos' : (pm.wMos <= -10 ? 'tint-neg' : '')}">
            <div class="sws-ret-title"><span>가중 DCF 안전마진</span><span>ⓘ</span></div>
            <div class="sws-ret-val">${pm.wMos != null ? fmtPct(pm.wMos) : '—'}</div>
            <div class="sws-ret-sub muted">Damodaran Fair Value</div>
          </div>
        </div>

        <!-- Value Over Time / Performance vs Market Chart -->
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
              <span><strong style="color:var(--tl-green);">━ 평가액 ${fmtPortMoney(pm.totalVal)}</strong> · <strong style="color:var(--tl-text);">━ 원금 ${fmtPortMoney(pm.totalCost)}</strong></span>
              <span>1Y ${fmtPct(pm.annRet)} · Sharpe ${pm.sharpe.toFixed(2)} · β ${pm.beta.toFixed(2)}</span>
            </div>
            ${buildStackedValueSvg(pm)}
          ` : ''}
        </div>

        <!-- Holdings Card-Row Table + Sticky Right Inspector Drawer -->
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <strong style="font-size:16px;">보유 종목 (Holdings)</strong>
            <span class="badge">${pm.enriched.length}</span>
          </div>
          <span class="mono muted" style="font-size:11px;">수량·평단 클릭=인라인 수정 · ✕=삭제(실행취소 지원) · 더블클릭=풀 리서치</span>
        </div>

        <div class="sws-holdings-split ${selItem ? '' : 'no-drawer'}">
          <div>
            <div class="sws-h-head sws-h-head-v14">
              <span>종목 / 보유수량</span><span>현재가 / 평단</span><span>적정가</span><span>일간 등락</span><span>총 평가손익</span><span style="text-align:right;">평가액 / 원금</span><span></span>
            </div>
            ${pm.enriched.length ? pm.enriched.map((e) => {
              const isEditing = STATE.editingHoldingTicker === e.ticker;
              const valLabel = e.mos != null
                ? `<div class="mono ${e.mos >= 0 ? 'pos' : 'neg'}" style="font-size:10.5px;">${Math.abs(e.mos).toFixed(0)}% ${e.mos >= 0 ? '저평가' : '고평가'}</div>`
                : `<div class="mono muted" style="font-size:10.5px;">평단 ${fmtPx(e.avg)}</div>`;
              return `
                <div class="sws-h-row sws-h-row-v14 ${STATE.selectedHoldingTicker === e.ticker ? 'selected' : ''}"
                     onclick="window.TL.selectHolding('${esc(e.ticker)}')"
                     ondblclick="window.TL.openQuote('${esc(e.ticker)}','summary')">
                  <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                    <div style="flex-shrink:0;">${buildSnowflakeSvg(e.sf, 38, false)}</div>
                    <div style="min-width:0;">
                      <div style="display:flex; align-items:center; gap:5px;">
                        <strong class="mono" style="color:var(--tl-text); font-size:13.5px;">${esc(e.ticker)}</strong>
                        <span class="held-mini-tag">관심연동</span>
                      </div>
                      ${isEditing ? `
                        <div class="port-inline-edit" onclick="event.stopPropagation()">
                          <input id="editQty_${esc(e.ticker)}" class="tl-input mono" type="number" step="any" value="${e.qty}" style="width:62px; padding:2px 5px; font-size:11px;" title="수량" />
                          <input id="editAvg_${esc(e.ticker)}" class="tl-input mono" type="number" step="any" value="${e.avg}" style="width:74px; padding:2px 5px; font-size:11px;" title="평단가($)" />
                          <button class="tl-btn primary" type="button" style="padding:2px 7px; font-size:10.5px;" onclick="window.TL.saveInlineEdit('${esc(e.ticker)}')">저장</button>
                        </div>
                      ` : `
                        <div class="muted port-qty-trigger" style="font-size:11px;" onclick="event.stopPropagation(); window.TL.startEditHolding('${esc(e.ticker)}')" title="클릭하여 수량·평단 수정">
                          ${e.qty}주 · 평단 ${fmtPx(e.avg)} ✎
                        </div>
                      `}
                    </div>
                  </div>
                  <div>
                    <div class="mono" style="font-weight:700;">${fmtPortPx(e.px)}</div>
                    ${valLabel}
                  </div>
                  <div class="mono" style="font-weight:500;">${e.iv ? fmtPx(e.iv) : '—'}</div>
                  <div>
                    <div class="mono ${e.chg1dPct >= 0 ? 'pos' : 'neg'}">${fmtPct(e.chg1dPct)}</div>
                    <div class="mono muted" style="font-size:10.5px;">${fmtPortMoney(e.chg1dUsd, true)}</div>
                  </div>
                  <div>
                    <div class="mono ${e.pnlPct >= 0 ? 'pos' : 'neg'}" style="font-weight:700;">${fmtPct(e.pnlPct)}</div>
                    <div class="mono muted" style="font-size:10.5px;">${fmtPortMoney(e.pnlUsd, true)}</div>
                  </div>
                  <div style="text-align:right;">
                    <div class="mono" style="font-weight:700;">${fmtPortMoney(e.val)}</div>
                    <div class="mono muted" style="font-size:10.5px;">${fmtPortMoney(e.cost)}</div>
                  </div>
                  <div style="text-align:right;" onclick="event.stopPropagation()">
                    <button class="port-del-btn" type="button" onclick="window.TL.removeHolding('${esc(e.ticker)}')" title="${esc(e.ticker)} 포트폴리오에서 삭제">✕</button>
                  </div>
                </div>
              `;
            }).join('') : '<div class="card muted" style="text-align:center; padding:28px;">보유 종목이 없습니다. 위 검색창에서 티커를 검색해 바로 추가해 보세요!</div>'}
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
        { k: 'value', label: 'VALUE (가치)', col: '#8CC63F' },
        { k: 'future', label: 'FUTURE (성장)', col: '#5CA9CE' },
        { k: 'past', label: 'PAST (실적)', col: '#9B8CF2' },
        { k: 'health', label: 'HEALTH (건전)', col: '#D9A043' },
        { k: 'dividend', label: 'DIVIDEND (배당)', col: '#E6EAF0' },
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
              ${validHoldings.length >= 2 ? `<table class="tl-table"><thead><tr><th></th>${validHoldings.map((h) => `<th class="num" style="text-align:center;">${esc(h.ticker)}</th>`).join('')}</tr></thead><tbody>${validHoldings.map((rH) => `<tr><td class="mono"><strong>${esc(rH.ticker)}</strong></td>${validHoldings.map((cH) => { const c = rH.ticker === cH.ticker ? 1.0 : pearsonCorr(pm.retLookup[rH.ticker], pm.retLookup[cH.ticker]); const bg = c >= 0.75 ? 'rgba(158,42,43,0.28)' : (c >= 0.45 ? 'rgba(217,160,67,0.18)' : (c <= 0.15 ? 'rgba(52,168,127,0.18)' : 'transparent')); return `<td class="corr-cell" style="background:${bg};">${c.toFixed(2)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>` : '<div class="muted">2종목 이상 필요</div>'}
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
            return `<div style="padding:10px 0; border-bottom:1px solid var(--tl-border); cursor:pointer;" onclick="window.TL.openQuote('${esc(e.ticker)}','valuation')"><div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:6px;"><span><strong class="mono">${esc(e.ticker)}</strong> <span class="muted">현재 ${fmtPx(e.px)} vs 적정가 ${fmtPx(iv)}</span></span><strong class="mono ${(e.mos || 0) >= 0 ? 'pos' : 'neg'}">${e.mos != null ? fmtPct(e.mos) : '—'}</strong></div><div style="display:flex; flex-direction:column; gap:4px;"><div style="height:7px; background:var(--tl-bg); border-radius:3px;"><div style="width:${((e.px / maxV) * 100).toFixed(1)}%; height:100%; background:var(--tl-muted); border-radius:3px;"></div></div><div style="height:7px; background:var(--tl-bg); border-radius:3px;"><div style="width:${((iv / maxV) * 100).toFixed(1)}%; height:100%; background:${(e.mos || 0) >= 0 ? '#36C282' : '#D85758'}; border-radius:3px;"></div></div></div></div>`;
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
            ${monthly.map((v, i) => `<div style="flex:1; text-align:center;"><div class="mono muted" style="font-size:9.5px; margin-bottom:4px;">${v > 0 ? '$' + Math.round(v) : ''}</div><div style="height:${Math.max(4, (v / maxM) * 100)}px; background:#36C282; opacity:0.8; border-radius:3px 3px 0 0; margin:0 auto; max-width:26px;"></div><div class="mono muted" style="font-size:10px; margin-top:5px;">${months[i]}</div></div>`).join('')}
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
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr auto; gap:6px; margin-bottom:12px;">
            <input id="portAddTicker" class="tl-input mono" placeholder="예: AAPL" />
            <input id="portAddQty" class="tl-input mono" type="number" step="any" placeholder="수량" />
            <input id="portAddAvg" class="tl-input mono" type="number" step="any" placeholder="평단가" />
            <button id="portAddBtn" class="tl-btn primary" type="button">+ 추가</button>
          </div>
          <div class="muted" style="font-size:11.5px; margin-bottom:6px;">일괄 입력 (한 줄당: <code>티커 수량 평단가</code>)</div>
          <textarea id="portBulkInput" class="tl-input mono" rows="6" style="width:100%; resize:vertical;">${esc(STATE.portfolio.map((h) => `${h.ticker} ${h.qty} ${h.avg}`).join('\n'))}</textarea>
          <div style="margin-top:8px;"><button id="portBulkApplyBtn" class="tl-btn primary" type="button">목록 반영</button></div>
        </div>
        <div style="display:flex; flex-direction:column; gap:16px;">
          <div class="card">
            <div class="section-kicker" style="margin-bottom:10px;">LEVERAGE &amp; INVERSE HEDGE CALCULATOR</div>
            <div class="grid-2" style="gap:10px; margin-bottom:10px;">
              <div><div class="muted" style="font-size:11px; margin-bottom:4px;">기초자산 페어</div><select id="levPairSelect" class="tl-select" style="width:100%;">${pairs.map((p, idx) => `<option value="${idx}">${esc(p.base)} → ${esc(p.bull)} (${p.factor}x) / ${esc(p.bear)} (-${p.factor}x)</option>`).join('')}</select></div>
              <div><div class="muted" style="font-size:11px; margin-bottom:4px;">목표 기초자산 가격 ($)</div><input id="levTargetPrice" class="tl-input mono" type="number" step="0.5" style="width:100%;" value="${pairs.length && pairs[0].base_price ? (pairs[0].base_price * 0.95).toFixed(2) : ''}" /></div>
            </div>
            <div id="levCalcResult"></div>
          </div>
          <div class="card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <div class="section-kicker">SIGMA OS // OBSIDIAN VAULT BRIDGE</div>
              <div class="chip-row">
                <select id="obsTickerSelect" class="tl-select">${sortedAll.map((t) => `<option value="${esc(t.ticker)}">${esc(t.ticker)}</option>`).join('')}</select>
                <button id="obsCopyBtn" class="tl-btn crimson-btn" type="button">마크다운 복사</button>
              </div>
            </div>
            <pre id="obsPreview" class="mono" style="margin:0; padding:12px; background:var(--tl-bg); border:1px solid var(--tl-border); border-radius:8px; font-size:11px; overflow-x:auto; max-height:200px; color:var(--tl-muted);"></pre>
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
        syncPortfolioToWatchlist(true);
        STATE.activePortSubtab = 'holdings'; STATE.selectedHoldingTicker = tk; renderPortfolioTab(); showToast(`<strong>${esc(tk)}</strong> 추가됨 (관심종목 자동 연동)`);
      }
    });
    $('portBulkApplyBtn').addEventListener('click', () => {
      const parsed = [];
      $('portBulkInput').value.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => {
        const parts = l.split(/[\s,]+/);
        if (parts.length >= 3) { const tk = parts[0].toUpperCase(), qty = Number(parts[1]), avg = Number(parts[2]); if (tk && qty > 0 && avg > 0) parsed.push({ ticker: tk, qty, avg }); }
      });
      if (parsed.length) { STATE.portfolio = parsed; localStorage.setItem('tl_portfolio_v5', JSON.stringify(parsed)); syncPortfolioToWatchlist(true); STATE.activePortSubtab = 'holdings'; renderPortfolioTab(); showToast(`${parsed.length}개 종목 반영 완료`); }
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
    return ['---', `ticker: ${d.ticker}`, `name: "${d.name}"`, `date: ${dt}`, `price: ${d.price}`, `tl_symbol: "${(d.tl_state_info && d.tl_state_info.symbol) || '◎'}"`, `tl_range: ${tlRangeOf(sg)}`, `opex_anchor: ${sg.opex_anchor_price ?? sg.anchor_price ?? 'null'}`, `earnings_drift_pct: ${sg.earnings_drift_pct ?? 'null'}`, `gamma_regime: ${sg.gamma_regime || 'N/A'}`, `snowflake_total: ${sf.total ?? 'null'}`, `truthline_target: ${(d.truthline_target && d.truthline_target.target_price) ?? 'null'}`, `truthline_confidence: ${(d.truthline_target && d.truthline_target.confidence_grade) || 'N/A'}`, `intrinsic_value: ${val.intrinsic_value ?? 'null'}`, `margin_of_safety_pct: ${val.margin_of_safety_pct ?? 'null'}`, `falsification_status: ${f.status || 'INTACT'}`, 'tags: [truthline, equity-research, sigma-os]', '---', '', `# ${d.ticker} — TRUTHLINE Snapshot (${dt})`, '> Set the Line. — by JM', '', '## 1. 옵션 · 수급 기준선', `- 현재가: ${fmtPx(d.price)} (${fmtPct(d.change_pct)}) | Z-Score: ${fmtZ(sg.z_score)}`, `- 주간 ±1σ: ${fmtPx(sg.lower_1s)} ~ ${fmtPx(sg.upper_1s)} | GEX S1: ${fmtPx(sg.gex_s1)} / R1: ${fmtPx(sg.gex_r1)} (${sg.gamma_regime})`, '', '## 2. 가치평가 & 스노우플레이크', `- 다모다란 내재가치: ${fmtPx(val.intrinsic_value)} (안전마진 ${val.margin_of_safety_pct != null ? fmtPct(val.margin_of_safety_pct) : 'N/A'})`, `- 월가 평균 목표가: ${fmtPx(an.target_mean)} (${an.consensus_rating || 'N/A'}) | Snowflake: ${sf.total ?? '—'}/30`, '', '## 3. FALSIFICATION · 가설 기각 조건', customTh ? `- 투자 가설: ${customTh}` : '', `- 현재 판정: **${f.status || 'INTACT'}** — ${f.line_summary || ''}`, ...(f.conditions || []).map((c) => `- [${c.state}] ${c.label}: ${c.current} (기준: ${c.threshold})`)].filter(Boolean).join('\n');
  }

  async function updateObsidianPreview() {
    const sel = $('obsTickerSelect'), pre = $('obsPreview');
    if (sel && pre) pre.textContent = await buildObsidianYaml(sel.value);
  }

  // =========================================================================
  // 6. TAB 05: TRUTHLINE GUIDE — "초보자도 5분 만에 읽는 TRUTHLINE 해설서" + Pro Reference
  // =========================================================================
  function renderGuideTab() {
    const el = $('guideContainer');
    if (!el) return;
    const isBeg = STATE.guideMode !== 'pro';

    const beginnerHtml = `
      <!-- 1장: TRUTHLINE 듀얼 앵커 + TL-Range (0~100) + ◉◎○✕ 고유 기호 -->
      <article id="g-ch1" class="guide-chapter">
        <div class="guide-ch-head">
          <div>
            <span class="mono cyan" style="font-size:11px; font-weight:600;">CHAPTER 01 · TRUTHLINE 고유 듀얼 앵커 &amp; 고도계</span>
            <h2 style="margin:3px 0 0; font-size:18px; font-weight:600;">월간 OpEx · 실적 듀얼 앵커, TL-Range(0~100), 그리고 ${renderSigIcon('lock', 15)} ◎ △ ✕</h2>
          </div>
          <span class="badge">TRUTHLINE v15.18 Finviz 올인원 체계</span>
        </div>
        <div class="guide-ch-body">
          <div class="guide-term-grid">
            <div class="guide-term-box">
              <h4><span class="badge cyan">①</span> 듀얼 앵커 (Anchor 1: 월간 OpEx + Anchor 2: 실적 기준선)</h4>
              <p>매주 바뀌는 주간 노이즈 대신, TRUTHLINE은 기관 자금이 진짜로 움직이는 <strong>두 개의 닻(Dual Anchor)</strong>을 바닥에 박습니다.</p>
              <ul>
                <li><strong>앵커 1 · 월간 OpEx (매월 셋째 주 금요일 종가):</strong> 미국 기관 딜러들의 거대한 옵션 만기가 리셋되는 날입니다. 한 달 동안의 수급 기준선(<code>TL 50</code>)이 됩니다.</li>
                <li><strong>앵커 2 · 직전 실적 기준선:</strong> 회사가 직전 분기 성적표를 발표한 직후 종가를 기준선으로 잡아, 실적 발표 이후 시장이 이 회사를 좋게 보고 사 모으는지(<code>+</code>) 팔아치우는지(<code>-</code>) 한눈에 보여줍니다.</li>
              </ul>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge pos">②</span> TL-Range (0 ~ 100 직관적 온도계·고도계)</h4>
              <p>메인 보드 카드에서는 <strong>0 중심 단기 위치(<code>눌림 -68</code> · <code>중립 0</code> · <code>과열 +76</code>)</strong>로 직관화하고, 상세 리서치에서는 <strong>0~100 고도계(<code>TL 50</code> = OpEx 기준선)</strong>로 정밀 표시합니다.</p>
              <ul>
                <li><strong>TL 50:</strong> 월간 OpEx 기준선 딱 한가운데</li>
                <li><strong>TL 0 이하 (예: -12):</strong> 이번 달 예상 하단 울타리를 뚫고 내려온 강한 눌림/과매도!</li>
                <li><strong>TL 20 ~ 80:</strong> 정상 범위 안에서 편안하게 순항 중</li>
                <li><strong>TL 100 초과 (예: 118):</strong> 이번 달 예상 상단 울타리를 뚫고 올라간 단기 과열!</li>
              </ul>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge lock">③</span> 4대 고유 상태 기호 (${renderSigIcon('lock', 12)} · ◎ · △ · ✕)</h4>
              <p>TRUTHLINE의 4대 시그널 체계를 직관적 도형과 색상으로 분리했습니다. 글자를 다 읽지 않아도 기호 하나로 상태를 판별합니다.</p>
              <ul>
                <li><strong style="color:#A855F7;">${renderSigIcon('lock', 12)} LINE LOCK (기준선 락온):</strong> 수렴주가 저평가(+15%↑) + 하단 눌림(TL ≤20 또는 GEX 지지) + 기각 없음! 3중 공명 최상위 보라빛 프리즘 시그널.</li>
                <li><strong class="cyan">◎ ON LINE (기준선 순항):</strong> TL 0~100 정상 범위 안에서 탈 없이 순항 중.</li>
                <li><strong class="amber">△ WATCH (주의 관찰):</strong> 5대 조건 중 1개 이탈, 또는 상단 과열·고평가 구간.</li>
                <li><strong class="crimson">✕ FALSIFIED (기각 발동):</strong> 5대 조건 중 2개 이상 동시 이탈 시 가설 기각 경보 발동!</li>
              </ul>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge violet">④</span> GEX · 롱감마 · 숏감마 — 보이지 않는 시소 균형</h4>
              <p>옵션(보험표)을 팔아주는 거대 증권사·은행(딜러)은 도박을 하지 않고 시소 균형을 0으로 맞추려고 주가가 움직일 때마다 기계적으로 주식을 사고팝니다.</p>
              <ul>
                <li><strong class="pos">LONG GAMMA (자동 브레이크):</strong> 주가가 떨어지면 딜러가 사서 받쳐주고, 오르면 팔아서 눌러줍니다.</li>
                <li><strong class="neg">SHORT GAMMA (가속 페달):</strong> 주가가 떨어지면 딜러도 같이 팔아 하락폭이 커지는 미끄럼틀 장세입니다.</li>
                <li><strong>GEX S1 / R1:</strong> 딜러 자금이 가장 두껍게 쌓인 1차 지지선(S1)과 저항선(R1)입니다.</li>
              </ul>
            </div>
          </div>

          <div class="guide-callout">
            <strong class="pos">★ 왜 시그마레인지와 다른가요?</strong><br/>
            단기 옵션만 보는 주간 1σ 대신, TRUTHLINE은 <strong>월간 OpEx 수급 + 직전 실적 드리프트 + 4대 모델 수렴주가 + FALSIFICATION 기각선</strong>을 모두 통과한 종목에만 <strong>${renderSigIcon('lock', 12)} LINE LOCK</strong>을 점등합니다. 싸지도 않은 잡주가 단기 과매도라고 떴다가 지하실로 떨어지는 함정을 구조적으로 걸러냅니다.
          </div>
        </div>
      </article>

      <!-- 2장: 비상벨 FALSIFICATION -->
      <article id="g-ch2" class="guide-chapter">
        <div class="guide-ch-head">
          <div>
            <span class="mono crimson" style="font-size:11px; font-weight:600;">CHAPTER 02 · TRUTHLINE 고유 비상벨</span>
            <h2 style="margin:3px 0 0; font-size:18px; font-weight:600;">FALSIFICATION · 가설 기각 조건 ("Set the Line.")</h2>
          </div>
          <span class="badge crimson">TRUTHLINE 독자 설계</span>
        </div>
        <div class="guide-ch-body">
          <p style="margin:0;">
            놀이공원에 가기 전에 프로 탐험가는 미리 종이에 적어둡니다. <strong>"① 비가 5분 넘게 오거나 ② 줄이 2시간을 넘으면 미련 없이 집에 간다!"</strong>
            주식에 내 돈을 넣고 나면 주가가 반토막 나도 스스로를 속이며 버티기 쉽습니다. 그래서 TRUTHLINE은 <strong>"매수할 이유"보다 "이 선이 깨지면 내 생각이 틀린 거다!"라는 포기 규칙(FALSIFICATION)</strong>을 먼저 세우고 매일 자동 감시합니다.
          </p>
          <div class="grid-3">
            <div class="card-sm"><span class="badge pos">유효 (INTACT)</span><p class="muted" style="font-size:12.5px; margin:8px 0 0;">미리 정해둔 5대 기각 기준선이 모두 멀쩡하게 지켜지고 있는 상태입니다.</p></div>
            <div class="card-sm"><span class="badge amber">주의 (WARNING)</span><p class="muted" style="font-size:12.5px; margin:8px 0 0;">1~2개 조건에 금이 가고 있습니다. 핵심 지지선 방어 여부를 집중 추적할 때입니다.</p></div>
            <div class="card-sm"><span class="badge crimson">기각 발동 (TRIGGERED)</span><p class="muted" style="font-size:12.5px; margin:8px 0 0;">위험선을 넘었습니다! 관성적 보유를 멈추고 투자 가설을 원점에서 재검토하라는 비상벨입니다.</p></div>
          </div>
          <div class="guide-callout crimson">
            <strong>매일 자동으로 검사하는 5대 기각 트리거:</strong>
            (1) 딜러가 <strong>숏감마(미끄럼틀)</strong> 상태인데 <strong>GEX S1</strong> 지지선까지 붕괴 ·
            (2) <strong>20일 이동평균선 2거래일 연속 이탈</strong> &amp; 차트 점수 40점 이하 ·
            (3) 다모다란 <strong>안전마진 -25% 이하 고평가</strong> + 단기 +1σ 이상 과열 ·
            (4) 연간 <strong>매출 역성장</strong> &amp; 수익성 훼손 ·
            (5) 90일 내부자 <strong>매수 0건 + 대규모 순매도</strong> ($50M 초과)
          </div>
        </div>
      </article>

      <!-- 3장: 보물섬의 진짜 몸값 재기 -->
      <article id="g-ch3" class="guide-chapter">
        <div class="guide-ch-head">
          <div>
            <span class="mono pos" style="font-size:11px; font-weight:600;">CHAPTER 03 · 본질가치 저울</span>
            <h2 style="margin:3px 0 0; font-size:18px; font-weight:600;">다모다란 2단계 DCF, WACC, 안전마진, 그리고 스노우플레이크</h2>
          </div>
          <span class="badge pos">떡볶이 가게 인수로 이해하기</span>
        </div>
        <div class="guide-ch-body">
          <p style="margin:0;">친구가 운영하는 대박 떡볶이 가게를 1,000만 원에 사라고 할 때, 이 가격이 싼지 비싼지 계산하는 방법이 뉴욕대 다모다란 교수의 <strong>2단계 FCFF(DCF, 현금흐름할인법)</strong>입니다.</p>
          <div class="guide-term-grid">
            <div class="guide-term-box">
              <h4><span class="badge pos">①</span> FCFF (잉여현금흐름) — 진짜 주머니에 남는 현금</h4>
              <ol>
                <li>매출에서 재료비·월세·알바비를 뺍니다 → <strong>영업이익(EBIT)</strong></li>
                <li>세금을 뺍니다 → <strong>세후 영업이익(NOPAT)</strong></li>
                <li>내년 장사를 위해 낡은 냉장고·냄비를 바꾸는 <strong>재투자 비용</strong>을 뺍니다.</li>
                <li>쓸 돈 다 쓰고 <strong>주인 주머니에 남는 순수한 현금</strong>이 <strong>FCFF</strong>입니다.</li>
              </ol>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge pos">②</span> WACC (자본비용 / 할인율) — 미래 돈을 오늘 돈으로 깎기</h4>
              <p>오늘 받는 100만 원이 1년 뒤에 받는 100만 원보다 귀합니다. 안전한 국채 이자도 있고 떼일 위험도 있기 때문입니다.</p>
              <p style="margin-top:6px;">WACC가 10%라면 1년 뒤 110만 원은 <code>110 ÷ 1.10 = 오늘의 100만 원</code>이 됩니다. <strong>금리가 오르거나 회사가 위험해져 WACC가 커지면 적정가치는 내려갑니다.</strong></p>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge pos">③</span> 2단계 계산 &amp; 안전마진(MoS)</h4>
              <p><strong>1단계(앞으로 5년)</strong>는 고성장 현금흐름을 계산하고, <strong>2단계(6년 차~영원히)</strong>는 경제 성장률(2~3.5%)로 천천히 자란다고 합산합니다. 여기에 회사 금고의 <strong>현금(+)</strong>을 더하고 <strong>빚(-)</strong>을 빼 주식 수로 나누면 <strong>1주당 내재가치</strong>가 나옵니다.</p>
              <p style="margin-top:6px;">내재가치가 $100인데 현재 주가가 $80이라면 <strong>안전마진(MoS) +25%(저평가)</strong>입니다. (10톤 트럭 다리를 13톤 버티게 짓는 여유 공간!)</p>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge pos">④</span> ROIC · Sales-to-Capital · 스노우플레이크</h4>
              <ul>
                <li><strong>ROIC:</strong> 가게에 100만 원 투자해 1년에 몇 % 이익을 뽑아내는지 재는 장사 실력(20%↑ 초일류).</li>
                <li><strong>Sales-to-Capital:</strong> 1원을 재투자해 매출이 몇 원 늘었는지 보는 효율 점수.</li>
                <li><strong>스노우플레이크 (30점):</strong> <strong>가치·미래성장·과거실적·재무건전성·배당</strong> 5과목(각 6점) 눈송이 성적표. (성장주는 배당 축이 낮은 게 정상!)</li>
              </ul>
            </div>
          </div>
          <div class="guide-callout green">
            <strong class="pos">★ TRUTHLINE 수렴주가 (12M Convergence Target)란?</strong><br/>
            단일 모델의 오차를 줄이기 위해 <strong>① 다모다란 DCF · ② 업종 상대멀티플 · ③ 월가 목표가(×0.95 보정) · ④ FCF 수익률 역산</strong> 4가지 독립 가격을 기업 유형별로 가중 결합한 뒤, <strong>거시환경 × 기업 퀄리티 × FALSIFICATION 기각 할인(기각 시 -20%)</strong> 승수를 곱해 산출하는 TRUTHLINE 고유 목표주가입니다. 모델 합의도가 높을수록 <strong>신뢰도 A</strong>가 부여되며, 수렴주가 대비 +15% 이상 저평가이면서 주간 <code>-1σ</code> 또는 <code>GEX S1</code> 지지에 닿으면 <strong>STRONG LINE LOCK</strong> 시그널이 점등됩니다.
          </div>
        </div>
      </article>

      <!-- 4장: 오늘 바다의 날씨 (정예 4대 인디케이터) -->
      <article id="g-ch4" class="guide-chapter">
        <div class="guide-ch-head">
          <div>
            <span class="mono amber" style="font-size:11px; font-weight:600;">CHAPTER 04 · 바다 전체의 기상청</span>
            <h2 style="margin:3px 0 0; font-size:18px; font-weight:600;">정예 4대 시장 인디케이터 읽는 법</h2>
          </div>
          <span class="badge amber">0~100점 통합 기상판</span>
        </div>
        <div class="guide-ch-body">
          <div class="guide-term-grid">
            <div class="guide-term-box">
              <h4><span class="badge pos">1</span> BUY &amp; SELL Indicator (VIX 공포 온도계)</h4>
              <p><strong>VIX</strong>는 S&amp;P 500 옵션에서 뽑은 공포 지수입니다(평온 ≤15, 공포 ≥20). 남들이 무서워서 주식을 헐값에 던질 때(VIX ≥ 20) 오히려 역발상 매수 점수가 높아집니다.</p>
              <p style="margin-top:6px;"><strong>기간구조(VIX÷VIX3M ≥ 1.0):</strong> 3달 뒤보다 당장 오늘 공포가 더 큰 패닉 역전 현상! 여기에 <strong>VIX 옵션 풋/콜</strong>까지 겹치면 <code>확인 2/2</code> 신호가 뜹니다.</p>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge amber">2</span> FEAR &amp; GREED INDEX (공포와 탐욕)</h4>
              <p>시장 사람들의 기분을 <strong>0점(극단적 공포) ~ 100점(극단적 탐욕)</strong>으로 나타냅니다. SPY 125일선 이격도, VIX, 하이일드 스프레드, 주식 vs 국채 20일 수익률 4가지를 합성합니다. <strong>30점 이하</strong>는 분할 매수 우위, <strong>75점 이상</strong>은 추격 매수 경계 구간입니다.</p>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge cyan">3</span> CREDIT &amp; LIQUIDITY (경제의 혈액순환)</h4>
              <ul>
                <li><strong>하이일드 스프레드(HY OAS):</strong> 신용이 약한 기업이 미국 정부보다 이자를 몇 % 더 내는지 보여줍니다(3.5% 미만 건강, 5.0%↑ 신용 경색 경고).</li>
                <li><strong>10Y-2Y 금리차:</strong> 플러스(+)가 정상, 마이너스(-) 역전은 침체 경고.</li>
                <li><strong>M2 통화량 YoY:</strong> 시중에 풀린 돈이 늘어나고(+) 있는지 체크합니다.</li>
              </ul>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge violet">4</span> SOXX × US 10Y Yield (반도체와 금리의 눈치 게임)</h4>
              <p>반도체(<code>SOXX</code>)와 미국 10년 국채금리의 20거래일 <strong>상관계수(corr)</strong>를 봅니다.</p>
              <ul>
                <li><strong>양수(+, 동행 / Risk-Off):</strong> 금리와 반도체가 같이 움직임 → 경기 걱정으로 동조 조정 중.</li>
                <li><strong>음수(-, 역행 / Rate-Led):</strong> 금리가 올라서(WACC 상승) 반도체 주가를 짓누르는 금리 압박 장세.</li>
              </ul>
            </div>
          </div>
        </div>
      </article>

      <!-- 5장: 심층 리서치 & 내 계좌 안전장치 -->
      <article id="g-ch5" class="guide-chapter">
        <div class="guide-ch-head">
          <div>
            <span class="mono violet" style="font-size:11px; font-weight:600;">CHAPTER 05 · 심층 리서치 &amp; 계좌 안전장치</span>
            <h2 style="margin:3px 0 0; font-size:18px; font-weight:600;">시계열 내러티브(α/β), Form 4 · 13F, 히트맵, 포트폴리오 리스크</h2>
          </div>
          <span class="badge violet">고급 기능을 쉽게 해석하기</span>
        </div>
        <div class="guide-ch-body">
          <div class="guide-term-grid">
            <div class="guide-term-box">
              <h4><span class="badge cyan">①</span> 시계열 내러티브 — 시장 요인(β) vs 기업 실력(α)</h4>
              <p>바다 위 모터보트(내 주식)가 오늘 <strong>+10%</strong> 나아갔는데, 알고 보니 밀물(시장 지수)이 모든 배를 <strong>+7%</strong> 밀어주었다면?</p>
              <ul>
                <li>밀물이 밀어준 +7% = <strong>시장 요인(β, 베타)</strong></li>
                <li>보트 엔진 실력으로 더 간 +3% = <strong>시장 외 요인(α, 알파)</strong></li>
              </ul>
              <p style="margin-top:6px;">내러티브 그래프의 실선(주가)과 점선(베타 조정 지수)의 차이로 진짜 회사 실력을 가려냅니다.</p>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge pos">②</span> Form 4 (내부자) &amp; Form 13F-HR (15대 거장)</h4>
              <ul>
                <li><strong>Form 4:</strong> 회사 CEO·임원이 자기 주식을 사고팔면 미국 정부(SEC)에 신고하는 서류. 임원 여러 명이 자기 돈으로 함께 사는 <strong>클러스터 매수</strong>는 강력한 저평가 힌트입니다.</li>
                <li><strong>Form 13F-HR:</strong> 버핏·드러켄밀러 같은 전설적 거장들이 분기마다 공개하는 보유 종목 성적표(<code>NEW·ADDED·REDUCED·SOLD OUT</code>).</li>
              </ul>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge">③</span> Squarified 히트맵 (시가총액 지도)</h4>
              <p>시가총액 크기에 비례해 종목을 네모 타일로 채운 지도입니다. <code>Squarified</code> 배치법으로 작은 종목도 찌그러지지 않게 정렬하며, <strong>섹터 헤더 클릭 시 100% 확대(Zoom)</strong>되고 <strong>1일 등락률 / Z-Score / 안전마진</strong> 3가지 색상으로 바꿔 볼 수 있습니다.</p>
            </div>
            <div class="guide-term-box">
              <h4><span class="badge crimson">④</span> My Truthline 포트폴리오 리스크 4총사</h4>
              <ul>
                <li><strong>MDD(최대낙폭):</strong> 지난 1년간 최고점에서 최저점까지 가장 아팠던 하락 폭.</li>
                <li><strong>연환산 변동성:</strong> 계좌가 1년간 얼마나 세게 출렁였는지 재는 수치.</li>
                <li><strong>샤프 비율:</strong> 변동성 고생 대비 국채 이자보다 얼마나 잘 벌었는지(가성비, 1.0↑ 우수).</li>
                <li><strong>상관계수 히트맵:</strong> +1.0(빨강)이면 폭락할 때 같이 빠지는 쌍둥이, 0(초록)에 가까울수록 안전한 분산입니다.</li>
              </ul>
            </div>
          </div>
        </div>
      </article>
    `;

    const proHtml = `
      <!-- Worked Example -->
      <div class="card" style="margin-bottom:16px;">
        <div class="section-kicker" style="margin-bottom:8px;">WORKED EXAMPLE · 주간 ±1σ &amp; GEX 계산 예시</div>
        <p style="margin:0; font-size:13px; line-height:1.75;">
          금요일 정규장 종가가 <strong>$200</strong>이고 차주 ATM 옵션 IV가 <strong>±5% (±$10)</strong>를 반영한다면,
          <strong>Anchor = $200 · -1σ = $190 · +1σ = $210</strong>이 됩니다.
          수요일 주가가 $205면 <code>+0.50σ (NORMAL)</code>, $210 돌파 시 <code>+1.00σ (+1σ)</code>, $185 하락 시 <code>-1.50σ (OVERSOLD)</code>입니다.
          이때 GEX S1 주요 지지선이 $190 부근에 함께 쌓여 있다면 두 독립 변수가 같은 가격을 지목한 <strong>반응 구간(Reaction Zone)</strong>이 됩니다.
        </p>
      </div>

      <!-- What It Does NOT Say (Limits) -->
      <div class="falsification-box" style="margin-bottom:18px;">
        <div class="falsification-kicker"><span>LIMITS · 숫자가 말해주지 않는 것 (오해 금지)</span><span>DO NOT MISREAD</span></div>
        <div class="grid-2" style="margin-top:10px; gap:12px; font-size:12.5px;">
          <div><strong>• "-1σ = 무조건 매수"가 아닙니다:</strong> 이번 주 옵션이 예상한 것보다 더 크게 빠졌다는 뜻이며, 악재가 이어지면 -2σ, -3σ로 확장될 수 있습니다.</div>
          <div><strong>• "+1σ = 무조건 매도"가 아닙니다:</strong> 강한 추세장은 수 주 연속 상단 밖에서 움직입니다. 추세 종료가 아니라 '이례적 확장'을 알릴 뿐입니다.</div>
          <div><strong>• "넓은 밴드 = 강세"가 아닙니다:</strong> ±12% 밴드는 방향이 아니라 시장이 양방향 큰 변동(실적·숏감마)에 대비하고 있다는 의미입니다.</div>
          <div><strong>• GEX 지지선은 영구 벽이 아닙니다:</strong> 감마는 딜러의 포지션이며 거래·만기에 따라 목요일쯤 사라질 수 있는 동적 반응 구간입니다.</div>
        </div>
      </div>

      <!-- 6-Step Top-Down Workflow -->
      <div class="section-head"><div class="section-title"><span class="section-kicker">WORKFLOW</span><span>TRUTHLINE 6단계 탑다운 리서치 순서</span></div></div>
      <div class="guide-step-grid" style="margin-bottom:18px;">
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">01</div><strong>정예 4대 인디케이터 점검</strong><div class="muted" style="font-size:12px; margin-top:4px;">VIX 매수·매도, 공포·탐욕, 신용·유동성, SOXX×10Y로 시장 기상 상태를 확인합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">02</div><strong>4대 벤치마크 위치 확인</strong><div class="muted" style="font-size:12px; margin-top:4px;">SPY·QQQ·SOXX·BTC-USD가 ±1σ 내부인지, LONG/SHORT GAMMA인지 점검합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">03</div><strong>Squarified 히트맵 스캔</strong><div class="muted" style="font-size:12px; margin-top:4px;">등락률·Z-Score·안전마진 3모드로 자금이 쏠린 섹터를 5초 안에 파악합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">04</div><strong>교차 시그널 스크리닝</strong><div class="muted" style="font-size:12px; margin-top:4px;">'1σ+GEX 중첩'과 '다모다란 저평가+과매도' 필터로 후보군을 3~5개로 압축합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">05</div><strong>AI 리서치 7-탭 심층 분석</strong><div class="muted" style="font-size:12px; margin-top:4px;">시계열 내러티브 알파 분해, 관전 포인트 트리, 10년 재무, DCF, Form 4/13F를 검증합니다.</div></div>
        <div class="guide-step-card"><div class="mono crimson" style="font-size:11px;">06</div><strong>기준선 고정 &amp; 계좌 추적</strong><div class="muted" style="font-size:12px; margin-top:4px;">My Truthline에서 스노우플레이크·상관계수·기각 경보를 추적하고 Obsidian에 기록합니다.</div></div>
      </div>

      <!-- FAQ Accordion -->
      <div class="section-head"><div class="section-title"><span class="section-kicker">FAQ</span><span>자주 묻는 질문 및 데이터 출처</span></div></div>
      <details class="guide-faq-item" open>
        <summary><span>Q. 주간 ±1σ와 GEX는 특정 사이트만의 지표인가요?</span><span class="mono muted">+</span></summary>
        <div class="guide-faq-body">아닙니다. 옵션 내재변동성 기반 <strong>Expected Move(±1σ)</strong>와 딜러 <strong>GEX(Gamma Exposure)</strong>는 미국 기관 트레이더와 옵션 데스크(SpotGamma, SqueezeMetrics, MenthorQ 등)에서 오래전부터 널리 쓰이는 표준 시장 미시구조(Market Microstructure) 지표입니다.</div>
      </details>
      <details class="guide-faq-item">
        <summary><span>Q. 다모다란 DCF 기본값이 월가 목표가보다 낮게 나오는 경우가 있는데 오류인가요?</span><span class="mono muted">+</span></summary>
        <div class="guide-faq-body">오류가 아닙니다. 다모다란 모델은 초고성장·초고마진 기업도 장기적으로는 자본비용(WACC)과 업종 평균 쪽으로 일정 부분 수렴한다고 가정하기 때문입니다. TRUTHLINE에서는 컨센서스 성장률을 50% 혼합하고, <strong>보수 / 기본 / 강세</strong> 프리셋과 확장된 동적 슬라이더로 본인의 가정을 즉시 시뮬레이션할 수 있습니다.</div>
      </details>
      <details class="guide-faq-item">
        <summary><span>Q. 데이터 갱신 시점과 무료 API 출처는 어떻게 되나요?</span><span class="mono muted">+</span></summary>
        <div class="guide-faq-body">GitHub Actions가 화~토 오전 07:05 KST(미국 정규장 마감 직후)에 시세·1σ·GEX·거시·인디케이터를, 토요일 오전 08:30 KST에 주간 앵커·SEC EDGAR(10-K/10-Q/Form 4/13F-HR)·다모다란 DCF·내러티브를 자동 갱신합니다. 출처는 SEC EDGAR, 세인트루이스 연은(FRED), Yahoo Finance, Cboe 지연 옵션 데이터이며 투자 권유가 아닙니다.</div>
      </details>
    `;

    el.innerHTML = `
      <div class="guide-hero">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px;">
          <div>
            <div class="mono crimson" style="font-size:11px; letter-spacing:0.18em; font-weight:600;">TRUTHLINE USER GUIDE · SET THE LINE.</div>
            <h1 style="margin:8px 0 10px; font-size:25px; font-weight:700;">초보자도 5분 만에 읽는 TRUTHLINE 해설서</h1>
            <p class="muted" style="font-size:13.5px; line-height:1.75; max-width:820px; margin:0;">
              주식 투자를 <strong>‘보물섬을 찾아가는 배의 항해’</strong>라고 상상해 보세요. TRUTHLINE은 파도의 세기(<strong>1σ · GEX</strong>), 암초 비상벨(<strong>FALSIFICATION</strong>), 보물의 진짜 무게(<strong>다모다란 DCF · 스노우플레이크</strong>), 바다 날씨(<strong>4대 인디케이터</strong>)를 한눈에 보여주는 항해 조종실입니다.
            </p>
          </div>
          <div class="tl-seg" role="group" aria-label="Guide Reading Mode">
            <button type="button" class="${isBeg ? 'active' : ''}" onclick="window.TL.setGuideMode('beginner')">5분 초보자 해설서</button>
            <button type="button" class="${!isBeg ? 'active' : ''}" onclick="window.TL.setGuideMode('pro')">실전 워크플로우 · FAQ</button>
          </div>
        </div>
        ${isBeg ? `
          <div class="guide-toc">
            <a href="#g-ch1">01 · 듀얼 앵커 · TL-Range · ★◎△✕</a>
            <a href="#g-ch2">02 · FALSIFICATION (기각)</a>
            <a href="#g-ch3">03 · 다모다란 DCF · 스노우플레이크</a>
            <a href="#g-ch4">04 · 정예 4대 인디케이터</a>
            <a href="#g-ch5">05 · 내러티브 · Form 4 · 포트폴리오</a>
          </div>
        ` : ''}
      </div>
      ${isBeg ? beginnerHtml : proHtml}
    `;
  }

  // =========================================================================
  // PRO UX: 1-CLICK QUICK INSPECTOR DRAWER (↑↓ NAV) & CTRL+K COMMAND PALETTE
  // =========================================================================
  function buildInspectorChartSvg(pts, opex, fv, isPositive) {
    const arr = pts && pts.length > 1 ? pts : [100, 102, 101, 104];
    const refOpex = opex != null && !isNaN(opex) ? Number(opex) : null;
    const refFv = fv != null && !isNaN(fv) ? Number(fv) : null;
    const allV = [...arr];
    if (refOpex != null) allV.push(refOpex);
    if (refFv != null) allV.push(refFv);
    const min = Math.min(...allV) * 0.96;
    const max = Math.max(...allV) * 1.04;
    const range = Math.max(max - min, 0.0001);
    const W = 380, H = 142;
    const yOf = (v) => H - 16 - ((v - min) / range) * (H - 32);
    const coords = arr.map((v, i) => [(i / (arr.length - 1)) * (W - 24) + 12, yOf(v)]);
    const line = coords.map((c, i) => (i === 0 ? `M${c[0].toFixed(1)},${c[1].toFixed(1)}` : `L${c[0].toFixed(1)},${c[1].toFixed(1)}`)).join(' ');
    const area = `${line} L${coords[coords.length - 1][0].toFixed(1)},${H - 12} L${coords[0][0].toFixed(1)},${H - 12} Z`;
    const opexY = refOpex != null ? yOf(refOpex) : null;
    const fvY = refFv != null ? yOf(refFv) : null;
    const col = getMarketColorHex(isPositive);

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:146px; display:block;">
        <defs>
          <linearGradient id="inspGradV15" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${col}" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="${col}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${fvY != null ? `
          <line x1="8" y1="${fvY.toFixed(1)}" x2="${W - 8}" y2="${fvY.toFixed(1)}" stroke="#8B5CF6" stroke-dasharray="4 4" stroke-width="1.4"/>
          <text x="${W - 10}" y="${Math.max(12, fvY - 4).toFixed(1)}" text-anchor="end" fill="#A78BFA" font-size="10" font-family="var(--font-mono)">12M 적정가 ${fmtPx(refFv)}</text>
        ` : ''}
        ${opexY != null ? `
          <line x1="8" y1="${opexY.toFixed(1)}" x2="${W - 8}" y2="${opexY.toFixed(1)}" stroke="#94A3B8" stroke-dasharray="3 3" stroke-width="1.1"/>
          <text x="10" y="${Math.max(12, opexY - 4).toFixed(1)}" fill="#94A3B8" font-size="10" font-family="var(--font-mono)">OpEx ${fmtPx(refOpex)}</text>
        ` : ''}
        <path d="${area}" fill="url(#inspGradV15)"/>
        <path d="${line}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${coords[coords.length - 1][0].toFixed(1)}" cy="${coords[coords.length - 1][1].toFixed(1)}" r="4" fill="${col}"/>
      </svg>
    `;
  }

  async function openQuickDrawer(sym) {
    const d = await getTickerDetail(sym);
    if (!d) return;
    STATE.quickDrawerTicker = sym;
    if (STATE.activeTab === 'market') renderScreener();

    const snapRow = (STATE.snapshot && STATE.snapshot.tickers || []).find((x) => x.ticker === sym) || d;
    const sg = d.sigma_gex || {};
    const f = d.falsification || { status: 'INTACT', triggered_count: snapRow.falsification_triggers || 0, line_summary: '', conditions: [] };
    const sig = v15SignalOf({ ...snapRow, falsification: f });
    const m = v15SigMeta(sig);
    const pos = posOf(sg.tl_range != null ? sg : snapRow);
    const posObj = formatPosV15(pos);
    const opex = sg.opex_anchor_price || sg.anchor_price || snapRow.opex_anchor_price || d.price;
    const earnDrift = sg.earnings_drift_pct != null ? sg.earnings_drift_pct : snapRow.earnings_drift_pct;
    const baseFv = fairValueOf(d) ?? fairValueOf(snapRow);
    const baseUp = baseFv != null && d.price > 0 ? ((baseFv - d.price) / d.price) * 100 : null;
    const isUp = Number(d.change_pct || 0) >= 0;

    // 20-day daily closes if available, otherwise portfolio_series sparkline
    const daily20 = Array.isArray(d.daily_1y) && d.daily_1y.length >= 10
      ? d.daily_1y.slice(-20).map((bar) => Number(bar.c ?? bar.close)).filter((v) => !isNaN(v))
      : getSparklineFor(snapRow);

    const dcfDef = (d.valuation && d.valuation.dcf_defaults) || {};
    const initG = Math.max(4, Math.min(40, Math.round(Number(dcfDef.rev_growth_5y_pct ?? 15))));
    const initW = Math.max(6.5, Math.min(14.0, Number(dcfDef.wacc_pct ?? 9.0)));

    const conds = Array.isArray(f.conditions) && f.conditions.length > 0
      ? f.conditions.slice(0, 5)
      : [
          { label: '옵션 GEX 핵심 지지선(S1) 방어', state: 'PASS' },
          { label: '단기 추세선(20일선·정배열) 유지', state: 'PASS' },
          { label: '월간 OpEx 예상범위 극단 이탈 없음', state: 'PASS' },
          { label: '직전 실적 수급 기준선(-10% 이내) 유지', state: 'PASS' },
          { label: '다모다란 12M 수렴 적정가 괴리 정상', state: 'PASS' },
        ];

    $('quickDrawerBody').innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid var(--divider); padding-bottom:12px;">
        <div style="min-width:0;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <div class="ticker-direct-link" onclick="window.TL.openQuoteDirect(event,'${esc(d.ticker)}')" title="${esc(d.ticker)} 7-탭 풀 리서치 직행" data-pulse-color="${m.pulse}">
              ${brandLogoHtml(d.ticker, 'lg')}
              <strong class="mono insp-sym" style="font-size:20px;">${esc(d.ticker)}</strong>
              <span class="direct-arrow" style="font-size:14px;">↗</span>
            </div>
            <span class="sig-badge ${sig}">${m.full}</span>
          </div>
          <div class="muted" style="font-size:12px; margin-top:4px;">${esc(d.name)} · ${esc(d.sector || '')}</div>
        </div>
        <div style="text-align:right; flex-shrink:0;">
          <div class="mono" style="font-size:20px; font-weight:800;">${fmtPx(d.price)}</div>
          <div class="mono ${isUp ? 'up-txt' : 'down-txt'}" style="font-size:12px; font-weight:700;">${fmtPct(d.change_pct)}</div>
        </div>
      </div>

      <button class="inspector-cta-btn" type="button" data-pulse-color="${m.pulse}"
        onclick="window.TL.openQuoteDirect(event,'${esc(d.ticker)}')">
        ⚡ ${esc(d.ticker)} 풀 리서치 탭으로 이동 ↗
      </button>

      <div class="drawer-card">
        <h4>DUAL ANCHOR · PRICE &amp; 12M CONVERGENCE TARGET</h4>
        <div id="insp-chart-slot">${buildInspectorChartSvg(daily20, opex, baseFv, isUp)}</div>
        <div class="anchor-grid" style="margin-top:10px;">
          <div class="anchor-box">
            <div class="anchor-lbl">ANCHOR 1 · 월간 OpEx 위치</div>
            <div class="anchor-val ${posObj.cls}">${posObj.text}</div>
            <div class="anchor-sub">기준가 ${fmtPx(opex)} · TL ${tlRangeOf(snapRow)}</div>
          </div>
          <div class="anchor-box">
            <div class="anchor-lbl">ANCHOR 2 · 실적 후 수급</div>
            <div class="anchor-val ${earnDrift == null ? 'flat-txt' : (earnDrift >= 0 ? 'up-txt' : 'down-txt')}">${earnDrift != null ? ((earnDrift >= 0 ? '매집 ' : '이탈 ') + fmtPct(earnDrift)) : '—'}</div>
            <div class="anchor-sub">${esc(sg.earnings_anchor_label || '직전 실적 기준선')}</div>
          </div>
        </div>
      </div>

      <div class="drawer-card">
        <h4>DAMODARAN DCF SIMULATOR (LIVE)</h4>
        ${baseFv != null ? `
          <div class="slider-row">
            <div class="slider-label"><span>5Y 예상 성장률</span><strong class="mono" id="qd-dcf-g-val">${initG}%</strong></div>
            <input type="range" id="qd-dcf-g" min="4" max="40" step="1" value="${initG}" />
          </div>
          <div class="slider-row">
            <div class="slider-label"><span>할인율 (WACC)</span><strong class="mono" id="qd-dcf-w-val">${initW.toFixed(1)}%</strong></div>
            <input type="range" id="qd-dcf-w" min="6.5" max="14.0" step="0.1" value="${initW.toFixed(1)}" />
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; padding-top:8px; border-top:1px solid var(--divider);">
            <span style="font-size:12px; color:var(--ink-2);">시뮬레이션 12M 적정가</span>
            <span class="mono" style="font-size:16px; font-weight:800; color:var(--brand-soft);" id="qd-dcf-fv-out">${fmtPx(baseFv)} (${baseUp != null ? fmtPct(baseUp) : '—'})</span>
          </div>
        ` : `
          <div style="font-size:12.5px; color:var(--ink-3); padding:6px 0;">
            ETF·크립토 또는 재무 컨센서스 미제공 종목입니다. 12M 적정가: <strong class="mono">—</strong>
          </div>
        `}
      </div>

      <div class="drawer-card">
        <h4>FALSIFICATION CHECKLIST (5대 조건 · 2+ 동시 이탈 시 기각)</h4>
        <div class="check-list">
          ${conds.map((c) => {
            const isBroken = c.state === 'TRIGGERED';
            const isWarn = c.state === 'WARNING';
            const cls = isBroken ? 'broken' : (isWarn ? 'warn' : '');
            const icon = isBroken ? '✕' : (isWarn ? '△' : '✓');
            const stLbl = isBroken ? '이탈' : (isWarn ? '주의' : '정상');
            return `<div class="check-row ${cls}">
              <span style="min-width:0;">${icon} ${esc(c.label || c.code || '')}</span>
              <span class="mono" style="font-size:10.5px; flex-shrink:0;">${stLbl}</span>
            </div>`;
          }).join('')}
        </div>
      </div>
    `;

    if (baseFv != null) {
      const gIn = $('qd-dcf-g');
      const wIn = $('qd-dcf-w');
      const recalcQd = () => {
        const g = Number(gIn.value);
        const w = Number(wIn.value);
        const gOut = $('qd-dcf-g-val');
        const wOut = $('qd-dcf-w-val');
        if (gOut) gOut.textContent = `${g}%`;
        if (wOut) wOut.textContent = `${w.toFixed(1)}%`;
        const factor = Math.pow((1 + g / 100) / (1 + initG / 100), 3.4) * ((initW / 100) / (w / 100));
        const newFv = Math.max(1, baseFv * factor);
        const newUp = d.price > 0 ? ((newFv - d.price) / d.price) * 100 : 0;
        const fvOut = $('qd-dcf-fv-out');
        if (fvOut) fvOut.textContent = `${fmtPx(newFv)} (${fmtPct(newUp)})`;
        const slot = $('insp-chart-slot');
        if (slot) slot.innerHTML = buildInspectorChartSvg(daily20, opex, newFv, isUp);
      };
      if (gIn) gIn.addEventListener('input', recalcQd);
      if (wIn) wIn.addEventListener('input', recalcQd);
    }

    $('quickDrawerFoot').innerHTML = `
      <div class="chip-row">
        <button class="tl-btn" type="button" onclick="window.TL.stepQuickDrawer(-1)">↑ 이전</button>
        <button class="tl-btn" type="button" onclick="window.TL.stepQuickDrawer(1)">↓ 다음</button>
      </div>
      <button class="btn-primary" type="button" style="padding:8px 15px; font-size:12px;" data-pulse-color="${m.pulse}" onclick="window.TL.closeQuickDrawer(); window.TL.openQuote('${esc(d.ticker)}','summary')">AI 7-탭 풀 리서치 열기 ↗</button>
    `;

    $('quickDrawerBackdrop').classList.add('open');
    $('quickDrawer').classList.add('open');
  }

  function closeQuickDrawer(rerender = true) {
    STATE.quickDrawerTicker = null;
    $('quickDrawerBackdrop').classList.remove('open');
    $('quickDrawer').classList.remove('open');
    if (rerender && STATE.activeTab === 'market') renderScreener();
  }

  function openQuoteDirect(ev, sym) {
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    hideTreemapTip();
    if (STATE.quickDrawerTicker) closeQuickDrawer(false);
    openQuote(sym, 'summary');
  }

  function stepQuickDrawer(delta) {
    if (!STATE.quickDrawerTicker) return;
    const rows = getFilteredTickers();
    const idx = rows.findIndex((r) => r.ticker === STATE.quickDrawerTicker);
    if (idx < 0 || !rows.length) return;
    const nxt = rows[(idx + delta + rows.length) % rows.length];
    if (nxt) openQuickDrawer(nxt.ticker);
  }

  function openCmdPalette() {
    $('cmdPaletteModal').classList.add('open');
    const inp = $('cmdPaletteInput');
    inp.value = '';
    renderCmdPaletteList('');
    setTimeout(() => inp.focus(), 20);
  }

  function closeCmdPalette() {
    $('cmdPaletteModal').classList.remove('open');
  }

  function renderCmdPaletteList(query) {
    const q = (query || '').trim().toLowerCase();
    const actions = [
      { kind: 'CMD', title: '★ 속보 · PICK 뉴스룸 열기 (#news)', sub: '24개 무료 금융 매체 · 중요 PICK 한글 요약 · SEC 8-K · 애널리스트', run: "window.TL.closeCmdPalette(); window.TL.switchTab('news');" },
      { kind: 'CMD', title: '★ 락온 종목만 필터링', sub: '2+ 이탈 규율 통과 최상위 보라 프리즘 시그널', run: "window.TL.closeCmdPalette(); window.TL.switchTab('market'); window.TL.setGroup('LINE_LOCK'); document.getElementById('screenerSection').scrollIntoView({behavior:'smooth'});" },
      { kind: 'CMD', title: '✕ 가설 기각 경보 필터링', sub: '5대 조건 2개 이상 동시 이탈 종목', run: "window.TL.closeCmdPalette(); window.TL.switchTab('market'); window.TL.setGroup('FALSIF'); document.getElementById('screenerSection').scrollIntoView({behavior:'smooth'});" },
      { kind: 'CMD', title: '테마 전환: 다크 100K ↔ 화이트 등고선', sub: '다크 / 화이트 배경 엔진 즉시 전환', run: "window.TL.closeCmdPalette(); window.TL.toggleTheme();" },
      { kind: 'CMD', title: '05 · 5분 초보자 가이드 열기', sub: '듀얼 앵커 · 0 중심 위치 · 수렴주가 해설', run: "window.TL.closeCmdPalette(); window.TL.switchTab('guide');" },
      { kind: 'CMD', title: '섹터 · 테마 (Finviz Groups)', sub: '19개 섹터 수익률 가로막대 · PER · ROIC 비교', run: "window.TL.closeCmdPalette(); window.TL.switchTab('groups');" },
      { kind: 'CMD', title: '내부자 · 뉴스 (Form 4 & RSS)', sub: '전 종목 내부자 순매수·13F 거장 랭킹 · 뉴스 스트림', run: "window.TL.closeCmdPalette(); window.TL.switchTab('insider');" },
      { kind: 'CMD', title: '04 · My Truthline 포트폴리오', sub: '스노우플레이크 · 상관계수 · MDD', run: "window.TL.closeCmdPalette(); window.TL.switchTab('portfolio');" },
    ];
    const tickers = (STATE.snapshot && STATE.snapshot.tickers) || [];
    const matchedT = tickers.filter((t) => matchesTickerQuery(t, q)).slice(0, 10);
    const matchedA = actions.filter((a) => !q || a.title.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q));

    const qUpRaw = (query || '').trim().toUpperCase();
    const isUnlistedTicker = matchedT.length === 0 && /^[A-Z0-9.\-]{1,8}$/.test(qUpRaw);
    const hasWorker = Boolean(getWorkerBaseUrl());
    const unlistedRow = isUnlistedTicker ? (
      hasWorker
        ? `<div class="cmd-item" onclick="window.TL.closeCmdPalette(); window.TL.openQuote('${esc(qUpRaw)}','summary')">
             <span><span class="badge cyan" style="margin-right:6px;">EDGE</span><strong>⚡ ${esc(qUpRaw)} 미등록 종목 온디맨드 실시간 조회</strong></span>
             <span class="mono muted" style="font-size:11px;">Cloudflare Worker →</span>
           </div>`
        : `<div class="cmd-item" onclick="window.TL.closeCmdPalette(); window.open('${esc(buildTradingViewUrl('https://www.tradingview.com/symbols/' + encodeURIComponent(toTradingViewSymbol(qUpRaw)) + '/'))}', '_blank', 'noopener')">
             <span><span class="badge violet" style="margin-right:6px;">TV</span><strong>📈 TradingView에서 ${esc(qUpRaw)} 무료 실시간 차트 보기 ↗</strong></span>
             <span class="mono muted" style="font-size:11px;">미등록 종목 외부 차트</span>
           </div>`
    ) : '';

    $('cmdPaletteList').innerHTML = [
      ...matchedT.map((item) => {
        const sig = v15SignalOf(item);
        const sm = v15SigMeta(sig);
        const posObj = formatPosV15(posOf(item));
        return `
        <div class="cmd-item" data-first-cmd="1" data-pulse-color="${sm.pulse}" onclick="window.TL.closeCmdPalette(); window.TL.openQuickDrawer('${esc(item.ticker)}')">
          <span style="display:inline-flex; align-items:center; gap:8px;">${brandLogoHtml(item.ticker, 'sm')} <strong class="mono">${esc(item.ticker)}</strong>${item.has_deep_research ? '<span class="tl-deep-badge">AI리서치</span>' : ''} <span class="muted">${esc(getKoPrimaryName(item.ticker) ? `${getKoPrimaryName(item.ticker)} · ${item.name}` : item.name)}</span> <span class="sig-badge ${sig}">${sm.icon} ${sm.label}</span></span>
          <span class="mono">${fmtPx(item.price)} <span class="${item.change_pct >= 0 ? 'up-txt' : 'down-txt'}">${fmtPct(item.change_pct)}</span> · <span class="${posObj.cls}">${posObj.text}</span></span>
        </div>`;
      }),
      ...(unlistedRow ? [unlistedRow] : []),
      ...matchedA.map((a) => `
        <div class="cmd-item" onclick="${a.run}">
          <span><span class="badge cyan" style="margin-right:6px;">CMD</span><strong>${esc(a.title)}</strong></span>
          <span class="mono muted" style="font-size:11px;">${esc(a.sub)}</span>
        </div>
      `),
    ].join('') || '<div class="muted" style="padding:16px; font-size:12px;">일치하는 티커나 명령어가 없습니다.</div>';
  }

  // ---------- Navigation, Hash Routing & Event Binding ----------
  function switchTab(tabId, updateHash = true) {
    STATE.activeTab = tabId;
    document.querySelectorAll('.nav-tab, .tl-mobile-nav-btn').forEach((t) => t.classList.toggle('active', t.dataset.tab === tabId));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tabId));
    if (tabId === 'quote') {
      renderQuoteWorkspace();
      if (updateHash) history.replaceState(null, '', `#quote/${encodeURIComponent(STATE.activeQuoteTicker)}/${STATE.activeQuoteSubtab}`);
    } else {
      if (tabId === 'news') renderNewsTab();
      if (tabId === 'groups') renderGroupsTab();
      if (tabId === 'insider') {
        renderInsiderNewsTab();
        if (!STATE.insiderFeed && STATE.mode === 'LIVE') {
          ensureInsiderFeed().then(() => { if (STATE.activeTab === 'insider') renderInsiderNewsTab(); });
        }
      }
      if (tabId === 'macro') {
        renderMacroTab();
        if ((!STATE.superinvestors || !STATE.futuresFeed) && STATE.mode === 'LIVE') {
          ensureMacroExtras().then(() => { if (STATE.activeTab === 'macro') renderMacroTab(); });
        }
      }
      if (tabId === 'portfolio') {
        renderPortfolioTab();
        if (!STATE.portfolioSeries && STATE.mode === 'LIVE') {
          ensurePortfolioSeries().then(() => { if (STATE.activeTab === 'portfolio') renderPortfolioTab(); });
        }
      }
      if (tabId === 'guide') renderGuideTab();
      if (updateHash) history.replaceState(null, '', `#${tabId}`);
    }
  }

  function buildScreenerShareHash() {
    const p = new URLSearchParams();
    if (STATE.groupFilter && STATE.groupFilter !== 'ALL') p.set('grp', STATE.groupFilter);
    if (STATE.sectorFilter && STATE.sectorFilter !== 'ALL') p.set('sec', STATE.sectorFilter);
    if (STATE.sortBy && STATE.sortBy !== 'default') p.set('sort', STATE.sortBy);
    if (STATE.sortDir !== 'desc') p.set('dir', STATE.sortDir);
    if (STATE.viewMode !== 'card') p.set('view', STATE.viewMode);
    if (STATE.searchQuery && STATE.searchQuery.trim()) p.set('q', STATE.searchQuery.trim());
    Object.entries(STATE.fvFilters || {}).forEach(([k, v]) => {
      if (v && v !== 'ALL') p.set('f_' + k, v);
    });
    const qs = p.toString();
    return qs ? `#market?${qs}` : '#market';
  }

  function handleHashRoute() {
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw) return;
    const [pathPart, queryPart] = raw.split('?');
    if (pathPart.startsWith('quote/')) {
      const parts = pathPart.split('/');
      const sym = decodeURIComponent(parts[1] || 'NVDA').toUpperCase();
      const sub = parts[2] || 'summary';
      openQuote(sym, sub, false);
      return;
    }
    if (pathPart === 'market' && queryPart) {
      const p = new URLSearchParams(queryPart);
      if (p.get('grp')) STATE.groupFilter = p.get('grp');
      if (p.get('sec')) {
        STATE.sectorFilter = p.get('sec');
        if ($('sectorFilter')) $('sectorFilter').value = STATE.sectorFilter;
      }
      if (p.get('sort')) STATE.sortBy = p.get('sort');
      if (p.get('dir')) STATE.sortDir = p.get('dir');
      if (['card', 'list', 'charts'].includes(p.get('view'))) STATE.viewMode = p.get('view');
      if (p.get('q')) {
        STATE.searchQuery = p.get('q');
        if ($('main-search')) $('main-search').value = STATE.searchQuery;
      }
      let anyF = false;
      Object.keys(STATE.fvFilters).forEach((k) => {
        const v = p.get('f_' + k);
        if (v) { STATE.fvFilters[k] = v; anyF = true; }
      });
      if (anyF) STATE.fvFiltersOpen = true;
      switchTab('market', false);
      renderHomeHero();
      renderGroupChips();
      renderScreener();
      return;
    }
    if (pathPart === 'news') {
      if (queryPart) {
        const p = new URLSearchParams(queryPart);
        if (['pick', 'all', 'sec_8k', 'analyst', 'macro_earn'].includes(p.get('cat'))) STATE.newsCat = p.get('cat');
        if (['ALL', 'bullish', 'bearish', 'neutral'].includes(p.get('sent'))) STATE.newsSentiment = p.get('sent');
        if (p.get('q') != null) STATE.newsSearchQuery = p.get('q');
      }
      switchTab('news', false);
      return;
    }
    if (pathPart === 'compare' || pathPart.startsWith('compare/')) {
      const rawList = pathPart.startsWith('compare/') ? pathPart.slice('compare/'.length) : '';
      const syms = rawList ? rawList.split(',').map((s) => decodeURIComponent(s).trim().toUpperCase()).filter(Boolean) : [];
      if (window.TL && window.TL.openCompareModal) {
        window.TL.openCompareModal(syms.length ? syms : undefined, false);
      }
      return;
    }
    if (pathPart === 'earnings') {
      switchTab('news', false);
      if (window.TL && window.TL.openEarningsBoard) window.TL.openEarningsBoard(true);
      return;
    }
    if (['market', 'news', 'groups', 'insider', 'macro', 'portfolio', 'guide'].includes(pathPart)) {
      switchTab(pathPart, false);
    }
  }

  function closeSettingsPopover() {
    const pop = $('settingsPopover');
    const btn = $('settingsMenuBtn');
    if (pop) pop.classList.remove('open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function toggleSettingsPopover() {
    const pop = $('settingsPopover');
    const btn = $('settingsMenuBtn');
    if (!pop) return;
    const isOpen = pop.classList.toggle('open');
    if (btn) btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function copyShareLink(hashPath, label) {
    const base = window.location.origin + window.location.pathname;
    const cleanHash = hashPath ? (hashPath.startsWith('#') ? hashPath : '#' + hashPath) : (window.location.hash || '#market');
    const fullUrl = base + cleanHash;
    const fallbackCopy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = fullUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (_) {}
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(fullUrl).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
    showToast(`🔗 <strong>${esc(label || '페이지')}</strong> 링크가 복사되었습니다!`);
  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

    if ($('headerSearchBtn')) $('headerSearchBtn').addEventListener('click', () => { closeSettingsPopover(); openCmdPalette(); });
    if ($('themeToggleBtn')) $('themeToggleBtn').addEventListener('click', () => applyTheme(STATE.theme === 'dark' ? 'light' : 'dark'));
    if ($('settingsMenuBtn')) $('settingsMenuBtn').addEventListener('click', (e) => { e.stopPropagation(); toggleSettingsPopover(); });
    if ($('settingsPopoverClose')) $('settingsPopoverClose').addEventListener('click', closeSettingsPopover);

    // Delegated v15.12 control & filter buttons + popover outside-click close
    document.addEventListener('click', (e) => {
      const pop = $('settingsPopover');
      if (pop && pop.classList.contains('open') && !e.target.closest('.tl-settings-wrap')) {
        closeSettingsPopover();
      }
      const t = e.target.closest('[data-set-theme],[data-set-glass],[data-set-mkt],[data-set-shader],[data-toggle-admin],[data-kpi-group],[data-board-filter],[data-hm-mode]');
      if (!t) return;
      if (t.dataset.setTheme) { STATE.theme = t.dataset.setTheme; applyV15EngineState(true); return; }
      if (t.dataset.setGlass) { STATE.glass = t.dataset.setGlass; applyV15EngineState(false); return; }
      if (t.dataset.setMkt) { STATE.marketColor = t.dataset.setMkt; applyV15EngineState(true); return; }
      if (t.dataset.setShader) { STATE.shaderMode = t.dataset.setShader; applyV15EngineState(false); return; }
      if (t.dataset.toggleAdmin) {
        STATE.adminMode = !STATE.adminMode;
        applyV15EngineState(false);
        showToast(STATE.adminMode ? '운영자 도구(TRUTH OS · Obsidian) 표시가 켜졌습니다.' : '운영자 도구가 숨겨졌습니다.');
        return;
      }
      if (t.dataset.kpiGroup) {
        STATE.groupFilter = STATE.groupFilter === t.dataset.kpiGroup ? 'ALL' : t.dataset.kpiGroup;
        STATE.screenerLimit = 36;
        renderHomeHero(); renderGroupChips(); renderScreener();
        return;
      }
      if (t.dataset.boardFilter) {
        STATE.groupFilter = t.dataset.boardFilter === 'lock' ? 'LINE_LOCK' : 'ALL';
        STATE.screenerLimit = 36;
        renderHomeHero(); renderGroupChips(); renderScreener();
        const sec = $('screenerSection');
        if (sec) sec.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (t.dataset.hmMode) {
        STATE.heatmapMode = t.dataset.hmMode;
        renderFinvizTreemap();
        return;
      }
    });

    const mainSearch = $('main-search');
    if (mainSearch) {
      mainSearch.addEventListener('input', (e) => {
        STATE.searchQuery = e.target.value;
        STATE.screenerLimit = 36;
        renderScreener();
      });
    }
    const btnPulse = $('btn-pulse-now');
    if (btnPulse) btnPulse.addEventListener('click', () => {
      if (bgEngine) bgEngine.triggerPulse(window.innerWidth * 0.5, window.innerHeight * 0.42, 'violet');
    });
    const btnJumpHm = $('btn-jump-heatmap');
    if (btnJumpHm) btnJumpHm.addEventListener('click', () => {
      const hm = $('heatmap-section');
      if (hm) hm.scrollIntoView({ behavior: 'smooth' });
    });
    const btnOpenFeat = $('btn-open-featured');
    if (btnOpenFeat) btnOpenFeat.addEventListener('click', () => {
      const tickers = (STATE.snapshot && STATE.snapshot.tickers) || [];
      const pick = tickers.find((x) => v15SignalOf(x) === 'lock') || tickers.find((x) => x.ticker === 'NVDA') || tickers[0];
      if (pick) openQuote(pick.ticker, 'summary');
    });
    const btnQLock = $('btn-quick-lock');
    if (btnQLock) btnQLock.addEventListener('click', () => {
      STATE.groupFilter = 'LINE_LOCK';
      STATE.screenerLimit = 36;
      renderHomeHero(); renderGroupChips(); renderScreener();
      const sec = $('screenerSection'); if (sec) sec.scrollIntoView({ behavior: 'smooth' });
    });
    const btnQFals = $('btn-quick-falsified');
    if (btnQFals) btnQFals.addEventListener('click', () => {
      STATE.groupFilter = 'FALSIF';
      STATE.screenerLimit = 36;
      renderHomeHero(); renderGroupChips(); renderScreener();
      const sec = $('screenerSection'); if (sec) sec.scrollIntoView({ behavior: 'smooth' });
    });

    if ($('sectorFilter')) $('sectorFilter').addEventListener('change', (e) => { STATE.sectorFilter = e.target.value; STATE.screenerLimit = 36; renderScreener(); });
    if ($('sortSelect')) $('sortSelect').addEventListener('change', (e) => {
      STATE.sortBy = e.target.value;
      STATE.screenerLimit = 36;
      if (STATE.sortBy === 'ticker') STATE.sortDir = 'asc';
      else STATE.sortDir = 'desc';
      renderScreener();
    });
    if ($('sortDirBtn')) $('sortDirBtn').addEventListener('click', () => {
      STATE.sortDir = STATE.sortDir === 'desc' ? 'asc' : 'desc';
      STATE.screenerLimit = 36;
      renderScreener();
    });
    if ($('viewListBtn')) $('viewListBtn').addEventListener('click', () => { STATE.viewMode = 'list'; renderScreener(); });
    if ($('viewCardBtn')) $('viewCardBtn').addEventListener('click', () => { STATE.viewMode = 'card'; renderScreener(); });
    if ($('viewChartsBtn')) $('viewChartsBtn').addEventListener('click', () => {
      STATE.viewMode = 'charts';
      renderScreener();
      if (!STATE.portfolioSeries && STATE.mode === 'LIVE') {
        ensurePortfolioSeries().then(() => { if (STATE.viewMode === 'charts') renderScreener(); });
      }
    });

    // Quote Workspace Controls
    $('quoteTickerSelect').addEventListener('change', (e) => openQuote(e.target.value, STATE.activeQuoteSubtab));
    document.querySelectorAll('#valleyTabBar .quote-side-item').forEach((b) => {
      b.addEventListener('click', () => {
        STATE.activeQuoteSubtab = b.dataset.qtab;
        history.replaceState(null, '', `#quote/${encodeURIComponent(STATE.activeQuoteTicker)}/${STATE.activeQuoteSubtab}`);
        renderQuoteWorkspace();
      });
    });
    $('quoteWatchBtn').addEventListener('click', () => {
      const sym = STATE.activeQuoteTicker;
      const isHeld = (STATE.portfolio || []).some((p) => p.ticker === sym);
      if (isHeld) {
        showToast(`<strong>${esc(sym)}</strong>은(는) 내 포트폴리오 보유 종목이라 관심목록에 자동 유지됩니다.`);
        return;
      }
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
    if ($('portQuickAddBtn')) $('portQuickAddBtn').addEventListener('click', () => { STATE.activePortSubtab = 'holdings'; renderPortfolioTab(); setTimeout(() => { const inp = $('portSearchAddInput'); if (inp) inp.focus(); }, 30); });
    if ($('portQuickEditBtn')) $('portQuickEditBtn').addEventListener('click', () => { STATE.activePortSubtab = 'tools'; renderPortfolioTab(); });
    $('quoteAddPortBtn').addEventListener('click', () => {
      const sym = STATE.activeQuoteTicker;
      const row = (STATE.snapshot.tickers || []).find((t) => t.ticker === sym);
      if (!STATE.portfolio.some((p) => p.ticker === sym)) {
        STATE.portfolio.push({ ticker: sym, qty: 1, avg: row ? row.price : 100 });
        localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio));
        syncPortfolioToWatchlist(true);
      }
      STATE.activePortSubtab = 'holdings';
      STATE.selectedHoldingTicker = sym;
      switchTab('portfolio');
      renderPortfolioTab();
      showToast(`<strong>${esc(sym)}</strong> 포트폴리오 추가 및 관심종목 자동 등록 완료`);
    });
    $('portResetBtn').addEventListener('click', () => {
      STATE.portfolio = DEFAULT_PORTFOLIO.slice();
      localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio));
      syncPortfolioToWatchlist(true);
      renderPortfolioTab();
      showToast('기본 샘플 포트폴리오로 복원되었습니다.');
    });
    if ($('portImportBtn') && $('portImportFile')) {
      $('portImportBtn').addEventListener('click', () => $('portImportFile').click());
      $('portImportFile').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || '[]'));
            if (!Array.isArray(parsed) || !parsed.length) throw new Error('invalid');
            const clean = parsed
              .map((x) => ({ ticker: String(x.ticker || '').trim().toUpperCase(), qty: Number(x.qty || 1), avg: Number(x.avg || 100) }))
              .filter((x) => x.ticker && x.qty > 0 && x.avg > 0);
            if (!clean.length) throw new Error('empty');
            STATE.portfolio = clean;
            localStorage.setItem('tl_portfolio_v5', JSON.stringify(clean));
            syncPortfolioToWatchlist(true);
            STATE.activePortSubtab = 'holdings';
            renderPortfolioTab();
            showToast(`JSON 복원 완료: <strong>${clean.length}개 종목</strong> 불러옴`);
          } catch (_) {
            showToast('유효한 포트폴리오 JSON 파일이 아닙니다.');
          }
          e.target.value = '';
        };
        reader.readAsText(file);
      });
    }
    document.addEventListener('click', (e) => {
      if (!e.target.closest || !e.target.closest('.port-search-wrap')) {
        const dd = $('portSearchDropdown');
        if (dd) dd.classList.remove('open');
      }
    });
    $('portExportBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(STATE.portfolio, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'truthline-portfolio.json'; a.click();
    });

    // Indicator Customizer Controls
    if ($('indCustomizeBtn')) $('indCustomizeBtn').addEventListener('click', openIndicatorCustomizer);
    $('indCustomClose').addEventListener('click', () => $('indCustomModal').classList.remove('open'));
    $('indCustomModal').addEventListener('click', (e) => { if (e.target.id === 'indCustomModal') $('indCustomModal').classList.remove('open'); });
    $('indShowAllBtn').addEventListener('click', () => {
      STATE.hiddenIndicators = [];
      localStorage.setItem('tl_hidden_inds_v6', '[]');
      renderMarketIndicators();
      openIndicatorCustomizer();
    });
    $('indCopyCfgBtn').addEventListener('click', () => {
      const cfg = {
        indicators: (STATE.snapshot.market_indicators || []).map((x, i) => ({
          id: x.id, category: x.category || 'general', enabled: !STATE.hiddenIndicators.includes(x.id), order: i + 1,
        })),
      };
      navigator.clipboard && navigator.clipboard.writeText(JSON.stringify(cfg, null, 2));
      $('indCopyCfgBtn').textContent = '복사 완료!';
      setTimeout(() => { $('indCopyCfgBtn').textContent = 'config/indicators.json 복사'; }, 1400);
    });

    // Indicator Rationale Modal
    $('indModalClose').addEventListener('click', () => $('indicatorModal').classList.remove('open'));
    $('indicatorModal').addEventListener('click', (e) => { if (e.target.id === 'indicatorModal') $('indicatorModal').classList.remove('open'); });

    // Right Rail Tabs
    document.querySelectorAll('.rail-tab').forEach((btn) => {
      btn.addEventListener('click', () => { STATE.railTab = btn.dataset.rail; renderRightRail(); });
    });

    // Right Quick Inspector Drawer
    $('quickDrawerClose').addEventListener('click', closeQuickDrawer);
    $('quickDrawerBackdrop').addEventListener('click', closeQuickDrawer);

    // Ctrl+K Command Palette
    if ($('cmdTriggerBtn')) $('cmdTriggerBtn').addEventListener('click', openCmdPalette);
    $('cmdPaletteModal').addEventListener('click', (e) => { if (e.target.id === 'cmdPaletteModal') closeCmdPalette(); });
    $('cmdPaletteInput').addEventListener('input', (e) => renderCmdPaletteList(e.target.value));
    $('cmdPaletteInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = $('cmdPaletteList').querySelector('.cmd-item');
        if (first) first.click();
      }
    });

    // Global Keyboard Shortcuts: Ctrl+K / '/', ESC, ArrowUp/ArrowDown in Quick Drawer
    document.addEventListener('keydown', (e) => {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCmdPalette();
        return;
      }
      if (e.key === '/' && !inInput) {
        e.preventDefault();
        openCmdPalette();
        return;
      }
      if (e.key === 'Escape') {
        closeSettingsPopover();
        closeCmdPalette();
        closeQuickDrawer();
        if (window.TL && window.TL.closeCompareModal) window.TL.closeCompareModal();
        $('indicatorModal').classList.remove('open');
        $('indCustomModal').classList.remove('open');
        return;
      }
      if (STATE.quickDrawerTicker && !inInput) {
        if (e.key === 'ArrowDown') { e.preventDefault(); stepQuickDrawer(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); stepQuickDrawer(-1); }
      }
    });

    window.addEventListener('hashchange', handleHashRoute);
  }

  window.TL = {
    switchTab,
    openQuote,
    openIndicatorModal,
    togglePortChart: () => { STATE.portChartCollapsed = !STATE.portChartCollapsed; renderPortfolioTab(); },
    setPortChart: (kind, val) => { if (kind === 'tab') STATE.portChartTab = val; if (kind === 'tf') STATE.portTf = val; if (kind === 'stack') STATE.portStackMode = val; renderPortfolioTab(); },
    selectHolding: (tk) => { STATE.selectedHoldingTicker = tk; STATE.drawerTab = 'overview'; renderPortfolioTab(); },
    setDrawerTab: (t) => { STATE.drawerTab = t; renderPortfolioTab(); },
    saveDrawerNote: (tk) => { const el = $('drawerNoteInput'); if (el) localStorage.setItem('tl_holding_note_' + tk, el.value); const b = $('drawerSaveNoteBtn'); if (b) { b.textContent = '저장됨!'; setTimeout(() => { b.textContent = '메모 저장'; }, 1200); } },
    setIndCategory: (c) => { STATE.indCategory = c; renderMarketIndicators(); },
    toggleIndicatorVis: (id) => {
      if (STATE.hiddenIndicators.includes(id)) STATE.hiddenIndicators = STATE.hiddenIndicators.filter((x) => x !== id);
      else STATE.hiddenIndicators.push(id);
      localStorage.setItem('tl_hidden_inds_v6', JSON.stringify(STATE.hiddenIndicators));
      renderMarketIndicators();
    },
    setMapOpt: (kind, val) => { if (kind === 'uni') { STATE.tmUni = val; STATE.tmZoomSector = null; } if (kind === 'size') STATE.tmSize = val; renderFinvizTreemap(); },
    setGuideMode: (m) => { STATE.guideMode = m; renderGuideTab(); },
    setTz: (tz) => { STATE.tz = tz; renderRightRail(); },
    toggleTheme: () => applyTheme(STATE.theme === 'dark' ? 'light' : 'dark'),
    openQuickDrawer,
    closeQuickDrawer,
    openQuoteDirect,
    stepQuickDrawer,
    openCmdPalette,
    closeCmdPalette,
    zoomSector: (sec) => { STATE.tmZoomSector = sec; hideTreemapTip(); renderFinvizTreemap(); },
    toggleFinvizPulse: () => {
      STATE.fvPulseCollapsed = !STATE.fvPulseCollapsed;
      localStorage.setItem('tl_fv_pulse_col', STATE.fvPulseCollapsed ? '1' : '0');
      renderFinvizPulse();
    },
    setFvTab: (side, tabId) => {
      if (side === 'left') { STATE.fvLeftTab = tabId; localStorage.setItem('tl_fv_left_tab', tabId); }
      else { STATE.fvRightTab = tabId; localStorage.setItem('tl_fv_right_tab', tabId); }
      renderFinvizPulse();
    },
    toggleScreenerFilters: () => {
      STATE.fvFiltersOpen = !STATE.fvFiltersOpen;
      renderScreenerMatrix();
    },
    setFvFilter: (key, val) => {
      STATE.fvFilters[key] = val;
      STATE.screenerLimit = 36;
      history.replaceState(null, '', buildScreenerShareHash());
      renderScreener();
    },
    loadMoreScreener: () => {
      STATE.screenerLimit = Number(STATE.screenerLimit || 36) + 36;
      renderScreener();
    },
    showAllScreener: () => {
      STATE.screenerLimit = 10000;
      renderScreener();
    },
    collapseScreener: () => {
      STATE.screenerLimit = 36;
      renderScreener();
      const sec = $('screenerSection');
      if (sec) sec.scrollIntoView({ behavior: 'smooth' });
    },
    resetScreenerFilters: () => {
      Object.keys(STATE.fvFilters).forEach((k) => { STATE.fvFilters[k] = 'ALL'; });
      STATE.groupFilter = 'ALL';
      STATE.sectorFilter = 'ALL';
      STATE.searchQuery = '';
      STATE.screenerLimit = 36;
      if ($('sectorFilter')) $('sectorFilter').value = 'ALL';
      if ($('main-search')) $('main-search').value = '';
      history.replaceState(null, '', '#market');
      renderHomeHero();
      renderGroupChips();
      renderScreener();
      showToast('모든 스크리너 필터가 초기화되었습니다.');
    },
    copyScreenerUrl: () => {
      const hash = buildScreenerShareHash();
      history.replaceState(null, '', hash);
      const fullUrl = window.location.origin + window.location.pathname + hash;
      if (navigator.clipboard) navigator.clipboard.writeText(fullUrl);
      showToast('현재 필터 조건 URL이 클립보드에 복사되었습니다!');
    },
    setGroupsMetric: (m) => {
      STATE.groupsMetric = m;
      renderGroupsTab();
    },
    jumpToSector: (sec) => {
      STATE.sectorFilter = sec;
      STATE.screenerLimit = 36;
      if ($('sectorFilter')) $('sectorFilter').value = sec;
      switchTab('market');
      renderScreener();
      const secEl = $('screenerSection');
      if (secEl) secEl.scrollIntoView({ behavior: 'smooth' });
      showToast(`<strong>${esc(sec)}</strong> 섹터 종목으로 필터링되었습니다.`);
    },
    setInsiderTabMode: (m) => {
      if (m === 'news') { switchTab('news'); return; }
      STATE.insiderTabMode = 'insider';
      renderInsiderNewsTab();
    },
    closeSettingsPopover,
    copyShareLink,
    shareActiveQuote: () => {
      const sym = STATE.activeQuoteTicker || 'NVDA';
      const sub = STATE.activeQuoteSubtab || 'summary';
      copyShareLink(`#quote/${encodeURIComponent(sym)}/${sub}`, `${sym} 종목 리서치`);
    },
    setInsiderBoardFilter: (f) => {
      STATE.insiderBoardFilter = f;
      renderInsiderNewsTab();
    },
    setNewsFilter: (q) => {
      STATE.newsFilterTicker = q;
      renderInsiderNewsTab();
    },
    openNewsCategory: (cat) => {
      STATE.newsCat = cat || 'pick';
      STATE.newsLimit = 40;
      switchTab('news');
    },
    setNewsCat: (cat) => {
      STATE.newsCat = cat || 'pick';
      STATE.newsLimit = 40;
      document.querySelectorAll('#newsCatBar [data-news-cat]').forEach((b) => b.classList.toggle('active', b.dataset.newsCat === STATE.newsCat));
      renderNewsStreamOnly();
    },
    setNewsSentiment: (s) => {
      STATE.newsSentiment = s || 'ALL';
      STATE.newsLimit = 40;
      document.querySelectorAll('#newsSentBar [data-news-sent]').forEach((b) => b.classList.toggle('active', b.dataset.newsSent === STATE.newsSentiment));
      renderNewsStreamOnly();
    },
    setNewsSearch: (q) => {
      STATE.newsSearchQuery = q || '';
      STATE.newsLimit = 40;
      document.querySelectorAll('.tl-hot-tk-chip').forEach((b) => {
        const sym = (b.querySelector('.mono') && b.querySelector('.mono').textContent || '').trim().toUpperCase();
        b.classList.toggle('active', !!sym && sym === STATE.newsSearchQuery.trim().toUpperCase());
      });
      renderNewsStreamOnly();
    },
    toggleNewsHotTicker: (tk) => {
      const next = STATE.newsSearchQuery.trim().toUpperCase() === tk ? '' : tk;
      STATE.newsSearchQuery = next;
      STATE.newsLimit = 40;
      if (next && STATE.newsCat === 'pick') {
        // 핫 티커 선택 시 PICK뿐 아니라 해당 종목의 전체 속보까지 즉시 노출
        STATE.newsCat = 'all';
      }
      renderNewsTab();
    },
    resetNewsFilters: () => {
      STATE.newsCat = 'pick';
      STATE.newsSentiment = 'ALL';
      STATE.newsSearchQuery = '';
      STATE.newsLimit = 40;
      renderNewsTab();
    },
    loadMoreNews: () => {
      STATE.newsLimit += 40;
      renderNewsStreamOnly();
    },
    openNewsForTicker: (sym) => {
      STATE.newsCat = 'all';
      STATE.newsSentiment = 'ALL';
      STATE.newsSearchQuery = sym || '';
      STATE.newsLimit = 40;
      switchTab('news');
    },
    toggleFvSnapFull: async () => {
      STATE.fvSnapFull = !STATE.fvSnapFull;
      const d = await getTickerDetail(STATE.activeQuoteTicker);
      if (d) renderQuoteSummary(d);
    },
    setQuoteChartMode: async (mode) => {
      STATE.quoteChartMode = mode === 'tradingview' ? 'tradingview' : 'truthline';
      try { localStorage.setItem('tl_quote_chart_mode', STATE.quoteChartMode); } catch (_) {}
      const d = await getTickerDetail(STATE.activeQuoteTicker);
      if (d) renderQuoteSummary(d);
    },
    dismissAdSlot: (slotKey) => {
      try { sessionStorage.setItem('tl_ad_dismiss_' + slotKey, '1'); } catch (_) {}
      const idMap = { top_banner: 'tl-ad-top-banner', quote_footer: 'tl-ad-quote-footer', news_infeed: 'tl-ad-news-infeed' };
      const el = $(idMap[slotKey]);
      if (el) el.style.display = 'none';
    },
    refreshLiveNewsFromWorker: async () => {
      const btn = $('btnRefreshLiveNews');
      if (btn) btn.textContent = '⏳ 갱신 중...';
      const data = await fetchWorkerJson('/api/news?limit=40', 6000);
      if (!data || !data.ok || !Array.isArray(data.items) || !data.items.length) {
        if (btn) btn.textContent = '⚡ 실시간 속보 갱신';
        showToast('Cloudflare Worker 응답 없음 — 정적 속보 피드를 유지합니다.');
        return;
      }
      if (!STATE.newsFeed) STATE.newsFeed = { items: [], picks: [], sec_8k: [], analyst_moves: [], stats: {} };
      const existing = STATE.newsFeed.items || [];
      const seen = new Set(existing.map((x) => String(x.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 56)));
      let added = 0;
      const fresh = [];
      data.items.forEach((it) => {
        const k = String(it.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 56);
        if (!k || seen.has(k)) return;
        seen.add(k);
        fresh.push({ ...it, sentiment: 'neutral', sentiment_ko: '중립', tickers: [] });
        added++;
      });
      STATE.newsFeed.items = [...fresh, ...existing].slice(0, 240);
      renderNewsTab();
      showToast(added > 0 ? `실시간 속보 <strong>${added}건</strong> 추가 반영됨 (Edge)` : '이미 최신 속보 상태입니다.');
    },
    showHoverChartTip,
    moveHoverChartTip,
    showDialTip,
    showTmTip: showTreemapTip,
    moveTmTip: moveTreemapTip,
    hideTmTip: hideTreemapTip,
    toggleSortDir: () => { STATE.sortDir = STATE.sortDir === 'desc' ? 'asc' : 'desc'; renderScreener(); },
    selectNarPhase: async (p) => { STATE.activeNarrativePhase = p; const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteNarrative(d); },
    toggleWatchpoint: async (idx) => { STATE.openWatchpointIdx = (STATE.openWatchpointIdx === idx ? -1 : idx); const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteNarrative(d); },
    setGroup: (g) => { STATE.groupFilter = g; STATE.screenerLimit = 36; renderHomeHero(); renderGroupChips(); renderScreener(); },
    setSummaryRange: async (r) => { STATE.summaryRange = r; const d = await getTickerDetail(STATE.activeQuoteTicker); if (d) renderQuoteSummary(d); },
    stepQuoteTicker: (delta) => {
      const rows = getFilteredTickers();
      const pool = rows.length ? rows : (STATE.snapshot && STATE.snapshot.tickers) || [];
      if (!pool.length) return;
      const idx = pool.findIndex((r) => r.ticker === STATE.activeQuoteTicker);
      const nxt = pool[(idx + delta + pool.length) % pool.length];
      if (nxt) openQuote(nxt.ticker, STATE.activeQuoteSubtab);
    },
    setPortCurrency: (cur) => {
      STATE.portCurrency = cur;
      localStorage.setItem('tl_port_currency', cur);
      renderPortfolioTab();
    },
    setManualFx: (val) => {
      const r = Number(val);
      if (!isNaN(r) && r > 500 && r < 3000) {
        STATE.usdKrw = Number(r.toFixed(2));
        STATE.fxSource = '사용자 지정';
        STATE.fxUpdatedAt = '수동 입력';
        STATE.fxManual = true;
        localStorage.setItem('tl_fx_usdkrw', String(STATE.usdKrw));
        localStorage.setItem('tl_fx_source', STATE.fxSource);
        localStorage.setItem('tl_fx_updated_at', STATE.fxUpdatedAt);
        localStorage.setItem('tl_fx_manual', '1');
        renderPortfolioTab();
      }
    },
    refreshLiveFx: () => {
      STATE.fxManual = false;
      localStorage.setItem('tl_fx_manual', '0');
      fetchLiveFxRate(true);
    },
    filterPortSearch: (q) => {
      const dd = $('portSearchDropdown');
      if (!dd || !STATE.snapshot) return;
      const tickers = STATE.snapshot.tickers || [];
      const matches = tickers.filter((t) => matchesTickerQuery(t, q)).slice(0, 10);
      if (!matches.length) {
        dd.innerHTML = '<div class="muted" style="padding:10px 12px; font-size:12px;">일치하는 종목이 없습니다 (예: 브로드컴, 엔비디아, AVGO)</div>';
        dd.classList.add('open');
        return;
      }
      dd.innerHTML = matches.map((t) => {
        const sig = v15SignalOf(t);
        const sm = v15SigMeta(sig);
        const held = (STATE.portfolio || []).some((p) => p.ticker === t.ticker);
        const koName = getKoPrimaryName(t.ticker);
        return `
          <div class="port-search-item" onclick="window.TL.pickPortSearch('${esc(t.ticker)}', ${Number(t.price || 0)})">
            <div style="display:flex; align-items:center; gap:8px; min-width:0;">
              ${brandLogoHtml(t.ticker, 'sm')}
              <div style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                <strong class="mono">${esc(t.ticker)}</strong>
                ${koName ? `<span style="font-size:12px; font-weight:700; color:var(--ink-1); margin-left:5px;">${esc(koName)}</span>` : ''}
                <span class="muted" style="font-size:11px; margin-left:4px;">${esc(t.name)}</span>
                ${held ? '<span class="held-mini-tag" style="margin-left:5px;">보유중</span>' : ''}
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
              <span class="sig-badge ${sig}" style="padding:2px 7px; font-size:10px;">${sm.icon} ${sm.label}</span>
              <span class="mono" style="font-size:12px; font-weight:700;">${fmtPx(t.price)}</span>
            </div>
          </div>
        `;
      }).join('');
      dd.classList.add('open');
    },
    pickPortSearch: (ticker, price) => {
      const inp = $('portSearchAddInput');
      const avgInp = $('portInlineAvg');
      const qtyInp = $('portInlineQty');
      const dd = $('portSearchDropdown');
      if (inp) inp.value = ticker;
      if (avgInp && price > 0) avgInp.value = Number(price).toFixed(2);
      if (qtyInp && !qtyInp.value) qtyInp.value = '1';
      if (dd) dd.classList.remove('open');
      if (qtyInp) qtyInp.focus();
    },
    onPortSearchKey: (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const dd = $('portSearchDropdown');
        const first = dd && dd.classList.contains('open') && dd.querySelector('.port-search-item');
        if (first) {
          first.click();
        } else {
          window.TL.submitInlinePortAdd();
        }
      } else if (e.key === 'Escape') {
        const dd = $('portSearchDropdown');
        if (dd) dd.classList.remove('open');
      }
    },
    submitInlinePortAdd: () => {
      const rawInp = ($('portSearchAddInput') && $('portSearchAddInput').value || '').trim().toUpperCase();
      if (!rawInp) {
        showToast('추가할 티커 또는 기업명을 먼저 입력해 주세요.');
        return;
      }
      const tickers = (STATE.snapshot && STATE.snapshot.tickers) || [];
      const exact = tickers.find((t) => t.ticker === rawInp)
        || tickers.find((t) => matchesTickerQuery(t, rawInp));
      const sym = exact ? exact.ticker : rawInp.split(/\s+/)[0];
      const defaultPx = exact ? Number(exact.price) : 100;
      const qtyRaw = Number($('portInlineQty') && $('portInlineQty').value);
      const avgRaw = Number($('portInlineAvg') && $('portInlineAvg').value);
      const qty = (!isNaN(qtyRaw) && qtyRaw > 0) ? qtyRaw : 1;
      const avg = (!isNaN(avgRaw) && avgRaw > 0) ? avgRaw : defaultPx;

      const idx = STATE.portfolio.findIndex((x) => x.ticker === sym);
      if (idx >= 0) {
        const old = STATE.portfolio[idx];
        const newQty = old.qty + qty;
        const newAvg = Number(((old.qty * old.avg + qty * avg) / newQty).toFixed(2));
        STATE.portfolio[idx] = { ticker: sym, qty: newQty, avg: newAvg };
      } else {
        STATE.portfolio.push({ ticker: sym, qty, avg });
      }
      localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio));
      syncPortfolioToWatchlist(true);
      STATE.selectedHoldingTicker = sym;
      renderPortfolioTab();
      renderGroupChips();
      renderScreener();
      showToast(`<strong>${esc(sym)}</strong> (${qty}주 · 평단 ${fmtPx(avg)}) 추가 및 관심종목 자동 등록 완료`);
    },
    startEditHolding: (sym) => {
      STATE.editingHoldingTicker = sym;
      STATE.selectedHoldingTicker = sym;
      renderPortfolioTab();
    },
    saveInlineEdit: (sym) => {
      const qEl = $('editQty_' + sym);
      const aEl = $('editAvg_' + sym);
      const qty = Number(qEl && qEl.value);
      const avg = Number(aEl && aEl.value);
      if (isNaN(qty) || qty <= 0 || isNaN(avg) || avg <= 0) {
        showToast('수량과 평단가는 0보다 커야 합니다.');
        return;
      }
      const idx = STATE.portfolio.findIndex((x) => x.ticker === sym);
      if (idx >= 0) {
        STATE.portfolio[idx] = { ticker: sym, qty, avg };
        localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio));
      }
      STATE.editingHoldingTicker = null;
      renderPortfolioTab();
      showToast(`<strong>${esc(sym)}</strong> 수정됨 (${qty}주 · 평단 ${fmtPx(avg)})`);
    },
    removeHolding: (sym) => {
      const idx = STATE.portfolio.findIndex((x) => x.ticker === sym);
      if (idx < 0) return;
      const removed = STATE.portfolio[idx];
      window._lastRemovedHolding = { item: removed, index: idx };
      STATE.portfolio.splice(idx, 1);
      if (STATE.selectedHoldingTicker === sym) {
        STATE.selectedHoldingTicker = STATE.portfolio[0] ? STATE.portfolio[0].ticker : null;
      }
      localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio));
      renderPortfolioTab();
      renderGroupChips();
      renderScreener();
      showToast(`<strong>${esc(sym)}</strong> 포트폴리오에서 삭제됨 <button class="toast-undo-btn" type="button" onclick="window.TL.undoRemoveHolding()">실행취소</button>`, 4500);
    },
    undoRemoveHolding: () => {
      const rec = window._lastRemovedHolding;
      if (!rec || !rec.item) return;
      if (!STATE.portfolio.some((x) => x.ticker === rec.item.ticker)) {
        STATE.portfolio.splice(Math.min(rec.index, STATE.portfolio.length), 0, rec.item);
        localStorage.setItem('tl_portfolio_v5', JSON.stringify(STATE.portfolio));
        syncPortfolioToWatchlist(true);
      }
      STATE.selectedHoldingTicker = rec.item.ticker;
      window._lastRemovedHolding = null;
      renderPortfolioTab();
      renderGroupChips();
      renderScreener();
      showToast(`<strong>${esc(rec.item.ticker)}</strong> 복원 완료`);
    },
    toggleSummaryOpt: async (k) => {
      if (k === 'ma') STATE.summaryShowMa = !STATE.summaryShowMa;
      if (k === 'bands') STATE.summaryShowBands = !STATE.summaryShowBands;
      if (k === 'a1') STATE.summaryShowA1 = !STATE.summaryShowA1;
      if (k === 'a2') STATE.summaryShowA2 = !STATE.summaryShowA2;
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

  window.__TL_BRIDGE__ = {
    getState: () => STATE,
    getTickerDetail,
    showToast,
    copyShareLink,
    openQuote,
    switchTab,
    fmtPx,
    fmtPct,
    fmtM,
    mcapOf,
    brandLogoHtml,
    v15SignalOf,
    v15SigMeta,
    fairValueOf,
    upsideOf,
    posOf,
    formatPosV15,
    getKoPrimaryName,
    esc,
  };

  if (typeof window.TruthlineBgEngine === 'function') {
    bgEngine = new window.TruthlineBgEngine({
      theme: STATE.theme,
      mode: STATE.shaderMode,
      density: STATE.density,
      motion: STATE.motion,
    });
    window.TruthlineBgInstance = bgEngine;
  }
  applyV15EngineState(false);
  bindEvents();
  initData();
})();
