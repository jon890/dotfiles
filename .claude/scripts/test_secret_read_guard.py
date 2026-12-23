"""secret-read-guard.py 에 hook 입력을 넣어 거절 여부를 확인한다."""

import json
import pathlib
import subprocess
import sys
import unittest

GUARD = pathlib.Path(__file__).with_name("secret-read-guard.py")


def denied(command):
    payload = {"tool_name": "Bash", "tool_input": {"command": command, "description": "x"}}
    result = subprocess.run(
        [sys.executable, str(GUARD)], input=json.dumps(payload), text=True, capture_output=True, check=False
    )
    if result.returncode != 0 or result.stderr:
        raise AssertionError(result.stderr)
    if not result.stdout:
        return False
    output = json.loads(result.stdout)["hookSpecificOutput"]
    if output.get("permissionDecision") != "deny" or "updatedInput" in output:
        raise AssertionError("입력을 고치지 않고 거절해야 한다")
    return True


class BlockTests(unittest.TestCase):
    def test_cat_env(self):
        """.env 를 cat 으로 출력하면 거절한다"""
        self.assertTrue(denied("cat .env"))

    def test_sed_spring_profile(self):
        """Spring 운영 설정을 sed 로 출력하면 거절한다"""
        self.assertTrue(denied("sed -n 1,40p src/main/resources/application-real.yml"))

    def test_grep_jenkinsfile(self):
        """Jenkinsfile 을 grep 으로 출력하면 거절한다"""
        self.assertTrue(denied("cd repo && grep -n KEY Jenkinsfile | head"))

    def test_git_show_revision_path(self):
        """git show 커밋:경로 로 설정 파일을 출력하면 거절한다"""
        self.assertTrue(denied("git -C repo show origin/main:src/main/resources/application.yml"))

    def test_git_log_patch(self):
        """git log -p 로 .env 이력을 출력하면 거절한다"""
        self.assertTrue(denied("git log -p -- .env"))

    def test_private_key(self):
        """개인 키 파일을 head 로 출력하면 거절한다"""
        self.assertTrue(denied("head -3 ~/.ssh/id_rsa"))


class AllowTests(unittest.TestCase):
    def test_grep_count(self):
        """grep -c 처럼 개수만 내는 명령은 통과한다"""
        self.assertFalse(denied("grep -c KEY .env"))

    def test_ls(self):
        """ls 로 파일이 있는지만 보는 명령은 통과한다"""
        self.assertFalse(denied("ls -la .env"))

    def test_python_reader(self):
        """Python 으로 읽어 판정만 내는 명령은 통과한다"""
        self.assertFalse(denied("python3 -I check.py .env"))

    def test_heredoc_body(self):
        """heredoc 본문에 적힌 cat .env 는 보지 않는다"""
        self.assertFalse(denied("python3 - <<'EOF'\nprint('cat .env')\nEOF"))

    def test_example_file(self):
        """.env.example 같은 예시 파일은 통과한다"""
        self.assertFalse(denied("cat .env.example"))

    def test_plain_file(self):
        """비밀값과 상관없는 파일은 통과한다"""
        self.assertFalse(denied("cat README.md"))

    def test_git_show_stat(self):
        """git show --stat 은 내용을 내지 않아 통과한다"""
        self.assertFalse(denied("git show --stat HEAD -- .env"))


HOME_INFRA = pathlib.Path("~/personal/fos-home-infra").expanduser()
JENKINSFILE = "jenkins/jobs/deploy-blog/Jenkinsfile"


@unittest.skipUnless((HOME_INFRA / JENKINSFILE).exists(), "fos-home-infra checkout 이 없다")
class JenkinsfileExceptionTests(unittest.TestCase):
    def test_tracked_in_allowed_repo(self):
        """허락한 저장소에 커밋된 Jenkinsfile 은 통과한다"""
        self.assertFalse(denied(f"cd {HOME_INFRA} && cat {JENKINSFILE}"))
        self.assertFalse(denied(f"git -C {HOME_INFRA} diff -- {JENKINSFILE}"))

    def test_other_secret_in_same_command(self):
        """허락한 Jenkinsfile 과 함께 .env 를 출력하면 거절한다"""
        self.assertTrue(denied(f"cd {HOME_INFRA} && cat {JENKINSFILE} .env"))

    def test_untracked_or_other_folder(self):
        """추적하지 않는 Jenkinsfile 과 다른 폴더의 Jenkinsfile 은 거절한다"""
        self.assertTrue(denied(f"cd {HOME_INFRA} && cat jenkins/jobs/none/Jenkinsfile"))
        self.assertTrue(denied("cd /tmp && cat Jenkinsfile"))

if __name__ == "__main__":
    unittest.main()
