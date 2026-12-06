"""link-omc-config.py 를 임시 프로필 폴더에 돌려 링크 결과를 확인한다."""

import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).with_name("link-omc-config.py")


def run(*args):
    return subprocess.run([sys.executable, str(SCRIPT), *args], text=True, capture_output=True, check=False)


class LinkOmcConfigTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = pathlib.Path(self.tmp.name)
        self.source = root / "claude" / ".omc-config.json"
        self.source.parent.mkdir()
        self.source.write_text(json.dumps({"bashHistory": False}))
        self.profiles = root / "profiles"
        self.homes = [self.profiles / name / "home" for name in ("a", "b", "c")]
        for home in self.homes:
            home.mkdir(parents=True)
        self.args = ["--source", str(self.source), "--profiles", str(self.profiles)]

    def tearDown(self):
        self.tmp.cleanup()

    def assert_linked(self, home):
        target = home / ".omc-config.json"
        self.assertTrue(target.is_symlink())
        self.assertEqual(pathlib.Path(os.readlink(target)), self.source.resolve())

    def test_links_missing_file_regular_file_and_wrong_link(self):
        regular = self.homes[1] / ".omc-config.json"
        regular.write_text(json.dumps({"bashHistory": False, "setupVersion": "5.8.10"}))
        (self.homes[2] / ".omc-config.json").symlink_to(self.profiles / "elsewhere.json")

        result = run(*self.args)

        self.assertEqual(result.returncode, 0, result.stderr)
        for home in self.homes:
            self.assert_linked(home)
        backups = list(self.homes[1].glob(".omc-config.json.bak-*"))
        self.assertEqual(len(backups), 1)
        self.assertIn("setupVersion", json.loads(backups[0].read_text()))
        self.assertIn("원본에 없는 키: setupVersion", result.stdout)

    def test_check_reports_without_changing(self):
        self.assertEqual(run("--check", *self.args).returncode, 1)
        self.assertFalse((self.homes[0] / ".omc-config.json").exists())

        run(*self.args)
        self.assertEqual(run("--check", *self.args).returncode, 0)

    def test_missing_source_fails(self):
        self.source.unlink()
        self.assertEqual(run(*self.args).returncode, 2)


if __name__ == "__main__":
    unittest.main()
