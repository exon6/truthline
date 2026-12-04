/* =========================================================================
   TRUTHLINE v16.3 Modular Extension
   - Track B: PWA Service Worker, Install Prompt, Cloudflare Web Analytics
   - Track C: Peer Compare (2~3 Stocks Side-by-Side + 1Y Return Overlay SVG)
   - Track C: Weekly & Upcoming Earnings Calendar Board (541+ Tickers)
   - Track D: Smart SEO Share Link Upgrade (/s/<TICKER>/ when available)
========================================================================= */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const COMPARE_COLORS = ['#A78BFA', '#38BDF8', '#34D399'];
  const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

  const MOD_STATE = {
    compareTickers: ['NVDA', 'AMD', 'AVGO'],
    compareOpen: false,
    earnOpen: true,
    earnScope: 'large',   // 'large' ($50B+) | 'all' | 'mine' | 'deep'
    earnWindow: 30,       // 14 | 30 | 60 | 180
    deferredInstallPrompt: null,
    seoTickerSet: null,
    analyticsInjected: false,
  };

  function getBridge() {
    return window.__TL_BRIDGE__ || null;
  }

  // ---------- 1. PWA Service Worker & Cloudflare Web Analytics ----------
  function registerPwaAndHooks() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      MOD_STATE.deferredInstallPrompt = e;
      const btn = $('pwaInstallBtn');
      if (btn) {
        btn.textContent = '앱 설치';
        btn.classList.add('active');
      }
    });

    window.addEventListener('appinstalled', () => {
      MOD_STATE.deferredInstallPrompt = null;
      const btn = $('pwaInstallBtn');
      if (btn) {
        btn.textContent = '설치됨';
        btn.classList.remove('active');
      }
      const b = getBridge();
      if (b) b.showToast('📲 TRUTHLINE 앱이 홈 화면에 설치되었습니다!');
    });
  }

  function promptPwaInstall() {
    const b = getBridge();
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
      if (b) b.showToast('이미 독립 실행 앱(PWA) 모드로 실행 중입니다.');
      return;
    }
    if (MOD_STATE.deferredInstallPrompt) {
      MOD_STATE.deferredInstallPrompt.prompt();
      MOD_STATE.deferredInstallPrompt.userChoice.catch(() => {}).finally(() => {
        MOD_STATE.deferredInstallPrompt = null;
      });
      return;
    }
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
    if (b) {
      b.showToast(
        isIos
          ? '📲 Safari 하단 공유(↑) → <strong>홈 화면에 추가</strong>를 누르면 앱처럼 실행됩니다.'
          : '📲 브라우저 주소창 우측 <strong>앱 설치(⊕)</strong> 또는 메뉴 → <strong>홈 화면에 추가</strong>를 눌러 설치하세요.',
        4500
      );
    }
  }

  function injectCloudflareAnalytics() {
    if (MOD_STATE.analyticsInjected) return;
    const b = getBridge();
    if (!b) return;
    const st = b.getState();
    const cfg = st && st.monetization && st.monetization.analytics;
    const token = cfg && cfg.enabled !== false && typeof cfg.cloudflare_beacon_token === 'string'
      ? cfg.cloudflare_beacon_token.trim()
      : '';
    if (!token) return;
    MOD_STATE.analyticsInjected = true;
    const s = document.createElement('script');
    s.defer = true;
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token }));
    document.head.appendChild(s);
  }

  // Optional SEO manifest lookup so KakaoTalk/X shares of top-100 stocks use rich /s/<SYM>/ preview cards
  function loadSeoManifest() {
    if (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') return;
    fetch('./data/seo_tickers.json', { cache: 'default' })
      .then((r) => (r.ok ? r.json() : null))
      .then((arr) => {
        if (Array.isArray(arr) && arr.length) {
          MOD_STATE.seoTickerSet = new Set(arr.map((s) => String(s).toUpperCase()));
        }
      })
      .catch(() => {});
  }

  // ---------- 2. Peer Compare (2~3 Stocks Side-by-Side + 1Y Normalized SVG) ----------
  function findAutoPeers(sym) {
    const b = getBridge();
    if (!b) return ['NVDA', 'AMD', 'AVGO'];
    const tickers = (b.getState().snapshot && b.getState().snapshot.tickers) || [];
    const target = tickers.find((t) => t.ticker === sym);
    if (!target) return [sym, 'NVDA', 'AAPL'].slice(0, 3);
    const sameTheme = tickers
      .filter((t) => t.ticker !== sym && t.theme && t.theme === target.theme)
      .sort((a, c) => b.mcapOf(c) - b.mcapOf(a));
    const sameSec = tickers
      .filter((t) => t.ticker !== sym && t.sector === target.sector && !sameTheme.some((x) => x.ticker === t.ticker))
      .sort((a, c) => b.mcapOf(c) - b.mcapOf(a));
    const peers = [...sameTheme, ...sameSec].slice(0, 2).map((t) => t.ticker);
    return [sym, ...peers];
  }

  function buildNormalizedOverlaySvg(details) {
    const valid = details.map((d, idx) => {
      const bars = (d && Array.isArray(d.daily_1y) ? d.daily_1y : [])
        .map((x) => ({ d: String(x.d || x.date || '').slice(0, 10), c: Number(x.c ?? x.close) }))
        .filter((x) => x.d && !isNaN(x.c) && x.c > 0);
      return { sym: d ? d.ticker : '', color: COMPARE_COLORS[idx % COMPARE_COLORS.length], bars };
    }).filter((s) => s.bars.length >= 20);

    if (!valid.length) {
      return '<div class="muted mono" style="text-align:center; padding:32px 12px; font-size:12px;">1년 일봉 데이터를 불러오는 중이거나 차트 데이터가 없습니다.</div>';
    }

    // Align by common date span (last ~240 trading bars)
    const series = valid.map((s) => {
      const tail = s.bars.slice(-245);
      const base = tail[0].c;
      const pts = tail.map((pt, i) => ({
        xNorm: tail.length > 1 ? i / (tail.length - 1) : 0,
        retPct: ((pt.c - base) / base) * 100,
        date: pt.d,
      }));
      return { ...s, pts, finalRet: pts[pts.length - 1].retPct };
    });

    const allRets = series.flatMap((s) => s.pts.map((p) => p.retPct));
    const minR = Math.min(-5, ...allRets);
    const maxR = Math.max(5, ...allRets);
    const padR = (maxR - minR) * 0.12 || 5;
    const lo = minR - padR;
    const hi = maxR + padR;

    const W = 760, H = 220, padL = 48, padRight = 96, padT = 18, padB = 26;
    const plotW = W - padL - padRight;
    const plotH = H - padT - padB;
    const mapX = (n) => padL + n * plotW;
    const mapY = (v) => padT + ((hi - v) / (hi - lo)) * plotH;

    const y0 = mapY(0);
    const gridVals = [lo + (hi - lo) * 0.15, 0, hi - (hi - lo) * 0.15];
    const gridHtml = gridVals.map((gv) => {
      const y = mapY(gv);
      const isZero = Math.abs(gv) < 0.01;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padRight}" y2="${y.toFixed(1)}"
          stroke="${isZero ? 'rgba(148,163,184,0.45)' : 'rgba(148,163,184,0.16)'}"
          stroke-dasharray="${isZero ? '4 4' : '2 4'}" stroke-width="${isZero ? 1.2 : 1}" />
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-3)" font-size="10.5" font-family="var(--font-mono)">${gv >= 0 ? '+' : ''}${gv.toFixed(0)}%</text>
      `;
    }).join('');

    // Collision-safe end labels
    const labelYs = series.map((s) => ({ sym: s.sym, color: s.color, ret: s.finalRet, y: mapY(s.finalRet) }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < labelYs.length; i++) {
      if (labelYs[i].y - labelYs[i - 1].y < 18) {
        labelYs[i].y = labelYs[i - 1].y + 18;
      }
    }

    const linesHtml = series.map((s) => {
      const dStr = s.pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${mapX(p.xNorm).toFixed(1)},${mapY(p.retPct).toFixed(1)}`).join(' ');
      const last = s.pts[s.pts.length - 1];
      return `
        <path d="${dStr}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
        <circle cx="${mapX(last.xNorm).toFixed(1)}" cy="${mapY(last.retPct).toFixed(1)}" r="4" fill="${s.color}" />
      `;
    }).join('');

    const labelsHtml = labelYs.map((lb) => `
      <text x="${W - padRight + 10}" y="${(lb.y + 4).toFixed(1)}" fill="${lb.color}" font-size="11.5" font-weight="700" font-family="var(--font-mono)">
        ${lb.sym} ${lb.ret >= 0 ? '+' : ''}${lb.ret.toFixed(1)}%
      </text>
    `).join('');

    const firstDate = series[0].pts[0].date;
    const lastDate = series[0].pts[series[0].pts.length - 1].date;

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;" role="img" aria-label="1년 누적 수익률 비교 차트">
        ${gridHtml}
        ${linesHtml}
        ${labelsHtml}
        <text x="${padL}" y="${H - 6}" fill="var(--ink-3)" font-size="10" font-family="var(--font-mono)">${firstDate} (기준 0%)</text>
        <text x="${W - padRight}" y="${H - 6}" text-anchor="end" fill="var(--ink-3)" font-size="10" font-family="var(--font-mono)">${lastDate}</text>
      </svg>
    `;
  }

  async function renderCompareBody() {
    const body = $('compareModalBody');
    const b = getBridge();
    if (!body || !b) return;
    const st = b.getState();
    const allTickers = (st.snapshot && st.snapshot.tickers) || [];
    const tMap = {};
    allTickers.forEach((t) => { tMap[t.ticker] = t; });
    const sortedSyms = [...allTickers].sort((a, c) => b.mcapOf(c) - b.mcapOf(a));

    const slots = MOD_STATE.compareTickers.slice(0, 3);
    while (slots.length < 3) slots.push('');

    const presets = [
      { lbl: 'AI 반도체', list: ['NVDA', 'AMD', 'AVGO'] },
      { lbl: '빅테크 3강', list: ['AAPL', 'MSFT', 'GOOGL'] },
      { lbl: '파운드리·메모리', list: ['TSM', 'MU', 'NVDA'] },
      { lbl: '크립토·성장', list: ['COIN', 'MSTR', 'PLTR'] },
      { lbl: '플랫폼·클라우드', list: ['AMZN', 'META', 'PLTR'] },
    ];

    const slotHtml = slots.map((sym, idx) => {
      const col = COMPARE_COLORS[idx];
      const opts = `<option value="">${idx === 2 ? '— 3번째 종목 선택 (선택) —' : '종목 선택'}</option>` +
        sortedSyms.map((t) => {
          const ko = b.getKoPrimaryName(t.ticker);
          return `<option value="${b.esc(t.ticker)}" ${t.ticker === sym ? 'selected' : ''}>${b.esc(t.ticker)}${ko ? ' · ' + b.esc(ko) : ''} (${b.esc(t.sector)})</option>`;
        }).join('');
      return `
        <div class="tl-cmp-slot" style="--cmp-accent:${col};">
          <span class="tl-cmp-dot" style="background:${col};"></span>
          <select class="tl-select tl-cmp-select" onchange="window.TL.setCompareSlot(${idx}, this.value)">${opts}</select>
        </div>
      `;
    }).join('');

    const activeSyms = slots.filter((s, i) => s && slots.indexOf(s) === i);
    const snapRows = activeSyms.map((s) => tMap[s]).filter(Boolean);

    body.innerHTML = `
      <div class="tl-cmp-presets">
        <span class="mono muted" style="font-size:11px; font-weight:700;">빠른 조합:</span>
        ${presets.map((p) => `<button class="chip-btn" type="button" onclick="window.TL.applyComparePreset('${p.list.join(',')}')">${b.esc(p.lbl)}</button>`).join('')}
        <button class="tl-share-mini-btn" type="button" style="margin-left:auto;" onclick="window.TL.shareCompare()">🔗 비교 링크 복사</button>
      </div>
      <div class="tl-cmp-slots">${slotHtml}</div>
      <div id="tlCmpChartBox" class="tl-cmp-chart-box">
        <div class="mono muted" style="text-align:center; padding:26px; font-size:12px;">1년 누적 수익률 비교 차트를 불러오는 중...</div>
      </div>
      <div id="tlCmpTableBox"></div>
    `;

    const details = await Promise.all(activeSyms.map((s) => b.getTickerDetail(s).catch(() => null)));
    const validDetails = details.map((d, idx) => d || snapRows[idx] || null).filter(Boolean);

    const chartBox = $('tlCmpChartBox');
    if (chartBox) {
      chartBox.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; flex-wrap:wrap; gap:6px;">
          <span class="section-kicker">1Y NORMALIZED RETURN COMPARISON (동일 시점 0% 기준 누적 수익률)</span>
          <span class="mono muted" style="font-size:10.5px;">실제 1년 일봉 종가 기준</span>
        </div>
        ${buildNormalizedOverlaySvg(validDetails)}
      `;
    }

    const tableBox = $('tlCmpTableBox');
    if (!tableBox || !snapRows.length) return;

    const getDetail = (sym) => validDetails.find((d) => d && d.ticker === sym) || {};
    const highlightMax = (vals, preferLow = false) => {
      const nums = vals.map((v) => (v == null || isNaN(v) ? null : Number(v)));
      const present = nums.filter((v) => v != null);
      if (present.length < 2) return -1;
      const target = preferLow ? Math.min(...present) : Math.max(...present);
      return nums.indexOf(target);
    };

    const metricRows = [
      {
        label: '현재가 · 일간 등락',
        bestIdx: highlightMax(snapRows.map((r) => r.change_pct)),
        cells: snapRows.map((r) => `<strong>${b.fmtPx(r.price)}</strong> <span class="${Number(r.change_pct || 0) >= 0 ? 'up-txt' : 'down-txt'}">${b.fmtPct(r.change_pct)}</span>`),
      },
      {
        label: '시간외 등락 (장후/장전)',
        bestIdx: highlightMax(snapRows.map((r) => r.post_market_pct ?? r.pre_market_pct)),
        cells: snapRows.map((r) => {
          const ev = r.post_market_pct != null ? r.post_market_pct : r.pre_market_pct;
          return ev != null ? `<span class="${ev >= 0 ? 'up-txt' : 'down-txt'}">${b.fmtPct(ev)}</span>` : '<span class="muted">—</span>';
        }),
      },
      {
        label: '시가총액 (Market Cap)',
        bestIdx: highlightMax(snapRows.map((r) => b.mcapOf(r))),
        cells: snapRows.map((r) => (b.mcapOf(r) > 0 ? b.fmtM(b.mcapOf(r)) : '—')),
      },
      {
        label: '시그널 등급',
        bestIdx: -1,
        cells: snapRows.map((r) => {
          const sg = b.v15SignalOf(r);
          return `<span class="sig-badge ${sg}">${b.v15SigMeta(sg).full}</span>`;
        }),
      },
      {
        label: '선행 PER (Forward P/E)',
        bestIdx: highlightMax(snapRows.map((r) => {
          const d = getDetail(r.ticker);
          const fp = (d.finviz_stats && d.finviz_stats.forward_pe) || r.pe;
          return fp > 0 ? fp : null;
        }), true),
        cells: snapRows.map((r) => {
          const d = getDetail(r.ticker);
          const fp = (d.finviz_stats && d.finviz_stats.forward_pe) || r.pe;
          return fp != null && Number(fp) > 0 ? `${Number(fp).toFixed(1)}x` : '<span class="muted">—</span>';
        }),
      },
      {
        label: 'TRUTHLINE 수렴주가 (괴리율)',
        bestIdx: highlightMax(snapRows.map((r) => b.upsideOf(r))),
        cells: snapRows.map((r) => {
          const fv = b.fairValueOf(r);
          const up = b.upsideOf(r);
          return fv != null
            ? `${b.fmtPx(fv)} <span class="${up >= 15 ? 'up-txt' : (up <= -15 ? 'down-txt' : 'muted')}">(${up != null ? b.fmtPct(up) : '—'})</span>`
            : '<span class="muted">—</span>';
        }),
      },
      {
        label: '월가 평균 목표가 (괴리율)',
        bestIdx: highlightMax(snapRows.map((r) => r.analyst_upside_pct)),
        cells: snapRows.map((r) => {
          const tm = r.target_mean;
          const au = r.analyst_upside_pct != null ? r.analyst_upside_pct : (tm && r.price ? ((tm - r.price) / r.price) * 100 : null);
          return tm ? `${b.fmtPx(tm)} <span class="${au >= 15 ? 'up-txt' : (au <= -10 ? 'down-txt' : 'muted')}">(${au != null ? b.fmtPct(au) : '—'})</span>` : '<span class="muted">—</span>';
        }),
      },
      {
        label: 'OpEx 단기 위치 (0 중심)',
        bestIdx: -1,
        cells: snapRows.map((r) => {
          const po = b.formatPosV15(b.posOf(r));
          return `<span class="${po.cls}" style="font-weight:700;">${po.text}</span>`;
        }),
      },
      {
        label: '직전 실적 기준선 대비',
        bestIdx: highlightMax(snapRows.map((r) => r.earnings_drift_pct)),
        cells: snapRows.map((r) => (r.earnings_drift_pct != null
          ? `<span class="${r.earnings_drift_pct >= 0 ? 'up-txt' : 'down-txt'}">${b.fmtPct(r.earnings_drift_pct)}</span>`
          : '<span class="muted">—</span>')),
      },
      {
        label: '공매도 비율 (Short Float)',
        bestIdx: -1,
        cells: snapRows.map((r) => {
          const sf = r.short_float_pct;
          return sf != null ? `<span class="${sf >= 10 ? 'down-txt' : ''}">${Number(sf).toFixed(2)}%</span>` : '<span class="muted">—</span>';
        }),
      },
      {
        label: '13F 거장 보유 / 내부자',
        bestIdx: highlightMax(snapRows.map((r) => Number(r.guru_count || 0))),
        cells: snapRows.map((r) => `거장 ${Number(r.guru_count || 0)}펀드${r.insider_cluster_buy ? ' · <span class="up-txt">클러스터 매수</span>' : ''}`),
      },
      {
        label: '차기 실적 발표 예정일',
        bestIdx: -1,
        cells: snapRows.map((r) => (r.next_earnings_date ? b.esc(r.next_earnings_date) : '<span class="muted">—</span>')),
      },
      {
        label: 'AI 교차분석 심층 리서치',
        bestIdx: -1,
        cells: snapRows.map((r) => (r.has_deep_research
          ? '<span class="tl-deep-badge">🧠 AI리서치 포함</span>'
          : '<span class="muted">기본 정량 분석</span>')),
      },
    ];

    tableBox.innerHTML = `
      <div class="table-wrap" style="margin-top:12px;">
        <table class="tl-table tl-cmp-table">
          <thead>
            <tr>
              <th style="width:190px;">비교 지표</th>
              ${snapRows.map((r, i) => `
                <th>
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                    <div style="display:flex; align-items:center; gap:7px; min-width:0;">
                      <span class="tl-cmp-dot" style="background:${COMPARE_COLORS[i]};"></span>
                      ${b.brandLogoHtml(r.ticker, 'sm')}
                      <div style="min-width:0;">
                        <strong class="mono" style="font-size:13.5px;">${b.esc(r.ticker)}</strong>
                        <div class="muted" style="font-size:10.5px; overflow:hidden; text-overflow:ellipsis; max-width:130px;">${b.esc(b.getKoPrimaryName(r.ticker) || r.name)}</div>
                      </div>
                    </div>
                    <button class="chip-btn" type="button" style="padding:2px 7px; font-size:10.5px;" onclick="window.TL.closeCompareModal(); window.TL.openQuote('${b.esc(r.ticker)}','summary')">리서치 ↗</button>
                  </div>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
            ${metricRows.map((row) => `
              <tr>
                <td class="muted" style="font-weight:600; font-size:12px;">${row.label}</td>
                ${row.cells.map((c, idx) => `<td class="mono ${row.bestIdx === idx ? 'tl-cmp-best' : ''}">${c}</td>`).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function openCompareModal(tickers, pushHash = true) {
    const modal = $('compareModal');
    if (!modal) return;
    if (Array.isArray(tickers) && tickers.length) {
      MOD_STATE.compareTickers = tickers.slice(0, 3).map((s) => String(s).trim().toUpperCase()).filter(Boolean);
    }
    MOD_STATE.compareOpen = true;
    modal.classList.add('open');
    if (pushHash && MOD_STATE.compareTickers.length) {
      history.replaceState(null, '', `#compare/${MOD_STATE.compareTickers.join(',')}`);
    }
    renderCompareBody();
  }

  function openCompareForActive() {
    const b = getBridge();
    const sym = (b && b.getState().activeQuoteTicker) || 'NVDA';
    openCompareModal(findAutoPeers(sym), true);
  }

  function closeCompareModal() {
    const modal = $('compareModal');
    if (modal) modal.classList.remove('open');
    MOD_STATE.compareOpen = false;
  }

  function setCompareSlot(idx, sym) {
    const list = MOD_STATE.compareTickers.slice(0, 3);
    while (list.length <= idx) list.push('');
    list[idx] = String(sym || '').trim().toUpperCase();
    MOD_STATE.compareTickers = list.filter(Boolean);
    if (!MOD_STATE.compareTickers.length) MOD_STATE.compareTickers = ['NVDA', 'AMD'];
    history.replaceState(null, '', `#compare/${MOD_STATE.compareTickers.join(',')}`);
    renderCompareBody();
  }

  function applyComparePreset(csv) {
    const arr = String(csv || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (arr.length) {
      MOD_STATE.compareTickers = arr.slice(0, 3);
      history.replaceState(null, '', `#compare/${MOD_STATE.compareTickers.join(',')}`);
      renderCompareBody();
    }
  }

  function shareCompare() {
    const b = getBridge();
    if (!b) return;
    const syms = MOD_STATE.compareTickers.filter(Boolean);
    b.copyShareLink(`#compare/${syms.join(',')}`, `${syms.join(' vs ')} 종목 비교`);
  }

  // ---------- 3. Weekly & Upcoming Earnings Calendar Board ----------
  function renderEarningsBoard() {
    const mount = $('earningsBoardMount');
    const b = getBridge();
    if (!mount || !b) return;
    const st = b.getState();
    const tickers = (st.snapshot && st.snapshot.tickers) || [];
    if (!tickers.length) { mount.innerHTML = ''; return; }

    const refDateStr = ((st.snapshot && st.snapshot.generated_at) || new Date().toISOString()).slice(0, 10);
    const refMs = Date.parse(refDateStr + 'T00:00:00Z');
    const heldSet = new Set((st.portfolio || []).map((p) => p.ticker));
    const watchSet = new Set(st.watchlist || []);

    const upcoming = tickers
      .map((t) => {
        if (!t.next_earnings_date) return null;
        const dt = String(t.next_earnings_date).slice(0, 10);
        const ms = Date.parse(dt + 'T00:00:00Z');
        if (isNaN(ms) || isNaN(refMs)) return null;
        const diff = Math.round((ms - refMs) / 86400000);
        if (diff < 0 || diff > MOD_STATE.earnWindow) return null;
        return { row: t, date: dt, ms, diff };
      })
      .filter(Boolean)
      .filter((x) => {
        if (MOD_STATE.earnScope === 'large') return b.mcapOf(x.row) >= 50000 || x.row.has_deep_research;
        if (MOD_STATE.earnScope === 'mine') return heldSet.has(x.row.ticker) || watchSet.has(x.row.ticker);
        if (MOD_STATE.earnScope === 'deep') return !!x.row.has_deep_research;
        return true;
      })
      .sort((a, c) => (a.diff - c.diff) || (b.mcapOf(c.row) - b.mcapOf(a.row)));

    // Group by date (up to 10 upcoming dates for crisp layout)
    const byDate = new Map();
    upcoming.forEach((item) => {
      if (!byDate.has(item.date)) byDate.set(item.date, []);
      byDate.get(item.date).push(item);
    });
    const dateGroups = Array.from(byDate.entries()).slice(0, 10);

    const scopes = [
      ['large', '대형주 ($50B+)'],
      ['all', '전체 560'],
      ['mine', '내 관심·보유'],
      ['deep', 'AI 리서치 15'],
    ];
    const windows = [
      [14, '14일'],
      [30, '30일'],
      [60, '60일'],
      [120, '전체'],
    ];

    const bodyHtml = !MOD_STATE.earnOpen
      ? ''
      : (!dateGroups.length
        ? `<div class="muted" style="padding:14px 4px; font-size:12px;">선택한 조건(${MOD_STATE.earnWindow}일 이내)에 예정된 실적 발표 종목이 없습니다. 기간을 60일 또는 전체로 넓혀 보세요.</div>`
        : `<div class="tl-earn-grid">
            ${dateGroups.map(([dt, items]) => {
              const dObj = new Date(dt + 'T12:00:00Z');
              const wk = WEEKDAYS_KO[dObj.getUTCDay()] || '';
              const dDay = items[0].diff;
              const dLbl = dDay === 0 ? 'TODAY' : `D-${dDay}`;
              return `
                <div class="tl-earn-day-card">
                  <div class="tl-earn-day-head">
                    <span class="mono" style="font-weight:800; font-size:12px;">${b.esc(dt.slice(5))} (${wk})</span>
                    <span class="badge ${dDay <= 7 ? 'amber' : 'cyan'}" style="font-size:9.5px; padding:1px 6px;">${dLbl} · ${items.length}종목</span>
                  </div>
                  <div class="tl-earn-day-list">
                    ${items.slice(0, 8).map((it) => {
                      const r = it.row;
                      const ko = b.getKoPrimaryName(r.ticker);
                      const isUp = Number(r.change_pct || 0) >= 0;
                      return `
                        <button class="tl-earn-chip" type="button" onclick="window.TL.openQuote('${b.esc(r.ticker)}','summary')" title="${b.esc(r.name)} (${b.fmtM(b.mcapOf(r))}) — 클릭 시 리서치 이동">
                          <span style="display:inline-flex; align-items:center; gap:6px; min-width:0;">
                            ${b.brandLogoHtml(r.ticker, 'sm')}
                            <strong class="mono" style="font-size:12px;">${b.esc(r.ticker)}</strong>
                            ${ko ? `<span class="muted" style="font-size:11px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:74px;">${b.esc(ko)}</span>` : ''}
                            ${r.has_deep_research ? '<span class="tl-deep-badge" style="font-size:8.5px; padding:1px 4px;">AI</span>' : ''}
                          </span>
                          <span class="mono ${isUp ? 'up-txt' : 'down-txt'}" style="font-size:11px; font-weight:700; flex-shrink:0;">${b.fmtPct(r.change_pct)}</span>
                        </button>
                      `;
                    }).join('')}
                    ${items.length > 8 ? `<div class="mono muted" style="font-size:10.5px; text-align:right; padding-top:2px;">외 +${items.length - 8}종목</div>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>`);

    mount.innerHTML = `
      <section class="tl-earn-board" id="earningsBoardSection">
        <div class="tl-earn-head">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="badge cyan">EARNINGS CALENDAR</span>
            <h3 style="margin:0; font-size:14.5px; font-weight:800;">다가오는 미국주식 실적 발표 보드 (${upcoming.length}건)</h3>
            <span class="mono muted" style="font-size:11px;">기준일 ${b.esc(refDateStr)} · 클릭 시 7-탭 종목 리서치 직행</span>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <div class="seg-group">
              ${scopes.map(([id, lbl]) => `<button class="seg-btn ${MOD_STATE.earnScope === id ? 'active' : ''}" type="button" onclick="window.TL.setEarnScope('${id}')">${lbl}</button>`).join('')}
            </div>
            <div class="seg-group">
              ${windows.map(([w, lbl]) => `<button class="seg-btn ${MOD_STATE.earnWindow === w ? 'active' : ''}" type="button" onclick="window.TL.setEarnWindow(${w})">${lbl}</button>`).join('')}
            </div>
            <button class="chip-btn" type="button" onclick="window.TL.toggleEarningsBoard()">${MOD_STATE.earnOpen ? '▲ 접기' : '▼ 펼치기'}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function openEarningsBoard(scroll = true) {
    const b = getBridge();
    MOD_STATE.earnOpen = true;
    if (b) b.switchTab('news');
    renderEarningsBoard();
    if (scroll) {
      setTimeout(() => {
        const el = $('earningsBoardSection');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  }

  // ---------- 4. Wire Public API onto window.TL ----------
  function mountExtensions() {
    if (!window.TL) return;
    window.TL.promptPwaInstall = promptPwaInstall;
    window.TL.openCompareModal = openCompareModal;
    window.TL.openCompareForActive = openCompareForActive;
    window.TL.closeCompareModal = closeCompareModal;
    window.TL.setCompareSlot = setCompareSlot;
    window.TL.applyComparePreset = applyComparePreset;
    window.TL.shareCompare = shareCompare;
    window.TL.openEarningsBoard = openEarningsBoard;
    window.TL.toggleEarningsBoard = () => { MOD_STATE.earnOpen = !MOD_STATE.earnOpen; renderEarningsBoard(); };
    window.TL.setEarnScope = (s) => { MOD_STATE.earnScope = s; MOD_STATE.earnOpen = true; renderEarningsBoard(); };
    window.TL.setEarnWindow = (w) => { MOD_STATE.earnWindow = Number(w) || 30; MOD_STATE.earnOpen = true; renderEarningsBoard(); };

    // Upgrade shareActiveQuote to use static SEO preview URL (/s/<TICKER>/) when hosted & available
    const origShareQuote = window.TL.shareActiveQuote;
    window.TL.shareActiveQuote = () => {
      const b = getBridge();
      const sym = (b && b.getState().activeQuoteTicker) || 'NVDA';
      if (MOD_STATE.seoTickerSet && MOD_STATE.seoTickerSet.has(sym)) {
        const basePath = window.location.pathname.replace(/index\.html$/i, '').replace(/\/?$/, '/');
        const seoUrl = `${window.location.origin}${basePath}s/${encodeURIComponent(sym)}/`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(seoUrl).catch(() => {});
        }
        b.showToast(`🔗 <strong>${b.esc(sym)}</strong> 전용 미리보기(SEO) 링크가 복사되었습니다!`);
        return;
      }
      if (typeof origShareQuote === 'function') origShareQuote();
    };

    const modal = $('compareModal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeCompareModal();
      });
    }
    const closeBtn = $('compareModalClose');
    if (closeBtn) closeBtn.addEventListener('click', closeCompareModal);
  }

  registerPwaAndHooks();
  mountExtensions();

  window.addEventListener('tl:ready', () => {
    mountExtensions();
    injectCloudflareAnalytics();
    loadSeoManifest();
    renderEarningsBoard();
  });
})();
