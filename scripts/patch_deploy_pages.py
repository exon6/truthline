"""
TRUTHLINE v15.21 // .github/workflows/deploy_pages.yml 통합 자동 패치 스크립트
기능:
  1) actions/upload-pages-artifact 버전 확인 및 v3 미만(@v1/@v2 등)이면 @v3로 자동 업그레이드
  2) actions/deploy-pages 실행 직전에 `sleep 5` (아티팩트 인덱싱 대기) 단계 자동 삽입
  3) 일일·주간 데이터 수집 워크플로우의 `name:`을 자동 추출해 `workflow_run` 자동 배포 트리거 연결
  4) 수집이 성공(conclusion == 'success')했을 때만 배포되도록 job `if:` 안전 조건 추가
  5) 수정 전 원본 자동 백업(.github/workflows_backup/) 및 YAML 구문·들여쓰기 검증 (중복 실행해도 안전)
"""

from __future__ import annotations

import re
import shutil
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
WF_DIR = ROOT_DIR / ".github" / "workflows"
BACKUP_DIR = ROOT_DIR / ".github" / "workflows_backup"

DEFAULT_UPSTREAM_WORKFLOWS = [
    "TRUTHLINE Daily Market Update (1σ · GEX · Macro · Briefing)",
    "TRUTHLINE Weekly Anchor + SEC + Valuation + 13F Refresh",
]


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
    # Basic tab check (YAML forbids leading tabs for indentation)
    for idx, ln in enumerate(text.splitlines(), start=1):
        if re.match(r"^\t+", ln):
            return False, f"YAML 들여쓰기 오류 ({idx}행에 탭 문자 포함)"
    try:
        import yaml  # type: ignore
    except Exception:
        return True, "기본 YAML 구조 검증 통과 (PyYAML 미설치)"
    try:
        parsed = yaml.safe_load(text)
        if not isinstance(parsed, dict):
            return False, "YAML 최상위 객체가 매핑(dict)이 아닙니다."
        return True, "PyYAML 구문 검증 통과"
    except Exception as exc:
        return False, f"YAML 구문 오류: {exc}"


def _find_deploy_targets(wf_dir: Path) -> tuple[list[Path], list[str]]:
    yml_files = sorted(list(wf_dir.glob("*.yml")) + list(wf_dir.glob("*.yaml")))
    deploy_files: list[Path] = []
    upstream_names: list[str] = []

    for wf in yml_files:
        txt = wf.read_text(encoding="utf-8")
        is_deploy = (
            wf.name.lower() in ("deploy_pages.yml", "deploy_pages.yaml")
            or "deploy-pages" in txt
            or "upload-pages-artifact" in txt
        )
        if is_deploy:
            deploy_files.append(wf)
        elif ("scripts/" in txt and ".py" in txt) or "build_all.py" in txt:
            wname = _extract_workflow_name(txt)
            if wname and wname not in upstream_names:
                upstream_names.append(wname)

    if not upstream_names:
        upstream_names = list(DEFAULT_UPSTREAM_WORKFLOWS)

    return deploy_files, upstream_names


def patch_deploy_pages_text(text: str, upstream_names: list[str]) -> tuple[str, list[str]]:
    changes: list[str] = []
    lines = text.splitlines()

    # ------------------------------------------------------------------
    # 1) actions/upload-pages-artifact@v3 확인 및 자동 업그레이드
    # ------------------------------------------------------------------
    found_upload = False
    out: list[str] = []
    for ln in lines:
        m_up = re.match(r"^(\s*(?:-\s*)?uses\s*:\s*actions/upload-pages-artifact@)([^\s#]+)(.*)$", ln)
        if m_up:
            found_upload = True
            prefix, ver, tail = m_up.group(1), m_up.group(2), m_up.group(3)
            m_ver = re.match(r"^v(\d+)", ver)
            if m_ver and int(m_ver.group(1)) >= 3:
                out.append(ln)
                changes.append(f"[확인 OK] actions/upload-pages-artifact@{ver} 이미 최신(@v3 이상)")
            else:
                out.append(f"{prefix}v3{tail}")
                changes.append(f"actions/upload-pages-artifact 버전 업그레이드 (@{ver} -> @v3)")
        else:
            out.append(ln)
    lines = out
    if not found_upload:
        changes.append("[참고] actions/upload-pages-artifact 단계가 파일에 없습니다 (수동 확인 권장)")

    # ------------------------------------------------------------------
    # 2) actions/deploy-pages 직전에 `sleep 5` 대기 단계 추가
    # ------------------------------------------------------------------
    joined = "\n".join(lines)
    if re.search(r"sleep\s+\d+", joined) or "Wait for artifact indexing" in joined:
        changes.append("[확인 OK] 아티팩트 인덱싱 대기(sleep) 단계 이미 존재")
    else:
        deploy_use_idx = None
        for i, ln in enumerate(lines):
            if re.search(r"uses\s*:\s*actions/deploy-pages@", ln):
                deploy_use_idx = i
                break
        if deploy_use_idx is not None:
            step_start_idx = deploy_use_idx
            step_indent = "      "
            for j in range(deploy_use_idx, -1, -1):
                ms = re.match(r"^(\s+)-\s+", lines[j])
                if ms:
                    step_start_idx = j
                    step_indent = ms.group(1)
                    break
            sleep_block = [
                f"{step_indent}- name: Wait for artifact indexing",
                f"{step_indent}  run: sleep 5",
            ]
            lines = lines[:step_start_idx] + sleep_block + lines[step_start_idx:]
            changes.append("Deploy to GitHub Pages 직전에 `sleep 5` 대기 단계 추가")
        else:
            changes.append("[참고] actions/deploy-pages 단계를 찾지 못해 sleep 5를 삽입하지 않았습니다")

    # ------------------------------------------------------------------
    # 3) `on:` 블록에 `workflow_run:` 자동 배포 트리거 추가/동기화
    # ------------------------------------------------------------------
    joined = "\n".join(lines)
    if "workflow_run:" not in joined:
        on_idx = None
        for i, ln in enumerate(lines):
            if re.match(r"^on\s*:\s*$", ln):
                on_idx = i
                break
        if on_idx is not None:
            on_end = len(lines)
            child_indent = "  "
            detected_indent = False
            for i in range(on_idx + 1, len(lines)):
                ln = lines[i]
                if not ln.strip() or ln.lstrip().startswith("#"):
                    continue
                m_ind = re.match(r"^(\s+)", ln)
                if m_ind:
                    if not detected_indent:
                        child_indent = m_ind.group(1)
                        detected_indent = True
                else:
                    on_end = i
                    break

            insert_at = on_end
            while insert_at > on_idx + 1 and not lines[insert_at - 1].strip():
                insert_at -= 1

            escaped = [n.replace('"', '\\"') for n in upstream_names]
            wf_run_block = [
                f"{child_indent}workflow_run:",
                f"{child_indent}  workflows:",
                *[f'{child_indent}    - "{n}"' for n in escaped],
                f"{child_indent}  types:",
                f"{child_indent}    - completed",
            ]
            lines = lines[:insert_at] + wf_run_block + lines[insert_at:]
            changes.append(f"`workflow_run` 자동 배포 트리거 추가 ({len(upstream_names)}개 수집 워크플로우 연결)")
        else:
            changes.append("[주의] `on:` 블록을 찾지 못해 workflow_run을 수동 확인해 주세요")
    else:
        # Ensure all detected upstream workflow names are present inside workflows:
        missing = [n for n in upstream_names if n not in joined]
        if missing:
            out = []
            added_missing = False
            for i, ln in enumerate(lines):
                out.append(ln)
                if not added_missing and re.match(r"^\s+workflows\s*:\s*$", ln):
                    m_w = re.match(r"^(\s+)workflows", ln)
                    w_ind = (m_w.group(1) if m_w else "    ") + "  "
                    for name_m in missing:
                        esc_m = name_m.replace('"', '\\"')
                        out.append(f'{w_ind}- "{esc_m}"')
                    added_missing = True
                    changes.append(f"기존 `workflow_run`에 누락된 수집 워크플로우 추가: {missing}")
            lines = out
        else:
            changes.append("[확인 OK] `workflow_run` 트리거에 일일·주간 수집 워크플로우 이미 연결됨")

    # ------------------------------------------------------------------
    # 4) 수집 성공 시에만 배포되도록 job `if:` 안전 조건 추가
    # ------------------------------------------------------------------
    joined = "\n".join(lines)
    if "github.event.workflow_run.conclusion" not in joined:
        out = []
        guard_added = 0
        for i, ln in enumerate(lines):
            out.append(ln)
            m_run = re.match(r"^(\s+)runs-on\s*:", ln)
            if m_run:
                ind = m_run.group(1)
                # Check nearby lines inside same job for an existing `if:`
                window_start = max(0, i - 6)
                window_end = min(len(lines), i + 4)
                has_if_nearby = any(
                    re.match(rf"^{re.escape(ind)}if\s*:", lines[k])
                    for k in range(window_start, window_end)
                )
                if not has_if_nearby:
                    out.append(
                        f"{ind}if: ${{{{ github.event_name != 'workflow_run' || github.event.workflow_run.conclusion == 'success' }}}}"
                    )
                    guard_added += 1
        lines = out
        if guard_added:
            changes.append(f"수집 성공 시에만 자동 배포되도록 `if:` 조건 추가 ({guard_added}개 Job)")
    else:
        changes.append("[확인 OK] `workflow_run` 성공 여부(`conclusion == 'success'`) 조건 이미 존재")

    new_text = "\n".join(lines) + ("\n" if text.endswith("\n") else "")
    return new_text, changes


def main() -> None:
    if not WF_DIR.exists():
        print(f"[ERROR] 워크플로우 폴더를 찾을 수 없습니다: {WF_DIR}")
        return

    deploy_files, upstream_names = _find_deploy_targets(WF_DIR)
    print(f"[감지된 일일·주간 수집 워크플로우] {upstream_names}")

    if not deploy_files:
        print(f"[ERROR] {WF_DIR} 안에서 deploy_pages.yml(Pages 배포 워크플로우)을 찾지 못했습니다.")
        return

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    modified = 0

    for dwf in deploy_files:
        orig = dwf.read_text(encoding="utf-8")
        patched, notes = patch_deploy_pages_text(orig, upstream_names)
        print(f"\n=== {dwf.name} ===")
        for n in notes:
            print(f"  - {n}")

        if patched != orig:
            ok, msg = _validate_yaml(patched)
            if not ok:
                print(f"  [ROLLBACK] {msg} -> 원본 유지")
                continue
            bak = BACKUP_DIR / f"{dwf.stem}.pre-v1521{dwf.suffix}"
            if not bak.exists():
                shutil.copy2(dwf, bak)
            dwf.write_text(patched, encoding="utf-8")
            modified += 1
            print(f"  [SAVED] {msg} (백업: .github/workflows_backup/{bak.name})")
        else:
            print("  [OK] 모든 항목이 이미 반영되어 있어 파일 변경 없음")

    print(f"\n완료: 총 {len(deploy_files)}개 배포 워크플로우 점검, {modified}개 수정됨.")


if __name__ == "__main__":
    main()
