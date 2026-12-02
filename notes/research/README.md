# TRUTHLINE 주요종목 AI 종합 심층 리서치 (`notes/research/`)

이 폴더는 운영자(JM)가 선별한 복수의 외부 리서치·증권사 리포트·어닝콜 분석을 **AI로 교차분석·평균화(Synthesis)**한 공개용 심층 리서치 노트를 저장하는 공간입니다.

- **물리적 분리 원칙:** 개인 비공개 볼트(`exon6/sigma-os`)와 완전히 분리된 공개 포털 전용 폴더입니다. 여기에 넣은 파일만 `data/tickers/{TICKER}.json`과 포털 UI에 자동 반영됩니다.
- **파일 명명 규칙:** `notes/research/{TICKER}.md` (예: `NVDA.md`, `AVGO.md`, `TSLA.md`, 대문자 티커)
- **반영 방법:** 마크다운 파일을 추가·수정한 뒤 `python scripts/build_all.py --mode assemble-only`를 실행하거나 GitHub에 푸시하면 자동 파싱되어 종목 상세 최상단 **"AI 종합 심층 리서치"** 카드와 마켓 보드 `AI리서치` 배지에 즉시 노출됩니다.

## 표준 YAML Frontmatter 스키마

```yaml
---
ticker: NVDA
title: "종목명 — 외부 리서치 AI 교차분석·평균화 심층 리포트"
sources:
  - name: "출처 1 이름"
    stance: "Bullish"   # Bullish | Neutral | Bearish
    target: "$240"
    weight: "35%"
consensus_thesis: "복수 리서치의 핵심 공통 투자 논리 2~3문장 요약"
bull_case:
  - "상승 시나리오 핵심 근거 1"
  - "상승 시나리오 핵심 근거 2"
bear_case:
  - "하락/리스크 시나리오 핵심 근거 1"
  - "하락/리스크 시나리오 핵심 근거 2"
target_range:
  bear: 170
  base: 230
  bull: 280
falsification_triggers:
  - "투자 가설이 깨지는 정량 기각 조건 1"
  - "투자 가설이 깨지는 정량 기각 조건 2"
curated_by: "JM (외부 리서치 선별 · AI 교차분석 평균화)"
updated_at: "2026-12-03"
is_sample: false
---

## 교차분석 핵심 요약
(자유로운 마크다운 본문 작성)
```
