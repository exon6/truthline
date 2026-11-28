# TRUTHLINE v9 — 6종 정예 인디케이터 · 시장 트리맵 · 시계열 내러티브 · 가이드 터미널

> **TRUTHLINE** · MACRO · FUNDAMENTALS · VALUATION — *Set the Line. by JM*

## v9 핵심 업그레이드
1. **Tab 01 — 4대 지수 미니 영역 차트 · 6종 정예 시장 인디케이터 · 나스닥 100 트리맵:**
   - 60fps 키네틱 홈 히어로(`#tlHeroCanvas`, 4대 글래스 타일, 무한 마퀴, `▲ 히어로 접기` 시 `requestAnimationFrame` 완전 일시정지)
   - 최상단 4대 메인 지수(`SPY · QQQ · SOXX · BTC-USD(PROXY:IBIT)`) 녹색/적색 채움 미니 영역 차트 및 주간 `±1σ`·감마 배지(`LONG GAMMA` / `SHORT GAMMA`)
   - 6종 정예 반원형 인디케이터(`VIX BUY & SELL` + SPY 음영 차트 모달, `SOXX × US 10Y Yield` 20D `corr`/`β` + SOXX 음영 차트 모달, `FEAR & GREED`, `CREDIT & LIQUIDITY`, `BREADTH & 1σ REGIME`, `GAMMA & LINE INTEGRITY`) + `핵심 3종만 보기` 토글 + `⚙ 표시 설정`
   - 나스닥 100 / 전체 139종목 전환 스퀘어 트리맵(크기: `시총 비례 / 균등 크기`, 색상: `1일 등락률 / Z-Score / 다모다란 안전마진`, 타일 클릭 시 종목 리서치 이동)
   - 차콜 다크(`#0B0E14`/`#141923`/`#F5F7FA`/`#A7B5C9`) · 라이트(`#F6F5F1`/`#FFFFFF`/`#11151B`) 고대비 토큰 및 139종목 통합 스크리너(`/` 검색 단축키)
2. **Tab 02 — 종목 리서치 (AI 리서치 통합, `#quote/{TICKER}/{tab}`):**
   - 좌측 `248px` 고정 사이드바(곡선형 5축 스노우플레이크 · 시가총액 · 7개 수직 메뉴) + `+ 포트폴리오 추가` / `관심종목` / `Obsidian YAML 복사`
   - **시계열 내러티브 그래프 & 주요 관전 포인트 SVG 흐름도:** 5개 국면 카드 + `미래 시나리오` 12개월 Bull/Base/Bear 팬, 주가(실선) vs 베타 조정 지수(SPY 점선) Canvas, 시장(`β`)/시장 외(`α`) 요인 분해, 아코디언형 인과 분기 트리 SVG + 체크리스트, `FALSIFICATION` 가설 기각 조건
   - **현실화된 다모다란 2단계 FCFF + 동적 슬라이더 + 3단 프리셋:** 영업이익률 상한 `78%`·성장률 상한 `50%`·월가 컨센서스 `50%` 혼합, 고마진 기업 슬라이더 자동 확장(`영업이익률 max ≥ 85%`, `성장률 max ≥ 70%`, `S/C 6.0`, `ROIC max ≥ 60%`), `보수(정통) / 기본(혼합) / 강세(현유지)` 원클릭 프리셋 + 실시간 `5×5` 민감도 매트릭스
   - 종목개요, 재무제표(`IS·BS·CF` 연간/분기), IR 자료실·어닝콜, 내부자 Form 4·13F, 옵션·`1σ`·GEX(`Zero Gamma` 표기)
3. **Tab 03 — 글로벌 거시경제 · 13F 거장 보드:**
   - 성장 × 인플레이션 4분면 궤적, 미국 국채 수익률 곡선, 연준 기준금리(`FEDFUNDS`)·`M2SL` 포함 핵심 FRED 스파크라인, KST/ET 주간 캘린더, 15대 슈퍼인베스터 13F-HR 추적
4. **Tab 04 — My Truthline · 리스크 (2단 `278px` 고정 사이드바):**
   - 좌측 `278px` 고정 사이드바(총 평가액 · 수익률 · 곡선형 Portfolio Snowflake · 6개 수직 메뉴) + 우측 메인 최상단 즉시 노출 + `01 · Holdings` 차트 접기/펼치기 + 우측 인스펙터 드로어 + 52주 날짜 정렬 상관관계/MDD/12개월 배당 + 헤지 계산기 + Obsidian YAML 복사
5. **Tab 05 — `05 가이드 (Guide)`:**
   - 주간 `±1σ` 계산 예시, GEX 지지 중첩 원리, VIX/`SOXX × 10Y`/DCF/`FALSIFICATION` 해석법, 오해 금지 한계선, 6단계 탑다운 워크플로우, FAQ 아코디언

## 로컬 실행 명령어 (Windows PowerShell)
```powershell
# 1) 오프라인 단위 테스트 12종
.\run_local.ps1 -Mode test

# 2) 무료 공개 API 빠른 수집 (4대 벤치마크 + 대표 4개 주식)
.\run_local.ps1 -Mode quick

# 3) 로컬 LIVE JSON 프리뷰 서버 (web/ + data/ 동일 루트 서빙)
.\run_local.ps1 -Mode serve -Port 8765

# 4) 일간 / 주간 전체(139종목) 배치 실행
.\run_local.ps1 -Mode daily
.\run_local.ps1 -Mode weekly
```

## GitHub Actions & Secrets (100% 무료 티어)
- `SEC_USER_AGENT` (권장): `TRUTHLINE-JM your-email@example.com`
- `FRED_API_KEY` (선택): 미설정 시 FRED 공개 CSV(`fredgraph.csv`) 자동 폴백
- `GEMINI_API_KEY` (선택): 미설정 시 결정론적 룰 엔진 자동 폴백
- `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` (선택): 미설정 시 조용히 스킵
