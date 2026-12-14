"""Run with python3 -m unittest discover -s tests -p test_discover.py (no internet)."""
from contextlib import redirect_stderr, redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from tools import discover


def response(*items):
    payload = {"status": "ok", "message": {"items": items}}
    return io.BytesIO(json.dumps(payload).encode())


class Discovery(unittest.TestCase):
    def setUp(self):
        self.stdout = io.StringIO()
        self.stderr = io.StringIO()
        self.http = self.start(patch.object(discover, "urlopen"))
        self.sleep = self.start(patch.object(discover.time, "sleep"))

    def start(self, patcher):
        self.addCleanup(patcher.stop)
        return patcher.start()

    def run_cli(self, *args):
        with redirect_stdout(self.stdout), redirect_stderr(self.stderr):
            return discover.main(args)

    def test_dry_run(self):
        self.assertEqual(self.run_cli("--query", "国家声明"), 0)
        self.assertIn("未发送", self.stdout.getvalue())
        self.http.assert_not_called()

    def test_rejected_args(self):
        for args in (["--query", "private/note.txt"], ["--query", "a@b.c"],
                     ["--query", "treaty", "--limit", "0"]):
            with self.assertRaises(SystemExit) as err:
                self.run_cli("--online", *args)
            self.assertEqual(err.exception.code, 2)
        self.http.assert_not_called()

    def test_request_and_deduplication(self):
        item = {"DOI":"10.1234/AB(2)", "title":["<i>First</i> [link](somewhere)"],
                "issued":{"date-parts":[[2001]]}, "author":[{"given":"Xu", "family":"Lu"}]}
        self.http.side_effect = [response(item), response({"DOI":"10.1234/ab(2)"})]
        code = self.run_cli("--online", "--query", "treaty law", "--query", "treaty law",
                            "--query", "条约", "--limit", "5")
        self.assertEqual(code, 0)
        self.sleep.assert_called_once_with(1.1)
        url = urlsplit(self.http.call_args.args[0].full_url)
        self.assertEqual(url.netloc, "api.crossref.org")
        self.assertEqual(parse_qs(url.query)["query.bibliographic"], ["条约"])
        self.assertEqual(parse_qs(url.query)["rows"], ["5"])
        result = self.stdout.getvalue()
        self.assertEqual(result.count("https://doi.org/"), 1)
        for s in ("Q1、Q2", "AB%282%29", "Xu Lu", "2001", r"First \[link\]"):
            self.assertIn(s, result)

    def test_rate_limit(self):
        self.http.side_effect = HTTPError("https://example.org", 429, "busy", {}, None)
        self.assertEqual(self.run_cli("--online", "--query", "sea", "--query", "law"), 1)
        self.http.assert_called_once()
        result = self.stdout.getvalue()
        self.assertIn("HTTP 429", result)
        self.assertIn("未发送", result)
        self.assertNotIn("返回 0 条", result)

    def test_bad_records_and_network_errors(self):
        self.http.side_effect = [TimeoutError(), io.BytesIO(b"?"), response({}, {"DOI":"10.1234/ok"})]
        self.assertEqual(self.run_cli("--online", "--query", "a", "--query", "b", "--query", "c"), 1)
        result = self.stdout.getvalue()
        for s in ("检索不完整", "TimeoutError", "JSONDecodeError", "跳过 1 条", "10.1234/ok"):
            self.assertIn(s, result)

    def test_no_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "demo" / "检索.md"
            args = ["--query", "treaty law", "--out", str(out)]
            self.assertEqual(self.run_cli(*args), 0)
            content = out.read_text(encoding="utf-8")
            with self.assertRaises(SystemExit):
                self.run_cli("--online", *args)
            self.http.assert_not_called()
            self.assertEqual(out.read_text(encoding="utf-8"), content)


if __name__ == "__main__":
    unittest.main()
