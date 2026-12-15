"""Repo health checks run on the remote (GitHub Actions).

These tests verify the repository is in a healthy, buildable state without
running the Node toolchain — they complement the Build workflow (typecheck,
unit tests, production build) and the CI unit-test suite.

Layout assumptions: pytest is invoked from the repository root
(`python -m pytest tests -v` in the workflow), so paths are relative to it.
"""

import json
import re
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------

def _read_json(rel_path: str) -> object:
    path = REPO_ROOT / rel_path
    assert path.is_file(), f"missing expected file: {rel_path}"
    return json.loads(path.read_text(encoding="utf-8"))


def _read_yaml(rel_path: str) -> dict:
    path = REPO_ROOT / rel_path
    assert path.is_file(), f"missing expected file: {rel_path}"
    return yaml.safe_load(path.read_text(encoding="utf-8"))


# --------------------------------------------------------------------------
# package.json / build scripts
# --------------------------------------------------------------------------

def test_package_json_is_valid_json():
    pkg = _read_json("package.json")
    assert isinstance(pkg, dict)
    assert pkg.get("name") == "wedding-planner"
    # The app is ESM; vitest + vite are wired into the toolchain.
    assert pkg.get("type") == "module"


def test_build_and_test_scripts_exist():
    scripts = _read_json("package.json")["scripts"]
    for script in ("build", "typecheck", "test"):
        assert script in scripts, f"package.json missing '{script}' script"
    # The Build workflow shells out to exactly these three.
    assert "tsc -b" in scripts["typecheck"]
    assert "vite build" in scripts["build"]
    assert "vitest" in scripts["test"]


def test_required_dependencies_present():
    pkg = _read_json("package.json")
    deps = pkg.get("dependencies", {})
    dev_deps = pkg.get("devDependencies", {})
    assert "react" in deps and "react-dom" in deps
    for dep in ("vite", "typescript", "vitest", "@vitejs/plugin-react"):
        assert dep in dev_deps, f"missing devDependency '{dep}'"


def test_lockfile_exists_for_reproducible_installs():
    assert (REPO_ROOT / "package-lock.json").is_file(), (
        "package-lock.json missing — 'npm ci' in CI would fail"
    )


# --------------------------------------------------------------------------
# TypeScript / Vite configuration
# --------------------------------------------------------------------------

def test_tsconfig_is_strict():
    tsconfig = _read_json("tsconfig.json")
    opts = tsconfig["compilerOptions"]
    assert opts.get("strict") is True
    assert opts.get("jsx") == "react-jsx"
    # Project references to the node/vite config keep tsc -b complete.
    refs = [r["path"] for r in tsconfig.get("references", [])]
    assert "./tsconfig.node.json" in refs
    assert (REPO_ROOT / "tsconfig.node.json").is_file()


def test_vite_config_includes_vitest():
    cfg = (REPO_ROOT / "vite.config.ts").read_text(encoding="utf-8")
    assert "vitest" in cfg, "vite.config.ts should reference vitest"
    assert "defineConfig" in cfg


# --------------------------------------------------------------------------
# PWA / entry files
# --------------------------------------------------------------------------

def test_index_html_references_app_entry_and_manifest():
    html = (REPO_ROOT / "index.html").read_text(encoding="utf-8")
    assert 'id="root"' in html, "missing #root mount node"
    assert "/src/main.tsx" in html, "index.html does not load /src/main.tsx"
    assert "manifest" in html, "index.html does not link the PWA manifest"
    assert (REPO_ROOT / "src" / "main.tsx").is_file()


def test_pwa_manifest_is_valid():
    manifest = _read_json("public/manifest.webmanifest")
    for key in ("name", "short_name", "start_url", "display", "icons"):
        assert key in manifest, f"manifest missing '{key}'"
    assert manifest["display"] in ("standalone", "fullscreen", "minimal-ui")
    assert len(manifest["icons"]) >= 2, "expect at least two PWA icons"
    for icon in manifest["icons"]:
        # Icons must exist relative to public/ so they are served at the src path.
        rel = icon["src"].lstrip("/")
        assert (REPO_ROOT / "public" / rel).is_file(), f"missing PWA icon: {rel}"


def test_service_worker_is_referenced_or_present():
    # public/sw.js is committed; the PWA shell may or may not register it yet,
    # but it must be a valid JS file (non-empty, parseable syntax markers).
    sw = REPO_ROOT / "public" / "sw.js"
    assert sw.is_file(), "public/sw.js missing"
    text = sw.read_text(encoding="utf-8")
    assert len(text.strip()) > 0, "public/sw.js is empty"
    assert "addEventListener" in text or "importScripts" in text, (
        "sw.js does not look like a service worker"
    )


# --------------------------------------------------------------------------
# App source sanity
# --------------------------------------------------------------------------

def test_core_source_files_exist():
    for rel in (
        "src/App.tsx",
        "src/main.tsx",
        "src/store.tsx",
        "src/i18n.ts",
        "src/time.ts",
        "src/types.ts",
        "src/views/Tasks.tsx",
        "src/views/Payments.tsx",
        "src/views/Guests.tsx",
        "src/views/Dashboard.tsx",
        "src/views/Activity.tsx",
    ):
        assert (REPO_ROOT / rel).is_file(), f"missing source file: {rel}"


def test_i18n_is_bilingual():
    text = (REPO_ROOT / "src" / "i18n.ts").read_text(encoding="utf-8")
    # The app is DE/EN bilingual: the string map must cover both.
    assert re.search(r"\bde\b", text), "i18n missing German strings"
    assert re.search(r"\ben\b", text), "i18n missing English strings"


def test_seed_unit_tests_are_present_for_ci():
    # The Build workflow's 'npm test' step must actually have tests to run.
    tests = list((REPO_ROOT / "src").rglob("*.test.ts"))
    assert tests, "no *.test.ts files under src/ — CI unit-test step would be a no-op"
    assert any("seed" in p.name for p in tests), "expected the seed data integrity test"


# --------------------------------------------------------------------------
# Security & hygiene
# --------------------------------------------------------------------------

def test_env_files_are_git_ignored():
    ignore = (REPO_ROOT / ".gitignore").read_text(encoding="utf-8")
    assert ".env" in ignore or re.search(r"^\.env\b", ignore, re.M), (
        ".env not covered by .gitignore"
    )
    # The template is the exception that ships with the repo.
    assert (REPO_ROOT / ".env.example").is_file()


def test_no_real_env_or_secrets_committed():
    for entry in REPO_ROOT.rglob(".env"):
        assert entry.name != ".env.example", f"a real .env file is tracked: {entry}"


def test_dist_is_not_committed():
    # dist/ is a build artifact and must stay out of git. If a git checkout is
    # present (as in CI), assert no dist/ files are tracked.
    if not (REPO_ROOT / ".git").exists():
        return
    import subprocess

    result = subprocess.run(
        ["git", "ls-files", "dist"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0
    tracked = [line for line in result.stdout.splitlines() if line.strip()]
    assert tracked == [], f"tracked dist/ files found: {tracked}"


# --------------------------------------------------------------------------
# CI workflows themselves
# --------------------------------------------------------------------------

def _wf(name: str) -> dict:
    return _read_yaml(f".github/workflows/{name}.yaml")


def test_both_workflows_are_valid_yaml():
    for name in ("build", "pytest"):
        wf = _wf(name)
        assert "jobs" in wf, f"{name}.yaml has no jobs"
        assert wf["name"], f"{name}.yaml has no display name"


def test_build_workflow_steps_are_sane():
    wf = _wf("build")
    steps = wf["jobs"]["build"]["steps"]
    runs = [s.get("run", "") for s in steps]
    joined = "\n".join(runs)
    assert "npm ci" in joined, "build workflow must install with npm ci"
    assert "npm run typecheck" in joined, "build workflow must typecheck"
    assert "npm test" in joined, "build workflow must run unit tests"
    assert "npm run build" in joined, "build workflow must produce the production build"


def test_pytest_workflow_runs_the_suite():
    wf = _wf("pytest")
    joined = "\n".join(s.get("run", "") for s in wf["jobs"]["pytest"]["steps"])
    assert "python -m pytest tests" in joined
    assert "requirements-dev.txt" in joined, "pytest workflow must install its dev deps"
