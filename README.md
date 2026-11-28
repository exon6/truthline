# TRUTHLINE v13 — Orderblock Workbench Redesign + Dual Anchor + Convergence Target

> **TRUTHLINE** · MACRO · FUNDAMENTALS · VALUATION — *Set the Line. by JM*

## v13 전면 디자인 혁신 핵심 (CSS 부채 0 · 3-Band Pro Workbench)
1. **CSS 아키텍처 완전 재설계 (`styles.css` 바닥부터 재작성):**
   - 중복 `:root` 0건, `!important` 0건, `border-radius` 0건, 67개 난립 색상을 9개 정밀 토큰(90-7-3 법칙)으로 통합
   - `truthline-tokens.css`의 진한 고채도 초록(`#00DC7A`/`#007F43`) · 빨강(`#FF3B47`/`#D11926`) · 파랑(`#2294FF`/`#0055D4`)이 충돌 없이 100% 실제 발현
2. **48px 1단 슬림 커맨드 헤더 + 30px 상시 라이브 테이프 + `Ctrl+K` 커맨드 팔레트**
3. **홈(Tab 01) 3-Band 터미널 워크벤치 (중복 제거 · `1520px` 풀폭):**
   - 상단 컴팩트 키네틱 텔레메트리 배너 (60fps 캔버스 + AI 헤드라인 + 3대 액션 KPI: `◉ LINE LOCK` / `✕ FALSIFIED` / `Avg TL-Range`)
   - **Band A (50:50):** 4대 벤치마크 2×2 + 정예 4대 정밀 눈금 다이얼 인디케이터 2×2
   - **Band B (68:32):** Squarified 나스닥 100 히트맵 + 우측 탭 레일(`◉ 시그널` · `주간 일정` · `마감 브리핑`)
   - **Band C (풀폭 원장):** 1줄 인라인 마이크로 `TL-Range` 게이지 + 배지 다이어트(고스트 기본 · `◉ LINE LOCK` & `✕ FALSIFIED`만 솔리드 채움)
4. **2단계 프로 탐색 UX:** 1클릭 **우측 슬라이드오버 퀵 인스펙터 드로어** + 키보드 `↑↓` 고속 탐색 + 더블클릭 7-탭 풀페이지
5. **전체 퀀트 백엔드 유지 (15종 오프라인 테스트 통과):** 월간 OpEx·실적 듀얼 앵커, `TL-Range (0~100)` + `◉ ◎ ○ ✕`, TRUTHLINE 수렴주가 엔진, 3년 워크포워드 백테스트, 5분 초보자 해설서

## 직접 로컬 확인 및 GitHub 배포 (Windows PowerShell)
```powershell
.\run_local.ps1 -Mode test
python -m http.server 8000 --directory web
git add .
git commit -m "Deploy TRUTHLINE v13 (Orderblock Workbench Reset + Quick Drawer + Cmd Palette)"
git push origin main
```
