"""Writes findings.md for one nightly run. Uses dev detail and held-out totals only.

python -m bench.harness.findings RESULTS_DIR --totals TOTALS.json --out findings.md

The held-out side contributes its fitness and metrics totals and nothing else.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from . import score


def examples(results_dir: Path, per_code: int = 3) -> dict:
    """Per diagnostic code on first attempts: how many programs it stopped and what the model wrote there."""
    out: dict = {}
    firsts = sorted(Path(results_dir).glob("*/s*-w1.json"))
    for f in firsts:
        try:
            res = json.loads(f.read_text(encoding="utf-8"))
        except ValueError:
            continue
        for code in {d.get("code") for d in res.get("diagnostics") or []}:
            row = out.setdefault(code, {"programs": 0, "near": []})
            row["programs"] += 1
            near = next((d.get("near") for d in res["diagnostics"] if d.get("code") == code and d.get("near")), None)
            if near and near not in row["near"] and len(row["near"]) < per_code:
                row["near"].append(near)
    return {"first_attempts": len(firsts), "codes": out}


def render(dev: dict, heldout: dict | None, ex: dict | None = None, catalogue: dict | None = None) -> str:
    lines = ["# Benchmark findings", "", f"Dev fitness: {dev['fitness']}", ""]
    lines.append("| metric | dev |" + (" held-out |" if heldout else ""))
    lines.append("|---|---|" + ("---|" if heldout else ""))
    for k, v in sorted(dev["metrics"].items()):
        row = f"| {k} | {v} |"
        if heldout:
            row += f" {heldout['metrics'].get(k, '')} |"
        lines.append(row)
    if heldout:
        lines += ["", f"Held-out fitness: {heldout['fitness']} (totals only)"]
    lines += ["", "## Most common diagnostics", ""]
    diags = dev.get("top_diagnostics") or []
    lines += [f"- {code}: {n}" for code, n in diags] or ["- none"]
    if ex and ex["codes"]:
        # A model that cannot express the task replies in prose, which the compiler refuses as source:
        # the excerpt shows which it was, a broken rule or a missing feature.
        lines += ["", "## What stopped first attempts", "",
                  f"{ex['first_attempts']} first attempts. Per code: programs it stopped, its meaning, "
                  "and what the model wrote at the span (20 bytes before, 100 after).", ""]
        for code, row in sorted(ex["codes"].items(), key=lambda kv: -kv[1]["programs"]):
            lines.append(f"- {code}: {row['programs']} programs. {(catalogue or {}).get(code, '')}".rstrip())
            lines += [f"  - `{json.dumps(n)[1:-1][:160]}`" for n in row["near"]]
    return "\n".join(lines) + "\n"


def write(results_dir: Path, totals: dict | None, out: Path) -> str:
    cat_file = Path(__file__).resolve().parents[2] / "spec" / "errors.json"
    try:
        catalogue = {e["code"]: e.get("message", "") for e in json.loads(cat_file.read_text(encoding="utf-8"))}
    except (OSError, ValueError, KeyError, TypeError):
        catalogue = {}
    text = render(score.compute(results_dir), totals, examples(results_dir), catalogue)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")
    return text


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("results", type=Path)
    ap.add_argument("--totals", type=Path)
    ap.add_argument("--out", required=True, type=Path)
    a = ap.parse_args()
    totals = json.loads(a.totals.read_text(encoding="utf-8")) if a.totals else None
    write(a.results, totals, a.out)
    print(a.out)


if __name__ == "__main__":
    main()
