# ANTIGRAVITY HANDOFF — TRUTHLINE v7 (Simply Wall St 스크린샷 정밀 반영)

## v7 핵심 반영 사항 (스크린샷 3장 1:1 이식)
1. **곡선형 유기적 스노우플레이크 SVG (Catmull-Rom Spline):** 뾰족한 오각형 대신 스크린샷과 동일한 부드러운 곡선 블롭 + 동심원 링 + 회전 라벨(`VALUE·FUTURE·PAST·HEALTH·DIVIDEND`) 및 점수별 차트뢰즈·골드·크림슨 컬러링.
2. **포트폴리오 대시보드 (Tab 04):**
   - 좌측 `Value Over Time` / `Performance Vs Market` 전환 + 4대 KPI(`Total Value`, `1D Returns`, `Total Returns`, `1Y Return`) + **종목별 누적 스택 영역 차트(Stacked / Combined 전환)** + `Cost basis` 기준선.
   - 우측 **Portfolio Snowflake** 카드 + 1줄 요약 + 하단 `N holdings`, `! Risk`, `★ Reward` 카운터 배지.
   - 5종 수익 분해 카드(`Unrealized Returns`, `Cost Basis`, `Estimated Dividends`, `Risk MDD/Beta`, `Weighted DCF MoS`).
   - 카드형 **Holdings 리스트**(`undervalued/overvalued` 표기) + 행 클릭 시 열리는 **우측 고정 인스펙터 드로어**(`Overview·Holding·Falsification`, `My Notes` 즉시 저장, 미니 스노우플레이크).
3. **종목 리포트 페이지 (Tab 02):**
   - 좌측 고정 사이드바(대형 곡선 스노우플레이크 + 시가총액 + 번호 매긴 수직 섹션 네비게이션).
   - 메인 영역에 **RISK ANALYSIS & REWARDS**(`!`/`★` 원형 배지), **Last Earnings Call** 카드, **Fair Value Distribution 히스토그램**(`Last Share Price` 기준선) 정식 탑재.

## 반영 및 배포 순서
1. 본 ZIP을 `exon6/truthline` 로컬 폴더에 덮어쓴다.
2. `.un_local.ps1 -Mode test` → 11종 테스트 통과 확인.
3. `python -m http.server 8000 --directory web` → Tab 01(12종 인디케이터), Tab 02(좌측 사이드바 종목 리포트), Tab 04(SWS 포트폴리오 스택 차트·우측 드로어) 확인 후 `main` 푸시.
