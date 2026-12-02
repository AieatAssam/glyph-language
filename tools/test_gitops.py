import unittest
from unittest import mock
from tools.lib import gitops, gh


class RemoteSyncTest(unittest.TestCase):
    def test_failed_push_reports_last_push_stderr(self):
        push_fail = mock.Mock(returncode=1, stderr=" ! [rejected] main -> main (fetch first)\n")
        with mock.patch.object(gh, "dry", return_value=False), \
             mock.patch.object(gitops, "git", return_value=""), \
             mock.patch.object(gitops.subprocess, "run", return_value=push_fail), \
             mock.patch.object(gitops.time, "sleep"):
            with self.assertRaises(RuntimeError) as ctx:
                gitops.remote_sync("/unused", retries=2)
        self.assertIn("(fetch first)", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
