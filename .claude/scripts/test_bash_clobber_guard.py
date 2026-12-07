"""bash-clobber-guard.py 에 hook 입력을 넣어 바뀐 명령을 확인한다."""

import json
import pathlib
import subprocess
import sys
import unittest


GUARD = pathlib.Path(__file__).with_name("bash-clobber-guard.py")
CLOBBER = "set +o noclobber; "
EQUALS = "setopt no_equals; "


def run_hook(command):
    payload = {"tool_name": "Bash", "tool_input": {"command": command, "description": "x"}}
    result = subprocess.run(
        [sys.executable, str(GUARD)],
        input=json.dumps(payload), text=True, capture_output=True, check=False,
    )
    if result.returncode != 0 or result.stderr:
        raise AssertionError(result.stderr)
    if not result.stdout:
        return None
    output = json.loads(result.stdout)["hookSpecificOutput"]
    if output.get("permissionDecision") != "deny" or "updatedInput" in output:
        raise AssertionError("입력을 고치지 않고 거절해야 한다")
    reason = output["permissionDecisionReason"]
    # 안내 문구의 접두어를 꺼내 예전처럼 「접두어 + 원래 명령」 으로 돌려준다.
    prefix = reason.split("`")[1]
    return prefix + " " + command


class RedirectTests(unittest.TestCase):
    def test_file_redirect_gets_prefix(self):
        """파일에 쓰는 > 는 noclobber 접두어를 붙이라고 거절한다"""
        self.assertEqual(run_hook("echo x > out.txt"), CLOBBER + "echo x > out.txt")

    def test_append_redirect_gets_prefix(self):
        """파일에 덧붙이는 >> 도 접두어를 붙이라고 거절한다"""
        self.assertEqual(run_hook("echo x >> out.txt 2>&1"), CLOBBER + "echo x >> out.txt 2>&1")

    def test_fd_duplication_only_is_left_alone(self):
        """2>&1 같은 fd 복제만 있으면 통과한다"""
        self.assertIsNone(run_hook("claude plugin list 2>&1 | head -5"))
        self.assertIsNone(run_hook("echo warn >&2; ls 2>&-"))

    def test_dev_null_only_is_left_alone(self):
        """/dev/null 로 버리는 리다이렉트만 있으면 통과한다"""
        self.assertIsNone(run_hook("command -v orch >/dev/null || echo none"))
        self.assertIsNone(run_hook("ls nope 2>/dev/null; ls &>/dev/null; ls >> /dev/null"))

    def test_quoted_and_heredoc_brackets_are_ignored(self):
        """작은따옴표와 heredoc 본문 안의 > 는 세지 않는다"""
        self.assertIsNone(run_hook("grep -n '> 인용' README.md"))
        self.assertIsNone(run_hook("cat <<'EOF'\n> 인용문\nEOF"))

    def test_double_quoted_brackets_are_ignored(self):
        """큰따옴표 안의 부등호(커밋 메시지의 <noreply@...>)는 세지 않는다"""
        self.assertIsNone(run_hook('git commit -m "제목\n\nCo-Authored-By: Claude <noreply@anthropic.com>"'))
        self.assertIsNone(run_hook('echo "a > b"'))

    def test_command_substitution_in_double_quotes_still_counts(self):
        """큰따옴표 안이라도 $( ) 안의 리다이렉트와 따옴표 밖 리다이렉트는 센다"""
        self.assertEqual(run_hook('echo "$(cat > out.txt)"'), CLOBBER + 'echo "$(cat > out.txt)"')
        self.assertEqual(run_hook('echo "a > b" > out.txt'), CLOBBER + 'echo "a > b" > out.txt')

    def test_existing_prefix_is_not_repeated(self):
        """접두어가 이미 있으면 다시 요구하지 않는다"""
        self.assertIsNone(run_hook(CLOBBER + "echo x > out.txt"))

    def test_arrows_are_not_redirects(self):
        """=> 와 -> 화살표는 리다이렉트가 아니다"""
        self.assertIsNone(run_hook("echo a=>b c->d"))


class EqualsWordTests(unittest.TestCase):
    def test_bare_equals_word_gets_prefix(self):
        """= 로 시작하는 낱말은 no_equals 접두어를 요구한다"""
        self.assertEqual(run_hook("echo ======"), EQUALS + "echo ======")

    def test_equals_word_after_separator(self):
        """; 나 | 뒤의 = 낱말도 잡는다"""
        self.assertEqual(run_hook("ls; echo =====; pwd"), EQUALS + "ls; echo =====; pwd")

    def test_quoted_equals_word_is_left_alone(self):
        """따옴표 안의 = 낱말은 통과한다"""
        self.assertIsNone(run_hook("echo '=====' \"=====\""))

    def test_assignment_and_single_equals_are_left_alone(self):
        """a=b 대입과 홀로 선 = 는 통과한다"""
        self.assertIsNone(run_hook('a=b; [ "$a" = b ] && ls --sort=size'))

    def test_both_prefixes_in_order(self):
        """둘 다 필요하면 no_equals, noclobber 순서로 안내한다"""
        self.assertEqual(run_hook("echo ===== > out.txt"), EQUALS + CLOBBER + "echo ===== > out.txt")

    def test_clobber_prefix_present_adds_only_equals(self):
        """noclobber 접두어가 있으면 no_equals 만 더 요구한다"""
        command = CLOBBER + "echo ===== > out.txt"
        self.assertEqual(run_hook(command), EQUALS + command)

    def test_both_prefixes_present_is_left_alone(self):
        """두 접두어가 다 있으면 통과한다"""
        self.assertIsNone(run_hook(EQUALS + CLOBBER + "echo ===== > out.txt"))

    def test_setopt_with_other_options_is_left_alone(self):
        """setopt 에 no_equals 와 다른 옵션을 함께 써도 이미 접두어가 붙은 것으로 보고 그대로 둔다."""
        self.assertIsNone(run_hook("setopt no_equals null_glob; echo ======"))
        self.assertIsNone(run_hook("set +o noclobber; setopt no_equals no_nomatch; echo ===== > out.txt"))

    def test_setopt_without_no_equals_still_gets_prefix(self):
        """setopt 에 no_equals 가 없으면 = 낱말 접두어를 붙이라고 한다."""
        command = "setopt null_glob; echo ======"
        self.assertEqual(run_hook(command), EQUALS + command)

    def test_prefix_spacing_variants_are_recognized(self):
        """set +o noclobber 와 setopt 의 공백과 대소문자가 달라도 같은 접두어로 알아본다."""
        self.assertIsNone(run_hook("set  +o noclobber ;setopt  NO_EQUALS ; echo ===== > out.txt"))


class ZshBehaviourTests(unittest.TestCase):
    def test_prefix_makes_equals_word_literal_in_zsh(self):
        """접두어를 붙이면 zsh 에서 = 낱말이 글자 그대로 나온다"""
        result = subprocess.run(
            ["zsh", "-c", run_hook("echo =====")], text=True, capture_output=True, check=False,
        )
        self.assertEqual((result.returncode, result.stdout), (0, "=====\n"), result.stderr)


if __name__ == "__main__":
    unittest.main()
