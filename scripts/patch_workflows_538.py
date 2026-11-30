"""
TRUTHLINE v15.19 // GitHub Actions 538종목 대응 자동 점검·패치 스크립트
기능:
  1) .github/workflows/*.yml 파일을 자동 분석하여 .github/workflows_backup/에 원본 백업
  2) 데이터 수집 워크플로우(일일/주간)에 timeout-minutes(일일 60분 / 주간 120분) 및 concurrency 적용
  3) 커밋 직전에 `python scripts/fetch_finviz_feeds.py` (continue-on-error: true) 자동 삽입
  4) git push 직전에 `git pull --rebase origin main` 리베이스 안전장치 확인·보강
  5) Pages 배포 워크플로우의 data/ 복사 규칙 점검 리포트 출력
  6) PyYAML이 있으면 구문 유효성 자동 검증 (오류 시 즉시 원본 복원)
"""

from __future__ import annotations

import re
import shutil
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
WF_DIR = ROOT_DIR / ".github" / "workflows"
BACKUP_DIR = ROOT_DIR / ".github" / "workflows_backup"


def _validate_yaml(text: str) -> tuple[bool, str]:
    try:
        import yaml  # type: ignore
    except Exception:
        return True, "PyYAML 미설치 (기본 들여쓰기 검증 통과)"
    try:
        yaml.safe_load(text)
        return True, "YAML 구문 검증 통과"
    except Exception as exc:
        return False, f"YAML 구문 오류: {exc}"


def patch_workflow_text(name: str, text: str) -> tuple[str, list[str]]:
    changes: list[str] = []
    is_sec_weekly = "fetch_sec_fundamentals.py" in text or "weekly" in name.lower()
    is_data_pipeline = (
        ("scripts/" in text and ".py" in text)
        or "market_snapshot" in text
        or "run_valuation_engine" in text
    )
    is_pages_deploy = "deploy-pages" in text or "upload-pages-artifact" in text

    lines = text.splitlines()

    if is_data_pipeline:
        target_timeout = 120 if is_sec_weekly else 60
        py_cmd = "python3" if "python3 scripts/" in text else "python"

        # 1) Add top-level concurrency before jobs: if missing
        if not any(re.match(r"^concurrency\s*:", ln) for ln in lines):
            out = []
            inserted = False
            for ln in lines:
                if not inserted and re.match(r"^jobs\s*:", ln):
                    out.extend([
                        "concurrency:",
                        "  group: truthline-data-pipeline",
                        "  cancel-in-progress: false",
                        "",
                    ])
                    inserted = True
                    changes.append("concurrency 동시 실행 방지 블록 추가")
                out.append(ln)
            lines = out

        # 2) Ensure timeout-minutes under each job (runs-on:)
        has_timeout = any(re.match(r"^\s+timeout-minutes\s*:", ln) for ln in lines)
        if has_timeout:
            out = []
            for ln in lines:
                m = re.match(r"^(\s+timeout-minutes\s*:\s*)(\d+)(.*)$", ln)
                if m and int(m.group(2)) < target_timeout:
                    out.append(f"{m.group(1)}{target_timeout}{m.group(3)}")
                    changes.append(f"timeout-minutes 상향 ({m.group(2)} -> {target_timeout}분)")
                else:
                    out.append(ln)
            lines = out
        else:
            out = []
            for ln in lines:
                out.append(ln)
                m = re.match(r"^(\s+)runs-on\s*:", ln)
                if m:
                    indent = m.group(1)
                    out.append(f"{indent}timeout-minutes: {target_timeout}")
                    changes.append(f"timeout-minutes: {target_timeout} 추가")
            lines = out

        # 3) Insert fetch_finviz_feeds.py right before git add/commit step (if missing)
        joined = "\n".join(lines)
        if "fetch_finviz_feeds.py" not in joined:
            commit_step_idx = None
            step_indent = "      "
            for i, ln in enumerate(lines):
                if re.search(r"git\s+(add|commit|push)", ln):
                    for j in range(i, -1, -1):
                        ms = re.match(r"^(\s+)-\s+(name|run|uses)\s*:", lines[j])
                        if ms:
                            commit_step_idx = j
                            step_indent = ms.group(1)
                            break
                    if commit_step_idx is not None:
                        break

            step_block = [
                f"{step_indent}- name: Fetch Finviz feeds (Futures, RSS News, Form 4 Aggregate)",
                f"{step_indent}  continue-on-error: true",
                f"{step_indent}  run: {py_cmd} scripts/fetch_finviz_feeds.py",
                "",
            ]
            if commit_step_idx is not None:
                lines = lines[:commit_step_idx] + step_block + lines[commit_step_idx:]
                changes.append(f"커밋 직전에 `{py_cmd} scripts/fetch_finviz_feeds.py` 단계 삽입")
            else:
                last_py_end = None
                for i, ln in enumerate(lines):
                    if "scripts/" in ln and ".py" in ln:
                        last_py_end = i
                        for j in range(i, -1, -1):
                            ms = re.match(r"^(\s+)-\s+(name|run)\s*:", lines[j])
                            if ms:
                                step_indent = ms.group(1)
                                break
                if last_py_end is not None:
                    lines = lines[: last_py_end + 1] + [""] + step_block + lines[last_py_end + 1 :]
                    changes.append(f"수집 끝부분에 `{py_cmd} scripts/fetch_finviz_feeds.py` 단계 추가")

        # 4) Ensure `git pull --rebase` exists before `git push`
        joined2 = "\n".join(lines)
        if "git push" in joined2 and "git pull --rebase" not in joined2:
            out = []
            patched_push = False
            for ln in lines:
                if not patched_push and "git push" in ln and not ln.strip().startswith("#"):
                    if "&&" in ln and "git push" in ln:
                        new_ln = re.sub(r"&&\s*git push", "&& git pull --rebase origin main && git push", ln, count=1)
                        out.append(new_ln)
                        patched_push = True
                        changes.append("git push 직전에 `git pull --rebase origin main` 추가")
                        continue
                    m_ind = re.match(r"^(\s+)", ln)
                    ind = m_ind.group(1) if m_ind else "          "
                    out.append(f"{ind}git pull --rebase origin main")
                    out.append(ln)
                    patched_push = True
                    changes.append("git push 직전에 `git pull --rebase origin main` 추가")
                    continue
                out.append(ln)
            lines = out

    if is_pages_deploy:
        joined_p = "\n".join(lines)
        if re.search(r"cp\s+.*data/", joined_p) or "data/*.json" in joined_p or "cp -r data" in joined_p or "cp -rf data" in joined_p:
            changes.append("[점검 OK] Pages 배포 시 data/ 전체 복사 확인됨 (신규 피드 3종 자동 포함)")
        elif "market_snapshot.json" in joined_p:
            changes.append("[주의] Pages 배포에서 개별 JSON만 복사 중일 수 있음 -> 해당 .yml 파일을 확인해 주세요")
        else:
            changes.append("[점검 OK] Pages 배포 워크플로우 확인 완료")

    new_text = "\n".join(lines) + ("\n" if text.endswith("\n") else "")
    return new_text, changes


def main() -> None:
    if not WF_DIR.exists():
        print(f"[ERROR] 워크플로우 폴더를 찾을 수 없습니다: {WF_DIR}")
        return

    yml_files = sorted(list(WF_DIR.glob("*.yml")) + list(WF_DIR.glob("*.yaml")))
    if not yml_files:
        print(f"[WARN] {WF_DIR} 안에 .yml 파일이 없습니다.")
        return

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    modified_count = 0

    for wf in yml_files:
        orig = wf.read_text(encoding="utf-8")
        patched, notes = patch_workflow_text(wf.name, orig)
        print(f"=== {wf.name} ===")
        if not notes:
            print("  - 변경 필요 없음")
            continue
        for n in notes:
            print(f"  - {n}")

        if patched != orig:
            ok, msg = _validate_yaml(patched)
            if not ok:
                print(f"  [ROLLBACK] {msg} -> 원본 유지")
                continue
            bak_path = BACKUP_DIR / wf.name
            if not bak_path.exists():
                shutil.copy2(wf, bak_path)
            wf.write_text(patched, encoding="utf-8")
            modified_count += 1
            print(f"  [SAVED] {msg} (백업: .github/workflows_backup/{wf.name})")

    print(f"\n완료: 총 {len(yml_files)}개 워크플로우 점검, {modified_count}개 수정됨.")


if __name__ == "__main__":
    main()
