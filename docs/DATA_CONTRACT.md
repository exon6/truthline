# TRUTHLINE v4 프론트엔드 ↔ 백엔드 JSON 데이터 계약 (`DATA_CONTRACT.md`)

`web/app.js`는 아래 7개 정적 JSON 경로를 `fetch('./data/...')`로 읽습니다. 파일이 아직 없을 때는 `web/demo_data.js`로 자동 폴백합니다.

| 파일 경로 | 갱신 주기 | 핵심 포함 데이터 |
| :--- | :--- | :--- |
| `./data/market_snapshot.json` | 매일 | 139종목 통합 스크리너(1σ·GEX·DCF·ROIC·**애널리스트 목표가/상승여력·배당률·FALSIFICATION 상태**), 4대 벤치마크(`SPY`,`QQQ`,`SOXX`,`BTC-USD`), 오늘의 시그널 보드(`falsification_alerts` 포함), 레버리지 페어 |
| `./data/tickers/{TICKER}.json` | 매일 + 주간 | 5일 30분봉, 행사가별 GEX, 4주 리캡, 10년/8분기 SEC 재무, 다모다란 DCF 기본값·민감도, **애널리스트 목표가 범위/투자의견/실적추정**, **`falsification` 5대 조건 체크리스트**, IR 공시, Form 4 내부자, 13F 거장, AI 내러티브 |
| `./data/portfolio_series.json` | 매일 | 전 종목 52주 주간 종가 시계열 (브라우저 상관계수 행렬·변동성·샤프·MDD·베타 실시간 계산용) |
| `./data/macro.json` | 매일 | FRED 17개 지표, 성장×인플레 4분면 4개월 궤적, 미국 국채 커브(현재 vs 3개월 전), VIX/DXY/금/유가 |
| `./data/calendar.json` | 매일 | 이번 주·다음 주 미국 거시 이벤트(ISO UTC → KST/ET 변환) + 커버리지 실적 발표 일정 |
| `./data/superinvestors.json` | 주간 | 15대 슈퍼인베스터 Form 13F-HR 분기별 매매 변동 |
| `./data/daily_briefing.json` | 매일 | 정량 팩트 + Gemini 2.5 Flash(또는 결정론적 룰 엔진) 장 마감 브리핑 |
