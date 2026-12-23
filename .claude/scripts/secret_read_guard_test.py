"""secret-read-guard.py 의 판정 테스트. 실행: python3 ~/.claude/scripts/secret_read_guard_test.py -v"""

import importlib.util
import os
import subprocess
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("guard", os.path.join(HERE, "secret-read-guard.py"))
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)

TRACKED = ("credentials.py", "SecretStore.java", "secret.json", "credentials", ".env", "server.key", "application.yml")


class GuardTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.repo = os.path.realpath(temp.name)
        for name in (*TRACKED, "new_secret.py"):
            open(os.path.join(self.repo, name), "w").close()
        for args in (["init", "-q"], ["add", "-f", *TRACKED]):
            subprocess.run(["git", "-C", self.repo, *args], check=True, capture_output=True)

    def check(self, command, blocked, cwd=None):
        self.assertEqual(bool(guard.offending(command, cwd or self.repo)), blocked, command)

    def test_tracked_source_passes(self):
        """커밋된 소스 코드는 이름에 credential, secret 이 있어도 읽는다"""
        for command in (
            "cat credentials.py",
            "grep -n token SecretStore.java",
            "git show HEAD:a/credentials.py",
            "git diff main -- credentials.py",
        ):
            self.check(command, False)
        self.check(f"cd {self.repo} && sed -n 1,5p credentials.py", False, "/")
        self.check(f"git -C {self.repo} blame credentials.py", False, "/")

    def test_search_words_pass(self):
        """검색어와 sed, awk 스크립트에 든 credential 은 파일로 보지 않는다"""
        for command in (
            "grep -n profileCredentials App.java",
            "rg 'clientSecret' src",
            "sed -n '/secret/p' a.txt",
            "awk '/credential/' a.txt",
        ):
            self.check(command, False)

    def test_secret_files_stay_blocked(self):
        """env, 키, 설정, 비밀값 파일은 추적하더라도 계속 막는다"""
        for command in (
            "cat .env",
            "cat server.key",
            "head application.yml",
            "cat secret.json",
            "cat credentials",
            "grep -n x .env",
            "grep -e x .env",
            "grep -A 5 x .env",
            "grep --regexp=x secret.json",
            "sed -ne 1p .env",
            "awk -f p.awk .env",
            "git show HEAD:.env",
            "git show HEAD:secret.json",
            "cat a.txt; cat .env",
        ):
            self.check(command, True)

    def test_unknown_source_stays_blocked(self):
        """git 이 추적하지 않거나 폴더를 알 수 없는 소스는 계속 막는다"""
        self.check("cat new_secret.py", True)
        self.check("cd $DIR && cat credentials.py", True)
        self.check("cat /tmp/none/credentials.py", True, "/")


if __name__ == "__main__":
    unittest.main()
