"""Unit tests for tools.orchestrate, plus an offline night simulation of the M1 dry run.

The unit tests use literal state and a fake repo. NightSim drives the real planner, the scripted
agents and the event log in a temp root: no network, no git writes, no GitHub.
"""
import json
import tempfile
import unittest
from unittest import mock
import os
from pathlib import Path

import jsonschema
import yaml

from tools import orchestrate as o
from tools.lib import audit
from tools.lib import rules as R
from tools.lib import state as S
from tools.scripted import agent as scripted_agent

REPO = Path(__file__).resolve().parents[1]
ROSTER = yaml.safe_load((REPO / "governance" / "roster.yml").read_text())["agents"]
ACTIONS = json.loads((REPO / "tools" / "schemas" / "actions.schema.json").read_text(encoding="utf-8"))
M2 = {"milestone": "M2", "max_open_rfcs": 5, "max_open_rfcs_per_designer": 2, "max_implementing": 3,
      "max_gated_prs_per_cycle": 2, "escalation_failures": 3, "weekly_architect_max_escalations": 3}
M1 = dict(M2, milestone="M1")
DESIGNERS = [a["id"] for a in ROSTER if a["role"] == "designer"]
USERS = [a["id"] for a in ROSTER if a["role"] == "user"]


class FakeRepo:
    base = "main"

    def __init__(self, files=None, diffs=None, refs=None):
        self.files, self.diffs, self.refs = dict(files or {}), dict(diffs or {}), dict(refs or {})

    def read(self, rel):
        return self.files.get(rel)

    def read_ref(self, branch, rel):
        return self.refs.get(branch, {}).get(rel)

    def list(self, rel):
        return sorted(k for k in self.files if k.startswith(rel + "/"))

    def diff(self, branch):
        return self.diffs.get(branch)


def run(phase, state=None, rules=M2, repo=None, events=(), run_date="2026-11-19"):
    return o.plan(phase, state=state or {}, rules=rules, roster=ROSTER,
                  repo=repo or FakeRepo(), run_date=run_date, events=events)


def rfc(n, author, status="discussion", slug=None, title=None, cls="language", **kw):
    return dict(dict(slug=slug or f"s{n}", title=title or f"t{n}", author=author, status=status,
                     **{"class": cls}, branch=f"agent/rfc-{n}"), **kw)


class Founding(unittest.TestCase):
    def test_m2_opens_four_founding_rfcs_round_robin(self):
        asgs = run("design")
        opens = [a for a in asgs if a.kind == "open"]
        self.assertEqual(sorted(x for a in opens for x in a.header["slugs"]),
                         ["diagnostic-style", "kernel", "lexical-syntax", "name"])
        self.assertEqual(sum(len(a.header["slugs"]) for a in opens), 4)
        for d in DESIGNERS:
            self.assertLessEqual(sum(len(a.header["slugs"]) for a in opens if a.agent == d), 2)

    def test_existing_founding_slug_not_reopened(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], slug="name", title="Name", status="accepted")}}
        slugs = {x for a in run("design", state=st) if a.kind == "open" for x in a.header["slugs"]}
        self.assertNotIn("name", slugs)
        self.assertIn("kernel", slugs)

    def test_rejected_founding_rfc_returns_with_its_objections(self):
        st = {"rfcs": {"0002": rfc("0002", DESIGNERS[0], slug="kernel", status="rejected",
                                   votes={"tester": {"vote": "reject", "rationale": "Trap exit code unclear."},
                                          "impl-1": {"vote": "approve", "rationale": "ok"}})}}
        opens = [a for a in run("design", state=st) if a.kind == "open"]
        k = [a for a in opens if "kernel-v2" in a.header["slugs"]]
        self.assertEqual(len(k), 1)
        self.assertIn("Trap exit code unclear.", k[0].body)
        self.assertNotIn("ok", k[0].body.split("Attempt 2")[1])

    def test_rejected_lexical_and_kernel_go_to_one_designer(self):
        st = {"rfcs": {"0003": rfc("0003", DESIGNERS[1], slug="lexical-syntax", status="rejected"),
                       "0005": rfc("0005", DESIGNERS[2], slug="kernel", status="rejected"),
                       "0002": rfc("0002", DESIGNERS[0], slug="name", status="accepted"),
                       "0004": rfc("0004", DESIGNERS[0], slug="diagnostic-style", status="accepted")}}
        opens = [a for a in run("design", state=st) if a.kind == "open"]
        self.assertEqual([sorted(a.header["slugs"]) for a in opens], [["kernel-v2", "lexical-syntax-v2"]])

    def test_no_proposals_until_founding_rfcs_are_accepted(self):
        st = {"rfcs": {f"{i:04d}": rfc(f"{i:04d}", DESIGNERS[0], slug=s, status="rejected")
                       for i, s in enumerate(["name", "lexical-syntax", "kernel", "diagnostic-style"], 1)}}
        st["rfcs"]["0009"] = rfc("0009", DESIGNERS[1], slug="kernel-v2", status="discussion")
        kinds = {a.kind for a in run("design", state=st)}
        self.assertNotIn("propose", kinds)

    FOUNDED = {"0001": ("name", "implemented"), "0002": ("lexical-syntax", "implemented"),
               "0003": ("kernel", "implemented"), "0004": ("diagnostic-style", "implemented")}

    def founded(self, **more):
        st = {"rfcs": {n: rfc(n, DESIGNERS[0], slug=s, status=status) for n, (s, status) in self.FOUNDED.items()}}
        st["rfcs"].update(more)
        return st

    def test_no_proposals_while_accepted_rfcs_wait_to_be_built(self):
        repo = FakeRepo(files={"spec/grammar.peg": "p <- 'x'\n"})
        self.assertIn("propose", {a.kind for a in run("design", state=self.founded(), repo=repo)})
        waiting = {f"001{i}": rfc(f"001{i}", DESIGNERS[1], slug=f"w{i}", status="accepted") for i in range(4)}
        self.assertNotIn("propose", {a.kind for a in run("design", state=self.founded(**waiting), repo=repo)})
        rules = dict(M2, max_unbuilt_rfcs=5)
        self.assertIn("propose", {a.kind for a in run("design", state=self.founded(**waiting), repo=repo, rules=rules)})

    BRIEFS = ("briefs:\n"
              "  - {slug: canonical-layout, title: One layout, class: language, amends: ['0048'], brief: EVIDENCE ONE}\n"
              "  - {slug: fail-mark, title: The fail mark, brief: EVIDENCE TWO}\n"
              "  - {slug: word-spelling, title: Spellings, brief: EVIDENCE THREE}\n")

    def briefs(self, state, rules=M2):
        repo = FakeRepo(files={"spec/grammar.peg": "p <- 'x'\n", "governance/BRIEFS.yml": self.BRIEFS})
        return [a for a in run("design", state=state, repo=repo, rules=rules) if a.kind == "open"]

    def test_owner_briefs_open_two_at_a_time_even_with_a_backlog(self):
        waiting = {f"001{i}": rfc(f"001{i}", DESIGNERS[1], slug=f"w{i}", status="accepted") for i in range(4)}
        opens = self.briefs(self.founded(**waiting))
        self.assertEqual(sorted(s for a in opens for s in a.header["slugs"]), ["canonical-layout", "fail-mark"])
        body = "\n".join(a.body for a in opens)
        self.assertIn("Owner brief", body)
        self.assertIn("EVIDENCE ONE", body)
        self.assertIn("Amends: RFC 0048", body)
        self.assertNotIn("EVIDENCE THREE", body)

    def test_owner_brief_is_not_reopened_while_live_or_once_accepted(self):
        st = self.founded(**{"0020": rfc("0020", DESIGNERS[0], slug="canonical-layout", status="voting"),
                             "0021": rfc("0021", DESIGNERS[1], slug="fail-mark", status="accepted")})
        opens = self.briefs(st)
        self.assertEqual([a.header["slugs"] for a in opens], [["word-spelling"]])

    def test_rejected_owner_brief_returns_with_objections_then_is_dropped(self):
        votes = {"tester": {"vote": "reject", "rationale": "Rule 3 is ambiguous."}}
        st = self.founded(**{"0020": rfc("0020", DESIGNERS[0], slug="canonical-layout", status="rejected", votes=votes)})
        opens = self.briefs(st, rules=dict(M2, brief_max_open=1))
        self.assertEqual([a.header["slugs"] for a in opens], [["canonical-layout-v2"]])
        self.assertIn("Rule 3 is ambiguous.", opens[0].body)
        self.assertIn("Attempt 2 of 3", opens[0].body)
        for i, slug in enumerate(("canonical-layout-v2", "canonical-layout-v3")):
            st["rfcs"][f"003{i}"] = rfc(f"003{i}", DESIGNERS[0], slug=slug, status="rejected", votes=votes)
        opens = self.briefs(st, rules=dict(M2, brief_max_open=1))
        self.assertEqual([a.header["slugs"] for a in opens], [["fail-mark"]])

    def test_no_owner_brief_before_the_founding_rfcs_are_decided(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], slug="name", status="discussion")}}
        slugs = [s for a in self.briefs(st) for s in a.header["slugs"]]
        self.assertFalse({"canonical-layout", "fail-mark"} & set(slugs))

    def test_m1_dry_run_opens_toy_print_only(self):
        asgs = run("design", rules=M1)
        self.assertEqual([x for a in asgs if a.kind == "open" for x in a.header["slugs"]], ["toy-print"])

    def test_scripted_run_stays_a_toy_dry_run_at_m2(self):
        with mock.patch.dict(os.environ, {"AGENT_MODE": "scripted"}):
            asgs = run("design")
        self.assertEqual([x for a in asgs if a.kind == "open" for x in a.header["slugs"]], ["toy-print"])


class Caps(unittest.TestCase):
    def test_five_open_rfcs_is_the_ceiling(self):
        st = {"rfcs": {f"{i:04d}": rfc(f"{i:04d}", DESIGNERS[i % 3]) for i in range(1, 6)}}
        self.assertEqual([a for a in run("design", state=st) if a.kind == "open"], [])

    def test_two_open_per_designer_is_the_ceiling(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0]), "0002": rfc("0002", DESIGNERS[0])}}
        opens = [a for a in run("design", state=st) if a.kind == "open"]
        self.assertTrue(all(a.agent != DESIGNERS[0] for a in opens))

    def test_blocked_pr_is_reported_while_the_next_subtask_is_built(self):
        plan = "- [x] 1. Lexer\n- [ ] 2. Parser\n"
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="kernel", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0004", "status": "open", "subtask": 1,
                             "branch": "agent/impl-0004", "head_sha": "abc"}}}
        ev = [{"type": "check_run", "subject": {"pr": 30}, "data": {"sha": "abc", "rules": {
            "3": {"ok": False, "detail": "missing: ['conformance']"}, "14": {"ok": False, "detail": "no approval"},
            "1": {"ok": True, "detail": ""}}}}]
        repo = FakeRepo(refs={"agent/impl-0004": {"rfcs/0004.plan.md": plan}})
        a = [x for x in run("implement", state=st, repo=repo, events=ev) if x.kind == "subtask"][0]
        self.assertIn("Implement subtask 2", a.body)
        self.assertIn("Current gate failures on this PR (for information; later subtasks may fix them):", a.body)
        self.assertIn("rule 3: missing: ['conformance']", a.body)
        self.assertNotIn("do not tick another plan line", a.body)
        self.assertNotIn("rule 14", a.body)
        a = [x for x in run("implement", state=st, repo=repo, events=[]) if x.kind == "subtask"][0]
        self.assertIn("Implement subtask 2", a.body)
        self.assertNotIn("Current gate failures", a.body)

    def test_fix_first_only_when_plan_is_fully_ticked(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="kernel", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0004", "status": "open", "subtask": 1,
                             "branch": "agent/impl-0004", "head_sha": "abc"}}}
        ev = [{"type": "check_run", "subject": {"pr": 30}, "data": {"sha": "abc", "rules": {
            "5": {"ok": False, "detail": "bad"}}}}]
        unticked = FakeRepo(refs={"agent/impl-0004": {"rfcs/0004.plan.md": "- [x] 1. a\n- [ ] 2. b\n"}})
        a = [x for x in run("implement", state=st, repo=unticked, events=ev) if x.kind == "subtask"][0]
        self.assertIn("Implement subtask 2", a.body)
        self.assertNotIn("do not tick another plan line", a.body)
        ticked = FakeRepo(refs={"agent/impl-0004": {"rfcs/0004.plan.md": "- [x] 1. a\n- [x] 2. b\n"}})
        a = [x for x in run("implement", state=st, repo=ticked, events=ev) if x.kind == "subtask"][0]
        self.assertIn("do not tick another plan line", a.body)
        self.assertIn("rule 5: bad", a.body)
        self.assertNotIn("tests", [x.kind for x in run("implement", state=st, repo=ticked, events=ev)])

    def test_a_finished_pr_that_conflicts_with_base_gets_a_fix_session(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="kernel", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0004", "status": "open", "subtask": 1, "branch": "agent/impl-0004",
                             "head_sha": "abc", "reviews": [{"verdict": "approve", "sha": "abc"}]}}}
        ev = [{"type": "check_run", "subject": {"pr": 30}, "data": {"sha": "abc", "rules": {"5": {"ok": True}}}}]
        ticked = FakeRepo(refs={"agent/impl-0004": {"rfcs/0004.plan.md": "- [x] 1. a\n"}})
        self.assertEqual(run("implement", state=st, repo=ticked, events=ev), [])  # green and approved: the bot's turn
        ev.append({"type": "gate_blocked", "idem": "blocked:30:abc:conflict", "subject": {"pr": 30},
                   "data": {"rule": 0, "reason": "conflicts with base in ['spec/card.md']"}})
        a = run("implement", state=st, repo=ticked, events=ev)[0]
        self.assertIn("rule 0: conflicts with base in ['spec/card.md']", a.body)

    def test_build_order_beats_number_order_and_a_fix_beats_both(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], slug="kernel", status="implemented"),
                       "0005": rfc("0005", DESIGNERS[0], slug="a", status="accepted"),
                       "0006": rfc("0006", DESIGNERS[0], slug="b", status="accepted"),
                       "0007": rfc("0007", DESIGNERS[0], slug="c", status="accepted")},
              "prs": {"30": {"number": 30, "rfc": "0007", "status": "open", "subtask": 1, "branch": "agent/impl-0007",
                             "head_sha": "abc"}}}
        ev = [{"type": "check_run", "subject": {"pr": 30}, "data": {"sha": "abc", "rules": {"5": {"ok": False}}}}]
        repo = FakeRepo(files={"rfcs/0005.plan.md": "- [ ] 1. a\n", "rfcs/0006.plan.md": "- [ ] 1. b\n"},
                        refs={"agent/impl-0007": {"rfcs/0007.plan.md": "- [x] 1. c\n"}})
        got = [a.header.get("rfc") for a in run("implement", state=st, repo=repo, events=ev,
                                                rules={**M2, "build_order": ["0006"]}) if a.kind == "subtask"]
        self.assertEqual(got[:3], ["0007", "0005", "0006"])  # fix, then the unlisted (newer) RFC, then the list

    def test_blocked_mid_line_waits_for_the_architect_instead_of_an_implementer(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], slug="kernel", status="implemented"),
                       "0005": rfc("0005", DESIGNERS[0], slug="a", status="accepted")}}
        repo = FakeRepo(files={"rfcs/0005.plan.md": "- [ ] 1. Rows. BLOCKED until the architect decides Conflict 1.\n"})
        self.assertEqual([a for a in run("implement", state=st, repo=repo) if a.kind == "subtask"], [])

    def test_founding_families_are_built_before_the_kernel_exists(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="diagnostic-style", status="implementing"),
                       "0016": rfc("0016", DESIGNERS[1], slug="kernel-v4", status="implementing"),
                       "0017": rfc("0017", DESIGNERS[2], slug="records", status="implementing")}}
        repo = FakeRepo(files={"rfcs/0004.plan.md": "- [ ] 1. a\n", "rfcs/0016.plan.md": "- [ ] 1. b\n",
                               "rfcs/0017.plan.md": "- [ ] 1. c\n"})
        self.assertEqual([a.header.get("rfc") for a in run("implement", state=st, repo=repo) if a.kind == "subtask"],
                         ["0004", "0016"])

    def test_diagnostic_style_is_built_before_the_kernel(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="diagnostic-style", status="accepted")}}
        repo = FakeRepo(files={"rfcs/0004.plan.md": "- [ ] 1. a\n"})
        self.assertEqual([a.header.get("rfc") for a in run("implement", state=st, repo=repo) if a.kind == "subtask"],
                         ["0004"])
        st["rfcs"]["0017"] = rfc("0017", DESIGNERS[1], slug="records", status="accepted")
        repo.files["rfcs/0017.plan.md"] = "- [ ] 1. c\n"
        self.assertNotIn("0017", [a.header.get("rfc") for a in run("implement", state=st, repo=repo)])

    def test_founding_subtasks_share_one_pr(self):
        st = {"rfcs": {"0011": rfc("0011", DESIGNERS[0], slug="name-v2", status="accepted"),
                       "0014": rfc("0014", DESIGNERS[1], slug="lexical-syntax-v3", status="implementing")},
              "prs": {"48": {"number": 48, "rfc": "0014", "status": "open", "subtask": 1,
                             "branch": "agent/impl-0014", "head_sha": "abc"}}}
        repo = FakeRepo(files={"rfcs/0011.plan.md": "- [ ] 1. a\n- [ ] 2. b\n",
                               "rfcs/0014.plan.md": "- [x] 1. a\n- [ ] 2. b\n"})
        out = run("implement", state=st, repo=repo)
        subtasks = [a for a in out if a.kind == "subtask"]
        # One PR, one implementer: 0011 (the lower number) takes PR 48 and 0014 gets no second assignment.
        self.assertEqual([(a.header.get("rfc"), a.header.get("pr")) for a in subtasks], [("0011", 48)])
        self.assertIn("Update PR 48 with update_pr (it is the shared founding implementation PR", subtasks[0].body)
        self.assertNotIn("plan", [a.kind for a in out])  # no new plan PR for 0011

    def test_founding_work_moves_to_the_lowest_founding_pr(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="diagnostic-style", status="implementing"),
                       "0014": rfc("0014", DESIGNERS[1], slug="lexical-syntax-v3", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0004", "status": "open", "subtask": 1, "branch": "agent/impl-0004"},
                      "48": {"number": 48, "rfc": "0014", "status": "open", "subtask": 1, "branch": "agent/impl-0014"}}}
        repo = FakeRepo(files={"rfcs/0004.plan.md": "- [x] 1. a\n", "rfcs/0014.plan.md": "- [ ] 1. a\n"})
        out = [a for a in run("implement", state=st, repo=repo) if a.kind == "subtask"]
        self.assertEqual([(a.header.get("rfc"), a.header.get("pr")) for a in out], [("0014", 30)])

    def test_superseded_founding_pr_is_not_the_shared_pr(self):
        # Run r45588600550: a superseded RFC's stale open PR (71) kept capturing successor work.
        st = {"rfcs": {"0020": rfc("0020", DESIGNERS[0], slug="kernel-v8", status="superseded"),
                       "0048": rfc("0048", DESIGNERS[1], slug="lexical-syntax-v4", status="implementing")},
              "prs": {"71": {"number": 71, "rfc": "0020", "status": "open", "subtask": 6, "branch": "agent/impl-0020"},
                      "384": {"number": 384, "rfc": "0048", "status": "open", "subtask": 1, "branch": "agent/impl-0048"}}}
        repo = FakeRepo(files={"rfcs/0020.plan.md": "- [ ] 6. a\n", "rfcs/0048.plan.md": "- [ ] 1. b\n"})
        out = [a for a in run("implement", state=st, repo=repo) if a.kind == "subtask"]
        self.assertEqual([(a.header.get("rfc"), a.header.get("pr")) for a in out], [("0048", 384)])

    def test_blocked_plan_line_yields_the_shared_pr(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="diagnostic-style", status="implementing"),
                       "0014": rfc("0014", DESIGNERS[1], slug="lexical-syntax-v3", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0004", "status": "open", "subtask": 1, "branch": "agent/impl-0004"}}}
        repo = FakeRepo(files={"rfcs/0004.plan.md": "- [x] 1. a\n- [ ] 2. BLOCKED on a lexer.\n",
                               "rfcs/0014.plan.md": "- [ ] 1. lexer\n"})
        out = [a for a in run("implement", state=st, repo=repo) if a.kind == "subtask"]
        self.assertEqual([(a.header.get("rfc"), a.header.get("pr")) for a in out], [("0014", 30)])

    def test_blocked_by_mid_line_is_not_assigned(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="diagnostic-style", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0004", "status": "open", "subtask": 1, "branch": "agent/impl-0004"}}}
        repo = FakeRepo(files={"rfcs/0004.plan.md": "- [x] 1. a\n- [ ] 2. Retire the old path. Blocked by Conflicts 1.\n"})
        out = [a for a in run("implement", state=st, repo=repo) if a.kind == "subtask"]
        self.assertTrue(out and all("marked BLOCKED" in a.body for a in out))  # only the blocker recheck, never a build task

    def test_blocked_line_with_repeated_noops_is_not_reassigned(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="diagnostic-style", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0004", "status": "open", "subtask": 1, "branch": "agent/impl-0004"}},
              "noops": {"0004:2": 3}}
        repo = FakeRepo(files={"rfcs/0004.plan.md": "- [x] 1. a\n- [ ] 2. BLOCKED on a lexer.\n"})
        out = [a for a in run("implement", state=st, repo=repo) if a.kind == "subtask"]
        self.assertEqual(out, [])

    def test_rfcs_sharing_a_pr_take_turns_by_cycle(self):
        st = {"rfcs": {"0011": rfc("0011", DESIGNERS[0], slug="name-v2", status="implementing"),
                       "0014": rfc("0014", DESIGNERS[1], slug="lexical-syntax-v3", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0011", "status": "open", "subtask": 1, "branch": "agent/x"}}}
        repo = FakeRepo(files={"rfcs/0011.plan.md": "- [ ] 1. a\n", "rfcs/0014.plan.md": "- [ ] 1. b\n"})
        picks = []
        for cycles in (0, 1, 2):
            ev = [{"type": "cycle_started", "subject": {}, "data": {}}] * cycles
            out = [a for a in run("implement", state=st, repo=repo, events=ev) if a.kind == "subtask"]
            picks.append(out[0].header.get("rfc"))
        self.assertEqual(picks, ["0011", "0014", "0011"])

    def test_shared_pr_builds_before_it_is_fixed(self):
        st = {"rfcs": {"0011": rfc("0011", DESIGNERS[0], slug="name-v2", status="implementing"),
                       "0014": rfc("0014", DESIGNERS[1], slug="lexical-syntax-v3", status="implementing")},
              "prs": {"48": {"number": 48, "rfc": "0014", "status": "open", "subtask": 1,
                             "branch": "agent/impl-0014", "head_sha": "abc"}}}
        events = [{"type": "check_run", "subject": {"pr": "48"},
                   "data": {"sha": "abc", "rules": {"5": {"ok": False, "detail": "no tests"}}}}]
        repo = FakeRepo(files={"rfcs/0011.plan.md": "- [x] 1. a\n",
                               "rfcs/0014.plan.md": "- [x] 1. a\n- [ ] 2. b\n"})
        out = [a for a in run("implement", state=st, repo=repo, events=events) if a.kind == "subtask"]
        self.assertEqual([(a.header.get("rfc"), a.header.get("subtask")) for a in out], [("0014", 2)])
        self.assertNotIn("do not tick another plan line", out[0].body)

    def test_implement_respects_max_implementing(self):
        st = {"rfcs": {f"{i:04d}": rfc(f"{i:04d}", DESIGNERS[0], status="accepted") for i in range(1, 6)}}
        self.assertLessEqual(len(run("implement", state=st)), 3)

    def test_review_respects_gated_pr_cap(self):
        prs = {str(i): {"status": "open", "head_sha": f"s{i}", "branch": f"b{i}", "class": "language"}
               for i in range(1, 5)}
        events = [{"type": "check_run", "subject": {"pr": str(i)}, "data": {"sha": f"s{i}", "rules": {"r": {"ok": True}}}}
                  for i in range(1, 5)]
        asgs = run("review", state={"prs": prs}, events=events)
        self.assertEqual(len(asgs), 1)
        self.assertEqual(len(asgs[0].header["prs"]), 2)

    def test_a_cut_diff_is_reviewed_alone_on_the_pr_branch(self):
        prs = {str(i): {"status": "open", "head_sha": f"s{i}", "branch": f"b{i}", "class": "language"} for i in (1, 2)}
        events = [{"type": "check_run", "subject": {"pr": str(i)}, "data": {"sha": f"s{i}", "rules": {"r": {"ok": True}}}}
                  for i in (1, 2)]
        a = run("review", state={"prs": prs}, events=events, repo=FakeRepo(diffs={"b1": "x" * o.DIFF_CAP}))[0]
        self.assertEqual((a.header["prs"], a.header["branch"]), ([1], "b1"))
        self.assertIn("is cut at", a.body)

    def test_review_scheduled_while_only_rule_14_fails(self):
        prs = {"1": {"status": "open", "head_sha": "s1", "branch": "b1", "class": "language"}}
        events = [{"type": "check_run", "subject": {"pr": "1"},
                   "data": {"sha": "s1", "rules": {"5": {"ok": True}, "14": {"ok": False}}}}]
        self.assertEqual(len(run("review", state={"prs": prs}, events=events)), 1)
        events[0]["data"]["rules"]["5"]["ok"] = False
        self.assertEqual(run("review", state={"prs": prs}, events=events), [])
        events[0]["data"]["rules"] = {"5": {"ok": True}, "14": {"ok": True, "detail": "plan only"}}
        self.assertEqual(run("review", state={"prs": prs}, events=events), [])  # a plan is not reviewed
        events[0]["data"]["rules"] = {"5": {"ok": True}, "14": {"ok": False}}
        prs["1"]["reviews"] = [{"agent": "reviewer", "verdict": "request_changes", "sha": "s1"}]
        self.assertEqual(len(run("review", state={"prs": prs}, events=events)), 1)  # a second look
        prs["1"]["reviews"] *= 2
        self.assertEqual(run("review", state={"prs": prs}, events=events), [])  # not a sixty-fifth


class Blindness(unittest.TestCase):
    def test_user_agent_never_sees_rfc_text(self):
        repo = FakeRepo(files={"spec/card.md": "CARD", "rfcs/0002-lexical-syntax.md": "SECRET RFC BODY"})
        st = {"rfcs": {"0002": rfc("0002", DESIGNERS[0], status="voting")}}
        for a in run("use", state=st, repo=repo):
            self.assertIn("CARD", a.body)
            self.assertNotIn("SECRET RFC BODY", a.body)
            self.assertNotIn("rfcs/", a.body)

    def test_users_do_not_vote(self):
        text = ("## Summary\nSUMMARY TEXT\n## Design\nSECRET RFC BODY\n"
                "## Examples\nEXAMPLE TEXT\n")
        repo = FakeRepo(files={"rfcs/0001-s0001.md": text})
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], status="voting")}}
        asgs = {a.agent: a for a in run("vote", state=st, repo=repo)}
        for u in USERS:  # blind by design, so they are not asked to vote on what they cannot read
            self.assertNotIn(u, asgs)
        self.assertIn("SECRET RFC BODY", asgs["designer-prag"].body)
        self.assertIn("impl-2", asgs)

    def test_a_user_voter_would_see_summary_and_examples_only(self):
        text = ("## Summary\nSUMMARY TEXT\n## Design\nSECRET RFC BODY\n"
                "## Examples\nEXAMPLE TEXT\n")
        repo = FakeRepo(files={"rfcs/0001-s0001.md": text})
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], status="voting")}}
        roster = [dict(a, votes=True) if a["role"] == "user" else a for a in ROSTER]
        asgs = {a.agent: a for a in o.plan("vote", state=st, rules=M2, roster=roster, repo=repo,
                                           run_date="2026-11-19")}
        for u in USERS:
            self.assertIn("SUMMARY TEXT", asgs[u].body)
            self.assertIn("EXAMPLE TEXT", asgs[u].body)
            self.assertNotIn("SECRET RFC BODY", asgs[u].body)


class Escalation(unittest.TestCase):
    def test_three_failures_route_to_author_and_weekly_architect(self):
        st = {"rfcs": {"0003": rfc("0003", DESIGNERS[1], status="implementing")},
              "prs": {"9": {"rfc": "0003", "status": "open", "subtask": 2, "subtask_failures": {"2": 3}}}}
        design = run("design", state=st)
        revise = [a for a in design if a.kind == "revise"]
        self.assertEqual([a.agent for a in revise], [DESIGNERS[1]])
        weekly = run("architect-weekly", state=st, run_date="2026-11-20")  # Friday, not Sunday
        self.assertEqual(len(weekly), 1)
        self.assertEqual(weekly[0].agent, "architect-weekly")
        self.assertIn("RFC 0003 subtask 2", weekly[0].body)

    def test_below_threshold_no_escalation(self):
        st = {"rfcs": {"0003": rfc("0003", DESIGNERS[1], status="implementing")},
              "prs": {"9": {"rfc": "0003", "status": "open", "subtask_failures": {"2": 2}}}}
        self.assertEqual([a for a in run("design", state=st) if a.kind == "revise"], [])
        self.assertEqual(run("architect-weekly", state=st, run_date="2026-11-20"), [])

    def test_weekly_architect_takes_at_most_three(self):
        st = {"rfcs": {f"{i:04d}": rfc(f"{i:04d}", DESIGNERS[0], status="implementing") for i in range(1, 6)},
              "escalations": [{"seq": i, "subject": {"pr": i},  # the shape state.py records
                               "data": {"kind": "subtask_stuck", "rfc": f"{i:04d}", "subtask": 1, "failures": 3}}
                              for i in range(1, 6)] + [
                  {"seq": 9, "subject": {}, "data": {"kind": "open_refused", "reason": "cap", "agent": "x"}}]}
        asgs = run("architect-weekly", state=st, run_date="2026-11-20")
        self.assertEqual(len(asgs[0].header["rfcs"]), 3)


class Determinism(unittest.TestCase):
    def test_same_state_same_bytes(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], status="voting")}}
        outs = []
        for _ in range(2):
            with tempfile.TemporaryDirectory() as d:
                asgs = run("vote", state=st, repo=FakeRepo({"rfcs/0001-s0001.md": "body"}))
                o.write(Path(d), asgs, "2026-11-19", 1)
                outs.append({p.name: p.read_bytes() for p in sorted(Path(d).iterdir())})
        self.assertEqual(outs[0], outs[1])

    def test_run_id_keeps_same_day_sessions_apart(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], status="voting")}}
        asgs = run("vote", state=st, repo=FakeRepo({"rfcs/0001-s0001.md": "body"}))
        sessions = []
        for env in ({}, {"GLYPH_RUN": "7"}):
            with tempfile.TemporaryDirectory() as d, mock.patch.dict(os.environ, env):
                os.environ.pop("GLYPH_RUN", None) if not env else None
                o.write(Path(d), asgs, "2026-11-19", 2)
                sessions.append(json.loads((Path(d) / "assignments.json").read_text())[0]["session"])
        self.assertTrue(sessions[0].startswith("2026-11-19/c2/vote/"))
        self.assertTrue(sessions[1].startswith("2026-11-19/r7/c2/vote/"))
        from tools.lib.audit import cycle_id  # the merge bot's prefix must match the agents'
        with mock.patch.dict(os.environ, {"GLYPH_RUN": "7"}):
            self.assertTrue(sessions[1].startswith(cycle_id("2026-11-19", 2) + "/"))

    def test_m0_plans_nothing(self):
        self.assertEqual(run("design", rules=dict(M2, milestone="M0")), [])


class SimRepo:
    """The base branch and the branches as files, standing in for git. Read-only to the planner."""
    base = "main"

    def __init__(self, main):
        self.main = dict(main)
        self.branches = {}  # branch -> {path: text} for the files that branch changes

    def read(self, rel):
        return self.main.get(rel)

    def read_ref(self, branch, rel):
        return self.branches.get(branch, {}).get(rel, self.main.get(rel))

    def list(self, rel):
        return sorted(k for k in self.main if k.startswith(rel + "/"))

    def diff(self, branch):
        return None if branch not in self.branches else "\n".join(f"+ {k}" for k in sorted(self.branches[branch]))


class NightSim:
    """One M1 night: cycles c0 to c5, the real planner and scripted agents, events in a temp audit log.

    Agents act only through their actions.json, which the sim validates against the schema and turns
    into events shaped like tools/publisher.py. The merge bot and the gate are sim steps.
    """
    RUN_DATE = "2026-11-19"

    def __init__(self, root):
        self.root = root
        self.repo = SimRepo({})
        self.rules = R.load_rules(root)
        self.tick = 0
        self.pr_no = 100
        self.issue_no = 0
        self.sha_no = 0

    def st(self):
        return S.load_state(self.root)

    def emit(self, *, type, actor, session, subject, data):
        self.tick += 1
        ts = f"{self.RUN_DATE}T10:{self.tick // 60:02d}:{self.tick % 60:02d}Z"
        return audit.append_event(self.root, type=type, actor=actor, session=session,
                                  subject=subject, data=data, ts=ts)

    def sha(self):
        self.sha_no += 1
        return f"sha{self.sha_no:03d}"

    def new_pr(self):
        self.pr_no += 1
        return self.pr_no

    # agent actions -> events, shaped like tools/publisher.py handlers
    def apply(self, entry, out):
        doc = json.loads((out / "actions.json").read_text(encoding="utf-8"))
        jsonschema.validate(doc, ACTIONS)
        for a in doc["actions"]:
            getattr(self, "act_" + a["type"])(entry["agent"], entry["session"], a, out)

    def act_open_rfc(self, agent, session, a, out):
        st = self.st()
        n = f"{max([int(k) for k in st['rfcs']] or [0]) + 1:04d}"
        branch = f"agent/rfc-{n}"
        self.repo.branches[branch] = {f"rfcs/{n}-{a['slug']}.md": (out / "files" / a["file"]).read_text(encoding="utf-8")}
        pr = self.new_pr()
        self.emit(type="rfc_opened", actor=agent, session=session, subject={"rfc": n},
                  data={"title": a["title"], "slug": a["slug"], "author": agent, "class": a["class"],
                        "pr": pr, "branch": branch})

    def act_comment(self, agent, session, a, out):
        t = a["target"]
        subject = {"rfc": t["rfc"]} if "rfc" in t else {"pr": t["pr"]} if "pr" in t else {"issue": t["issue"]}
        self.emit(type="comment_posted", actor=agent, session=session, subject=subject, data={"body": a["body"]})

    def act_vote(self, agent, session, a, out):
        self.emit(type="vote_cast", actor=agent, session=session, subject={"rfc": a["rfc"]},
                  data={"vote": a["vote"], "rationale": a["rationale"]})

    def act_open_pr(self, agent, session, a, out):
        st = self.st()
        changed = {p: (out / "files" / p).read_text(encoding="utf-8") for p in a["files"]}
        branch = f"agent/impl-{a['rfc']}"
        open_on_branch = [k for k, p in st["prs"].items() if p["branch"] == branch and p["status"] == "open"]
        if open_on_branch:  # one open PR per branch: accumulate, as the publisher does
            pr = int(open_on_branch[0])
            self.repo.branches[branch].update(changed)
            self.emit(type="pr_updated", actor=agent, session=session, subject={"pr": pr},
                      data={"head_sha": self.sha(), "files": sorted(changed)})
            return
        pr = self.new_pr()
        self.repo.branches[branch] = dict(changed)
        self.emit(type="pr_opened", actor=agent, session=session, subject={"pr": pr},
                  data={"branch": branch, "class": a["class"], "rfc": a["rfc"], "author": agent,
                        "subtask": a.get("subtask"), "head_sha": self.sha()})

    def act_update_pr(self, agent, session, a, out):
        pr = a["pr"]
        branch = self.st()["prs"][str(pr)]["branch"]
        self.repo.branches[branch].update({p: (out / "files" / p).read_text(encoding="utf-8") for p in a["files"]})
        self.emit(type="pr_updated", actor=agent, session=session, subject={"pr": pr},
                  data={"head_sha": self.sha(), "files": sorted(a["files"])})

    def act_review(self, agent, session, a, out):
        head = self.st()["prs"][str(a["pr"])]["head_sha"]
        self.emit(type="review_posted", actor=agent, session=session, subject={"pr": a["pr"]},
                  data={"verdict": a["verdict"], "sha": head, "body": a["body"]})

    def act_open_issue(self, agent, session, a, out):
        self.issue_no += 1
        self.emit(type="issue_opened", actor=agent, session=session, subject={"issue": self.issue_no},
                  data={"title": a["title"], "author": agent, "body": a["body"]})

    def act_digest(self, agent, session, a, out):
        self.emit(type="digest_published", actor=agent, session=session, subject={},
                  data={"title": a["title"], "body": a["body"]})

    # planner -> agents, then the sim's merge bot and gate
    def phase(self, cycle, phase):
        asgs = o.plan(phase, state=self.st(), rules=self.rules, roster=ROSTER, repo=self.repo,
                      run_date=self.RUN_DATE, events=audit.load_events(self.root))
        work = Path(tempfile.mkdtemp(dir=self.scratch))
        o.write(work, asgs, self.RUN_DATE, cycle)
        for entry in json.loads((work / "assignments.json").read_text(encoding="utf-8")):
            out = work / "out" / entry["agent"]
            scripted_agent.main([entry["agent"], str(work / entry["file"]), str(out)])
            self.apply(entry, out)

    def set_status(self, n, to):
        rec = self.st()["rfcs"][n]
        if to == "voting" and S.cycles_since(self.st(), rec) < int(self.rules["discussion_min_cycles"]):
            raise AssertionError(f"RFC {n} went to voting before discussion_min_cycles")
        self.emit(type="rfc_status", actor="merge-bot", session=f"{self.RUN_DATE}/merge-bot",
                  subject={"rfc": n}, data={"to": to})

    def gate(self, pr):
        head = self.st()["prs"][str(pr)]["head_sha"]
        self.emit(type="check_run", actor="gate", session=f"{self.RUN_DATE}/gate",
                  subject={"pr": pr}, data={"sha": head, "rules": {"spec": {"ok": True}, "tests": {"ok": True}}})

    def merge_pr(self, pr, rfc_implemented=False):
        self.repo.main.update(self.repo.branches[self.st()["prs"][str(pr)]["branch"]])
        self.emit(type="merged", actor="merge-bot", session=f"{self.RUN_DATE}/merge-bot", subject={"pr": pr},
                  data={"rfc_implemented": rfc_implemented, "spec_after": self.repo.main["spec/VERSION"].strip()})

    def decide(self, n):
        st = self.st()
        rec = st["rfcs"][n]
        voters = {a: v for a, v in rec["votes"].items() if a != rec["author"]}
        approve = sum(v["vote"] == "approve" for v in voters.values())
        decisive = sum(v["vote"] in ("approve", "reject") for v in voters.values())
        ok = (decisive >= int(self.rules["quorum"])
              and approve / decisive >= float(self.rules["accept_ratio"]))
        self.emit(type="rfc_decided", actor="merge-bot", session=f"{self.RUN_DATE}/merge-bot",
                  subject={"rfc": n}, data={"outcome": "accepted" if ok else "rejected"})
        if ok:
            self.repo.main.update(self.repo.branches[rec["branch"]])
        return ok

    def cycle(self, c):
        self.emit(type="cycle_started", actor="orchestrator", session=f"{self.RUN_DATE}/c{c}",
                  subject={}, data={"cycle": f"{self.RUN_DATE}/c{c}"})
        if c == 0:
            self.phase(c, "architect")
        elif c == 1:
            self.phase(c, "design")
        elif c == 2:
            self.phase(c, "design")
            self.phase(c, "architect")
        elif c == 3:
            self.set_status("0001", "voting")
            self.phase(c, "vote")
            self.decide("0001")
            self.phase(c, "implement")  # the plan PR
            self.gate(self.pr_no)
            self.phase(c, "review")
            self.merge_pr(self.pr_no)
        elif c == 4:
            self.set_status("0001", "implementing")
            self.phase(c, "implement")  # subtask 1 opens the implementation PR
            self.gate(self.pr_no)
            self.phase(c, "review")
        elif c == 5:
            self.phase(c, "implement")  # subtask 2 updates the same PR
            self.gate(self.pr_no)
            self.phase(c, "review")
            self.merge_pr(self.pr_no, rfc_implemented=True)
            self.phase(c, "use")
            self.phase(c, "scribe")

    def night(self):
        with tempfile.TemporaryDirectory() as scratch:
            self.scratch = scratch
            self.repo = SimRepo({"spec/VERSION": "0.0.0\n"})
            for c in range(6):
                self.cycle(c)


class NightSimTest(unittest.TestCase):
    def test_m1_night_runs_end_to_end_offline(self):
        with tempfile.TemporaryDirectory() as root_s:
            root = Path(root_s)
            (root / "governance").mkdir()
            (root / "governance" / "RULES.md").write_text((REPO / "governance" / "RULES.md").read_text(encoding="utf-8"),
                                                          encoding="utf-8")
            sim = NightSim(root)
            sim.rules = dict(sim.rules, milestone="M1")
            sim.night()
            ev = audit.load_events(root)
            ok, bad = audit.verify_chain(root)
            self.assertTrue(ok, f"hash chain broken at seq {bad}")

            def of(t):
                return [e for e in ev if e["type"] == t]

            self.assertEqual(len(of("rfc_opened")), 1)
            self.assertEqual(of("rfc_opened")[0]["actor"], "designer-min")
            decided = of("rfc_decided")
            self.assertEqual([e["data"]["outcome"] for e in decided], ["accepted"])
            approves = {e["actor"] for e in of("vote_cast") if e["data"]["vote"] == "approve"
                        and e["actor"] != "designer-min"}
            self.assertGreaterEqual(len(approves), 5)
            self.assertFalse({"user-1", "user-2"} & approves, "users read only the card and do not vote")

            subtask_prs = {e["subject"]["pr"] for e in of("pr_opened") if e["data"]["subtask"] is not None}
            self.assertEqual(len(subtask_prs), 1, "both subtasks must share one implementation PR")
            (pr,) = subtask_prs
            updates = [e for e in of("pr_updated") if e["subject"]["pr"] == pr]
            self.assertEqual(len(updates), 1, "subtask 2 must update the open PR, not open another")
            plan_prs = {e["subject"]["pr"] for e in of("pr_opened") if e["data"]["subtask"] is None}
            reviews = {(e["subject"]["pr"], e["actor"], e["data"]["verdict"]) for e in of("review_posted")}
            self.assertIn((pr, "reviewer", "approve"), reviews)
            self.assertTrue(all((p, "reviewer", "approve") in reviews for p in plan_prs))
            self.assertEqual({e["actor"] for e in of("issue_opened")}, {"user-1", "user-2"})
            self.assertTrue(any(e["actor"] == "scribe" for e in of("digest_published")))
            self.assertTrue(any(e["actor"] == "architect" for e in of("comment_posted")))
            self.assertTrue(any(e["actor"] == "tester" for e in of("comment_posted")))
            st = S.load_state(root)
            self.assertEqual(st["rfcs"]["0001"]["status"], "implemented")
            self.assertEqual(st["prs"][str(pr)]["status"], "merged")
            self.assertEqual(st["spec_version"], "0.1.0")


class SharedPrAndBriefs(unittest.TestCase):
    PLAN = "- [x] 1. a\n- [ ] 2. b\n"
    TESTER = next(a["id"] for a in ROSTER if a["role"] == "tester")

    def state(self, rules_failed, noops=None):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="kernel", status="implementing")},
              "prs": {"30": {"number": 30, "rfc": "0004", "status": "open", "subtask": 1,
                             "branch": "agent/impl-0004", "head_sha": "abc"}}}
        if noops is not None:
            st["noops"] = noops
        rules = {"1": {"ok": True, "detail": ""}}
        rules.update({k: {"ok": False, "detail": "missing"} for k in rules_failed})
        check = {"type": "check_run", "subject": {"pr": 30}, "data": {"sha": "abc", "rules": rules}}
        return st, check

    def repo(self):
        return FakeRepo(refs={"agent/impl-0004": {"rfcs/0004.plan.md": self.PLAN}})

    def subtasks(self, st, events, repo=None):
        return [x for x in run("implement", state=st, repo=repo or self.repo(), events=events) if x.kind == "subtask"]

    def test_shared_pr_gets_an_early_merge_turn(self):
        st, check = self.state({"3"})
        odd = [{"type": "cycle_started", "subject": {}, "data": {"cycle": "c1"}}]
        a = self.subtasks(st, [check] + odd)[0]
        self.assertIn("merge early", a.body)
        self.assertIn("fix only the failing tests that one update under the limit can fix", a.body)
        self.assertIn("main io{put 1}", a.body)  # the canonical RFC 0104 program, not the superseded fn/print one
        self.assertIn("rule 3: missing", a.body)
        self.assertNotIn("Implement subtask 2", a.body)
        even = self.subtasks(st, [check] + odd * 2)[0]
        self.assertIn("Implement subtask 2", even.body)
        self.assertNotIn("merge early", even.body)

    def test_early_brief_names_a_failing_test_of_a_superseded_rfc_as_retired(self):
        st, check = self.state({"5"})
        st["rfcs"]["0020"] = rfc("0020", DESIGNERS[0], status="superseded")
        check["data"]["rules"]["5"]["detail"] = "1/2 tests passed; FAIL kernel/print-one: compile failed"
        repo = FakeRepo(refs={"agent/impl-0004": {"rfcs/0004.plan.md": self.PLAN,
                                                  "conformance/kernel/print-one.test": "--- meta\nrfc: 0020\n"}})
        odd = [{"type": "cycle_started", "subject": {}, "data": {"cycle": "c1"}}]
        body = self.subtasks(st, [check] + odd, repo)[0].body
        self.assertIn("merge early", body)
        self.assertIn("`conformance/kernel/print-one.test` (rfc 0020, superseded) is retired", body)

    def test_early_merge_covers_a_missing_grammar(self):
        st, check = self.state({"3", "5", "10", "11"})
        odd = [{"type": "cycle_started", "subject": {}, "data": {"cycle": "c1"}}]
        body = self.subtasks(st, [check] + odd)[0].body
        self.assertIn("spec/grammar.peg", body)
        self.assertIn("merge early", body)
        self.assertIn("already has all four", body)  # a finished skeleton must not leave the session idle

    def test_early_merge_needs_a_failure_only_in_rules_3_and_5(self):
        st, check = self.state({"3", "2"})
        odd = [{"type": "cycle_started", "subject": {}, "data": {"cycle": "c1"}}]
        a = self.subtasks(st, [check] + odd)[0]
        self.assertNotIn("merge early", a.body)
        self.assertIn("Implement subtask 2", a.body)

    def test_escalated_shared_pr_gets_the_early_merge_on_every_turn(self):
        st, check = self.state({"3"})
        even = [{"type": "cycle_started", "subject": {}, "data": {"cycle": "c1"}}] * 2
        gate = {"type": "gate_blocked", "subject": {"pr": 30}, "data": {"pr": 30, "rule": 3, "subtask": None}}
        self.assertIn("Implement subtask 2", self.subtasks(st, [check] + even + [gate] * 2)[0].body)
        self.assertIn("merge early", self.subtasks(st, [check] + even + [gate] * 3)[0].body)

    def test_a_refusal_is_quoted_when_the_subtask_has_no_pr_yet(self):
        st = {"rfcs": {"0004": rfc("0004", DESIGNERS[0], slug="kernel", status="implementing")}, "prs": {}}
        noop = {"type": "subtask_noop", "subject": {"rfc": "0004"},
                "data": {"rfc": "0004", "subtask": 2, "pr": None, "refused": ["meta id x does not match path y"]}}
        body = self.subtasks(st, [noop], repo=FakeRepo(files={"rfcs/0004.plan.md": self.PLAN}))[0].body
        self.assertIn("meta id x does not match path y", body)

    def test_a_refused_update_is_quoted_in_the_next_brief(self):
        st, check = self.state({"3"})
        noop = {"type": "subtask_noop", "subject": {"rfc": "0004"},
                "data": {"rfc": "0004", "subtask": 2, "pr": 30, "refused": ["meta: 'rfc' is a required property"]}}
        self.assertIn("refused whole", self.subtasks(st, [check, noop])[0].body)
        self.assertIn("'rfc' is a required property", self.subtasks(st, [check, noop])[0].body)
        done = {"type": "pr_updated", "subject": {"pr": 30}, "data": {"files": ["a"]}}
        self.assertNotIn("refused whole", self.subtasks(st, [check, noop, done])[0].body)

    def test_a_green_head_is_held_until_it_is_reviewed(self):
        st, check = self.state(set())
        self.assertEqual(self.subtasks(st, [check]), [])
        st["prs"]["30"]["reviews"] = [{"agent": "reviewer", "verdict": "request_changes", "sha": "abc"}]
        self.assertEqual(len(self.subtasks(st, [check])), 1)

    def test_a_plan_pr_green_head_is_held_before_its_revision(self):
        # The reviewer asked for changes on an old head; the implementer moved the head; its gate passed.
        st, check = self.state(set())
        st["prs"]["31"] = {"number": 31, "rfc": "0004", "status": "open", "subtask": None,
                           "branch": "agent/plan-0004", "head_sha": "new",
                           "reviews": [{"agent": "reviewer", "verdict": "request_changes", "sha": "old"}]}
        ask = {"type": "review_posted", "subject": {"pr": 31}, "data": {"verdict": "request_changes", "body": "fix"}}
        green = {"type": "check_run", "subject": {"pr": 31}, "data": {"sha": "new",
                 "rules": {"1": {"ok": True, "detail": ""}, "14": {"ok": False, "detail": "no approval"}}}}
        plan = [x for x in run("implement", state=st, repo=self.repo(), events=[check, ask, green]) if x.kind == "plan"]
        self.assertEqual(plan, [])

    def test_a_plan_pr_with_requested_changes_is_sent_back_to_be_revised(self):
        st = {"rfcs": {"0024": rfc("0024", DESIGNERS[0], slug="byte-type", status="accepted")},
              "prs": {"62": {"number": 62, "rfc": "0024", "status": "open", "subtask": None,
                             "branch": "agent/impl-0024", "head_sha": "abc"}}}
        ev = [{"type": "review_posted", "subject": {"pr": 62}, "data": {"verdict": "request_changes", "body": "Fix line 15."}}]
        out = [x for x in run("implement", state=st, repo=FakeRepo(refs={}), events=ev) if x.kind == "plan"]
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0].header["pr"], 62)
        self.assertIn("Fix line 15.", out[0].body)
        self.assertEqual(run("implement", state=st, repo=FakeRepo(refs={}), events=[]), [])

    def test_tester_cases_are_in_the_implementer_brief(self):
        st, check = self.state({"5"})
        ev = [check, {"type": "comment_posted", "actor": self.TESTER, "subject": {"rfc": "0004"},
                      "data": {"body": "Case 1: 1+1 prints 2, exit 0."}}]
        a = self.subtasks(st, ev)[0]
        self.assertIn("## Tester's proposed conformance cases\nCase 1: 1+1 prints 2, exit 0.", a.body)
        other = ev + [{"type": "comment_posted", "actor": DESIGNERS[0], "subject": {"rfc": "0004"},
                       "data": {"body": "Designer chatter."}}]
        self.assertNotIn("Designer chatter.", self.subtasks(st, other)[0].body)
        long = ev[:1] + [{"type": "comment_posted", "actor": self.TESTER, "subject": {"rfc": "0004"},
                          "data": {"body": "x" * 9000}}]
        section = self.subtasks(st, long)[0].body.split("## Tester's proposed conformance cases\n")[1]
        self.assertLessEqual(len(section.rstrip("\n")), o.TESTER_CAP)

    def test_subtask_with_noop_sessions_is_skipped_and_escalated(self):
        st, check = self.state(set(), noops={"0004:2": 3})
        st["prs"] = {}  # no shared PR: the plan comes from the base branch
        repo = FakeRepo(files={"rfcs/0004.plan.md": self.PLAN})
        self.assertEqual(self.subtasks(st, [], repo=repo), [])
        revise = [a for a in run("design", state=st, repo=repo) if a.kind == "revise"]
        self.assertEqual(len(revise), 1)
        self.assertIn("3 sessions made no change", revise[0].body)
        st["noops"] = {"0004:2": 2}
        self.assertEqual(len(self.subtasks(st, [], repo=repo)), 1)

    def test_size_refusals_split_the_plan_line_not_the_rfc(self):
        # run 47213553858: a 541-line subtask 13 was refused 30 times while the designer revised the RFC forever
        st, check = self.state(set(), noops={"0004:2": 3})
        st["noop_size"] = {"0004:2": 3}
        self.assertEqual([a for a in run("design", state=st, repo=self.repo()) if a.kind == "revise"], [])
        split = [a for a in run("implement", state=st, repo=self.repo(), events=[]) if a.kind == "plan"]
        self.assertEqual(len(split), 1)
        self.assertEqual((split[0].header["rfc"], split[0].header["pr"]), ("0004", 30))
        self.assertNotIn("subtask", split[0].header)  # a plan session: its update is not a subtask
        self.assertIn("refused 3 times", split[0].body)
        self.assertIn("- [ ] 2. b", split[0].body)
        st["noops"], st["noop_size"] = {"0004:2": 6}, {"0004:2": 6}  # split did not help: back to the designer
        self.assertEqual([a.kind for a in run("implement", state=st, repo=self.repo(), events=[])], [])
        self.assertEqual(len([a for a in run("design", state=st, repo=self.repo()) if a.kind == "revise"]), 1)

    def test_scribe_digest_lines_carry_event_data(self):
        ev = [{"seq": 1, "ts": "t", "type": "vote_cast", "actor": "a", "subject": {"rfc": "0004"},
               "data": {"vote": "approve", "zlong": "x" * 500}}]
        line = [ln for ln in run("scribe", state={}, events=ev)[0].body.splitlines() if ln.startswith("- 1 ")][0]
        self.assertIn('"vote":"approve"', line)
        self.assertNotIn("x" * 201, line)

    def test_architect_brief_lists_open_user_issues(self):
        st = {"rfcs": {}, "issues": {"5": {"number": 5, "title": "Brackets confuse me", "status": "open"}}}
        body = run("architect", state=st)[0].body
        self.assertIn("\n- #5 Brackets confuse me", body)
        self.assertIn("close_issue", body)

    def test_architect_brief_names_owner_superseded_rfcs(self):
        st = {"rfcs": {"0020": {"slug": "kernel-v8", "status": "superseded"}}, "issues": {}}
        ev = [{"seq": 1, "ts": "t", "type": "rfc_superseded", "actor": "mergebot", "subject": {"rfc": "0020"},
               "data": {"rfc": "0020", "commit": "3f1aaaec0000", "reason": "owner"}}]
        body = run("architect", state=st, events=ev)[0].body
        self.assertIn("- RFC 0020 (kernel-v8): superseded by owner commit 3f1aaaec", body)

    def test_architect_is_asked_to_revise_its_own_sent_back_pr(self):
        st = {"rfcs": {}, "issues": {}, "prs": {"7": {"number": 7, "status": "open", "author": "architect",
                                                      "class": "docs", "branch": "agent/docs-x", "head_sha": "h"}}}
        ev = [{"seq": 1, "ts": "t", "type": "review_posted", "actor": "reviewer", "subject": {"pr": 7},
               "data": {"verdict": "request_changes", "body": "delete the clause"}}]
        repo = FakeRepo(refs={"agent/docs-x": {"architecture/RULINGS.md": "PR-BRANCH-TEXT"}})
        body = run("architect", state=st, events=ev, repo=repo)[0].body
        self.assertIn("Your open PR 7 was sent back", body)
        self.assertIn("update_pr", body)
        self.assertIn("delete the clause", body)
        self.assertIn("PR-BRANCH-TEXT", body)  # the scratch copy has only main's file

    def test_use_phase_stops_over_the_open_issue_cap(self):
        class Card(FakeRepo):
            def read(self, path, *a, **k):
                return "card" if path == "spec/card.md" else super().read(path, *a, **k)
        few = {"rfcs": {}, "issues": {"5": {"number": 5, "title": "Brackets", "status": "open"}}}
        many = {"rfcs": {}, "issues": {str(n): {"number": n, "title": "t", "status": "open"} for n in range(40)}}
        self.assertIn("- #5 Brackets", run("use", state=few, repo=Card())[0].body)
        self.assertEqual(run("use", state=many, repo=Card()), [])


class WorkingFirstTest(unittest.TestCase):
    # Run 48981831395: 8% of first attempts passed while designers were asked for checklist features.
    def test_focus_is_the_findings_while_pass1_is_below_the_floor(self):
        rules = {"bench": {"working_pass1": 0.5}}
        low = FakeRepo(files={"audit/bench/2026-12-13/dev.json": '{"metrics": {"pass1": 0.08}}'})
        ok = FakeRepo(files={"audit/bench/2026-12-13/dev.json": '{"metrics": {"pass1": 0.6}}'})
        self.assertIn("Working first", o.focus_for({"rfcs": {}}, 0, low, rules))
        self.assertNotIn("Working first", o.focus_for({"rfcs": {}}, 0, ok, rules))
        self.assertEqual(o.not_working(FakeRepo(), rules), "")  # no benchmark yet


class SupermajorityTest(unittest.TestCase):
    def test_votes_at_the_bar_waive_rule_6_without_the_front_matter_key(self):
        # RFC 0113: 5 to 0, no `alters_tests`, 194 tests to rewrite, subtask 2 BLOCKED for two nights.
        from tools.lib import rfc as F
        rules = {"quorum": 3, "supermajority_ratio": 0.75}
        voters = {"a", "b", "c", "d"}
        rec = lambda *vs: {"author": "x", "votes": {n: {"vote": v} for n, v in zip("abcdx", vs)}}
        self.assertTrue(F.supermajority(rec("approve", "approve", "approve", "reject"), voters, rules))
        self.assertFalse(F.supermajority(rec("approve", "approve", "reject", "reject"), voters, rules))
        self.assertFalse(F.supermajority(rec("approve", "approve", "abstain", "abstain"), voters, rules))  # no quorum


if __name__ == "__main__":
    unittest.main()


class Superseded(unittest.TestCase):
    def test_superseded_founding_rfc_reopens_with_the_token_premise(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], status="accepted", slug="name"),
                       "0002": rfc("0002", DESIGNERS[1], status="superseded", slug="lexical-syntax"),
                       "0003": rfc("0003", DESIGNERS[2], status="accepted", slug="kernel"),
                       "0004": rfc("0004", DESIGNERS[0], status="accepted", slug="diagnostic-style")}}
        asgs = run("design", state=st)
        body = "\n".join(a.body for a in asgs)
        self.assertIn("lexical-syntax-v2", body)
        self.assertIn("fewest tokens", body)

    def test_superseded_rfc_brief_carries_owner_premise_findings(self):
        st = {"rfcs": {"0001": rfc("0001", DESIGNERS[0], status="accepted", slug="name"),
                       "0002": rfc("0002", DESIGNERS[1], status="superseded", slug="lexical-syntax"),
                       "0003": rfc("0003", DESIGNERS[2], status="accepted", slug="kernel"),
                       "0004": rfc("0004", DESIGNERS[0], status="accepted", slug="diagnostic-style")}}
        repo = FakeRepo({"governance/premise/0002.md": "Drop `;`."})
        body = "\n".join(a.body for a in run("design", state=st, repo=repo))
        self.assertIn("Drop `;`.", body)

    def test_superseded_non_founding_findings_reach_proposals_until_replaced(self):
        rfcs = {"0001": rfc("0001", DESIGNERS[0], status="superseded", slug="byte-type-v2"),
                "0002": rfc("0002", DESIGNERS[0], status="rejected", slug="byte-type")}
        repo = FakeRepo({"governance/premise/0001.md": "Use `byte-range`."})
        text = o.superseded_on_premise(repo, rfcs)
        self.assertIn("Use `byte-range`.", text)
        self.assertIn("byte-type-v3", text)
        rfcs["0003"] = rfc("0003", DESIGNERS[1], status="discussion", slug="byte-type-v3")
        self.assertEqual(o.superseded_on_premise(repo, rfcs), "")
