"""preview-refresh 의 탭 찾기 로직(주소 비교, 경로 정규화)을 검증한다."""

import importlib.machinery
import importlib.util
import os
import pathlib
import plistlib
import tempfile
import unicodedata
import unittest
from urllib.parse import quote

CLAUDE_DIR = pathlib.Path(__file__).resolve().parents[1]
SCRIPT = CLAUDE_DIR / "bin" / "preview-refresh"

_loader = importlib.machinery.SourceFileLoader("preview_refresh", str(SCRIPT))
_spec = importlib.util.spec_from_loader("preview_refresh", _loader)
preview_refresh = importlib.util.module_from_spec(_spec)
_loader.exec_module(preview_refresh)


def file_url(path):
    return "file://" + quote(path)


class TabMatchTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="preview-refresh-")
        self.addCleanup(self.temp.cleanup)
        self.directory = pathlib.Path(os.path.realpath(self.temp.name))

    def make_file(self, name):
        path = self.directory / name
        path.write_text("<html></html>", encoding="utf-8")
        return str(path)

    def test_plain_path_matches(self):
        """영문 경로의 file:// 탭 주소가 같은 파일로 인식된다"""
        path = self.make_file("report.html")
        target = preview_refresh.normalize_path(path)
        self.assertTrue(preview_refresh.tab_matches(file_url(path), target))

    def test_korean_and_space_path_matches(self):
        """한글과 공백이 퍼센트 인코딩된 탭 주소가 같은 파일로 인식된다"""
        path = self.make_file("주간 보고 초안.html")
        url = file_url(path)
        self.assertIn("%20", url)
        self.assertTrue(
            preview_refresh.tab_matches(url, preview_refresh.normalize_path(path))
        )

    def test_nfd_url_matches_nfc_argument(self):
        """탭 주소의 한글이 NFD(자모 분리)여도 NFC 로 받은 파일 인자와 같다고 본다"""
        path = self.make_file(unicodedata.normalize("NFC", "미리보기.html"))
        nfd_url = file_url(unicodedata.normalize("NFD", path))
        self.assertTrue(
            preview_refresh.tab_matches(nfd_url, preview_refresh.normalize_path(path))
        )

    def test_query_and_fragment_ignored(self):
        """주소 뒤의 #앵커와 ?쿼리는 비교에서 빠진다"""
        path = self.make_file("doc.html")
        target = preview_refresh.normalize_path(path)
        self.assertTrue(preview_refresh.tab_matches(file_url(path) + "#sec-2", target))
        self.assertTrue(preview_refresh.tab_matches(file_url(path) + "?v=3", target))

    def test_localhost_host_matches(self):
        """file://localhost/경로 형식도 같은 파일로 인식된다"""
        path = self.make_file("doc.html")
        url = "file://localhost" + quote(path)
        self.assertTrue(
            preview_refresh.tab_matches(url, preview_refresh.normalize_path(path))
        )

    def test_symlink_and_relative_argument_match(self):
        """심볼릭 링크나 상대 경로로 준 인자도 탭의 실제 경로와 같다고 본다(/tmp 와 /private/tmp)"""
        path = self.make_file("real.html")
        link = self.directory / "link.html"
        link.symlink_to(path)
        self.assertTrue(
            preview_refresh.tab_matches(
                file_url(path), preview_refresh.normalize_path(str(link))
            )
        )
        cwd = os.getcwd()
        self.addCleanup(os.chdir, cwd)
        os.chdir(self.directory)
        self.assertTrue(
            preview_refresh.tab_matches(
                file_url(path), preview_refresh.normalize_path("real.html")
            )
        )

    def test_other_file_and_http_do_not_match(self):
        """다른 파일, http 주소, 다른 호스트의 file 주소는 같은 파일로 보지 않는다"""
        path = self.make_file("a.html")
        other = self.make_file("b.html")
        target = preview_refresh.normalize_path(path)
        self.assertFalse(preview_refresh.tab_matches(file_url(other), target))
        self.assertFalse(preview_refresh.tab_matches("https://example.com" + path, target))
        self.assertFalse(preview_refresh.tab_matches("file://server" + quote(path), target))
        self.assertFalse(preview_refresh.tab_matches("", target))


class TabListingTests(unittest.TestCase):
    def test_matching_tabs_across_windows(self):
        """여러 창과 탭 가운데 대상 파일을 연 탭만 (창, 탭) 번호로 모두 고른다"""
        with tempfile.TemporaryDirectory() as directory:
            path = os.path.join(os.path.realpath(directory), "page.html")
            pathlib.Path(path).write_text("x", encoding="utf-8")
            listing = (
                f"1\t1\thttps://example.com\n"
                f"1\t2\t{file_url(path)}\n"
                f"2\t1\tchrome://newtab/\n"
                f"2\t3\t{file_url(path)}#top\n"
            )
            tabs = preview_refresh.parse_tab_listing(listing)
            self.assertEqual(
                preview_refresh.matching_tabs(tabs, preview_refresh.normalize_path(path)),
                [(1, 2), (2, 3)],
            )

    def test_listing_skips_malformed_lines(self):
        """빈 출력이나 형식이 깨진 줄은 탭 목록에서 빠진다(브라우저가 꺼진 경우 포함)"""
        self.assertEqual(preview_refresh.parse_tab_listing(""), [])
        self.assertEqual(
            preview_refresh.parse_tab_listing("x\t1\tfile:///a\n1\t2\n1\t1\tfile:///b\n"),
            [(1, 1, "file:///b")],
        )

    def test_url_containing_tab_kept_whole(self):
        """주소 안에 탭 문자가 있어도 세 번째 칸 이후를 주소 하나로 읽는다"""
        self.assertEqual(
            preview_refresh.parse_tab_listing("1\t1\tfile:///a\tb\n"),
            [(1, 1, "file:///a\tb")],
        )


class BrowserDetectionTests(unittest.TestCase):
    def write_plist(self, handlers):
        handle = tempfile.NamedTemporaryFile(suffix=".plist", delete=False)
        self.addCleanup(os.unlink, handle.name)
        plistlib.dump({"LSHandlers": handlers}, handle)
        handle.close()
        return handle.name

    def test_http_handler_is_default_browser(self):
        """LaunchServices 의 http 처리기를 기본 브라우저로 읽고 bundle id 를 소문자로 맞춘다"""
        plist = self.write_plist(
            [
                {"LSHandlerContentType": "public.html", "LSHandlerRoleAll": "com.apple.safari"},
                {"LSHandlerURLScheme": "http", "LSHandlerRoleAll": "com.Google.Chrome"},
            ]
        )
        self.assertEqual(
            preview_refresh.default_browser_bundle_id(plist), "com.google.chrome"
        )

    def test_missing_record_falls_back_to_safari(self):
        """http 처리기 기록이나 plist 파일이 없으면 macOS 기본값인 Safari 로 본다"""
        self.assertEqual(
            preview_refresh.default_browser_bundle_id(self.write_plist([])),
            "com.apple.safari",
        )
        self.assertEqual(
            preview_refresh.default_browser_bundle_id("/nonexistent/x.plist"),
            "com.apple.safari",
        )

    def test_browser_family(self):
        """Chrome 계열과 Safari 는 탭을 찾고, 그 밖의 브라우저는 탭 찾기를 건너뛴다"""
        self.assertEqual(preview_refresh.browser_family("com.google.chrome"), "chromium")
        self.assertEqual(preview_refresh.browser_family("com.apple.safari"), "safari")
        self.assertIsNone(preview_refresh.browser_family("org.mozilla.firefox"))

    def test_reload_script_per_family(self):
        """Chrome 은 reload 로, Safari 는 URL 을 다시 넣어 고른 탭마다 새로 고친다"""
        chrome = preview_refresh.reload_script(
            "com.google.chrome", "chromium", [(1, 2), (2, 3)]
        )
        self.assertIn("reload tab 2 of window 1", chrome)
        self.assertIn("reload tab 3 of window 2", chrome)
        safari = preview_refresh.reload_script("com.apple.safari", "safari", [(1, 1)])
        self.assertIn("set URL of tab 1 of window 1", safari)


class ListScriptTests(unittest.TestCase):
    def test_separator_defined_outside_tell_block(self):
        """탭 목록 스크립트는 구분자를 tell 블록 밖의 character id 9 로 쓴다(블록 안 `tab` 은 브라우저 탭 객체로 읽힌다)"""
        script = preview_refresh.list_tabs_script("com.google.chrome")
        self.assertLess(script.index("set sep to character id 9"), script.index("tell application id"))
        self.assertNotIn("& tab &", script)


class CommandLineTests(unittest.TestCase):
    def test_missing_file_is_argument_error(self):
        """없는 파일이나 인자 개수 오류는 브라우저를 부르지 않고 종료 코드 2 로 끝난다"""
        self.assertEqual(preview_refresh.main(["/nonexistent/none.html"]), 2)
        self.assertEqual(preview_refresh.main([]), 2)


if __name__ == "__main__":
    unittest.main()
