# ANTIGRAVITY HANDOFF — TRUTHLINE v9 통합 업그레이드 지시서

## v9 핵심 변경 사항
1. **인디케이터 정예화 (12종 → 6종) + SigmaRange 2종 정밀 구현:**
   - `VIX BUY & SELL Indicator` (SPY 음영 히스토리 차트 포함)
   - `SOXX × US 10Y Yield` (20D corr & β, Risk-off 동행 vs Rate-led 금리압박 레짐, 반등 X/3 · 리스크 X/2 + 음영 차트)
   - `FEAR & GREED INDEX`, `CREDIT & YIELD CURVE`, `BREADTH & 1σ REGIME`, `GAMMA & LINE INTEGRITY`
2. **Finviz 스타일 4대 메인 지수 미니영역차트(`SPY·QQQ·SOXX·BTC-USD`) + 나스닥100/전체139 스퀘어 트리맵(Treemap):**
   - 시총비례/균등 전환 + 색상 3모드(1일 등락률 / 주간 Z-Score / 다모다란 안전마진) + 클릭 시 종목 리서치 이동.
3. **시계열 내러티브 그래프 + 주요 관전 포인트 인과 흐름도 (Tab 02 > 내러티브):**
   - 국면 1~5 카드 + 미래 시나리오 팬(Bull/Base/Bear) + 주가 vs 베타 조정 지수(SPY) Canvas + 시장/알파 요인 분해 + 인과 분기 트리 SVG + 체크리스트.
4. **다모다란 2단계 FCFF 기본값 현실화 + 동적 슬라이더 + 3단 프리셋:**
   - NVDA 등 초고마진 기업 영업이익률 상한 `55%→78%`, 성장률 상한 `32%→50%`, 월가 컨센서스 50% 혼합, 동적 슬라이더 최대치 자동 확장(`max >= 85%` / `70%`), `보수(정통) / 기본(혼합) / 강세(현유지)` 원클릭 프리셋.
5. **신규 `05 · 가이드 (Guide)` 탭 + `LONG Γ` 깨짐 배지 전면 수정 (`LONG GAMMA` / `SHORT GAMMA`).**

## 실행 순서
1. `truthline-complete-v9.zip`을 `exon6/truthline` 로컬 저장소에 덮어쓴다.
2. `.\run_local.ps1 -Mode test` → `ALL 12 OFFLINE VERIFICATION TESTS PASSED!` 확인.
3. `python -m http.server 8000 --directory web` → 홈(Finviz 4대 지수·6종 인디케이터·나스닥100 트리맵), 종목 리서치(시계열 내러티브·인과 흐름도·NVDA DCF 동적 슬라이더), `05 · 가이드` 탭 확인.
4. `main` 푸시 후 GitHub Actions `Weekly Anchor + SEC + Valuation + 13F Refresh` 수동 1회 실행하여 v9 실데이터(`soxx_us10y`, `timeline_narrative`, `watchpoints`, `market_cap_m`, 현실화 DCF) 반영.
