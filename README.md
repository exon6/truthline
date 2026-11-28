# TRUTHLINE v14 — SkillsMP × NotebookLM × Shader Reminder Editorial Research Board

> **TRUTHLINE** · MACRO · FUNDAMENTALS · VALUATION — *Set the Line. by JM*

## v14 전면 에디토리얼 리디자인 핵심
1. **SkillsMP × NotebookLM × shadcn/ui 디자인 시스템:**
   - 웜 화이트(`#FFFFFF` + 32px 미세 모눈 배경) + 연회색 둥근 카드(`20px`) 기본 테마 (다크 모드 1클릭 전환 지원)
   - **Shader Reminder 감성 유기적 메쉬 셰이더 히어로 카드** + 내부 플로팅 화이트 스냅샷 카드
   - **실제 기업 브랜드 로고 자동 적용** (`assets.parqet.com` 무료 SVG CDN + 자동 모노그램 폴백) — 로고 벤토(3×4), NotebookLM 기본 카드 보드, 테이블, 퀵 드로어, 종목 리서치 전 영역
   - **NotebookLM형 카드 보드 기본 + 1클릭 테이블형 전환 (`⊞ 카드형 / ≡ 테이블형`)**
2. **백엔드 안정화 (pandas 1.x/2.x/3.x 완전 호환):**
   - `pandas>=2.2.0,<3.0` 고정 + `_ME` 자동 분기 + `_strip_tz()` 시간대 정규화
   - **듀얼 앵커 방식 A 유지:** Anchor 1(월간 OpEx → `TL-Range 0~100`) + Anchor 2(직전 실적 기준선 대비 `%`)
