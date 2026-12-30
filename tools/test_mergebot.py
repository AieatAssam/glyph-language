"""Voting, gate rules, cooldown, and the mergebot commands run against temp git repos (dry mode)."""
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from bench.harness import common as BC, plan as PL
from tools import mergebot as MB
from tools.lib import audit, gitops, rfc as F, roster as RO, rules as R
from tools.lib import state as S

REPO = Path(__file__).resolve().parents[1]
RULES = R.load_rules(REPO)
ROSTER = RO.load_roster(REPO)
VOTERS = RO.voters(ROSTER)  # designer-min, designer-prag, designer-safe, impl-1, impl-2, tester


def vote_rec(author, votes, alters=False, breaking=False):
    return {"author": author, "votes": {a: {"vote": v, "rationale": ""} for a, v in votes.items()},
            "alters_tests": alters, "breaking": breaking}


class VotingTests(unittest.TestCase):
    def test_voters_are_the_agents_who_read_the_whole_rfc(self):
        self.assertEqual(VOTERS, {"designer-min", "designer-prag", "designer-safe", "impl-1", "impl-2", "tester"})

    def test_quorum_needs_three_votes_that_take_a_side(self):
        rec = vote_rec("designer-min", {"impl-1": "approve", "tester": "approve"})
        res = F.tally(rec, VOTERS, RULES)
        self.assertEqual(res["outcome"], "rejected")
        self.assertIn("no quorum", res["reason"])

    def test_abstentions_do_not_make_quorum(self):
        # RFC 0085: one approval and four abstentions was "1/1 approve" and accepted.
        rec = vote_rec("designer-safe", {"designer-min": "abstain", "designer-prag": "abstain",
                                         "impl-1": "abstain", "impl-2": "abstain", "tester": "approve"})
        res = F.tally(rec, VOTERS, RULES)
        self.assertEqual(res["outcome"], "rejected")
        self.assertIn("no quorum: 1 approve or reject, 3 required", res["reason"])

    def test_author_votes_are_ignored(self):
        rec = vote_rec("designer-min", {"designer-min": "approve", "designer-prag": "approve",
                                        "impl-1": "approve", "tester": "approve", "impl-2": "approve"})
        res = F.tally(rec, VOTERS, RULES)
        self.assertEqual(res["ignored"], {"designer-min": "author"})
        self.assertEqual(res["outcome"], "accepted")

    def test_non_voters_are_ignored(self):
        rec = vote_rec("designer-min", {"reviewer": "reject", "scribe": "reject", "user-1": "approve"})
        res = F.tally(rec, VOTERS, RULES)
        self.assertEqual(res["ignored"], {"reviewer": "not a voter", "scribe": "not a voter",
                                          "user-1": "not a voter"})
        self.assertEqual(res["approve"] + res["reject"] + res["abstain"], 0)

    def test_abstentions_do_not_count_against_ratio(self):
        rec = vote_rec("designer-min", {"designer-prag": "approve", "impl-1": "approve",
                                        "tester": "approve", "impl-2": "abstain", "designer-safe": "abstain"})
        self.assertEqual(F.tally(rec, VOTERS, RULES)["outcome"], "accepted")

    def test_only_abstentions_rejected(self):
        rec = vote_rec("designer-min", {"designer-prag": "abstain", "impl-1": "abstain",
                                        "tester": "abstain", "impl-2": "abstain"})
        res = F.tally(rec, VOTERS, RULES)
        self.assertEqual((res["outcome"], res["reason"]), ("rejected", "only abstentions"))

    def test_two_thirds_boundary_accepts(self):
        rec = vote_rec("designer-min", {"designer-prag": "approve", "impl-1": "approve",
                                        "tester": "reject"})
        self.assertEqual(F.tally(rec, VOTERS, RULES)["outcome"], "accepted")

    def test_just_below_two_thirds_rejects(self):
        rec = vote_rec("designer-min", {"designer-prag": "approve", "impl-1": "approve",
                                        "tester": "approve", "impl-2": "reject",
                                        "designer-safe": "reject"})
        self.assertEqual(F.tally(rec, VOTERS, RULES)["outcome"], "rejected")

    def test_supermajority_for_altered_tests(self):
        votes = {"designer-prag": "approve", "impl-1": "approve", "tester": "reject"}
        self.assertEqual(F.tally(vote_rec("designer-min", votes), VOTERS, RULES)["outcome"], "accepted")
        res = F.tally(vote_rec("designer-min", votes, alters=True), VOTERS, RULES)
        self.assertEqual(res["outcome"], "rejected")
        five = dict(votes, **{"impl-2": "approve", "designer-safe": "approve"})
        res = F.tally(vote_rec("designer-min", five, breaking=True), VOTERS, RULES)
        self.assertEqual(res["outcome"], "accepted")
        self.assertTrue(res["accepted_super"])


class CooldownAndCapTests(unittest.TestCase):
    def _state(self, cycles, status_cycle, status="rejected", slug="tuples"):
        st = S.empty_state()
        st["cycles"] = cycles
        st["rfcs"]["0003"] = {"number": "0003", "slug": slug, "status": status,
                              "status_cycle": status_cycle, "author": "designer-min"}
        return st

    def test_cooldown_blocks_for_ten_nights(self):
        days = [f"2026-11-{d:02d}/c1" for d in range(1, 15)]
        st = self._state(days, status_cycle=5)  # nights since: 9
        self.assertTrue(F.in_cooldown(st, "tuples", RULES))
        self.assertEqual(F.open_refusal(st, "designer-prag", "tuples", RULES), "resubmit cooldown in effect")

    def test_cooldown_clears_after_ten_nights(self):
        days = [f"2026-11-{d:02d}/c1" for d in range(1, 15)]
        st = self._state(days, status_cycle=3)  # nights since: 11
        self.assertFalse(F.in_cooldown(st, "tuples", RULES))
        self.assertIsNone(F.open_refusal(st, "designer-prag", "tuples", RULES))

    def test_other_slugs_are_not_blocked(self):
        st = self._state(["2026-11-01/c1"], status_cycle=0)
        self.assertFalse(F.in_cooldown(st, "other", RULES))

    def test_max_open_rfcs_refuses_sixth(self):
        st = S.empty_state()
        for i in range(5):
            st["rfcs"][f"{i:04d}"] = {"number": f"{i:04d}", "slug": f"s{i}", "status": "discussion",
                                      "author": f"designer-{i}"}
        self.assertIn("max_open_rfcs", F.open_refusal(st, "designer-new", "fresh", RULES))

    def test_per_designer_cap(self):
        st = S.empty_state()
        for i in range(2):
            st["rfcs"][f"{i:04d}"] = {"number": f"{i:04d}", "slug": f"s{i}", "status": "voting",
                                      "author": "designer-min"}
        self.assertIn("per_designer", F.open_refusal(st, "designer-min", "fresh", RULES))


class GateTests(unittest.TestCase):
    def _pr(self, **over):
        pr = {"class": "bugfix", "role": "implementer", "rfc_present": False, "rfc_status": None,
              "rfc_accepted_super": False, "changed_files": ["compiler/stage0/x.ts"],
              "head_sha": "abc", "reviews": [{"agent": "reviewer", "verdict": "approve", "sha": "abc"}]}
        pr.update(over)
        return pr

    def _checks(self, **over):
        cr = {str(n): True for n in range(4, 12)}
        cr.update({k: v for k, v in over.items()})
        return cr

    def _run(self, pr=None, check_rules=None, **extra):
        ctx = {"pr": pr or self._pr(), "check_rules": check_rules or self._checks()}
        ctx.update(extra)
        return {r["rule"]: r for r in R.evaluate_gate(ctx, RULES)}

    def test_plan_only_pr_skips_code_rules_and_review(self):
        pr = self._pr(**{"class": "language", "rfc_present": True, "rfc_status": "implementing",
                         "changed_files": ["rfcs/0001.plan.md"]})
        fails = self._checks(**{str(n): False for n in range(4, 12)})  # base has no compiler yet
        self.assertTrue(all(r["ok"] for r in self._run(pr=pr, check_rules=fails).values()))
        pr["reviews"] = []
        self.assertTrue(self._run(pr=pr, check_rules=fails)[14]["ok"])  # a plan merges unreviewed
        pr["changed_files"] = ["rfcs/0001.plan.md", "compiler/x.ts"]
        self.assertFalse(self._run(pr=pr, check_rules=fails)[3]["ok"])

    def test_clean_bugfix_passes_everything(self):
        res = self._run()
        self.assertTrue(all(r["ok"] for r in res.values()), res)

    def test_rule1_refuses_protected_and_wrong_role_paths(self):
        self.assertFalse(self._run(pr=self._pr(changed_files=["governance/RULES.md"]))[1]["ok"])
        self.assertFalse(self._run(pr=self._pr(role="reviewer", changed_files=["compiler/x.ts"]))[1]["ok"])
        self.assertFalse(self._run(pr=self._pr(role="implementer", changed_files=[]))[1]["ok"])
        # A file judged by its own last push: an implementer's compiler file in a tester's PR passes.
        mixed = self._pr(role="tester", changed_files=["compiler/stage0/x.ts", "conformance/a.test"],
                         file_roles={"compiler/stage0/x.ts": "implementer", "conformance/a.test": "tester"})
        self.assertTrue(self._run(pr=mixed)[1]["ok"])
        self.assertFalse(self._run(pr=self._pr(role="tester", changed_files=["compiler/stage0/x.ts"]))[1]["ok"])

    def test_rule2_language_needs_accepted_rfc(self):
        pr = self._pr(**{"class": "language", "rfc_present": True, "rfc_status": "voting",
                         "changed_files": ["spec/a", "compiler/self/a", "conformance/a", "examples/a"]})
        self.assertFalse(self._run(pr=pr)[2]["ok"])
        pr["rfc_status"] = "implementing"
        self.assertTrue(self._run(pr=pr)[2]["ok"])

    def test_rule3_language_bundles_all_parts(self):
        pr = self._pr(**{"class": "language", "rfc_present": True, "rfc_status": "accepted",
                         "changed_files": ["spec/a", "compiler/self/a"]})
        self.assertFalse(self._run(pr=pr)[3]["ok"])

    def test_rule3_conformance_only_pr_is_judged_by_rules_5_and_6(self):
        pr = self._pr(**{"class": "language", "rfc_present": True, "rfc_status": "implementing",
                         "changed_files": ["conformance/parse/v6-a.test", "conformance/lex/v6-b.test"]})
        self.assertTrue(self._run(pr=pr)[3]["ok"])
        self.assertFalse(self._run(pr=pr, check_rules=self._checks(**{"5": False}))[5]["ok"])
        self.assertFalse(self._run(pr=pr, tests_altered=True)[6]["ok"])
        # Any code or spec file in the PR brings the full bundle back.
        pr["changed_files"].append("compiler/self/a")
        self.assertFalse(self._run(pr=pr)[3]["ok"])

    def test_docs_class_cannot_carry_compiler_or_spec(self):
        pr = self._pr(**{"class": "docs", "rfc_present": False, "changed_files": ["architecture/ROADMAP.md"]})
        res = self._run(pr=pr)
        self.assertTrue(res[2]["ok"] and res[3]["ok"])
        for f in ("compiler/stage0/src/a.ts", "spec/card.md"):
            pr = self._pr(**{"class": "docs", "rfc_present": False, "changed_files": ["architecture/ROADMAP.md", f]})
            res = self._run(pr=pr)
            self.assertFalse(res[2]["ok"])  # no RFC: not exempt any more
            self.assertFalse(res[3]["ok"])  # and the bundle is required

    def test_rule6_altered_test_needs_supermajority(self):
        res = self._run(tests_altered=True)
        self.assertFalse(res[6]["ok"])
        res = self._run(tests_altered=True, pr=self._pr(rfc_accepted_super=True))
        self.assertTrue(res[6]["ok"])

    def test_rules_4_to_11_come_from_check(self):
        cr = self._checks(**{"7": False})
        res = self._run(check_rules=cr)
        self.assertFalse(res[7]["ok"])
        self.assertTrue(res[8]["ok"])

    def test_rule14_needs_approval_on_head_sha(self):
        pr = self._pr(reviews=[{"agent": "reviewer", "verdict": "approve", "sha": "old"}])
        res = self._run(pr=pr)
        self.assertFalse(res[14]["ok"])

    def test_rule12_and_13_off_when_gates_off(self):
        res = self._run()
        self.assertTrue(res[12]["ok"])
        self.assertTrue(res[13]["ok"])

    def test_first_failure_is_lowest_rule(self):
        res = self._run(check_rules=self._checks(**{"5": False, "9": False}))
        self.assertEqual(R.first_failure(list(res.values()))["rule"], 5)

    def test_stability_window_after_self_hosting(self):
        stab = {"self_hosted": True, "last_breaking": "2026-11-15", "today": "2026-11-19"}
        pr = self._pr(**{"class": "language", "rfc_present": True, "rfc_status": "accepted",
                         "breaking": True,
                         "changed_files": ["spec/a", "compiler/self/a", "conformance/a", "examples/a"]})
        self.assertFalse(self._run(pr=pr, stability=stab)[2]["ok"])
        self.assertTrue(self._run(pr=pr, stability=dict(stab, today="2026-11-22"))[2]["ok"])
        self.assertTrue(self._run(pr=pr, stability=dict(stab, self_hosted=False))[2]["ok"])

    def test_owner_path_protection(self):
        self.assertTrue(R.is_protected("governance/roster.yml"))
        self.assertTrue(R.is_protected("tools/lib/audit.py"))
        self.assertFalse(R.is_protected("compiler/stage0/x.ts"))


GIT_ENV = {"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.invalid",
           "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.invalid"}


class RepoTestCase(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="glyph-mb-"))
        self.addCleanup(shutil.rmtree, self.root, True)
        self.env = mock.patch.dict(os.environ, dict(
            GLYPH_DRY="1", RUN_DATE="2026-11-19", CYCLE="1", BASE_BRANCH="main", **GIT_ENV))
        self.env.start()
        self.addCleanup(self.env.stop)
        self.git("init", "-b", "main")
        (self.root / "governance").mkdir()
        for name in ("RULES.md", "roster.yml"):
            shutil.copy(REPO / "governance" / name, self.root / "governance" / name)
        (self.root / "audit").mkdir()
        (self.root / "audit" / ".keep").write_text("", encoding="utf-8")
        self.commit("base", ["governance", "audit"])

    def git(self, *args):
        return subprocess.run(["git", "-C", str(self.root), *args], check=True,
                              capture_output=True, text=True).stdout.strip()

    def commit(self, msg, paths=None):
        self.git("add", "-A")
        self.git("commit", "-m", msg, "--allow-empty")
        return self.git("rev-parse", "HEAD")

    def write(self, rel, text):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")

    def emit(self, type, subject, data, actor, idem=None):
        return audit.append_event(self.root, type=type, actor=actor, session="s",
                                  subject=subject, data=data, ts="2026-11-19T09:00:00Z", idem=idem)

    def cycles(self, n):
        for i in range(n):
            self.emit("cycle_started", {}, {"cycle": f"2026-11-1{i}/c1"}, "mergebot")


class MergebotRepoTests(RepoTestCase):
    def test_open_records_owner_change_once(self):
        self.write("governance/RULES.md", (self.root / "governance" / "RULES.md").read_text() + "\n")
        self.commit("owner edits rules")
        first = MB.cmd_open(self.root)
        self.assertEqual(first["owner_events"], 1)
        types = [e["type"] for e in audit.load_events(self.root)]
        self.assertIn("rules_changed", types)
        self.assertIn("cycle_started", types)
        MB.cmd_open(self.root)
        types = [e["type"] for e in audit.load_events(self.root)]
        self.assertEqual(types.count("rules_changed"), 1)
        self.assertEqual(types.count("cycle_started"), 1)

    def test_owner_trailer_supersedes_an_rfc_once(self):
        self.write("notes.txt", "x\n")
        self.commit("Drop the toy\n\nOwner-Supersedes-RFC: 0001")
        MB.cmd_open(self.root)
        MB.cmd_open(self.root)
        ev = [e for e in audit.load_events(self.root) if e["type"] == "rfc_superseded"]
        self.assertEqual([e["subject"] for e in ev], [{"rfc": "0001"}])

    def test_bot_commits_are_not_owner_events(self):
        self.write("governance/roster.yml", "agents: []\n")
        self.commit("Audit: roster touch\n\nBot: mergebot")
        self.assertEqual(MB.cmd_open(self.root)["owner_events"], 0)

    def test_night_open_records_no_cycle(self):
        MB.cmd_open(self.root, night=True)
        self.assertNotIn("cycle_started", [e["type"] for e in audit.load_events(self.root)])

    def test_bootstrap_installs_bytes_and_records_hash(self):
        wasm = self.root / "built.wasm"
        wasm.write_bytes(b"\0asm\x01\0\0\0")
        out = MB.cmd_bootstrap(self.root, str(wasm))
        self.assertEqual((self.root / "compiler" / "bootstrap" / "glyphc.wasm").read_bytes(),
                         wasm.read_bytes())
        releases = [e for e in audit.load_events(self.root) if e["type"] == "release"]
        self.assertEqual(releases[-1]["data"]["sha256"], out["sha256"])

    def test_ingest_is_idempotent(self):
        pub = self.root / "pub"
        pub.mkdir()
        line = {"ts": "2026-11-19T10:00:00Z", "type": "rfc_opened", "actor": "designer-min",
                "session": "2026-11-19/c1/design/designer-min", "subject": {"rfc": "0001"},
                "data": {"title": "T", "slug": "t", "author": "designer-min", "class": "language",
                         "pr": 11, "branch": "agent/rfc-0001"}, "idem": "s#0"}
        (pub / "events.jsonl").write_text(json.dumps(line) + "\n", encoding="utf-8")
        self.assertEqual(MB.cmd_ingest(self.root, [str(pub)])["appended"], 1)
        self.assertEqual(MB.cmd_ingest(self.root, [str(pub)])["appended"], 0)
        self.assertEqual(S.load_state(self.root)["rfcs"]["0001"]["status"], "discussion")

    def test_ingest_exits_nonzero_when_every_session_failed(self):
        pub = self.root / "pub"
        for name, outcome in (("a", "failed"), ("b", "failed")):
            d = pub / "sessions" / name
            d.mkdir(parents=True)
            (d / "session.json").write_text(json.dumps(
                {"agent": name, "session": f"r1/c1/design/{name}", "outcome": outcome}), encoding="utf-8")
        with mock.patch.dict(os.environ, {"GLYPH_ROOT": str(self.root)}):
            self.assertEqual(MB.main(["ingest", str(pub)]), 1)
            (pub / "sessions" / "b" / "session.json").write_text(json.dumps(
                {"agent": "b", "session": "r1/c1/design/b2", "outcome": "ok"}), encoding="utf-8")
            self.assertEqual(MB.main(["ingest", str(pub)]), 0)

    def test_ingest_refuses_over_cap_and_escalates(self):
        for i in range(5):
            self.emit("rfc_opened", {"rfc": f"{i + 1:04d}"},
                      {"title": f"x{i}", "slug": f"x{i}", "author": f"designer-{i}", "class": "language"},
                      f"designer-{i}")
        pub = self.root / "pub"
        pub.mkdir()
        line = {"ts": "2026-11-19T10:00:00Z", "type": "rfc_opened", "actor": "designer-min",
                "session": "s", "subject": {"rfc": "0006"},
                "data": {"title": "T", "slug": "t", "author": "designer-min", "class": "language",
                         "pr": 12}, "idem": "s#1"}
        (pub / "events.jsonl").write_text(json.dumps(line) + "\n", encoding="utf-8")
        out = MB.cmd_ingest(self.root, [str(pub)])
        self.assertEqual(out["refused"], 1)
        st = S.load_state(self.root)
        self.assertNotIn("0006", st["rfcs"])
        self.assertEqual(st["escalations"][-1]["data"]["kind"], "open_refused")

    def test_decide_moves_to_voting_then_accepts_and_writes_record(self):
        self.emit("rfc_opened", {"rfc": "0001"},
                  {"title": "T", "slug": "t", "author": "designer-min", "class": "language"},
                  "designer-min")
        self.cycles(2)
        MB.cmd_decide(self.root)
        self.assertEqual(S.load_state(self.root)["rfcs"]["0001"]["status"], "voting")
        self.cycles(1)
        for a in ("designer-min", "designer-prag", "impl-1", "tester", "user-1", "user-2"):
            self.emit("vote_cast", {"rfc": "0001"}, {"vote": "approve", "rationale": "ok"}, a)
        out = MB.cmd_decide(self.root)
        self.assertEqual(out["decided"], [("0001", "accepted")])
        st = S.load_state(self.root)
        self.assertEqual(st["rfcs"]["0001"]["status"], "implementing")
        self.assertTrue((self.root / "rfcs" / "0001-t.md").exists())
        record = (self.root / "audit" / "decisions" / "0001.md").read_text(encoding="utf-8")
        self.assertIn("outcome: accepted", record)
        self.assertIn("- designer-prag: approve", record)
        self.assertIn("## Ignored", record)
        self.assertIn("designer-min: author", record)

    def test_merge_passes_gate_and_squashes(self):
        self.git("checkout", "-b", "agent/impl-0002")
        self.write("compiler/stage0/fix.ts", "export const x = 1;\n")
        self.git("add", "-A")
        self.git("commit", "-qm", "fix", "--author", "impl-1 <impl-1@agents.glyph-language.invalid>")
        self.write("conformance/fix.test", "x\n")
        self.git("add", "-A")
        self.git("commit", "-qm", "test", "--author", "tester <tester@agents.glyph-language.invalid>")
        head = self.git("rev-parse", "HEAD")
        self.git("checkout", "main")
        self.emit("pr_opened", {"pr": 2},
                  {"branch": "agent/impl-0002", "class": "bugfix", "rfc": None, "author": "impl-1",
                   "head_sha": head}, "impl-1")
        self.emit("review_posted", {"pr": 2}, {"verdict": "approve", "sha": head}, "reviewer")
        base = self.git("rev-parse", "main")
        checks = self.root / "checks"
        checks.mkdir()
        rules = {str(n): {"ok": True, "detail": ""} for n in range(4, 12)}
        (checks / "2.json").write_text(json.dumps({"pr": 2, "sha": head, "base_sha": base,
                                                   "rules": rules}), encoding="utf-8")
        out = MB.cmd_merge(self.root, checks)
        self.assertEqual(out["merged"], 2)
        self.assertEqual((self.root / "spec" / "VERSION").read_text().strip(), "0.0.1")
        msg = self.git("log", "--format=%B", "--grep", "Merge PR #2")
        self.assertIn("Bot: mergebot", msg)
        self.assertIn("Check-Sha: " + head, msg)
        self.assertIn("Co-authored-by: tester <tester@agents.glyph-language.invalid>", msg)
        self.assertEqual(self.git("log", "-1", "--format=%an", "--grep", "Merge PR #2"), "impl-1")
        self.assertEqual(S.load_state(self.root)["prs"]["2"]["status"], "merged")

    def test_gate_judges_files_by_the_agent_that_pushed_the_head_not_the_opener(self):
        self.git("checkout", "-b", "agent/impl-0003")
        self.write("conformance/fix.test", "x\n")
        first = self.commit("test")
        self.write("compiler/stage0/fix.ts", "export const x = 1;\n")
        head = self.commit("fix")
        self.git("checkout", "main")
        self.emit("pr_opened", {"pr": 3}, {"branch": "agent/impl-0003", "class": "bugfix", "rfc": None,
                                           "author": "tester", "head_sha": first}, "tester")
        self.emit("pr_updated", {"pr": 3}, {"head_sha": head}, "impl-1")
        self.emit("review_posted", {"pr": 3}, {"verdict": "approve", "sha": head}, "reviewer")
        checks = self.root / "checks"
        checks.mkdir()
        rules = {str(n): {"ok": True, "detail": ""} for n in range(4, 12)}
        (checks / "3.json").write_text(json.dumps({"pr": 3, "sha": head, "base_sha": self.git("rev-parse", "main"),
                                                   "rules": rules}), encoding="utf-8")
        self.assertEqual(MB.cmd_merge(self.root, checks)["merged"], 3)

    def _merge_branch(self, n, branch, files, subtask, rfc="0001", start="main"):
        self.commit("audit so far")
        self.git("checkout", "-q", "-b", branch, start)
        for rel, text in files.items():
            self.write(rel, text)
        head = self.commit(branch)
        self.git("checkout", "-q", "main")
        self.emit("pr_opened", {"pr": n}, {"branch": branch, "class": "language", "rfc": rfc,
                                           "author": "impl-1", "head_sha": head, "subtask": subtask}, "impl-1")
        self.emit("review_posted", {"pr": n}, {"verdict": "approve", "sha": head}, "reviewer")
        checks = self.root / f"checks{n}"
        checks.mkdir()
        rules = {str(k): {"ok": True, "detail": ""} for k in range(4, 12)}
        (checks / f"{n}.json").write_text(json.dumps({"pr": n, "sha": head, "base_sha": self.git("rev-parse", "main"),
                                                      "rules": rules}), encoding="utf-8")
        return MB.cmd_merge(self.root, checks)

    def test_a_branch_cut_before_its_plan_merged_wins_the_plan_conflict(self):
        self.emit("rfc_opened", {"rfc": "0001"}, {"title": "T", "slug": "t", "author": "designer-min",
                                                  "class": "language"}, "designer-min")
        self.emit("rfc_status", {"rfc": "0001"}, {"rfc": "0001", "from": "discussion", "to": "implementing",
                                                  "reason": "test"}, "mergebot")
        old = self.commit("audit so far")
        plan = "- [ ] 1. lexer\n- [ ] 2. codegen\n"
        self.assertEqual(self._merge_branch(5, "agent/impl-0001", {"rfcs/0001.plan.md": plan}, None)["merged"], 5)
        bundle = {"rfcs/0001.plan.md": plan.replace("[ ] 1", "[x] 1") + "- [ ] 3. more\n", "spec/core/a.md": "a\n",
                  "compiler/stage0/a.ts": "a\n", "conformance/a.test": "a\n", "examples/a.gl": "a\n"}
        self.assertEqual(self._merge_branch(6, "agent/impl-0001-s", bundle, 2, start=old)["merged"], 6)
        self.assertEqual((self.root / "rfcs" / "0001.plan.md").read_text(), bundle["rfcs/0001.plan.md"])

    def test_plan_merge_does_not_implement_rfc_or_bump_spec(self):
        self.emit("rfc_opened", {"rfc": "0001"}, {"title": "T", "slug": "t", "author": "designer-min",
                                                  "class": "language"}, "designer-min")
        self.emit("rfc_status", {"rfc": "0001"}, {"rfc": "0001", "from": "discussion", "to": "implementing",
                                                  "reason": "test"}, "mergebot")
        plan = "- [ ] 1. lexer\n- [ ] 2. codegen\n"
        self.assertEqual(self._merge_branch(5, "agent/impl-0001", {"rfcs/0001.plan.md": plan}, None)["merged"], 5)
        self.assertEqual(S.load_state(self.root)["rfcs"]["0001"]["status"], "implementing")
        self.assertFalse((self.root / "spec" / "VERSION").exists())
        bundle = {"rfcs/0001.plan.md": plan.replace("[ ]", "[x]"), "spec/core/a.md": "a\n",
                  "compiler/stage0/a.ts": "a\n", "conformance/a.test": "a\n", "examples/a.gl": "a\n"}
        self.assertEqual(self._merge_branch(6, "agent/impl-0001-s", bundle, 2)["merged"], 6)
        self.assertEqual(S.load_state(self.root)["rfcs"]["0001"]["status"], "implemented")
        self.assertEqual((self.root / "spec" / "VERSION").read_text().strip(), "0.1.0")

    def test_one_merge_implements_every_fully_ticked_plan(self):
        self.emit("rfc_opened", {"rfc": "0011"}, {"title": "Name", "slug": "name", "author": "designer-min",
                                                  "class": "language"}, "designer-min")
        self.emit("rfc_opened", {"rfc": "0014"}, {"title": "Syntax", "slug": "lexical-syntax",
                                                  "author": "designer-min", "class": "language"}, "designer-min")
        for n in ("0011", "0014"):
            self.emit("rfc_status", {"rfc": n}, {"rfc": n, "from": "discussion", "to": "implementing",
                                                 "reason": "test"}, "mergebot")
        plans = {"rfcs/0011.plan.md": "- [x] 1. a\n", "rfcs/0014.plan.md": "- [x] 1. b\n"}
        bundle = {**plans, "spec/core/a.md": "a\n", "compiler/stage0/a.ts": "a\n",
                  "conformance/a.test": "a\n", "examples/a.gl": "a\n"}
        self.assertEqual(self._merge_branch(7, "agent/impl-0014", bundle, 1, rfc="0014")["merged"], 7)
        merged = [e for e in audit.load_events(self.root) if e["type"] == "merged"][-1]
        self.assertEqual(merged["data"]["rfcs_implemented"], ["0011", "0014"])
        self.assertEqual((self.root / "spec" / "VERSION").read_text().strip(), "0.1.0")

    def test_mid_plan_gate_failure_is_not_a_stuck_subtask(self):
        for n, plan in ((7, "- [x] 1. a\n- [ ] 2. b\n"), (8, "- [x] 1. a\n- [x] 2. b\n")):
            self.commit("audit so far")
            branch = f"agent/impl-000{n}"
            self.git("checkout", "-q", "-b", branch)
            self.write(f"rfcs/000{n}.plan.md", plan)
            self.write(f"compiler/x{n}.ts", "x")  # not plan-only: a plan-only PR skips the code rules
            head = self.commit(branch)
            self.git("checkout", "-q", "main")
            self.emit("pr_opened", {"pr": n}, {"branch": branch, "class": "bugfix", "rfc": f"000{n}",
                                               "author": "impl-1", "head_sha": head, "subtask": 1}, "impl-1")
            checks = self.root / f"checks{n}"
            checks.mkdir()
            rules = {str(k): {"ok": k != 5, "detail": ""} for k in range(4, 12)}
            (checks / f"{n}.json").write_text(json.dumps({"pr": n, "sha": head, "base_sha": self.git("rev-parse", "main"),
                                                          "rules": rules}), encoding="utf-8")
            MB.cmd_merge(self.root, checks)
        blocked = {e["data"]["pr"]: e["data"]["subtask"] for e in audit.load_events(self.root)
                   if e["type"] == "gate_blocked"}
        self.assertEqual(blocked, {7: None, 8: 1})

    def test_merge_blocks_without_approval(self):
        self.git("checkout", "-b", "agent/impl-0003")
        self.write("compiler/stage0/fix.ts", "y\n")
        head = self.commit("fix")
        self.git("checkout", "main")
        self.emit("pr_opened", {"pr": 3},
                  {"branch": "agent/impl-0003", "class": "bugfix", "rfc": None, "author": "impl-1",
                   "head_sha": head}, "impl-1")
        self.write("tools/owner.py", "# base moved on after the PR branched\n")
        self.commit("owner change")  # a protected path the PR does not touch
        base = self.git("rev-parse", "main")
        checks = self.root / "checks"
        checks.mkdir()
        rules = {str(n): {"ok": True, "detail": ""} for n in range(4, 12)}
        (checks / "3.json").write_text(json.dumps({"pr": 3, "sha": head, "base_sha": base,
                                                   "rules": rules}), encoding="utf-8")
        out = MB.cmd_merge(self.root, checks)
        self.assertIsNone(out["merged"])
        blocked = [e for e in audit.load_events(self.root) if e["type"] == "gate_blocked"]
        self.assertEqual(blocked[-1]["data"]["rule"], 14)  # not rule 1 for base-only changes
        self.assertEqual(self.git("status", "--porcelain", "--", "audit"), "")  # events committed

    def test_base_conflict_is_a_gate_block_not_a_crash(self):
        self.write("compiler/stage0/fix.ts", "orig\n")
        base = self.commit("orig")
        self.git("checkout", "-b", "agent/impl-0004")
        self.write("compiler/stage0/fix.ts", "branch\n")
        head = self.commit("branch edit")
        self.git("checkout", "main")
        self.write("compiler/stage0/fix.ts", "main\n")
        self.commit("main edit")  # same line changed on both sides: a real conflict
        pr = {"class": "bugfix", "rfc": None, "subtask": None, "author": "impl-1"}
        out = MB._merge_one(self.root, 4, pr, None, {"sha": head, "base_sha": base}, {})
        self.assertIsNone(out)  # no raise: the caller moves on to the next PR
        blocked = [e for e in audit.load_events(self.root) if e["type"] == "gate_blocked"]
        self.assertIn("conflicts with base", blocked[-1]["data"]["reason"])

    def test_stale_check_is_skipped(self):
        self.git("checkout", "-b", "agent/impl-0004")
        self.write("compiler/stage0/fix.ts", "z\n")
        head = self.commit("fix")
        self.git("checkout", "main")
        self.emit("pr_opened", {"pr": 4},
                  {"branch": "agent/impl-0004", "class": "bugfix", "rfc": None, "author": "impl-1",
                   "head_sha": head}, "impl-1")
        self.emit("review_posted", {"pr": 4}, {"verdict": "approve", "sha": head}, "reviewer")
        old_base = self.git("rev-parse", "main")
        self.write("compiler/stage0/other.ts", "moved base\n")
        self.commit("base moved")
        checks = self.root / "checks"
        checks.mkdir()
        rules = {str(n): {"ok": True, "detail": ""} for n in range(4, 12)}
        (checks / "4.json").write_text(json.dumps({"pr": 4, "sha": head, "base_sha": old_base,
                                                   "rules": rules}), encoding="utf-8")
        self.assertIsNone(MB.cmd_merge(self.root, checks)["merged"])

    def test_a_plan_merged_on_base_does_not_stale_a_check(self):
        self.git("checkout", "-b", "agent/impl-0004")
        self.write("compiler/stage0/fix.ts", "z\n")
        head = self.commit("fix")
        self.git("checkout", "main")
        self.emit("pr_opened", {"pr": 4},
                  {"branch": "agent/impl-0004", "class": "bugfix", "rfc": None, "author": "impl-1",
                   "head_sha": head}, "impl-1")
        self.emit("review_posted", {"pr": 4}, {"verdict": "approve", "sha": head}, "reviewer")
        old_base = self.git("rev-parse", "main")
        self.write("rfcs/0009.plan.md", "- [ ] 1. a\n")
        self.commit("base moved")
        checks = self.root / "checks"
        checks.mkdir()
        rules = {str(n): {"ok": True, "detail": ""} for n in range(4, 12)}
        (checks / "4.json").write_text(json.dumps({"pr": 4, "sha": head, "base_sha": old_base,
                                                   "rules": rules}), encoding="utf-8")
        self.assertEqual(MB.cmd_merge(self.root, checks)["merged"], 4)

    def test_night_open_closes_prs_of_dead_rfcs(self):
        self.emit("rfc_opened", {"rfc": "0001"}, {"title": "T", "slug": "t", "author": "designer-min",
                                                  "class": "language"}, "designer-min")
        self.emit("pr_opened", {"pr": 4}, {"branch": "agent/impl-0001", "class": "language", "rfc": "0001",
                                           "author": "impl-1", "head_sha": "abc"}, "impl-1")
        self.assertEqual(MB.cmd_open(self.root, night=True)["prs_closed"], [])
        self.emit("rfc_superseded", {"rfc": "0001"}, {"rfc": "0001"}, "owner")
        self.assertEqual(MB.cmd_open(self.root, night=True)["prs_closed"], [4])
        self.assertEqual(S.load_state(self.root)["prs"]["4"]["status"], "closed")

    def test_night_open_closes_an_rfc_less_pr_whose_head_has_not_moved(self):
        self.emit("pr_opened", {"pr": 6}, {"branch": "agent/docs-x", "class": "docs", "author": "architect",
                                           "head_sha": "abc"}, "architect")
        self.assertEqual(MB.cmd_open(self.root, night=True)["prs_closed"], [])
        with mock.patch.dict(os.environ, {"RUN_DATE": "2026-11-23"}):
            self.assertEqual(MB.cmd_open(self.root, night=True)["prs_closed"], [6])

    def test_close_writes_daily_and_tags(self):
        self.emit("digest_published", {}, {"title": "Day", "body": "things happened"}, "scribe")
        out = MB.cmd_close(self.root)
        self.assertTrue(Path(out["daily"]).exists())
        self.assertIn("things happened", Path(out["daily"]).read_text())
        self.assertEqual(out["tag"], "audit-2026-11-19")
        self.assertEqual(self.git("tag", "-l", "audit-2026-11-19"), "audit-2026-11-19")

    def test_second_close_on_one_date_gets_its_own_tag(self):
        MB.cmd_close(self.root)
        self.emit("digest_published", {}, {"title": "Again", "body": "second run"}, "scribe")
        with mock.patch.dict(os.environ, {"GLYPH_RUN": "9"}):
            out = MB.cmd_close(self.root)
        self.assertEqual(out["tag"], "audit-2026-11-19-r9")
        self.assertIn("second run", Path(out["daily"]).read_text())
        self.assertNotEqual(self.git("rev-parse", "audit-2026-11-19^{}"), self.git("rev-parse", "audit-2026-11-19-r9^{}"))

    def test_verify_reports_tamper(self):
        self.emit("cycle_started", {}, {"cycle": "2026-11-19/c1"}, "mergebot")
        self.emit("cycle_started", {}, {"cycle": "2026-11-19/c2"}, "mergebot")
        self.assertTrue(MB.cmd_verify(self.root)["ok"])
        log = self.root / "audit" / "events.jsonl"
        log.write_text(log.read_text().replace("c2", "c9"), encoding="utf-8")
        self.assertFalse(MB.cmd_verify(self.root)["ok"])


class RetiredTestTests(RepoTestCase):
    """Gate rule 6: a test of a superseded RFC may be deleted or rewritten; any other may not."""

    TEST = "--- meta\nid: kernel/%s\nrfc: %s\nkind: run\n--- source\n%s\n--- expect-stdout\n1\n--- expect-exit\n0\n"

    def setUp(self):
        super().setUp()
        self.write("conformance/kernel/old.test", self.TEST % ("old", "0020", "print(1)"))
        self.write("conformance/kernel/live.test", self.TEST % ("live", "0085", "put(1)"))
        self.base = self.commit("tests")
        self.git("checkout", "-q", "-b", "work")

    def altered(self, retired=()):
        return gitops.removed_test_lines(self.root, self.base, self.commit("change"), retired=retired)

    def test_adding_a_test_alters_nothing(self):
        self.write("conformance/kernel/new.test", self.TEST % ("new", "0085", "put(2)"))
        self.assertFalse(self.altered())

    def test_rewriting_a_test_counts(self):
        self.write("conformance/kernel/old.test", self.TEST % ("old", "0085", "put(1)"))
        self.assertTrue(self.altered())

    def test_superseded_rfc_test_may_be_rewritten_or_deleted(self):
        self.write("conformance/kernel/old.test", self.TEST % ("old", "0085", "put(1)"))
        self.assertFalse(self.altered(retired=["0020"]))
        (self.root / "conformance/kernel/old.test").unlink()
        self.assertFalse(self.altered(retired=["0020"]))

    def test_a_live_test_is_still_protected_beside_a_retired_one(self):
        (self.root / "conformance/kernel/old.test").unlink()
        self.write("conformance/kernel/live.test", self.TEST % ("live", "0085", "put(3)"))
        self.assertTrue(self.altered(retired=["0020"]))

    def test_relabelling_a_live_test_does_not_retire_it(self):
        # The rfc line is read from the base, so a PR cannot point a test at a superseded RFC to drop it.
        self.write("conformance/kernel/live.test", self.TEST % ("live", "0020", "put(1)"))
        self.assertTrue(self.altered(retired=["0020"]))


class ClosePrTests(RepoTestCase):
    def test_close_pr_closes_once_and_records_pr_closed(self):
        self.assertEqual(MB.close_pr(self.root, 12, "Refused: test"), {"pr": 12, "closed": True})
        self.assertFalse(MB.close_pr(self.root, 12, "Refused: test")["closed"])
        closed = [e for e in audit.load_events(self.root) if e["type"] == "pr_closed"]
        self.assertEqual(len(closed), 1)
        self.assertEqual(closed[0]["subject"], {"pr": 12})
        self.assertEqual(closed[0]["idem"], "close:12")


if __name__ == "__main__":
    unittest.main()


class OverfitBreachTests(unittest.TestCase):
    def test_needs_every_recent_night_over_the_limit(self):
        self.assertTrue(MB.overfit_breach([1, 9, 9, 9], 8, 3))
        self.assertFalse(MB.overfit_breach([9, 9, 1], 8, 3))
        self.assertFalse(MB.overfit_breach([9, 9], 8, 3))
        self.assertFalse(MB.overfit_breach([8, 9, 9], 8, 3))  # equal to the limit is not over


class BenchPlanTests(unittest.TestCase):
    def test_rounds_follow_mode_and_attempts(self):
        self.assertEqual(PL.rounds_for("gate", 3), 1)
        self.assertEqual(PL.rounds_for("nightly", 3), 4)
        self.assertEqual(PL.rounds_for("baseline", 0), 1)

    def test_empty_pr_list_gives_placeholder_and_no_gate_jobs(self):
        out = PL.plan("gate", "[]")
        self.assertEqual(out["gate_count"], 0)
        self.assertEqual(out["rounds"], 1)

    def test_accepts_include_form(self):
        out = PL.plan("gate", json.dumps({"include": [{"pr": 7, "sha": "a" * 40}]}))
        self.assertEqual(out["gate_count"], 1)
        self.assertIn('"pr":7', out["gate_matrix"])


class BenchFixedPointTests(RepoTestCase):
    def fp_night(self, day, b_hash):
        audit.append_event(self.root, type="fixed_point_passed", actor="mergebot", session="s",
                           subject={}, data={"sha": "c" * 40, "hashes": {"A": "a", "B": b_hash, "C": b_hash}},
                           ts=f"{day}T03:00:00Z", idem=f"fp:{day}")

    def check_file(self, fp):
        path = self.root / "fp" / "result.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"sha": "c" * 40, "stats": {"fixed_point": fp}}), encoding="utf-8")
        return path

    def artifacts(self, data=b"wasm"):
        d = self.root / "artifacts"
        d.mkdir(exist_ok=True)
        (d / "B.wasm").write_bytes(data)
        return d

    def test_fixedpoint_records_matching_hashes(self):
        out = MB.cmd_fixedpoint(self.root, self.check_file({"A": "x", "B": "y", "C": "y"}))
        self.assertEqual(out["B"], "y")
        self.assertIn("fixed_point_passed", [e["type"] for e in audit.load_events(self.root)])

    def test_fixedpoint_refuses_mismatch(self):
        with self.assertRaises(SystemExit):
            MB.cmd_fixedpoint(self.root, self.check_file({"A": "x", "B": "y", "C": "z"}))
        self.assertNotIn("fixed_point_passed", [e["type"] for e in audit.load_events(self.root)])

    def test_cutover_skipped_until_three_consecutive_nights(self):
        self.fp_night("2026-11-17", "h")
        self.fp_night("2026-11-18", "h")
        self.assertIn("skipped", MB.cmd_cutover(self.root, self.artifacts()))

    def test_cutover_skipped_when_nights_have_a_gap(self):
        for day in ("2026-11-16", "2026-11-17", "2026-11-19"):
            self.fp_night(day, "h")
        self.assertIn("skipped", MB.cmd_cutover(self.root, self.artifacts()))

    def test_cutover_skipped_once_already_self_hosted(self):
        (self.root / "compiler").mkdir()
        (self.root / "compiler" / "ACTIVE").write_text("self\n", encoding="utf-8")
        self.assertIn("skipped", MB.cmd_cutover(self.root, self.artifacts()))

    def test_cutover_switches_to_self_after_three_nights(self):
        digest = hashlib.sha256(b"wasm").hexdigest()
        for day in ("2026-11-17", "2026-11-18", "2026-11-19"):
            self.fp_night(day, digest)
        out = MB.cmd_cutover(self.root, self.artifacts())
        self.assertEqual((out["active"], out["sha256"]), ("self", digest))
        self.assertEqual((self.root / "compiler" / "ACTIVE").read_text().strip(), "self")
        self.assertTrue((self.root / "compiler" / "bootstrap" / "glyphc.wasm").exists())

    def test_cutover_refuses_binary_that_is_not_the_passed_fixed_point(self):
        digest = hashlib.sha256(b"wasm").hexdigest()
        for day in ("2026-11-17", "2026-11-18", "2026-11-19"):
            self.fp_night(day, digest)
        with self.assertRaises(SystemExit):
            MB.cmd_cutover(self.root, self.artifacts(b"other"))


class BenchRecordTests(RepoTestCase):
    def setUp(self):
        super().setUp()
        model = BC.load_rules()["bench"]["model"]
        self.write(f"bench/baselines/{model}.json", json.dumps({"fitness": 0.0, "metrics": {}}))

    def results(self, name):
        d = self.root / name
        d.mkdir(exist_ok=True)
        return d

    def nightly(self, day, dev, heldout_fitness):
        totals = self.root / f"held-{day}.json"
        totals.write_text(json.dumps({"fitness": heldout_fitness, "metrics": {}}), encoding="utf-8")
        with mock.patch.dict(os.environ, {"RUN_DATE": day}), \
                mock.patch.object(MB.score, "compute", return_value={"fitness": dev, "metrics": {}}), \
                mock.patch.object(MB.findings, "write"):
            return MB.cmd_bench(self.root, self.results(f"dev-{day}"), "nightly", heldout=totals)

    def test_gate_records_one_event_per_pr(self):
        res = self.results("gate-out")
        (res / "7.json").write_text(json.dumps({"pr": 7, "fitness": 1.0, "baseline": 0.9, "delta": 0.1,
                                                "pass": True, "attempt": 1}), encoding="utf-8")
        out = MB.cmd_bench(self.root, res, "gate")
        self.assertEqual(out["prs"], [7])
        rows = [(e["data"]["scope"], e["data"]["pr"]) for e in audit.load_events(self.root)
                if e["type"] == "bench_run"]
        self.assertEqual(rows, [("gate", 7)])

    def test_baseline_writes_model_file(self):
        with mock.patch.object(MB.score, "compute", return_value={"fitness": 0.42, "metrics": {}}):
            out = MB.cmd_bench(self.root, self.results("base-out"), "baseline")
        model = BC.load_rules()["bench"]["model"]
        data = json.loads((self.root / "bench" / "baselines" / f"{model}.json").read_text(encoding="utf-8"))
        self.assertEqual((out["scope"], data["fitness"]), ("baseline", 0.42))

    def test_second_nightly_same_day_is_a_skip_not_a_failure(self):
        self.nightly("2026-11-20", dev=6.0, heldout_fitness=5.0)
        (self.root / "audit" / "bench" / "2026-11-20" / "findings.md").write_text("x", encoding="utf-8")  # findings is mocked
        out = self.nightly("2026-11-20", dev=6.0, heldout_fitness=5.0)
        self.assertEqual(out["skipped"], "already recorded")

    def test_overfit_warning_after_three_nights_of_large_gap(self):
        days = ["2026-11-17", "2026-11-18", "2026-11-19"]
        for day in days[:2]:
            self.nightly(day, dev=20.0, heldout_fitness=5.0)
        self.assertNotIn("overfit_warning", [e["type"] for e in audit.load_events(self.root)])
        self.nightly(days[2], dev=20.0, heldout_fitness=5.0)
        self.assertIn("overfit_warning", [e["type"] for e in audit.load_events(self.root)])

    def test_no_overfit_warning_when_gap_is_small(self):
        for day in ("2026-11-17", "2026-11-18", "2026-11-19"):
            self.nightly(day, dev=6.0, heldout_fitness=5.0)
        self.assertNotIn("overfit_warning", [e["type"] for e in audit.load_events(self.root)])



class IssueSweep(unittest.TestCase):
    def test_keeps_newest_distinct_titles_and_closes_the_rest(self):
        from unittest import mock
        issues = {str(n): {"number": n, "title": "Same" if n < 30 else f"t{n}", "status": "open"} for n in range(1, 61)}
        emitted = []
        with mock.patch.object(MB.S, "load_state", return_value={"issues": issues}), \
                mock.patch.object(MB.R, "load_rules", return_value={"max_open_issues": 40}), \
                mock.patch.object(MB.gh, "run", return_value=""), \
                mock.patch.object(MB, "_emit", side_effect=lambda root, t, subj, *a, **k: emitted.append(subj["issue"])):
            self.assertEqual(MB.issue_sweep("."), 40)
        self.assertEqual(sorted(emitted), list(range(1, 41)))


class FrontMatterTests(unittest.TestCase):
    def test_invalid_yaml_front_matter_is_kept_as_lines(self):
        out = MB._front_matter_file("---\nslug: x\nsupersedes: none. Differs: a, b\n---\nbody\n", "accepted", {})
        self.assertIn("status: accepted", out)
        self.assertIn("slug: x", out)
        self.assertTrue(out.endswith("---\nbody\n"))
