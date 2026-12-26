"""Deterministic orchestrator: decides one phase's assignments from repo state.

    python -m tools.orchestrate --phase P --out DIR

Env: RUN_DATE (YYYY-MM-DD, default today UTC), CYCLE (1-6), BASE_BRANCH (main).
Writes DIR/assignments.json and DIR/<agent>.md. Same inputs give identical bytes.
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import subprocess
from pathlib import Path

import yaml

PHASES = ("architect", "design", "vote", "implement", "review", "use", "scribe", "architect-weekly")
ARCH_PHASES = {"architect", "scribe", "architect-weekly"}  # session ids use cycle c0
USER_ROLE = "user"  # users vote from the RFC's Summary and Examples only (see _vote_block)
USER_SECTIONS = ("summary", "examples")
DIFF_CAP = 60000
TESTER_CAP = 6000  # characters of a tester's proposed cases passed to the implementer
RFC_CAP = 80000  # display bound only; designers are asked to stay under 25,000 characters

FOUNDING = (
    {"slug": "name", "title": "The language name", "class": "language"},
    {"slug": "lexical-syntax", "title": "Lexical structure and core syntax", "class": "language"},
    {"slug": "kernel", "title": "Kernel: integers, booleans, bindings, functions, conditionals, loops, text output", "class": "language"},
    {"slug": "diagnostic-style", "title": "Diagnostic style", "class": "language"},
)
COUPLED = {"lexical-syntax": "kernel", "kernel": "lexical-syntax"}
FOUNDING_SLUGS = {f["slug"] for f in FOUNDING}


def _base(slug):
    return re.sub(r"-v\d+$", "", slug or "")

DEAD = ("rejected", "withdrawn", "lapsed", "superseded")
TOY = {"slug": "toy-print", "title": "Toy print", "class": "language"}

# Self-hosting readiness checklist (spec section 9). An item is done when an implemented RFC
# title or slug matches its pattern. Keyword matching is a deliberate shortcut.
CHECKLIST = (
    ("integers-booleans-bytes", r"\b(kernel|integer|bool|byte)"),
    ("input", r"\b(input|stdin)"),  # every benchmark task reads standard input; nothing else is usable without it
    ("text", r"\b(text|string)"),
    ("arrays-buffers", r"\b(array|buffer)"),
    ("records-variants", r"\b(record|variant|union|match)"),
    ("functions-failure", r"\b(function|recursion|failure)"),
    ("modules", r"\bmodule"),
    ("maps", r"\b(map|assoc)"),
    ("file-args-exit", r"\b(file|argument|exit)"),
)

CLI_DOC = """\
glyphc check <file>                 Parse and check. Diagnostics to stderr as JSON Lines. Exit 0 clean, 1 on errors.
glyphc build <file> -o <out.wasm>   Check, then emit a WebAssembly module.
glyphc run <file> [args]            Build and run the program.
glyphc fmt <file> [--check]         Canonical formatting.
glyphc explain <code>               Print the diagnostic catalogue entry.
glyphc --version                    Compiler and spec version.
"""

SUBTASK_RE = re.compile(r"^- \[( |x|X)\] (?:\d+\.\s*)?(.+)$", re.M)


def canon(obj) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def milestone_no(rules: dict) -> int:
    return int(re.sub(r"\D", "", str(rules.get("milestone", "M0"))) or 0)


def by_num(keys):
    return sorted(keys, key=lambda k: int(k))


def parse_plan(text: str) -> list[tuple[int, bool, str]]:
    return [(i + 1, m.group(1).strip().lower() == "x", m.group(2).strip()) for i, m in enumerate(SUBTASK_RE.finditer(text))]


def next_subtask(text: str) -> tuple[int, str] | None:
    for idx, done, text_ in parse_plan(text):
        if not done:
            return idx, text_
    return None


def escalation_items(state: dict, rules: dict) -> list[dict]:
    limit = int(rules.get("escalation_failures", 3))
    found: dict[tuple[str, int], dict] = {}
    prs = state.get("prs", {})
    for e in state.get("escalations", []) or []:  # state records are {seq, subject, data}
        d = e.get("data") or {}
        if d.get("kind") != "subtask_stuck":  # e.g. open_refused concerns no subtask
            continue
        rfc = d.get("rfc") or (prs.get(str((e.get("subject") or {}).get("pr"))) or {}).get("rfc")
        if not rfc:
            continue
        found[(str(rfc), int(d.get("subtask") or 0))] = {
            "rfc": str(rfc), "subtask": int(d.get("subtask") or 0),
            "notes": f"{d.get('failures', '?')} failed gate runs"}
    for pn in by_num(prs):
        p = prs[pn]
        for k in by_num(p.get("subtask_failures", {}) or {}):
            count = int(p["subtask_failures"][k])
            if count >= limit and p.get("rfc"):
                key = (str(p.get("rfc")), int(k))
                found.setdefault(key, {"rfc": key[0], "subtask": key[1], "notes": f"{count} failed sessions"})
    sizes = state.get("noop_size", {}) or {}
    for key in sorted(state.get("noops", {}) or {}):  # subtask sessions that changed nothing
        count = int(state["noops"][key])
        rfc, sub = key.split(":")
        size = int(sizes.get(key, 0))
        if count >= limit:
            # Size refusals mean the plan line is too big: the planner splits it (plan_implement), and only
            # past 2*limit refusals, when the split did not help, does the designer get it as before.
            found.setdefault((rfc, int(sub)), {"rfc": rfc, "subtask": int(sub),
                "notes": f"{size} sessions refused for size" if size else f"{count} sessions made no change",
                **({"size": True} if size and count < 2 * limit else {})})
    return [found[k] for k in sorted(found, key=lambda k: (int(k[0] or 0), k[1]))]


def not_working(repo, rules) -> str:
    """'' when the last benchmark run shows a working language (or there is none yet), else the reason.

    Working first: while few first attempts pass, a new feature is not what the language lacks, so
    designers fix what the findings name, and the backlog pause does not hold a fix back.
    """
    runs = sorted(p for p in repo.list("audit/bench") if p.endswith("/dev.json"))
    try:
        pass1 = float(json.loads(repo.read(runs[-1]))["metrics"]["pass1"])
    except (IndexError, TypeError, ValueError, KeyError):
        return ""
    floor = float((rules.get("bench") or {}).get("working_pass1", 0))
    if pass1 >= floor:
        return ""
    return (f"Working first: {pass1:.0%} of benchmark programs pass on the first attempt, below the floor of "
            f"{floor:.0%} (`bench.working_pass1`). Propose the one RFC that removes the largest cause of failure "
            "in the findings below: a rule models break, a feature the tasks need and the language lacks, or "
            "something the card leaves unsaid. Name the code and its count in Motivation. Nothing else is "
            "proposed until the floor is met.")


def focus_for(state: dict, index: int, repo=None, rules=None) -> str:
    if repo is not None and (why := not_working(repo, rules or {})):
        return why
    done = [r for r in state.get("rfcs", {}).values() if r.get("status") == "implemented"]
    missing = [name for name, pat in CHECKLIST
               if not any(re.search(pat, f"{r.get('title', '')} {r.get('slug', '')}", re.I) for r in done)]
    if missing:
        item = missing[index % len(missing)]
        return f"Readiness checklist (spec section 9): propose an RFC for the item `{item}`. Items still open: {', '.join(missing)}."
    return "Every readiness item has an implemented RFC. Propose from the benchmark findings and user issues below."


class Repo:
    """Read-only view of the repo at BASE. Tests substitute an in-memory fake."""

    def __init__(self, root: Path, base: str):
        self.root, self.base = Path(root), base

    def read(self, rel: str) -> str | None:
        p = self.root / rel
        return p.read_text(encoding="utf-8") if p.is_file() else None

    def read_ref(self, branch: str, rel: str) -> str | None:
        """File text on a branch, for RFCs and plans not yet merged. None when absent."""
        for ref in (f"origin/{branch}", branch):
            r = subprocess.run(["git", "-C", str(self.root), "show", f"{ref}:{rel}"],
                               capture_output=True, text=True, timeout=120)
            if r.returncode == 0:
                return r.stdout
        return None

    def list(self, rel: str) -> list[str]:
        base = self.root / rel
        if not base.is_dir():
            return []
        out = []
        for dp, dns, fns in os.walk(base):
            dns.sort()
            out += [str((Path(dp) / f).relative_to(self.root)) for f in fns]
        return sorted(out)

    def diff(self, branch: str) -> str | None:
        for ref in (f"origin/{branch}", branch):
            try:
                r = subprocess.run(["git", "-C", str(self.root), "diff", f"{self.base}...{ref}"],
                                   capture_output=True, text=True, timeout=120)
            except (OSError, subprocess.SubprocessError):
                return None
            if r.returncode == 0:
                return r.stdout[:DIFF_CAP]
        return None


def rfc_path(num: str, rfc: dict) -> str:
    return f"rfcs/{num}-{rfc['slug']}.md"


def _rfc_raw(repo, num: str, rfc: dict) -> str | None:
    text = repo.read(rfc_path(num, rfc))
    if text is None and rfc.get("branch"):
        text = repo.read_ref(rfc["branch"], rfc_path(num, rfc))
    return text


def rfc_text(repo, num: str, rfc: dict) -> str:
    text = _rfc_raw(repo, num, rfc)
    if text is None:
        return f"(RFC {num} is not on {repo.base} yet; branch {rfc.get('branch')})"
    return text if len(text) <= RFC_CAP else text[:RFC_CAP] + f"\n\n[orchestrator: RFC cut at {RFC_CAP} characters]\n"


def user_sections(text: str) -> str:
    """Only the `## Summary` and `## Examples` sections of an RFC. Text before the first heading is dropped."""
    out, keep = [], False
    for line in text.splitlines():
        if line.startswith("## "):
            keep = line[3:].strip().lower() in USER_SECTIONS
        if keep:
            out.append(line)
    return "\n".join(out)


def rfc_block(repo, num: str, rfc: dict) -> str:
    return (f"### RFC {num}: {rfc.get('title')} (slug {rfc.get('slug')}, class {rfc.get('class')}, "
            f"status {rfc.get('status')})\n\n{rfc_text(repo, num, rfc)}\n")


def owner_briefs(repo) -> list[dict]:
    """governance/BRIEFS.yml: RFCs the owner asks for by name. Evidence and a question, never a design."""
    text = repo.read("governance/BRIEFS.yml")
    if not text:
        return []
    doc = yaml.safe_load(text) or {}
    return [b for b in (doc.get("briefs") or []) if isinstance(b, dict) and b.get("slug") and b.get("title")]


def unbuilt(rfcs: dict) -> list[str]:
    """Accepted RFCs with no implementation merged yet."""
    return [n for n in by_num(rfcs) if rfcs[n]["status"] in ("accepted", "implementing")]


def findings_text(repo) -> str:
    runs = [p for p in repo.list("audit/bench") if p.endswith("/findings.md")]
    if not runs:
        return "(no benchmark findings yet)"
    return repo.read(runs[-1])[:8000]


def overfit_note(repo) -> str:
    """Only when the audit log holds an overfit_warning: tells designers to favour general changes."""
    for line in (repo.read("audit/events.jsonl") or "").splitlines():
        try:
            e = json.loads(line)
        except ValueError:
            continue
        if isinstance(e, dict) and e.get("type") == "overfit_warning":
            return ("\n\nWARNING: dev fitness has exceeded held-out fitness by more than the limit for "
                    "several nights. Prefer changes that generalise, not ones tuned to the dev tasks.")
    return ""


def roadmap_top(repo) -> str:
    text = repo.read("architecture/ROADMAP.md")
    return "\n".join(text.splitlines()[:40]) if text else "(no roadmap yet)"


def is_blocked(text: str) -> bool:
    """A plan line that says it waits on something. `BLOCKED` in capitals counts anywhere in the line: RFC 0117
    line 12 said "... BLOCKED until the architect decides" mid-line, so it was handed out as ordinary work and
    six sessions on 20 Dec 2026 changed nothing, while the architect was never asked."""
    return bool(re.search(r"\bBLOCKED\b", text) or re.search(r"\bblocked by\b", text, re.I))


def awaits_architect(repo, n: str, idx: int, text: str) -> bool:
    """A BLOCKED plan line that waits on the architect and has no ruling yet. Implementers re-checked RFC 0109
    line 22 ("until the architect confirms") 25 times on 5 to 7 Dec 2026 and its designer revised the RFC six
    times, while the architect was never told. The ruling's heading names `RFC <n> subtask <k>`."""
    return bool(is_blocked(text) and re.search(r"\barchitect\b", text, re.I)
                and f"RFC {n} subtask {idx}" not in (repo.read("architecture/RULINGS.md") or ""))


def rulings_block(repo) -> str:
    """architecture/RULINGS.md, the binding architect rulings, for implementer and designer bodies."""
    text = repo.read("architecture/RULINGS.md")
    return f"## Architect rulings (binding)\n{text[-6000:]}\n\n" if text else ""


def issues_text(state: dict, limit: int = 20) -> str:
    """Open issues, newest first (the oldest ones used to fill the list for ever)."""
    rows = [f"- #{n} {i.get('title')}" for n, i in sorted(state.get("issues", {}).items(), key=lambda kv: -int(kv[0]))
            if i.get("status") == "open"]
    return "\n".join(rows[:limit]) or "(no open issues)"


class Asg:
    def __init__(self, agent: str, phase: str, kind: str, body: str, **header):
        self.agent, self.phase, self.body = agent, phase, body
        self.header = {"agent": agent, "phase": phase, "kind": kind}
        self.header.update({k: v for k, v in header.items() if v is not None})

    @property
    def kind(self):
        return self.header["kind"]


def _roles(roster, role):
    return [a["id"] for a in roster if a.get("role") == role]


def _voters(roster):
    return [a["id"] for a in roster if a.get("votes")]


def _vote_block(repo, n: str, r: dict, user: bool) -> str:
    if not user:
        return rfc_block(repo, n, r)
    # A user judges from the title and the Summary and Examples; the design body stays with designers.
    text = user_sections(_rfc_raw(repo, n, r) or "")[:RFC_CAP].strip()
    return f"### RFC {n}: {r.get('title')} (class {r.get('class')})\n\n{text}\n"


def _open_pr(prs, n: str, *, subtask: bool) -> str | None:
    """Open PR for RFC n: the plan PR (subtask False) or the implementation PR that subtasks accumulate into."""
    for pn in by_num(prs):
        p = prs[pn]
        if str(p.get("rfc")) == n and p.get("status") == "open" and (p.get("subtask") is not None) == subtask:
            return pn
    return None


def _founding_impl_pr(prs, rfcs) -> str | None:
    """Lowest-numbered open subtask PR of a founding RFC: all founding families share that one PR."""
    for pn in by_num(prs):
        p = prs[pn]
        r = rfcs.get(str(p.get("rfc")))
        if (p.get("status") == "open" and p.get("subtask") is not None and r and r.get("status") not in DEAD
                and _base(r["slug"]) in FOUNDING_SLUGS):
            return pn
    return None


def plan_design(ctx) -> list[Asg]:
    st, rules, repo, live = ctx.state, ctx.rules, ctx.repo, ctx.live
    rfcs = st.get("rfcs", {})
    designers = _roles(ctx.roster, "designer")
    open_ = [n for n in by_num(rfcs) if rfcs[n]["status"] in ("discussion", "voting")]
    slugs = {r["slug"] for r in rfcs.values()}
    per_designer = {d: sum(1 for n in open_ if rfcs[n]["author"] == d) for d in designers}
    slots = int(rules.get("max_open_rfcs", 5)) - len(open_)
    cap_each = int(rules.get("max_open_rfcs_per_designer", 2))
    out: dict[str, Asg] = {}
    opened: dict[str, list] = {}  # designer -> [(spec, why)]; one assignment can carry two opens

    def can(d):  # capacity left for this designer
        return slots > 0 and per_designer[d] < cap_each

    def free(d):  # no assignment yet this phase
        return d not in out and d not in opened

    def open_rfc(d, spec, why):
        nonlocal slots
        slots -= 1
        per_designer[d] += 1
        opened.setdefault(d, []).append((spec, why))

    for e in ctx.escalations:  # escalated subtasks go back to the RFC's designer (not size: a designer cannot fix that)
        r = rfcs.get(e["rfc"])
        if e.get("size"):
            continue
        if r and r["author"] in designers and r["author"] not in out and r["status"] in ("accepted", "implementing"):
            out[r["author"]] = Asg(r["author"], "design", "revise", (
                f"Implementers could not build subtask {e['subtask']} of RFC {e['rfc']} as specified.\n"
                f"Failure notes: {e['notes']}\n\nRevise the RFC so it is implementable, then return `revise_rfc`.\n\n"
                + rulings_block(repo) + rfc_block(repo, e["rfc"], r)), rfc=e["rfc"], subtask=e["subtask"])

    founding_pending = False
    if live:
        for k, spec in enumerate(FOUNDING):
            tries = [n for n in by_num(rfcs) if re.fullmatch(re.escape(spec["slug"]) + r"(-v\d+)?", rfcs[n]["slug"])]
            if not any(rfcs[n]["status"] in ("accepted", "implementing", "implemented") for n in tries):
                founding_pending = True
            if any(rfcs[n]["status"] not in DEAD for n in tries):
                continue
            why = "Founding RFC: assigned by the orchestrator. Keep it to the minimum the kernel needs."
            if tries:  # a rejected founding RFC comes back as a new attempt that answers its objections
                last = rfcs[tries[-1]]
                objections = "\n".join(f"- {a} ({v['vote']}): {v.get('rationale', '')}"
                                       for a, v in sorted(last.get("votes", {}).items()) if v["vote"] != "approve")
                spec = {**spec, "slug": f"{spec['slug']}-v{len(tries) + 1}"}
                if last["status"] == "superseded":  # owner ruling, not a vote: say why, there are no objections
                    why += ("\n\nThe owner superseded the accepted RFC because it broke the constitution's purpose "
                            "clause and principles 1 and 8: only language models read and write this language. "
                            "Redesign for the fewest tokens to generate and parse, measured with the tokeniser: no "
                            "line break, indentation or space that the grammar does not need (statements and blocks "
                            "must not depend on newlines), the shortest unambiguous keywords and built-in names "
                            "instead of full words, no optional forms, no sugar. Keep it unambiguous. This RFC "
                            "replaces the syntax now on main; its implementation rewrites the existing grammar, "
                            "example and conformance test.")
                    if spec["slug"].startswith("diagnostic-style"):
                        why += ("\n\nFor diagnostics that means: no prose `message`, no field derivable from "
                                "another (line and column follow from byte offsets), nothing a model does not "
                                "need to repair the code. The gate reads JSON Lines on stderr and only the keys "
                                "`code`, `span.start`, `span.end`, `fix.span` and `fix.replacement`; keep those "
                                "names and shapes, everything else may go. A missing `severity` means error.")
                    why += premise_findings(repo, tries[-1])
                why += (f"\n\nAttempt {len(tries) + 1}. RFC {tries[-1]} (`rfcs/{tries[-1]}-{last['slug']}.md`) was "
                        f"{last['status']}. Keep what voters accepted and fix every objection:\n{objections or '- (none recorded)'}")
            base = spec["slug"].split("-v")[0] if re.search(r"-v\d+$", spec["slug"]) else spec["slug"]
            if base in COUPLED:  # lexical syntax and kernel must agree: one author writes both, or reads the other
                other = COUPLED[base]
                live_other = [n for n in by_num(rfcs) if re.fullmatch(re.escape(other) + r"(-v\d+)?", rfcs[n]["slug"])
                              and rfcs[n]["status"] not in DEAD]
                if live_other:
                    why += ("\n\nIt must be buildable together with the open RFC below. Use its tokens, codes and "
                            "rules; do not redefine them.\n\n" + rfc_block(repo, live_other[-1], rfcs[live_other[-1]]))
                pair = next((d for d, items in opened.items()
                             if any(sp["slug"].startswith(other) for sp, _ in items)), None)
                if pair and can(pair):
                    open_rfc(pair, spec, why + "\n\nYou also write the other founding RFC in this session: "
                             "make the two consistent.")
                    continue
            for j in range(len(designers)):  # round robin from the founding index
                d = designers[(k + j) % len(designers)]
                if can(d) and d not in out:
                    open_rfc(d, spec, why)
                    break
    elif TOY["slug"] not in slugs and designers and can(designers[0]) and free(designers[0]):
        open_rfc(designers[0], TOY, "Milestone M1 dry run: write the smallest RFC that a scripted toy language can implement.")

    # Owner briefs: an RFC the owner asks for by name, with the evidence. Exempt from the backlog
    # pause below, because a brief usually amends an accepted RFC before it is built, which is the
    # cheap moment. A brief is dropped after brief_max_attempts rejections: the vote stands.
    if live and not founding_pending:
        max_live = int(rules.get("brief_max_open", 2))
        max_tries = int(rules.get("brief_max_attempts", 3))
        briefs = owner_briefs(repo)
        fams = {b["slug"] for b in briefs}
        live_briefs = sum(1 for r in rfcs.values() if _base(r["slug"]) in fams and r["status"] in ("discussion", "voting"))
        for k, b in enumerate(briefs):
            if live_briefs >= max_live:
                break
            tries = [n for n in by_num(rfcs) if _base(rfcs[n]["slug"]) == b["slug"]]
            if any(rfcs[n]["status"] not in DEAD for n in tries):
                continue  # open, accepted or built
            rejected = [n for n in tries if rfcs[n]["status"] == "rejected"]
            if len(rejected) >= max_tries or any(rfcs[n]["status"] in ("withdrawn", "superseded") for n in tries):
                continue
            spec = {"slug": b["slug"] if not tries else f"{b['slug']}-v{len(tries) + 1}",
                    "title": b["title"], "class": b.get("class", "language")}
            why = ("Owner brief. The owner supplies evidence and a question; the design and the vote are the "
                   "team's. Make this one decision and nothing else.\n\n" + str(b.get("brief", "")).strip())
            if b.get("amends"):
                why += "\n\nAmends: " + ", ".join(f"RFC {a}" for a in b["amends"]) + ". Name them in the RFC."
            if rejected:
                last = rfcs[rejected[-1]]
                objections = "\n".join(f"- {a} ({v['vote']}): {v.get('rationale', '')}"
                                       for a, v in sorted(last.get("votes", {}).items()) if v["vote"] != "approve")
                why += (f"\n\nAttempt {len(tries) + 1} of {max_tries}. RFC {rejected[-1]} was rejected. Keep what "
                        f"voters accepted and fix every objection:\n{objections or '- (none recorded)'}")
            for j in range(len(designers)):
                d = designers[(k + j) % len(designers)]
                if can(d) and d not in out:
                    open_rfc(d, spec, why)
                    live_briefs += 1
                    break

    for d, items in opened.items():
        body = "\n\n---\n\n".join(
            f"Open a new RFC: title `{s['title']}`, slug `{s['slug']}`, class `{s['class']}`.\n"
            f"Write `rfcs/draft-{s['slug']}.md` with every required template section, then return "
            f"`open_rfc` with `file` set to that path.\n\n{why}\n" for s, why in items)
        out[d] = Asg(d, "design", "open", body, slugs=[s["slug"] for s, _ in items])

    any_open = any(rfcs[n]["status"] in ("discussion", "voting") for n in rfcs) or bool(opened)
    # Nothing new until the founding RFCs are accepted and a compiler is on main to try ideas against
    # (spec/grammar.peg arrives with the first implementation merge).
    # Nor while accepted RFCs wait to be built: 98 RFCs were decided in the first week against a
    # compiler that ran one program, and most were rejected for leaning on text that did not exist.
    # "Working first" used to lift this pause: 17 accepted RFCs then waited, two of them the same change
    # (0119, 0121) and three on text, while seven had been built in a month. A fix nobody builds fixes nothing.
    backlog_full = len(unbuilt(rfcs)) >= int(rules.get("max_unbuilt_rfcs", 4))
    if (live and not any_open and not founding_pending and not backlog_full
            and repo.read("spec/grammar.peg") is not None):
        for i, d in enumerate(designers):
            if free(d) and can(d):
                out[d] = Asg(d, "design", "propose", (
                    f"No RFC is open. {focus_for(st, i, repo, rules)}\n\n"
                    f"## Benchmark findings\n{findings_text(repo)}{overfit_note(repo)}\n\n## Open user issues\n{issues_text(st)}\n\n"
                    f"## Roadmap (top)\n{roadmap_top(repo)}\n\n{superseded_on_premise(repo, rfcs)}"
                    "Propose one RFC grounded in a finding or issue. Cite it in the Motivation section."))

    discussion = [n for n in open_ if rfcs[n]["status"] == "discussion"]
    for i, d in enumerate(designers):
        if not free(d):
            continue
        cands = [n for n in discussion if rfcs[n]["author"] != d]
        if cands:
            n = cands[i % len(cands)]
            out[d] = Asg(d, "design", "comment", (
                f"Comment on an open RFC. Give one concrete comment through `comment` with target `{{\"rfc\": \"{n}\"}}`. "
                "Say what you would cut before adding anything.\n\n" + rfc_block(repo, n, rfcs[n])), rfc=n)
    return [out[d] for d in designers if d in out]


def premise_findings(repo, n) -> str:
    """The owner's token-premise findings for superseded RFC `n`, or ''."""
    text = repo.read(f"governance/premise/{n}.md")
    return f"\n\nThe owner's measured findings on RFC {n}; fix each one:\n\n{text.strip()}" if text else ""


def superseded_on_premise(repo, rfcs) -> str:
    """Findings of superseded non-founding RFCs that no later RFC of the same base has replaced."""
    out = []
    for n in by_num(rfcs):
        r = rfcs[n]
        base = re.sub(r"-v\d+$", "", r["slug"])
        if r["status"] != "superseded" or base in FOUNDING_SLUGS or not repo.read(f"governance/premise/{n}.md"):
            continue
        if any(m > n and re.sub(r"-v\d+$", "", rfcs[m]["slug"]) == base and rfcs[m]["status"] not in DEAD for m in rfcs):
            continue
        out.append(f"RFC {n} (`{r['slug']}`) was superseded on the token premise; a replacement may be proposed as "
                   f"`{base}-v{len([m for m in rfcs if re.sub(r'-v[0-9]+$', '', rfcs[m]['slug']) == base]) + 1}`."
                   + premise_findings(repo, n))
    return ("## Superseded on the token premise\n" + "\n\n".join(out) + "\n\n") if out else ""


def plan_vote(ctx) -> list[Asg]:
    rfcs = ctx.state.get("rfcs", {})
    voting = [n for n in by_num(rfcs) if rfcs[n]["status"] == "voting"]
    users = set(_roles(ctx.roster, USER_ROLE))
    out = []
    for a in _voters(ctx.roster):
        pending = [n for n in voting if rfcs[n]["author"] != a and a not in rfcs[n].get("votes", {})]
        if pending:
            body = "Cast one vote per RFC with `vote` (approve, reject or abstain) and a rationale.\n\n" + "\n".join(
                _vote_block(ctx.repo, n, rfcs[n], a in users) for n in pending)
            out.append(Asg(a, "vote", "vote", body, rfc=pending[0], rfcs=pending))
    return out


def _latest_check(events, pr: str, sha):
    found = None
    for ev in events:
        if ev.get("type") == "check_run" and str((ev.get("subject") or {}).get("pr")) == pr \
                and (ev.get("data") or {}).get("sha") == sha:
            found = ev
    return found


def gate_failures(events, pr: dict) -> list[str]:
    """Failed gate rules (except review, rule 14) on the PR's current head, one line each."""
    check = _latest_check(events, str(pr.get("number", "")), pr.get("head_sha")) if pr else None
    rules = {k: v for k, v in ((check or {}).get("data", {}).get("rules") or {}).items() if str(k).isdigit()}
    out = [f"- rule {k}: {v.get('detail') or 'failed'}" for k, v in sorted(rules.items(), key=lambda kv: int(kv[0]))
           if isinstance(v, dict) and not v.get("ok") and k != "14"]
    # A conflict with base is found at merge time, after the check, so no check_run holds it. Without this
    # line a finished, approved PR that conflicts was nobody's task: PRs 1319 and 1328 (the fix for the
    # largest benchmark failure) sat green and unmerged from 2026-12-19.
    idem = f"blocked:{pr.get('number')}:{pr.get('head_sha')}:conflict" if pr else None
    clash = next((e for e in events if e.get("idem") == idem), None)
    if clash:
        out.append(f"- rule 0: {clash['data'].get('reason')}. Your next `update_pr` merges the base into the branch "
                   "by itself, and where both sides changed the same lines the base's text wins. So re-apply this "
                   "PR's change to those files on top of the base's current text and publish them now, even if "
                   "nothing else needs doing.")
    return out


def retired_notes(repo, branch, rfcs, failing) -> list[str]:
    """Rule-5 failures whose test names a superseded RFC: retired, so the PR itself deletes or rewrites them.

    Implementers read RFC and plan text saying "the owner retires it" and stalled for runs;
    governance/RULES.md rule 8 says the successor's PR does it, and the gate allows that.
    """
    ids = re.findall(r"FAIL ([^:;\s]+):", "\n".join(ln for ln in failing if ln.startswith("- rule 5:")))
    out = []
    for t in ids:
        m = re.search(r"^rfc:\s*(\S+)", (repo.read_ref(branch, f"conformance/{t}.test") if branch else None)
                      or repo.read(f"conformance/{t}.test") or "", re.M)
        if m and (rfcs.get(m.group(1)) or {}).get("status") == "superseded":
            out.append(f"- `conformance/{t}.test` (rfc {m.group(1)}, superseded) is retired under governance/RULES.md "
                       "rule 8: delete or rewrite it in this PR; the gate allows it. This is not an owner task.")
    if ids:
        out.append("- The gate runs main's `tools/`, not your checkout's copy: the runner writes each test's source "
                   "as is, with no LF added. A test this PR added is not on main yet: fix it to match the RFC.")
    return out


def last_refusal(events, pr, rfc=None, subtask=None) -> str:
    """Refusal reasons of the latest session on `pr` when it published nothing; '' otherwise.
    With no PR yet, the latest refused session on that RFC subtask counts (its noop event has no pr)."""
    for ev in reversed(events):
        d = ev.get("data") or {}
        if ev.get("type") == "subtask_noop" and not pr and rfc and d.get("rfc") == rfc and d.get("subtask") == subtask:
            return "; ".join(d.get("refused") or [])
        if pr and ev.get("type") in ("pr_updated", "subtask_noop") and d.get("pr", (ev.get("subject") or {}).get("pr")) == pr:
            return "; ".join(d.get("refused") or []) if ev["type"] == "subtask_noop" else ""
    return ""


def changes_requested(events, pr) -> str:
    """Body of the latest review on `pr` when it asks for changes; '' otherwise."""
    for ev in reversed(events):
        if ev.get("type") == "review_posted" and (ev.get("subject") or {}).get("pr") == pr:
            d = ev.get("data") or {}
            return (d.get("body") or "see the review on the PR") if d.get("verdict") == "request_changes" else ""
    return ""


def _tester_cases(events, testers, rfc: str) -> str:
    """Body of the latest comment a tester posted on RFC `rfc`, capped; '' when there is none."""
    found = ""
    for ev in events:
        if ev.get("type") == "comment_posted" and ev.get("actor") in testers \
                and str((ev.get("subject") or {}).get("rfc")) == rfc:
            found = (ev.get("data") or {}).get("body") or ""
    return found[:TESTER_CAP]


def awaiting_review(events, pr: dict) -> bool:
    """The PR's head passed every gate rule but review, and no review of that head exists yet."""
    check = _latest_check(events, str(pr.get("number", "")), pr.get("head_sha"))
    rules = (check or {}).get("data", {}).get("rules") or {}
    green = bool(rules) and all(v.get("ok") for k, v in rules.items() if k != "14")
    return green and not any(r.get("sha") == pr.get("head_sha") for r in pr.get("reviews", []))


def turn_of(ctx) -> int:
    return sum(1 for e in ctx.events if e.get("type") == "cycle_started")


def plan_implement(ctx) -> list[Asg]:
    rfcs, rules, repo = ctx.state.get("rfcs", {}), ctx.rules, ctx.repo
    prs = ctx.state.get("prs", {})
    limit = int(rules.get("escalation_failures", 3))
    escalated = {(e["rfc"], e["subtask"]) for e in ctx.escalations if not e.get("size")}
    sized = {(e["rfc"], e["subtask"]) for e in ctx.escalations if e.get("size")}
    noops = ctx.state.get("noops", {}) or {}
    kernel_done = any(r["status"] == "implemented" and re.fullmatch(r"kernel(-v\d+)?", r["slug"]) for r in rfcs.values())
    items, blocked = [], []
    for n in by_num(rfcs):
        r = rfcs[n]
        if r["status"] not in ("accepted", "implementing"):
            continue
        plan_pr = _open_pr(prs, n, subtask=False)
        if plan_pr:  # the plan PR is under review; when the reviewer asks for changes, someone must revise it
            if awaiting_review(ctx.events, prs[plan_pr]):
                continue  # the gate passed this head: hold it still so the review can land on it
            asked = changes_requested(ctx.events, int(plan_pr))
            if asked:
                items.append(dict(rfc=n, kind="plan", r=r, pr=int(plan_pr), asked=asked))
            continue
        founding = _base(r["slug"]) in FOUNDING_SLUGS
        impl_pr = _founding_impl_pr(prs, rfcs) if founding else _open_pr(prs, n, subtask=True)
        if impl_pr and awaiting_review(ctx.events, prs[impl_pr]):
            continue  # the gate passed this head: leave it still for one cycle so the review can land on it
        path = f"rfcs/{n}.plan.md"
        plan = (repo.read_ref(prs[impl_pr]["branch"], path) if impl_pr else None) or repo.read(path)
        if plan is None:
            items.append(dict(rfc=n, kind="plan", r=r))
            continue
        nxt = next_subtask(plan)
        if nxt is None:
            # every line ticked but the gate is red: fix first
            if impl_pr and gate_failures(ctx.events, prs[impl_pr]):
                items.append(dict(rfc=n, kind="subtask", r=r, plan=plan, subtask=len(parse_plan(plan)),
                                  text="fix the gate", pr=int(impl_pr), fix=True))
            continue
        if ctx.live and not kernel_done and _base(r["slug"]) not in FOUNDING_SLUGS:
            continue  # no compiler exists until the founding RFCs are built: build those first
        idx, text = nxt
        pr = int(impl_pr) if impl_pr else None
        if is_blocked(text):
            if awaits_architect(repo, n, idx, text):
                continue  # only a ruling moves it: plan_architect lists it, no implementer session is spent
            # waits on another RFC's work: give the shared PR's slot to one that can move
            blocked.append(dict(rfc=n, kind="subtask", r=r, plan=plan, subtask=idx, text=text, pr=pr, recheck=True))
            continue
        # ponytail: failure counts are keyed by subtask index per PR, so only the PR's own RFC reads them
        fails = (prs[impl_pr].get("subtask_failures") or {}) if impl_pr and str(prs[impl_pr].get("rfc")) == n else {}
        if int(fails.get(str(idx), 0)) >= limit or (n, idx) in escalated:
            continue
        if int(noops.get(f"{n}:{idx}", 0)) >= limit:  # refused for size: split its plan line, or wait for escalation
            if (n, idx) in sized:
                items.append(dict(rfc=n, kind="split", r=r, plan=plan, subtask=idx, text=text, pr=pr,
                                  refused=int(noops[f"{n}:{idx}"])))
            continue
        items.append(dict(rfc=n, kind="subtask", r=r, plan=plan, subtask=idx, text=text, pr=pr))
    # RULES.md rule 9: an RFC an owner brief asked for is built before other accepted RFCs.
    briefs = {b["slug"] for b in owner_briefs(repo)}
    by_brief = lambda i: _base(i["r"]["slug"]) not in briefs  # stable: number order within each half
    # Then a finished PR that only needs its gate fixed (one session from a merge), then `build_order`:
    # number order built the name and formatter leftovers and 14 lines of modules before the layout and
    # text RFCs that the benchmark findings name. An unlisted RFC goes first: rule 7 lets a new one in only
    # when the backlog is nearly built, and it answers newer findings than the list's tail does.
    order = [f"{int(x):04d}" for x in rules.get("build_order") or []]
    items.sort(key=lambda i: (by_brief(i), not i.get("fix"), order.index(i["rfc"]) if i["rfc"] in order else -1))
    # Everything left says BLOCKED: someone must look whether that is still true. And once a night even when
    # other work exists: RFC 0113 subtask 2 stayed BLOCKED for two nights after its reason could be ruled on,
    # because RFC 0115, which waits on it, kept the queue non-empty (14 sessions that changed nothing).
    night = int(rules.get("cycles_per_night", 6)) or 1
    if blocked and (not items or turn_of(ctx) % night == night - 1):  # one cycle in `night`, never the first
        # a BLOCKED line that already made no change `limit` times is escalated to its designer, not re-run
        live = sorted((b for b in blocked if int(noops.get(f"{b['rfc']}:{b['subtask']}", 0)) < limit
                       and (b["rfc"], b["subtask"]) not in escalated), key=by_brief)
        if live:
            first = [b for b in live if not by_brief(b)]
            items.insert(0, first[0] if first else live[(turn_of(ctx) // night) % len(live)])
    # Early merge: the shared founding PR fails only on the walking skeleton's rules (3, 5, 10, 11: the
    # bundle, conformance, grammar and examples the early brief creates). On odd turns its
    # slot goes to a fix item that makes the gate pass, so the PR can merge before its plan is done.
    turn = turn_of(ctx)
    founding_pr = _founding_impl_pr(prs, rfcs)
    stuck = False  # the founding PR hit the escalation threshold: its early item wins every turn
    if founding_pr:
        failed = {re.match(r"- rule (\d+):", ln).group(1) for ln in gate_failures(ctx.events, prs[founding_pr])}
        blocked = sum(1 for e in ctx.events if e.get("type") == "gate_blocked"
                      and str((e.get("subject") or {}).get("pr")) == str(founding_pr))
        stuck = blocked >= limit
        mine = [i for i in items if i.get("pr") == int(founding_pr) and not i.get("fix") and i["kind"] == "subtask"]
        if mine and failed and failed <= {"3", "5", "10", "11"}:  # 10: no spec/grammar.peg yet; 11: no examples/ yet
            ref = mine[0]
            items.append(dict(rfc=ref["rfc"], kind="subtask", r=ref["r"], plan=ref["plan"], subtask=ref["subtask"],
                              text="merge early", pr=int(founding_pr), fix=True, early=True))
    # Two implementers never write one PR branch in the same phase. RFCs sharing a PR take turns,
    # one per cycle, so a stuck subtask cannot hold the shared PR; gate fixes go last.
    groups: dict = {}
    for item in items:
        groups.setdefault(item.get("pr"), []).append(item)
    unique = []
    for item in items:
        g = groups[item.get("pr")]
        if item.get("pr") is None:
            unique.append(item)
        elif item is g[0]:
            early = [i for i in g if i.get("early")]
            real = [i for i in g if not i.get("fix")] or g
            unique.append(early[0] if early and (stuck or turn % 2 == 1) else real[turn % len(real)])
    items = unique
    impls = _roles(ctx.roster, "implementer")
    testers = _roles(ctx.roster, "tester")
    out = []
    for agent, item in zip(impls, items[:int(rules.get("max_implementing", 3))]):
        n, r = item["rfc"], item["r"]
        head = rfc_block(repo, n, r)
        if item["kind"] == "plan" and item.get("pr"):
            body = (f"The reviewer asked for changes on plan PR {item['pr']} for RFC {n}. Answer each point and revise "
                    f"`rfcs/{n}.plan.md` with `open_pr` (rfc `{n}`, class `{r['class']}`, files `[\"rfcs/{n}.plan.md\"]`): "
                    f"it accumulates on the existing branch. Keep each line `- [ ] <k>. <text>`, each expected to change "
                    "under 400 lines. Do not write code in this session.\n\n"
                    f"Review:\n{item['asked']}\n\n{head}")
            out.append(Asg(agent, "implement", "plan", body, rfc=n, pr=item["pr"],
                           branch=prs.get(str(item["pr"]), {}).get("branch")))
        elif item["kind"] == "split":  # a subtask line refused for size: the planner makes it smaller
            pr_branch = prs.get(str(item["pr"]), {}).get("branch") if item["pr"] else None
            diff = repo.diff(pr_branch) if pr_branch else None
            how = (f"Update PR {item['pr']} with `update_pr` (files `[\"rfcs/{n}.plan.md\"]`)." if item["pr"] else
                   f"No PR yet: open one with `open_pr` (rfc `{n}`, class `{r['class']}`, files `[\"rfcs/{n}.plan.md\"]`).")
            limit_lines = int(rules.get("subtask_max_changed_lines", 400))
            body = (f"Subtask {item['subtask']} of RFC {n} was refused {item['refused']} times for exceeding the "
                    f"changed-line limit ({limit_lines}). Replace that ONE line in `rfcs/{n}.plan.md`, "
                    f"`- [ ] {item['subtask']}. {item['text']}`, with two to four lines `- [ ] <k>. <text>`, each naming "
                    "its exact files or test ids and each expected to change under half the limit. Say what is already "
                    "on the PR branch (the diff below) so finished parts are not repeated. Change no other line, tick "
                    f"nothing, write no code. {how}\n\n"
                    f"## Plan\n{item['plan']}\n\n{head}\n## Current PR diff\n{diff or '(no diff yet)'}\n")
            out.append(Asg(agent, "implement", "plan", body, rfc=n, pr=item["pr"], branch=pr_branch))
        elif item["kind"] == "plan":
            body = (f"Write the plan for RFC {n} to `rfcs/{n}.plan.md`: an ordered list of subtasks, each line "
                    "`- [ ] <k>. <text>`, each expected to change under 400 lines. Open one PR with `open_pr` "
                    f"(rfc `{n}`, class `{r['class']}`, files `[\"rfcs/{n}.plan.md\"]`). Do not write code in this session.\n\n{head}")
            out.append(Asg(agent, "implement", "plan", body, rfc=n))
        else:
            pr_branch = prs.get(str(item["pr"]), {}).get("branch") if item["pr"] else None
            diff = repo.diff(pr_branch) if pr_branch else None
            pr_rfc = prs.get(str(item["pr"]), {}).get("rfc") if item["pr"] else None
            if item["pr"] and pr_rfc != n:  # the shared founding PR of another RFC
                how = (f"Update PR {item['pr']} with update_pr (it is the shared founding implementation PR; "
                       "keep the other RFCs' work in it).")
            elif item["pr"]:
                how = f"Update PR {item['pr']} with `update_pr`."
            else:
                how = f"No PR yet: open one with `open_pr` (rfc `{n}`, subtask `{item['subtask']}`)."
            failing = gate_failures(ctx.events, prs.get(str(item["pr"]), {})) if item["pr"] else []
            failing += retired_notes(repo, pr_branch, rfcs, failing)
            if item.get("early"):
                task = (f"PR {item['pr']} cannot merge until one program works end to end. So that it can merge early, build a walking skeleton "
                        "for the single program `main io{put 1}` (RFC 0104's canonical form: no `fn`, no `print`) before any other plan line. Do exactly one "
                        "stage this session: the first one in this list that the PR diff below does not have yet. "
                        "If the diff already has all four, skip to item 5 and add the missing tests or examples that the failing rules below name.\n"
                        "1. Lexer entry point: one function that turns that program's source into tokens, using the "
                        "lexer pieces already in the PR.\n"
                        "2. Parser for exactly that program's shape, producing a small tree.\n"
                        "3. Code generation with the toolkit's `ModuleBuilder` and the put runtime in the PR, wired "
                        "into `compiler/stage0/src/main.ts` so `bin/glyphc run` prints `1`.\n"
                        "4. `spec/grammar.peg` with only the productions that program uses, one `conformance/` `.test` "
                        "of kind `run` for it (its `--- meta` block needs `id`, `rfc` and `kind`; `id` is the path "
                        "under `conformance/` without `.test`), and `examples/` with the program and its `.expect`.\n"
                        "5. All four exist: make the gate rules listed below pass. The gate compiles tests and "
                        "examples with `bin/glyphc build <file> -o <out.wasm>`, so that command must work. "
                        "The 400 changed-line limit applies to each update: fix only the failing tests that one "
                        "update under the limit can fix, publish that, and leave the rest for the next session "
                        "(runs 47239421266 and 47262638369: every update that tried to fix all of them was refused).\n"
                        "This is the first increment of the plan's later lexer, parser and codegen subtasks, not a "
                        "stand-in: write it narrow, with unit tests, and later subtasks widen it. Do not wait for those "
                        "subtasks, and do not end the session without code. This overrides notes in your `MEMORY.md` "
                        "that say to stop. Tick no plan line; record the stage you finished in `MEMORY.md`.\n"
                        + "\n".join(failing) + "\n\n")
            elif item.get("fix"):  # every line ticked and the gate red: fix before anything else
                task = (f"The merge gate failed on PR {item['pr']}'s current head. Make it pass before any new "
                        f"subtask: fix every rule below with `update_pr`, and do not tick another plan line.\n"
                        + "\n".join(failing) + "\n\n")
            elif item.get("recheck"):
                task = (f"Every remaining plan line on this PR is marked BLOCKED. Subtask {item['subtask']} of RFC {n} says: "
                        f"{item['text']}\nCheck whether that blocker still holds against the PR diff below. Since those "
                        "notes were written: the conformance runner follows RFC 0004 (`glyphc check FILE`, JSON Lines "
                        "on stderr, byte-offset spans, `expect-errors` lines may be JSON records); `print` is defined "
                        "by accepted RFC 0020; a lexer entry point, a parser and code generation exist. If the blocker "
                        "is gone, remove the BLOCKED note from the line, implement it and tick it. If part of it "
                        f"remains, do the part that can be done and rewrite the line to name exactly what is left. {how}\n\n")
            else:
                task = (f"Implement subtask {item['subtask']} of RFC {n}: {item['text']}\n"
                        f"{how} In `files`, include the code, spec, grammar, conformance tests and examples this subtask needs, "
                        f"and tick its line in `rfcs/{n}.plan.md` (`- [x]`). Keep the change under 400 changed lines. "
                        "If it cannot be done because it waits on something, do not end with a comment alone: start "
                        "its plan line with `BLOCKED by <what>` and publish the plan file.\n\n")
                if failing:  # information only: a later subtask may fix these
                    task += ("Current gate failures on this PR (for information; later subtasks may fix them):\n"
                             + "\n".join(failing) + "\n\n")
            refused = last_refusal(ctx.events, item["pr"], n, item["subtask"])
            if refused:
                task = (f"Your last update to this PR was refused whole, so nothing was published. The reason: {refused}\n"
                        "Fix that in this session. If the reason is the changed-line limit, the subtask is too big for "
                        "one update: publish a working part of it now with its tests, do not tick the plan line, and "
                        "rewrite the line to say what part is left.\n\n") + task
            asked = changes_requested(ctx.events, item["pr"]) if item["pr"] else ""
            if asked:
                task = ("The reviewer asked for changes on this PR. Answer each point in this update, before or with "
                        f"your assignment:\n{asked}\n\n") + task
            body = (task +
                    f"## Plan\n{item['plan']}\n\n{head}\n{rulings_block(repo)}## Current PR diff\n{diff or '(no diff yet)'}\n")
            cases = _tester_cases(ctx.events, testers, n)
            if cases:
                body += f"\n## Tester's proposed conformance cases\n{cases}\n"
            out.append(Asg(agent, "implement", "subtask", body, rfc=n, subtask=item["subtask"], pr=item["pr"],
                           branch=pr_branch))
            if testers and not item.get("fix") and not any(a.kind == "tests" for a in out):  # one tester session per phase
                out.append(Asg(testers[0], "implement", "tests", (
                    f"Write the conformance cases for subtask {item['subtask']} of RFC {n}: {item['text']}\n"
                    f"Post one `comment` on the RFC (target `{{\"rfc\": \"{n}\"}}`) listing each case as input, "
                    "expected output and expected exit code. Do not write code.\n\n"
                    f"## Plan\n{item['plan']}\n\n{head}"), rfc=n, subtask=item["subtask"]))
    return out


def plan_review(ctx) -> list[Asg]:
    prs, rules, repo = ctx.state.get("prs", {}), ctx.rules, ctx.repo
    reviewers = _roles(ctx.roster, "reviewer")
    if not reviewers:
        return []
    rev = reviewers[0]
    ready = []
    for n in by_num(prs):
        p = prs[n]
        mine = [r for r in p.get("reviews", []) if r.get("agent") == rev and r.get("sha") == p.get("head_sha")]
        # An approval of this head stands. A request for changes is looked at a second time,
        # so a review made on a wrong premise cannot hold the PR for good.
        # Looked at again once, not for good: PR 1269 got 65 reviews of one head in a week, each asking for
        # the same changes, and held one of the reviewer's two slots every cycle.
        if p.get("status") != "open" or (mine and mine[-1].get("verdict") == "approve") or len(mine) >= 2:
            continue
        check = _latest_check(ctx.events, n, p.get("head_sha"))
        rules_ok = check and check["data"].get("rules") and all(  # 14 is the review itself
            v.get("ok") for k, v in check["data"]["rules"].items() if k != "14")
        if rules_ok and check["data"]["rules"].get("14", {}).get("detail") != "plan only":
            ready.append(n)
    ready = ready[:int(rules.get("max_gated_prs_per_cycle", 2))]
    if not ready:
        return []
    # A diff at the cap is cut off: review that PR alone, on a checkout of its branch, so the rest can be read.
    cut = len(repo.diff(prs[ready[0]].get("branch")) or "") >= DIFF_CAP
    if cut:
        ready = ready[:1]
    parts = []
    rfcs = ctx.state.get("rfcs", {})
    shared = _founding_impl_pr(prs, rfcs)
    founding_list = ", ".join(f"RFC {k} {rfcs[k]['slug']}" for k in by_num(rfcs)
                              if _base(rfcs[k]["slug"]) in FOUNDING_SLUGS and rfcs[k]["status"] in ("accepted", "implementing"))
    for n in ready:
        p = prs[n]
        if n == shared:
            parts.append(f"PR {n} is the shared founding implementation PR. By owner ruling it carries the work of all "
                         f"four founding RFCs ({founding_list}) and the walking skeleton "
                         "that first makes one program compile and run. Work from those RFCs is in scope here: do not "
                         "ask for it to be split out. Unfinished plan lines are expected; review what is there.\n")
        again = changes_requested(ctx.events, int(n)) if any(
            r.get("agent") == rev and r.get("sha") == p.get("head_sha") for r in p.get("reviews", [])) else ""
        if again:
            parts.append(f"You asked for changes on PR {n} and its head has not moved since. Your review said:\n{again}\n"
                         "Read it against the notes above and the code. Approve if what remains is not a correctness "
                         "problem in this diff; otherwise repeat only the points that still stand.\n")
        if cut:
            parts.append(f"The diff of PR {n} below is cut at {DIFF_CAP} characters. Your checkout holds this PR's full "
                         "files: read every changed file the diff does not show with Read and Grep before you decide. "
                         "A cut diff is not a reason to request changes.\n")
        parts.append(f"### PR {n} (branch {p.get('branch')}, class {p.get('class')}, rfc {p.get('rfc') or '-'})\n\n"
                     f"```diff\n{repo.diff(p.get('branch')) or '(diff unavailable)'}\n```\n")
    body = "Review each PR below with one `review` action (approve or request_changes). Correctness and scope only.\n\n" + "\n".join(parts)
    return [Asg(rev, "review", "review", body, prs=[int(x) for x in ready],
                branch=prs[ready[0]].get("branch") if cut else None)]


def plan_use(ctx) -> list[Asg]:
    card = ctx.repo.read("spec/card.md")
    if card is None:
        return []
    # Users found the same gaps every cycle: stop asking while the backlog is over the cap.
    cap = int(ctx.rules.get("max_open_issues", 40))
    if sum(1 for i in ctx.state.get("issues", {}).values() if i.get("status") == "open") >= cap:
        return []
    out = []
    for u in _roles(ctx.roster, "user"):
        out.append(Asg(u, "use", "use", (
            "Write three small programs that solve everyday tasks, using only the spec card and CLI below. "
            "Run each with `bin/glyphc check` and `bin/glyphc run`. For each confusion or failure, file one issue "
            "with `open_issue` (title, body with the program and the message you got, labels []). "
            "Do not guess at undocumented syntax; report it instead. File at most two issues, and none that "
            "an open issue below already covers.\n\n"
            f"## Open issues\n{issues_text(ctx.state, cap)}\n\n"
            f"## Spec card\n{card}\n\n## CLI\n{CLI_DOC}")))
    return out


def plan_scribe(ctx) -> list[Asg]:
    scribes = _roles(ctx.roster, "scribe")
    if not scribes:
        return []
    recent = ctx.events[-60:]
    lines = [f"- {e.get('seq')} {e.get('ts')} {e.get('type')} {e.get('actor')} {canon(e.get('subject'))} "
             f"{canon(e.get('data'))[:200]}" for e in recent]
    body = ("Write tonight's digest with one `digest` action: plain language, what was proposed, voted, "
            "implemented, merged, refused or failed. Quote no agent text longer than one sentence.\n\n"
            "## Recent events\n" + ("\n".join(lines) or "(none)"))
    return [Asg(scribes[0], "scribe", "digest", body)]


def plan_architect(ctx) -> list[Asg]:
    arch = _roles(ctx.roster, "architect")
    if not arch:
        return []
    rfcs, repo = ctx.state.get("rfcs", {}), ctx.repo
    open_ = [n for n in by_num(rfcs) if rfcs[n]["status"] in ("discussion", "voting")][:5]
    spec = "\n".join(f"### {p}\n{repo.read(p) or ''}" for p in repo.list("spec/core"))
    bodies = [(n, i) for n, i in sorted(ctx.state.get("issues", {}).items(), key=lambda kv: -int(kv[0]))
              if i.get("status") == "open" and i.get("body") and re.search(r"conflict|disagree|architect|contradict", str(i.get("title")), re.I)]
    body = ("Post one coherence comment on each open RFC below (overlaps, conflicts with accepted RFCs or the "
            "constitution, simpler alternatives). File contradictions between spec sections as `open_issue`. "
            "You may open a PR that only touches `architecture/` to update ROADMAP.md.\n\n"
            + "".join(rfc_block(repo, n, rfcs[n]) for n in open_)
            + f"\n## Spec core\n{spec[:40000]}\n\n## Findings\n{findings_text(repo)}\n\n## Roadmap\n{roadmap_top(repo)}\n"
            "\n## Open user issues\nClose with `close_issue` every issue below that duplicates another (keep the "
            "lowest number and name it in the reason) or that main already resolves. Close as many as your "
            f"action limit allows.\n{issues_text(ctx.state, 400)}\n"
            "\n## Issue bodies (titles match conflict|disagree|architect|contradict)\n"
            + ("".join(f"### #{n} {i.get('title')}\n{i['body'][:2000]}\n\n" for n, i in bodies[:10]) or "(none)\n"))
    waiting = []
    for n in by_num(rfcs):
        if rfcs[n]["status"] in ("accepted", "implementing"):
            nxt = next_subtask(repo.read(f"rfcs/{n}.plan.md") or "")
            if nxt and awaits_architect(repo, n, *nxt):
                waiting.append(f"- RFC {n} subtask {nxt[0]}: {nxt[1]}")
    if waiting:
        body += ("\n## Plan lines waiting on you\nNo implementer is assigned to these until you rule. Rule on each as on "
                 f"a Pending item, and put `RFC <n> subtask <k>` in the ruling's heading (read `rfcs/<n>.plan.md` for the "
                 "conflict the line names). A `retire:` line is the confirmation a retirement waits for.\n"
                 + "\n".join(waiting) + "\n")
    # The owner supersedes by commit trailer; the RFC file's `status:` is written at the vote and never updated.
    # The 2026-12-07 ruling read RFC 0020's stale front matter and kept PR 1136 red on rule 5 for runs.
    owner = {str((e.get("data") or {}).get("rfc")): (e.get("data") or {}).get("commit", "")[:8]
             for e in ctx.events if e.get("type") == "rfc_superseded"}
    dead = [f"- RFC {n} ({rfcs[n]['slug']}): superseded by owner commit {owner[n]}"
            for n in by_num(rfcs) if n in owner and rfcs[n]["status"] == "superseded"]
    if dead:
        body += ("\n## RFCs the owner superseded (audit log; this overrides `status:` in the RFC file)\n"
                 + "\n".join(dead) + "\nThese are superseded under RULES rule 8. Revise any ruling below that treats "
                 "one of them as in force.\n")
    body += ("\n" + (rulings_block(repo) or "## Architect rulings (binding)\n(no file yet)\n\n") + "## Rulings\n"
             "Rule first on every item under `## Pending` in the rulings file above, and delete the item from "
             "Pending in the same PR. Then, for each open issue above that reports two accepted RFCs, or an accepted RFC and in-force conformance "
             "tests, that disagree: decide which holds. Default rule: the RFC accepted later governs, unless it never "
             "addressed the point; then the more specific one. A ruling never invents language design. If neither RFC "
             "decides the point, say so in the ruling and the designer of the newer RFC revises it.\n"
             "Record every ruling in one `open_pr` (class `docs`) whose only file is `architecture/RULINGS.md`, written in "
             "full: copy the current file, then append. Each entry: a heading with the date and `issues #<n>`, the question, "
             "`governs: RFC <n>`, one line `retire: <id>` per conformance test retired or to be rewritten (the id is the path "
             "under `conformance/` without `.test`, e.g. `retire: parse/v6-gram-fail-order`), and what implementers must do. "
             "Then `close_issue` each issue you ruled on, with a reason that names the ruling. Do not vote, open RFCs or "
             "edit the spec.\n")
    # A reviewer's request for changes on the architect's own open PR has no other owner: revise it in place.
    for n in by_num(ctx.state.get("prs", {})):
        p = ctx.state["prs"][n]
        asked = changes_requested(ctx.events, int(n)) if p.get("status") == "open" and p.get("author") == "architect" \
            and p.get("class") == "docs" else ""
        if asked:
            # The scratch copy holds main only; the PR's own file must come from its branch.
            on_branch = repo.read_ref(p.get("branch") or "", "architecture/RULINGS.md") or ""
            body += (f"\n## Your open PR {n} was sent back (branch {p.get('branch')})\n{asked}\n\n"
                     f"Make the changes with one `update_pr` (pr {n}), writing the full `architecture/RULINGS.md` "
                     "with the review applied. Do not open a second PR for the same ruling.\n"
                     f"\nThe current text on that branch, to edit:\n```\n{on_branch}\n```\n")
    return [Asg(arch[0], "architect", "architect", body, rfcs=open_)]


def plan_architect_weekly(ctx) -> list[Asg]:
    arch = _roles(ctx.roster, "architect-weekly")
    esc = ctx.escalations[:int(ctx.rules.get("weekly_architect_max_escalations", 3))]
    sunday = datetime.date.fromisoformat(ctx.run_date).weekday() == 6
    if not arch or not (esc or sunday):
        return []
    rfcs, repo = ctx.state.get("rfcs", {}), ctx.repo
    parts = []
    if sunday:
        parts.append(f"Write the weekly whole-language audit to `architecture/reviews/{ctx.run_date}.md` "
                     "(what to simplify or remove, where structure is decaying, whether the roadmap order is right) "
                     "through one `open_pr` touching only `architecture/`.")
    for e in esc:
        r = rfcs.get(e["rfc"], {})
        parts.append(f"Escalation: RFC {e['rfc']} subtask {e['subtask']}. Failure notes: {e['notes']}. "
                     "Take it: implement the subtask on the RFC branch through the same gate, or comment why it cannot be built.\n\n"
                     + rfc_block(repo, e["rfc"], r))
    return [Asg(arch[0], "architect-weekly", "weekly", "\n\n".join(parts), rfcs=[e["rfc"] for e in esc])]


PLANNERS = {
    "design": plan_design, "vote": plan_vote, "implement": plan_implement, "review": plan_review,
    "use": plan_use, "scribe": plan_scribe, "architect": plan_architect, "architect-weekly": plan_architect_weekly,
}


class Ctx:
    def __init__(self, phase, state, rules, roster, repo, run_date, events):
        self.phase, self.state, self.rules, self.roster = phase, state, rules, roster
        self.repo, self.run_date, self.events = repo, run_date, list(events)
        # Scripted agents only know the toy language, so a scripted run stays an M1 dry run.
        self.live = milestone_no(rules) >= 2 and os.environ.get("AGENT_MODE", "live") != "scripted"
        self.escalations = escalation_items(state, rules)


def plan(phase, *, state, rules, roster, repo, run_date, events=()) -> list[Asg]:
    """Pure decision function. Same inputs, same output."""
    if phase not in PHASES:
        raise ValueError(f"unknown phase {phase!r}")
    if milestone_no(rules) == 0:  # M0: no agents run
        return []
    ctx = Ctx(phase, state, rules, roster, repo, run_date, events)
    return PLANNERS[phase](ctx)


def write(outdir: Path, asgs: list[Asg], run_date: str, cycle: int) -> None:
    outdir.mkdir(parents=True, exist_ok=True)
    entries = []
    for a in asgs:
        c = 0 if a.phase in ARCH_PHASES else cycle
        run = os.environ.get("GLYPH_RUN")  # same rule as tools.lib.audit.cycle_id
        session = f"{run_date}/{f'r{run}/' if run else ''}c{c}/{a.phase}/{a.agent}"
        text = f"<!-- assignment {canon(a.header)} -->\n\n{a.body}\n"
        (outdir / f"{a.agent}.md").write_text(text, encoding="utf-8")
        entries.append({"agent": a.agent, "session": session, "phase": a.phase, "file": f"{a.agent}.md"})
    (outdir / "assignments.json").write_text(
        json.dumps(entries, sort_keys=True, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--phase", required=True, choices=PHASES)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    args = ap.parse_args(argv)
    from tools.lib.audit import load_events  # lazy: tests never touch tools/lib
    from tools.lib.rules import load_rules
    from tools.lib.state import load_state

    root = args.root
    roster = yaml.safe_load((root / "governance" / "roster.yml").read_text(encoding="utf-8"))["agents"]
    run_date = os.environ.get("RUN_DATE") or datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    cycle = int(os.environ.get("CYCLE") or 1)
    base = os.environ.get("BASE_BRANCH") or "main"
    asgs = plan(args.phase, state=load_state(root), rules=load_rules(root), roster=roster,
                repo=Repo(root, base), run_date=run_date, events=load_events(root))
    write(args.out, asgs, run_date, cycle)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
