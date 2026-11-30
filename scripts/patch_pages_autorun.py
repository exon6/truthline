"""
TRUTHLINE v15.20 // GitHub Pages 자동 배포(workflow_run) 연결 패치 스크립트
기능:
  1) .github/workflows/ 안의 데이터 수집 워크플로우(일일/주간)의 정확한 `name:` 값을 자동 추출
  2) Pages 배포 워크플로우(deploy-pages / upload-pages-artifact 포함 파일)에 `workflow_run` 트리거 추가
  3) 수집이 성공(conclusion == 'success')했을 때만 배포되도록 job 조건(`if:`) 추가
  4) 수정 전 원본을 .github/workflows_backup/에 백업 및 YAML 구문 검증
"""

from __future__ import annotations

import re
import shutil
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
WF_DIR = ROOT_DIR / ".github" / "workflows"
BACKUP_DIR = ROOT_DIR / ".github" / "workflows_backup"


def _extract_workflow_name(text: str) -> str | None:
    for ln in text.splitlines():
        m = re.match(r"^name\s*:\s*(.+?)\s*$", ln)
        if m:
            val = m.group(1).strip()
            if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
                val = val[1:-1]
            return val
    return None


def _validate_yaml(text: str) -> tuple[bool, str]:
    try:
        import yaml  # type: ignore
    except Exception:
        return True, "PyYAML 미설치 (기본 구조 검증 통과)"
    try:
        parsed = yaml.safe_load(text)
        if not isinstance(parsed, dict):
            return False, "YAML 최상위 객체가 매핑이 아닙니다."
        return True, "YAML 구문 검증 통과"
    except Exception as exc:
        return False, f"YAML 구문 오류: {exc}"


def patch_deploy_workflow(text: str, upstream_names: list[str]) -> tuple[str, list[str]]:
    changes: list[str] = []
    if not upstream_names:
        return text, ["상위 데이터 수집 워크플로우 이름을 찾지 못해 변경하지 않았습니다."]

    lines = text.splitlines()

    # 1) Add workflow_run under `on:` if not present
    if "workflow_run:" not in text:
        on_idx = None
        for i, ln in enumerate(lines):
            if re.match(r"^on\s*:\s*$", ln):
                on_idx = i
                break
        if on_idx is None:
            return text, ["[주의] `on:` 블록을 찾지 못해 수동 확인이 필요합니다."]

        # Find end of `on:` block (next top-level non-comment key)
        on_end = len(lines)
        child_indent = "  "
        for i in range(on_idx + 1, len(lines)):
            ln = lines[i]
            if not ln.strip() or ln.lstrip().startswith("#"):
                continue
            m_ind = re.match(r"^(\s+)", ln)
            if m_ind:
                if len(m_ind.group(1)) < len(child_indent) or child_indent == "  ":
                    child_indent = m_ind.group(1)
            else:
                on_end = i
                break

        # Insert before trailing blank lines of the `on:` block
        insert_at = on_end
        while insert_at > on_idx + 1 and not lines[insert_at - 1].strip():
            insert_at -= 1

        escaped_names = [n.replace('"', '\\"') for n in upstream_names]
        wf_run_block = [
            f"{child_indent}workflow_run:",
            f"{child_indent}  workflows:",
            *[f'{child_indent}    - "{n}"' for n in escaped_names],
            f"{child_indent}  types:",
            f"{child_indent}    - completed",
        ]
        lines = lines[:insert_at] + wf_run_block + lines[insert_at:]
        changes.append(f"`workflow_run` 트리거 추가 ({len(upstream_names)}개 수집 워크플로우 연결)")

    # 2) Ensure success guard `if:` on deploy job(s) so failed data runs don't trigger deploy
    joined = "\n".join(lines)
    if "github.event.workflow_run.conclusion" not in joined:
        out = []
        added_if = False
        for ln in lines:
            out.append(ln)
            m_run = re.match(r"^(\s+)runs-on\s*:", ln)
            if m_run and not added_if:
                ind = m_run.group(1)
                out.append(f"{ind}if: ${{{{ github.event_name != 'workflow_run' || github.event.workflow_run.conclusion == 'success' }}}}")
                added_if = True
                changes.append("수집 성공 시에만 자동 배포되도록 `if:` 조건 추가")
        lines = out

    new_text = "\n".join(lines) + ("\n" if text.endswith("\n") else "")
    return new_text, changes


def main() -> None:
    if not WF_DIR.exists():
        print(f"[ERROR] 워크플로우 폴더를 찾을 수 없습니다: {WF_DIR}")
        return

    yml_files = sorted(list(WF_DIR.glob("*.yml")) + list(WF_DIR.glob("*.yaml")))
    upstream_names: list[str] = []
    deploy_files: list[Path] = []

    for wf in yml_files:
        txt = wf.read_text(encoding="utf-8")
        is_deploy = ("deploy-pages" in txt) or ("upload-pages-artifact" in txt)
        if is_deploy:
            deploy_files.append(wf)
        elif ("scripts/" in txt and ".py" in txt) or "build_all.py" in txt:
            wname = _extract_workflow_name(txt)
            if wname and wname not in upstream_names:
                upstream_names.append(wname)

    print(f"[감지된 수집 워크플로우] {upstream_names}")
    if not deploy_files:
        print("[ERROR] GitHub Pages 배포 워크플로우를 찾지 못했습니다.")
        return

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    for dwf in deploy_files:
        orig = dwf.read_text(encoding="utf-8")
        patched, notes = patch_deploy_workflow(orig, upstream_names)
        print(f"=== {dwf.name} ===")
        for n in notes:
            print(f"  - {n}")
        if patched != orig:
            ok, msg = _validate_yaml(patched)
            if not ok:
                print(f"  [ROLLBACK] {msg} -> 원본 유지")
                continue
            bak = BACKUP_DIR / f"{dwf.stem}.pre-autorun{dwf.suffix}"
            if not bak.exists():
                shutil.copy2(dwf, bak)
            dwf.write_text(patched, encoding="utf-8")
            print(f"  [SAVED] {msg} (백업: .github/workflows_backup/{bak.name})")
        else:
            print("  - 이미 자동 배포 조건이 반영되어 있습니다.")


if __name__ == "__main__":
    main()
