"""Optional Crossref metadata discovery for Python 3.9+. No network without --online."""

import argparse
from datetime import datetime, timezone
from html import escape, unescape
from http.client import HTTPException
import json
import os
import ssl
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

API = "https://api.crossref.org/works"


def keywords(value):
    value = value.strip()
    if (not value or len(value) > 140 or len(value.split()) > 16
            or not any(c.isalnum() for c in value)
            or not re.fullmatch(r"""[\w .,'’“”"()\u2010-\u2014-]+""", value)):
        raise argparse.ArgumentTypeError("请仅使用简短公开关键词，勿输入路径、邮箱、链接或整段原文。")
    return value


def tls_context():
    # Some macOS Python builds have no default CA file. Keep certificate
    # and hostname verification on and respect explicitly configured stores.
    context = ssl.create_default_context()
    if (sys.platform == "darwin" and not context.cert_store_stats()["x509_ca"]
            and not any(key in os.environ for key in ("SSL_CERT_FILE", "SSL_CERT_DIR"))
            and Path("/etc/ssl/cert.pem").is_file()):
        context.load_verify_locations(cafile="/etc/ssl/cert.pem")
    return context


def fetch(query, limit):
    params = urlencode({"query.bibliographic": query, "rows": limit,
                        "select": "DOI,title,author,issued,container-title"})
    req = Request(API + "?" + params, headers={"User-Agent": "International-Law-Paper-Factory/0.2"})
    with urlopen(req, timeout=20, context=tls_context()) as response:
        payload = json.load(response)
    items = payload["message"]["items"]
    if payload.get("status") != "ok" or not isinstance(items, list):
        raise ValueError("Invalid response")
    return items[:limit]


def plain(text):
    # Treat third-party metadata as untrusted text, not Markdown.
    text = unescape(re.sub(r"<[^>]+>", "", str(text)))
    return re.sub(r"([\\*_\x60\[\]|])", r"\\\1", escape(" ".join(text.split()), quote=False))


def citation(item, doi):
    authors = []
    for author in (item.get("author") or [])[:3]:
        authors.append(author.get("name") or " ".join(
            author[k] for k in ("given", "family") if author.get(k)))
    names = ", ".join(filter(None, authors)) or "作者未列"
    if len(item.get("author") or []) > 3:
        names += " 等"
    parts = (item.get("issued") or {}).get("date-parts") or [[]]
    year = parts[0][0] if parts[0] else "年份待核"
    title = (item.get("title") or ["题名待核"])[0]
    venue = (item.get("container-title") or [""])[0]
    detail = " · ".join(plain(x) for x in (title, names, year, venue) if x)
    return f"{detail} · [DOI {plain(doi)}](https://doi.org/{quote(doi, safe='/')})"


def report(queries, limit, online):
    log, found = [], {}
    failed = blocked = False
    for n, query in enumerate(queries, 1):
        label = f"Q{n}"
        prefix = f"- {label}　{plain(query)}　"
        if not online or blocked:
            log.append(prefix + ("未发送（前序请求受限）" if blocked else "未发送"))
            continue
        if n > 1:
            # Crossref public pool allows one query per second, one at a time.
            time.sleep(1.1)
        try:
            items = fetch(query, limit)
        except HTTPError as exc:
            failed = True
            blocked = exc.code in (401, 403, 429)
            log.append(prefix + f"失败（HTTP {exc.code}）")
            continue
        except (HTTPException, OSError, KeyError, TypeError, ValueError) as exc:
            failed = True
            log.append(prefix + f"失败（网络或响应异常，{type(exc).__name__}）")
            continue
        skipped = 0
        for item in items:
            try:
                doi = item["DOI"].strip()
                if not re.fullmatch(r"10\.\d{4,9}/\S+", doi):
                    raise ValueError
                key = doi.lower()
                if key not in found:
                    found[key] = (citation(item, doi), [])
                if label not in found[key][1]:
                    found[key][1].append(label)
            except (AttributeError, KeyError, IndexError, TypeError, ValueError):
                skipped += 1
        failed |= bool(skipped)
        log.append(prefix + f"返回 {len(items)} 条，跳过 {skipped} 条格式异常记录")

    status = "仅预览，未联网" if not online else ("检索不完整" if failed else "检索完成")
    lines = [f"# Crossref 题录检索 · {status}", "",
             f"{datetime.now(timezone.utc):%Y-%m-%d %H:%M UTC} · query.bibliographic · 每组最多 {limit} 条",
             "", *log, ""]
    if online:
        lines += ["## 待核题录", "",
                  "仅获取书目信息，未读全文。依返回顺序按 DOI 合并，同一研究的不同版本仍需人工辨认。"
                  "检索范围限于 Crossref，不能据此认定创新性。", ""]
        lines += [f"{i}. {entry} （{'、'.join(tags)}）" for i, (entry, tags)
                  in enumerate(found.values(), 1)]
        if not found:
            lines.append("没有可列出的题录。请先检查检索日志，再调整关键词或补查其他库。")
    else:
        lines.append("确认关键词均可公开后，加 --online 发送至 api.crossref.org。")
    return "\n".join(lines) + "\n", int(failed)


def main(argv=None):
    parser = argparse.ArgumentParser(description="仅用公开关键词查 Crossref 元数据。默认只预览。")
    parser.add_argument("--query", action="append", required=True, type=keywords, help="可重复指定")
    parser.add_argument("--limit", type=int, default=8, help="每组记录数，1 至 50，默认 8")
    parser.add_argument("--online", action="store_true", help="将指定关键词发送给 Crossref")
    parser.add_argument("--out", type=Path, help="新建 Markdown 文件。省略则打印到终端")
    args = parser.parse_args(argv)
    if not 1 <= args.limit <= 50:
        parser.error("--limit 须为 1 至 50")
    queries = list(dict.fromkeys(args.query))
    if not args.out:
        content, code = report(queries, args.limit, args.online)
        print(content, end="")
        return code
    try:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("x", encoding="utf-8") as output:
            content, code = report(queries, args.limit, args.online)
            output.write(content)
    except OSError as exc:
        parser.error(f"无法新建文件，请选择不存在且可写的路径（{exc}）")
    print(f"已保存{'（检索不完整，请查看日志）' if code else ''} {args.out}", file=sys.stderr)
    return code


if __name__ == "__main__":
    sys.exit(main())
