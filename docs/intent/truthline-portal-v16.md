# TRUTHLINE 포털 확장 의도 및 실행 계약서 (v16 Spec Lock)

> **확정일:** 2026-12-03  
> **대상 저장소:** `exon6/truthline` (`C:\Users\SEO\Desktop\truthline-git`)  
> **상태:** 사용자 최종 확정 완료 (`reverse-prompt` / `interview-me` 프로토콜 통과)

---

## 1. 확정된 의도 (Statement of Intent)

- **목표 (Outcome & Why):**  
  단순 Finviz 클론이 아니라, **Finviz(히트맵·브레드스·스크리너·70+ 통계·내부자·선물) + SaveTicker(대량 속보 수집 → 중요 뉴스 PICK 한글 번역·1줄 요약 + 투자 캘린더) + MarketWatch/StockAnalysis(장전·장후 무버스·애널리스트 목표가 변동·종목별 뉴스·실적 서프라이즈)**의 무료 핵심을 통합하고, **핵심 주요종목에는 운영자가 선별한 외부 리서치를 AI로 교차분석·평균화한 심층 리서치**를 얹는 **한국 투자자용 공개 미국주식 정보·속보 포털**을 구축한다. 여기에 **비침해형 무료 광고 슬롯**과 **TradingView 무료 실시간 차트 제휴(Affiliate) 가입 유도**까지 결합해 외부 유입과 수익화 기반을 동시에 갖춘다.
- **주 사용자 (Who):**  
  트루스라인 채널을 통해 유입되는 외부 미국주식 투자자 (시장·종목 탐색층 + **"중요 속보 PICK만 빠르게 보는 독자층"** 모두 포함).
- **지금 하는 이유 (Why now):**  
  현재 `v15.18`은 538종목 골격은 갖췄으나 뉴스량(50건·1일 1회·상위 기사 `tickers: []` 누락), 개별 종목 뉴스(0건), Finviz급 70+ 핵심 통계, 장중 신선도, 수익화·제휴 슬롯이 미완성이라 외부 방문자가 Finviz·SaveTicker 대신 매일 재방문할 정보 밀도가 부족하다.
- **성공 기준 (Success):**  
  1. 방문자가 첫 화면(`마켓 보드`)과 독립 **`속보 · PICK`** 탭(`#news`)에서 한글 번역·요약된 중요 속보와 시장 전체를 3초 안에 파악한다.  
  2. 핵심 ~550~620종목 상세 페이지에서 **종목별 뉴스 · 70+ 핵심 통계 · 애널리스트 변동 · 분기 실적 서프라이즈 · TradingView 무료 실시간 차트(+ 제휴 가입 유도 CTA) · TRUTHLINE 고유 시그널(+ 주요종목 AI 종합 심층 리서치)**을 한 번에 확인한다.  
  3. 무료 광고 슬롯과 제휴 링크가 `config/monetization.json` 단일 설정으로 비침해형 글래스 톤을 유지하며 정상 작동한다.
- **핵심 제약 (Constraint):**  
  - **완전 무료(0원·신용카드 미등록):** GitHub Pages 정적 풀확장 + 선택형 **Cloudflare Workers 무료 티어 1개**(일 100,000요청, CPU 10ms, 초과 시 하드 스톱, 미연결 시 정적 JSON 100% 자동 폴백).  
  - **합법적 무료 소스 엄수:** 타 사이트 유료 영역·HTML 무단 스크래핑 및 ToS 위반 금지(공식 무료 RSS, Yahoo Finance, SEC EDGAR, FRED, TradingView 공식 무료 위젯, 기존 `GEMINI_API_KEY` 무료 한도만 사용).  
  - **기존 v15.13~v15.18 자산 100% 무손실 보존:** 3단계 유리(`표준` 기본), 보라빛 프리즘 2중 별표 락온, 다크 100K 성운 / 화이트 등고선+오로라, 듀얼 앵커, 다모다란 DCF, FALSIFICATION 5대 기각선, 13F, 포트폴리오, 가이드 탭 유지.  
  - **보안 및 물리 분리:** `exon6/sigma-os`(TRUTH OS) 비공개 Obsidian 볼트와 물리적 완전 분리. 광고/제휴 ID는 설정 파일에서 운영자가 직접 입력(임의/타인 ID 하드코딩 금지, `AD / 제휴 링크` 투명 고지).

---

## 2. 하지 않을 것 (Out of Scope — 비목표)

- **미국 전 종목(5,000~8,000개) 사전 DB 적재 금지:** 기본 유니버스는 **S&P 500 필수 + 핵심 인기·테마주(~550~620종목)**로 한정하며, 미등록 소형주 검색은 Cloudflare Worker 온디맨드 조회로만 보완한다.
- **회원가입 · 로그인 · 커뮤니티 게시판 · 댓글 · 실시간 푸시 알림(FCM/웹푸시) 서버 미구축.**
- **유료 실시간 Level 2 호가 및 유료 외신(Bloomberg/WSJ 등) 전문 복제 금지.**
- **침해형 팝업 / 전면 광고(UX 훼손 광고) 배제.**
- **`exon6/sigma-os`(TRUTH OS) 저장소 수정 및 비공개 볼트 직접 자동 연동 제외.**

---

## 3. 실행 계약서 (Spec Lock)

### 3-1. 핵심 구현 모듈 및 산출물
1. **뉴스·속보 엔진 (`scripts/fetch_finviz_feeds.py` 확장 + 경량 크론 워크플로우 분리):**
   - 무료 금융 RSS 15+ 매체(CNBC Markets/Tech/Earnings, Yahoo Finance, MarketWatch, Reuters/Google News 금융, Fed/SEC 8-K 속보 등) 대량 수집.
   - **회사명·영문명·한글명 → 티커 매핑 사전** 도입으로 기존 `tickers: []` 누락 해소.
   - 중요도 스코어링 → SaveTicker형 **중요 뉴스 PICK 선별** → 기존 무료 `GEMINI_API_KEY` 기반 **한글 번역 + 핵심 1줄 임팩트 요약 + 호재/악재/중립 & 티커 태그** 생성(API 미설정·한도 초과 시 결정론적 규칙 폴백).
   - GitHub Actions 경량 뉴스·선물 크론 분리(장중/주요 시간대 30~60분 주기).
2. **독립 `속보 · PICK` 탭(`#news`) + 메인 PICK 스트립 (`web/index.html`, `web/app.js`, `web/assets/css/truthline-v15.css`):**
   - 상단 독립 **`속보 · PICK`** 탭 신설: `★ 중요 PICK (한글)` / `전체 실시간 속보` / `SEC 8-K 공시` / `애널리스트 변동` / `종목별 필터`.
   - 메인 `마켓 보드`에 **콤팩트 중요 PICK 5건 스트립** 배치(기존 v15.13 히어로·히트맵 비주얼 훼손 없이 통합).
3. **Finviz + MarketWatch + StockAnalysis 무료 데이터 풀확장 (`scripts/build_all.py`, `scripts/fetch_sec_fundamentals.py` 등):**
   - 기본 유니버스: S&P 500 필수 + 핵심 인기·테마주(~550~620종목).
   - 개별 종목 JSON(`data/tickers/{TICKER}.json`) 강화: **종목별 최신 뉴스(`news`)**, **애널리스트 목표가·의견 변동(Upgrades/Downgrades)**, **분기 EPS/매출 서프라이즈(Beat/Miss)**, **Finviz급 70+ 핵심 스냅샷 테이블**(Short Float, Beta, ATR, Avg/Rel Vol, Insider/Inst Own, 52W High/Low 거리, SMA20/50/200 괴리, Perf W/M/Q/Half/Y/YTD, Earnings Date 등 무료 확보 항목 전량).
   - 장전·장중·장후 무버스(급등·급락·거래량 폭증·신고가/신저가) 및 거시·실적 투자 캘린더 고도화.
4. **선택형 무료 Cloudflare Worker (`workers/truthline-proxy/`):**
   - 무료 플랜(일 10만 요청, 1~5분 Edge 캐시) 기반 중계 워커 코드 및 5분 배포 가이드 제공.
   - 활성화 시: 장중 실시간 속보·시세 + 미등록 소형주 온디맨드 실시간 조회. 미연결 시: 정적 JSON 100% 자동 폴백.
5. **주요종목 AI 종합 심층 리서치 레이어 (`notes/research/{TICKER}.md`):**
   - 운영자가 선별한 외부 리서치들을 AI로 교차분석·평균화한 결과물 스키마(YAML 메타: `sources`, `consensus_thesis`, `bull_case`, `bear_case`, `target_range`, `falsification_triggers`, `curated_by`, `updated_at` + 마크다운 본문).
   - 파이프라인 자동 파싱 → 종목 상세 최상단 **"AI 종합 심층 리서치"** 카드 + 마켓 보드·검색 뱃지 연동.
6. **무료 광고 슬롯 + TradingView 차트 제휴 가입 유도 (`config/monetization.json`):**
   - 기존 `#tl-ad-top-banner`, `#tl-ad-quote-footer` + 신규 속보 인피드 1곳을 비침해형 글래스 슬롯으로 완성(Google AdSense / 카카오 애드핏 / 자체 채널 배너 플러그앤플레이, ID 미입력 시 깔끔한 폴백/숨김).
   - 종목 리서치 탭에 **TradingView 공식 무료 실시간 차트(Advanced Chart Widget, 다크/화이트 테마 자동 연동)** 전환 토글 + 차트 하단 **TradingView 파트너 제휴 가입 유도 CTA 카드**(`aff_id`, 제휴 혜택 문구, 증권사/툴 제휴 링크 중앙 관리, `AD / 제휴 링크` 투명 고지).

### 3-2. 확인된 기준 파일 (`[확인됨]`)
- `scripts/build_all.py`, `scripts/fetch_finviz_feeds.py`, `.github/workflows/daily_market.yml`
- `docs/DATA_CONTRACT.md`, `notes/transcripts/NVDA.md`
- `web/index.html` (`#tl-ad-top-banner`, `#tl-ad-quote-footer`), `web/app.js` (Phase 4 slot hook), `web/assets/css/truthline-v15.css` (`.tl-ad-slot`)
- 현행 데이터 실측(2026-11-30 기준): `market_snapshot.json`(538종목), `news_feed.json`(50건·상위 17건 `tickers: []`), `insider_feed.json`(120건), `futures_macro.json`(12자산), `data/tickers/{NVDA,ABBV}.json`(개별 `news` 0건)

### 3-3. 완료 검증 기준 (Done Definition)
- [ ] 무료 15+ 소스 뉴스 대량 수집 및 회사명→티커 자동 태깅(`tickers: []` 누락 해소) + 중요 PICK 한글 번역·1줄 요약·감성 태그 생성 로그 확인
- [ ] ~550~620종목 스냅샷·개별 종목 JSON의 종목별 `news`·70+ 핵심 통계·애널리스트 변동·실적 서프라이즈 및 `notes/research/` 샘플 파싱 확인
- [ ] 로컬 브라우저 실검증(다크/화이트 모드): 독립 `속보 · PICK` 탭(`#news`), 메인 PICK 5건 스트립, TradingView 실시간 차트 전환 + 제휴 가입 유도 CTA + 비침해형 광고 슬롯 토글, JS 콘솔 에러 **0건**
- [ ] `workers/truthline-proxy/` 코드 및 정적 폴백 동작 검증 + GitHub Actions 경량 크론 워크플로우 YAML 문법 검증 완료
