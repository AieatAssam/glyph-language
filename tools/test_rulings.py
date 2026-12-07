import subprocess
import tempfile
import unittest
from pathlib import Path

import yaml

from tools import orchestrate as o
from tools.lib import gitops, rules as R

ROSTER = yaml.safe_load((Path(__file__).resolve().parents[1] / "governance" / "roster.yml").read_text())["agents"]
M2 = {"milestone": "M2", "max_open_rfcs": 5, "max_open_rfcs_per_designer": 2, "max_implementing": 3,
      "max_gated_prs_per_cycle": 2, "escalation_failures": 3, "weekly_architect_max_escalations": 3}
RULING = "## 2026-12-04 issues #1021\n`governs: RFC 0109`\nretire: parse/v6-gram-fail-order\n"


class Repo:
    base = "main"

    def __init__(self, files=None):
        self.files = dict(files or {})

    def read(self, rel):
        return self.files.get(rel)

    def read_ref(self, branch, rel):
        return None

    def list(self, rel):
        return sorted(k for k in self.files if k.startswith(rel + "/"))

    def diff(self, branch):
        return None


class RetiredTests(unittest.TestCase):
    def test_retire_lines_map_to_conformance_paths(self):
        with tempfile.TemporaryDirectory() as root:
            (Path(root) / "architecture").mkdir()
            (Path(root) / "architecture" / "RULINGS.md").write_text(
                "retire: kernel/kc-fail-after-io\n`retire: not-a-line`\nretire: parse/v6-gram-fail-order \n")
            self.assertEqual(R.retired_tests(root), {"conformance/kernel/kc-fail-after-io.test",
                                                     "conformance/parse/v6-gram-fail-order.test"})
            self.assertEqual(R.retired_tests(tempfile.mkdtemp()), set())


class GateExemption(unittest.TestCase):
    """Gate rule 6: deleting a conformance test is allowed only when a ruling on main retires its path."""

    def _git(self, root, *args):
        return subprocess.run(["git", "-C", root, "-c", "user.name=t", "-c", "user.email=t@t", *args],
                              capture_output=True, text=True, check=True).stdout.strip()

    def test_deleted_test_counts_only_when_retired(self):
        path = "conformance/kernel/kc-fail-after-io.test"
        with tempfile.TemporaryDirectory() as root:
            self._git(root, "init", "-q")
            (Path(root) / path).parent.mkdir(parents=True)
            (Path(root) / path).write_text("--- meta\nid: kernel/kc-fail-after-io\nrfc: 0104\nkind: run\n---\n")
            self._git(root, "add", "-A")
            self._git(root, "commit", "-qm", "base")
            base = self._git(root, "rev-parse", "HEAD")
            self._git(root, "rm", "-q", path)
            self._git(root, "commit", "-qm", "head")
            head = self._git(root, "rev-parse", "HEAD")
            self.assertTrue(gitops.removed_test_lines(root, base, head))
            self.assertTrue(gitops.removed_test_lines(root, base, head, retired=[], retired_paths={
                "conformance/parse/v6-gram-fail-order.test"}))
            self.assertFalse(gitops.removed_test_lines(root, base, head, retired_paths={path}))


class Briefs(unittest.TestCase):
    def test_architect_brief_carries_rulings_and_conflict_issue_bodies(self):
        state = {"issues": {
            "1021": {"number": 1021, "title": "RFC 0104 fail mark conflicts with RFC 0109", "status": "open",
                     "body": "kc-fail-after-io expects E0100"},
            "1030": {"number": 1030, "title": "Typo in the card", "status": "open", "body": "unrelated text"}}}
        ctx = o.Ctx("architect", state, M2, ROSTER, Repo(), "2026-12-04", [])
        body = o.plan_architect(ctx)[0].body
        self.assertIn("## Rulings", body)
        self.assertIn("retire: <id>", body)
        self.assertIn("kc-fail-after-io expects E0100", body)
        self.assertNotIn("unrelated text", body)

    def test_implementer_body_carries_binding_rulings(self):
        rfcs = {"0001": dict(slug="lexical-syntax", title="t", author="designer-min", status="accepted",
                             **{"class": "language"}, branch="agent/rfc-1")}
        plan = "- [ ] 1. first subtask\n"
        files = {"rfcs/0001.plan.md": plan, "architecture/RULINGS.md": RULING}
        ctx = o.Ctx("implement", {"rfcs": rfcs}, M2, ROSTER, Repo(files), "2026-12-04", [])
        asgs = [a for a in o.plan_implement(ctx) if a.kind == "subtask"]
        self.assertTrue(asgs)
        self.assertIn("## Architect rulings (binding)\n" + RULING, asgs[0].body)
        self.assertIn("## Current PR diff", asgs[0].body)

    def test_line_waiting_on_architect_goes_to_architect_until_ruled(self):
        rfcs = {"0001": dict(slug="lexical-syntax", title="t", author="designer-min", status="accepted",
                             **{"class": "language"}, branch="agent/rfc-1")}
        files = {"rfcs/0001.plan.md": "- [x] 1. done\n- [ ] 2. Retire x. Blocked by Conflicts 1, until the architect confirms.\n"}
        arch = o.plan_architect(o.Ctx("architect", {"rfcs": rfcs}, M2, ROSTER, Repo(files), "2026-12-07", []))[0].body
        self.assertIn("- RFC 0001 subtask 2: Retire x.", arch)
        self.assertEqual(o.plan_implement(o.Ctx("implement", {"rfcs": rfcs}, M2, ROSTER, Repo(files), "2026-12-07", [])), [])
        files["architecture/RULINGS.md"] = "## 2026-12-07, RFC 0001 subtask 2\nretire: kernel/x\n"
        arch = o.plan_architect(o.Ctx("architect", {"rfcs": rfcs}, M2, ROSTER, Repo(files), "2026-12-07", []))[0].body
        self.assertNotIn("Plan lines waiting on you", arch)
        self.assertTrue(o.plan_implement(o.Ctx("implement", {"rfcs": rfcs}, M2, ROSTER, Repo(files), "2026-12-07", [])))

    def test_no_rulings_file_no_section(self):
        self.assertEqual(o.rulings_block(Repo()), "")
        self.assertLessEqual(len(o.rulings_block(Repo({"architecture/RULINGS.md": "x" * 9000}))), 6100)


if __name__ == "__main__":
    unittest.main()
