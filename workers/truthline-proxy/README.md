# TRUTHLINE 무료 Cloudflare Worker 프록시 (`workers/truthline-proxy/`)

GitHub Pages 정적 호스팅을 **완전 무료(0원·신용카드 미등록)**로 유지하면서 아래 실시간 기능을 선택적으로 활성화하는 초경량 Edge 중계 서버입니다.

- **미등록 소형주 온디맨드 조회 (`/api/quote?ticker=SOUN`)**: 기본 560종목 유니버스에 없는 미국주식·ETF·크립토도 검색 즉시 1년 일봉 차트·핵심 기술 통계·최신 뉴스를 실시간 조회 (Edge 캐시 60초).
- **장중 실시간 속보 새로고침 (`/api/news`)**: CNBC · MarketWatch · Yahoo Finance 속보를 즉시 병합 (Edge 캐시 300초).
- **장중 주요 지수·종목 시세 갱신 (`/api/quotes?tickers=SPY,QQQ,...`)**: 60초 Edge 캐시.
- **미연결 시 100% 정적 JSON 자동 폴백**: 워커를 배포하지 않거나 일시 중단되어도 포털은 기존 GitHub Pages 정적 데이터로 오류 없이 정상 작동합니다.

---

## 무료 플랜 한도 및 과금 안전장치 (`[확인됨]`)
- **일 100,000 요청 무료** (UTC 00:00 자동 리셋), 호출당 CPU 10ms, **신용카드 등록 불필요**
- 한도 초과 시 자동 과금이 아닌 **하드 스톱(차단)** 되며, 포털은 즉시 정적 JSON으로 자동 폴백합니다.
- 60~300초 Edge 캐시가 적용되어 동일 요청이 반복되어도 원본 API 부하와 CPU 사용량이 최소화됩니다.

---

## 5분 무료 배포 가이드

### 방법 A. Cloudflare 웹 대시보드 복사·붙여넣기 (설치 불필요 · 가장 쉬움)
1. [Cloudflare 무료 가입](https://dash.cloudflare.com/sign-up) (결제 카드 입력 불필요).
2. 좌측 메뉴 **Workers & Pages → Create → Create Worker** 클릭.
3. 워커 이름 `truthline-proxy` 입력 후 **Deploy** 클릭.
4. **Edit code** 버튼을 열고 이 폴더의 `worker.js` 전체 내용을 붙여넣은 뒤 **Save and Deploy** 클릭.
5. 발급된 주소(예: `https://truthline-proxy.<내계정>.workers.dev`) 뒤에 `/api/health`를 붙여 `{"ok": true}` 응답 확인.

### 방법 B. Wrangler CLI 배포 (개발자용)
```bash
cd workers/truthline-proxy
npx wrangler login
npx wrangler deploy
```

---

## TRUTHLINE 포털에 연결하기 (10초 완료)
저장소의 `config/monetization.json` 파일에서 `worker` 항목만 수정 후 커밋·푸시하면 자동 반영됩니다.

```json
"worker": {
  "enabled": true,
  "url": "https://truthline-proxy.<내계정>.workers.dev",
  "live_quotes": true,
  "live_news": true,
  "ondemand_lookup": true
}
```

> **로컬 테스트 팁:** 브라우저 개발자 도구 콘솔에서 `localStorage.setItem('tl_worker_url', 'https://truthline-proxy.<내계정>.workers.dev')` 입력 후 새로고침하면 배포 전에도 즉시 연동 테스트가 가능합니다.
