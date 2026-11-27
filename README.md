# TRUTHLINE — Complete Research Terminal & 100% Free-API Pipeline (v4)

> **TRUTHLINE** · MACRO · FUNDAMENTALS · VALUATION — *Set the Line. by JM*

최종 확정 브랜드 키트(`truthline-tokens.css` · 3노드 수직 축 SVG · `#9E2A2B` Muted Crimson · `FALSIFICATION · 가설 기각 조건`)가 적용된 **프론트엔드(`web/`)**와 139개 종목 100% 무료 API **백엔드 파이프라인(`scripts/` + GitHub Actions)**이 하나로 통합된 완성 패키지입니다.

## 1. 핵심 기능 (v4 통합 구성)
1. **시장 · 1σ · 감마(GEX) 모니터:** 4대 벤치마크(`SPY`, `QQQ`, `SOXX`, `BTC-USD` [IBIT 옵션 프록시]), 139종목 통합 스크리너(ETF/크립토 10 · 나스닥100 101 · 비나스닥100 고거래량 28), 1σ 하단+GEX 지지 중첩, 5일 30분봉 캔들/라인 차트(호버 OHLC), 행사가별 GEX 분포, 4주 밴드 리캡
2. **FALSIFICATION · 가설 기각 조건 자동 감시:** 5대 정량 기각 조건(숏감마 S1 이탈, 20일선 2일 이탈, 안전마진/1σ 과열, 매출 역성장, 내부자 대량매도)을 매일 자동 판정(`INTACT`/`WARNING`/`TRIGGERED`) + 종목별 커스텀 가설 메모(`localStorage`) 및 텔레그램 경보 연동
3. **애널리스트 목표가 · 컨센서스 & 다모다란 2단계 FCFF:** 무료 `yfinance` 목표가 분포(최저/평균/최고)·투자의견·배당수익률 + SEC XBRL 10년 재무제표 기반 다모다란 2단계 FCFF 실시간 슬라이더 & 5×5 민감도 매트릭스
4. **글로벌 거시경제 & 13F 슈퍼인베스터:** FRED 17개 지표(연준 기준금리·M2 포함), 성장×인플레 4분면 4개월 궤적, 미국 국채 수익률 곡선, 주간 거시·실적 캘린더(KST/ET), 15대 슈퍼인베스터 13F-HR 분기 변동
5. **My Truthline · 포트폴리오 리스크 분석:** 52주 시계열(날짜 정렬) 기반 **보유 종목 간 상관계수 히트맵**, **연환산 변동성**, **샤프 비율**, **최대낙폭(MDD)**, **SPY 대비 베타**, **예상 연간 배당금·배당수익률**, 단건/일괄 보유종목 입력, 레버리지/인버스 헤지 계산기, SIGMA OS / Obsidian YAML 마크다운 브릿지

## 2. 로컬 즉시 실행 & 테스트 (Windows PowerShell)
```powershell
# A) 백엔드 오프라인 단위 테스트 9종 실행 (네트워크 불필요)
.\run_local.ps1 -Mode test

# B) 8개 핵심 종목(4대 벤치마크 + 대표 주식 4종) 실제 무료 API 빠른 수집 테스트
.\run_local.ps1 -Mode quick

# C) 로컬 정적 미리보기 서버 실행 (web/ + data/ 자동 병합 -> LIVE JSON 확인, 기본 8000 포트)
.\run_local.ps1 -Mode serve
# 포트 변경 예시: .\run_local.ps1 -Mode serve -Port 8765

# D) 데모 스냅샷만으로 프론트엔드 단독 미리보기
python -m http.server 8000 --directory web

# E) 139개 전 종목 풀 수집 (주간 앵커 + SEC + 13F + DCF + FRED + 애널리스트 + 기각조건)
.\run_local.ps1 -Mode weekly

# F) 나스닥 100 구성종목 정기 리밸런싱 동기화
.\run_local.ps1 -Mode sync-ndx
```

## 3. GitHub 저장소 배포 및 Secrets (5종 전체 설정 권장, 모두 무료)
1. 기존 개인 블로그 저장소와 물리적으로 분리된 새 공개 GitHub 저장소(예: `exon6/truthline`)를 생성하고 이 폴더 전체를 `main` 브랜치에 푸시합니다. (`.gitignore`에 `.venv/`, `.cache/`, `_preview/`, `.env` 등 제외 규칙 포함)
2. `Settings -> Pages -> Source`를 **GitHub Actions**로 선택합니다.
3. `Settings -> Secrets and variables -> Actions`에 아래 5개 무료 Secret을 등록합니다. (미설정 시에도 파이프라인은 중단 없이 무료 폴백으로 완주합니다.)

| Secret 이름 | 무료 발급처 | 역할 |
| :--- | :--- | :--- |
| `SEC_USER_AGENT` | 별도 가입 불필요 | `TRUTHLINE-JM 본인메일@gmail.com` (SEC EDGAR 필수 헤더) |
| `FRED_API_KEY` | FRED (세인트루이스 연은) | 공식 JSON API 고속 수집 (미설정 시 공개 CSV 폴백) |
| `GEMINI_API_KEY` | Google AI Studio | `gemini-2.5-flash` 마감 브리핑·내러티브 생성 (미설정 시 룰 엔진 폴백, `GEMINI_MODEL` 환경변수로 모델 변경 가능) |
| `TELEGRAM_BOT_TOKEN` | Telegram `@BotFather` | 장 마감 브리핑 & 기각 경보 오토파일럿 봇 (미설정 시 발송 생략) |
| `TELEGRAM_CHAT_ID` | Telegram `@userinfobot` | 텔레그램 알림 수신 채팅방/채널 ID (미설정 시 발송 생략) |

4. `Actions` 탭에서 **`TRUTHLINE Weekly Anchor + SEC + Valuation + 13F Refresh`**를 최초 1회 수동 실행(`Run workflow`)하면 `data/`에 139종목 실데이터가 커밋되고, `Deploy TRUTHLINE to GitHub Pages` 워크플로우가 `workflow_run`으로 자동 연계되어 `https://<username>.github.io/<repo>/` 서브패스에 라이브 배포됩니다.
5. 이후 자동 스케줄:
   - **일간 시세/1σ/GEX/매크로/브리핑 (`daily_market.yml`):** 매주 화~토 오전 07:05 KST (`5 22 * * 1-5` UTC)
   - **주간 앵커/SEC/13F/DCF (`weekly_fundamentals.yml`):** 매주 토요일 오전 08:30 KST (`30 23 * * 5` UTC)
   - **GitHub Pages 배포 (`deploy_pages.yml`):** `web/**` 또는 `data/**` 푸시 및 일간/주간 파이프라인 성공 완료 시 자동 실행
