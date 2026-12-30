"""Thresholds from governance/RULES.md, path policy, and the pure merge gate (spec section 6)."""
import re
from datetime import date
from pathlib import Path

import yaml

# CONTRACTS.md "Paths and trust": only the owner may change these.
PROTECTED = (
    ".github/**", "governance/**", "agents/prompts/**", "tools/**", "toolkit/**", "bench/**",
    "audit/**", "site/**", "bin/**", "compiler/bootstrap/**", "compiler/ACTIVE", "docs/**",
    "CONTRACTS.md", "README.md", "package.json",
)

# CONTRACTS.md agent territory table, reduced to what a PR from a role may touch.
ROLE_PATHS = {
    "designer": ("rfcs/*.md", "spec/card.md"),
    "implementer": ("rfcs/*.plan.md", "spec/**", "compiler/stage0/**", "compiler/self/**",
                    "conformance/**", "stdlib/**", "examples/**"),
    "tester": ("conformance/**",),
    "user": ("examples/**",),
    "reviewer": (),
    "scribe": ("spec/CHANGELOG.md",),
    "architect": ("architecture/**",),
    "architect-weekly": ("rfcs/*.md", "rfcs/*.plan.md", "spec/**", "compiler/stage0/**",
                         "compiler/self/**", "conformance/**", "stdlib/**", "examples/**",
                         "architecture/**"),
}

EXEMPT_CLASSES = ("bugfix", "refactor", "docs")
RULING_RE = re.compile(r"^retire:\s*(\S+)\s*$", re.M)  # architecture/RULINGS.md, e.g. `retire: kernel/kc-fail-after-io`
LANGUAGE_CLASSES = ("language", "stdlib")


def load_rules(root) -> dict:
    text = (Path(root) / "governance" / "RULES.md").read_text(encoding="utf-8")
    m = re.search(r"```yaml rules\n(.*?)```", text, re.S)
    if not m:
        raise ValueError("governance/RULES.md has no ```yaml rules block")
    return yaml.safe_load(m.group(1))


def glob_match(path: str, pattern: str) -> bool:
    """`**` crosses directories, `*` does not. Whole-path match."""
    regex = re.escape(pattern).replace(r"\*\*", ".*").replace(r"\*", "[^/]*")
    return re.fullmatch(regex, path) is not None


def is_protected(path: str) -> bool:
    return any(glob_match(path, p) for p in PROTECTED)


def path_allowed(role, path: str) -> bool:
    if is_protected(path):
        return False
    return any(glob_match(path, p) for p in ROLE_PATHS.get(role or "", ()))


def retired_tests(root) -> set:
    """Conformance paths that binding rulings on main retire: the PR may delete or rewrite them (gate rule 6)."""
    p = Path(root) / "architecture" / "RULINGS.md"
    text = p.read_text(encoding="utf-8") if p.is_file() else ""
    return {f"conformance/{t}.test" for t in RULING_RE.findall(text)}


def is_exempt(change_class: str) -> bool:
    return change_class in EXEMPT_CLASSES


def _res(n, name, ok, reason=""):
    return {"rule": n, "name": name, "ok": bool(ok), "reason": reason}


def stability_ok(pr: dict, stab, window: int):
    """SPEC section 6: after self-hosting, at most one breaking change per `window` nights."""
    if not stab or not stab.get("self_hosted") or not pr.get("breaking") or not stab.get("last_breaking"):
        return True, ""
    gap = (date.fromisoformat(stab["today"]) - date.fromisoformat(stab["last_breaking"])).days
    if gap < window:
        return False, f"breaking change {gap} night(s) after {stab['last_breaking']}, window {window}"
    return True, ""


PLAN_RE = re.compile(r"rfcs/\d{4}\.plan\.md")


def evaluate_gate(ctx: dict, rules: dict) -> list:
    """Pure evaluation of gate rules 1 to 14 in order. Returns one result dict per rule.

    ctx:
      pr: {class, role, rfc_present, rfc_status, rfc_accepted_super, changed_files,
           head_sha, reviews: [{agent, verdict, sha}]}
      check_rules: {"4": bool, "5": bool, ..., "12": bool} from the check result (rules 4-12)
      check_details: {"4": str, ...} the check result's detail per rule, reported for failures
      tests_altered: bool, true when an existing conformance test was removed or changed
      bench: {fitness, baseline, conformance_output_unchanged} or None
      stability: {self_hosted, last_breaking, today} or None (see stability_ok)
    """
    pr = ctx.get("pr", {})
    cr = ctx.get("check_rules", {})
    gates = rules.get("gates", {})
    files = pr.get("changed_files", [])
    cls = pr.get("class")
    # The class is the agent's own claim. A `docs` PR that changes the compiler or the spec is a language
    # change: PR 936 merged 87 files of compiler/ and spec/ as docs, past rules 2 and 3.
    if cls == "docs" and any(f.startswith(("compiler/", "spec/")) for f in files):
        cls = "language"
    head = pr.get("head_sha")
    out = []

    def chk(n):
        return bool(cr.get(str(n)))

    def why(n):  # the sandbox check's own detail for a failed rule, so the next session can act on it
        return "" if chk(n) else str(ctx.get("check_details", {}).get(str(n), ""))[:400]

    # 1. Only allowed paths are touched.
    roles = pr.get("file_roles") or {}  # per file, from the push that last changed it
    bad = [f for f in files if not path_allowed(roles.get(f) or pr.get("role"), f)]
    out.append(_res(1, "allowed_paths", bool(files) and not bad,
                    f"refused paths: {bad}" if bad else ("no files" if not files else "")))

    # 2. Linked to an accepted RFC, or the class is exempt.
    rfc_ok = pr.get("rfc_present") and pr.get("rfc_status") in ("accepted", "implementing", "implemented")
    stab_ok, stab_why = stability_ok(pr, ctx.get("stability"), int(rules.get("stability_window_nights", 7)))
    ok2 = (is_exempt(cls) or bool(rfc_ok)) and stab_ok
    reason = "" if ok2 else (stab_why or f"rfc status {pr.get('rfc_status')!r}")
    out.append(_res(2, "rfc_linked", ok2, reason))

    # A PR touching only rfcs/NNNN.plan.md is a plan, not an implementation PR: rules 3 to 13
    # judge code and would fail on a base with no compiler yet (bootstrap deadlock).
    if files and all(PLAN_RE.fullmatch(f) for f in files):
        for n, name in ((3, "bundle_together"), (4, "compiler_builds"), (5, "conformance_passes"),
                        (6, "no_test_altered"), (7, "wasm_valid"), (8, "deterministic"),
                        (9, "token_caps"), (10, "grammar_coverage"), (11, "examples_pass"),
                        (12, "fixed_point"), (13, "bench_no_regression")):
            out.append(_res(n, name, True, "plan only"))
        # A plan is a checklist, judged when its code is reviewed. Reviewing it apart cost every RFC a
        # cycle and filled the reviewer's two slots: nine plan PRs waited on 2026-12-20.
        out.append(_res(14, "reviewer_approved", True, "plan only"))
        return out

    # 3. Spec, compiler, conformance and migration arrive together for language and stdlib.
    # A PR that only adds conformance tests is judged by rules 5 and 6: its tests must pass on the
    # compiler already on base, and rule 6 refuses any edit to an existing test. Otherwise a subtask
    # that only adds tests for an implemented part could never merge.
    if cls in LANGUAGE_CLASSES and files and all(f.startswith("conformance/") for f in files):
        out.append(_res(3, "bundle_together", True, "conformance only: judged by rules 5 and 6"))
    elif cls in LANGUAGE_CLASSES:
        need = {"spec/": "spec", "compiler/": "compiler", "conformance/": "conformance",
                "examples/": "migration"}
        missing = [lbl for pre, lbl in need.items() if not any(f.startswith(pre) for f in files)]
        out.append(_res(3, "bundle_together", not missing,
                        f"missing: {missing}" if missing else ""))
    else:
        out.append(_res(3, "bundle_together", True, "not required for class"))

    # 4 to 5: build and conformance suite. 6: no existing conformance test altered.
    out.append(_res(4, "compiler_builds", chk(4), why(4)))
    out.append(_res(5, "conformance_passes", chk(5), why(5)))
    altered = bool(ctx.get("tests_altered"))
    waived = bool(pr.get("rfc_accepted_super"))
    out.append(_res(6, "no_test_altered", not altered or waived,
                    "" if not altered or waived else "existing conformance test altered"))

    # 7 to 11 come straight from the check result.
    for n, name in ((7, "wasm_valid"), (8, "deterministic"), (9, "token_caps"),
                    (10, "grammar_coverage"), (11, "examples_pass")):
        out.append(_res(n, name, chk(n), why(n)))

    # 12 fixed point and 13 benchmark: switched off until the owner flips the gate.
    if gates.get("fixed_point"):
        out.append(_res(12, "fixed_point", chk(12), why(12)))
    else:
        out.append(_res(12, "fixed_point", True, "gate off"))

    if gates.get("bench"):
        b = ctx.get("bench") or {}
        tol = rules["bench"]["gate_tolerance"]
        if cls in ("bugfix", "refactor") and b.get("conformance_output_unchanged"):
            ok13, why = True, "exempt: conformance output unchanged"
        elif b.get("fitness") is None or b.get("baseline") is None:
            ok13, why = False, "no bench result"
        else:
            ok13 = b["fitness"] >= b["baseline"] - tol
            why = f"fitness {b['fitness']} vs baseline {b['baseline']} tol {tol}"
        out.append(_res(13, "bench_no_regression", ok13, why))
    else:
        out.append(_res(13, "bench_no_regression", True, "gate off"))

    # 14. The reviewer approved the final commit.
    approved = any(r.get("verdict") == "approve" and r.get("sha") == head
                   for r in pr.get("reviews", []))
    out.append(_res(14, "reviewer_approved", approved, "" if approved else "no approval on head"))
    return out


def gate_passes(results: list) -> bool:
    return all(r["ok"] for r in results)


def first_failure(results: list):
    return next((r for r in results if not r["ok"]), None)
