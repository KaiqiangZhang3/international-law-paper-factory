"""Maintainers only. Run python3 tools/check.py [--sync] from any directory."""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
page = root / 'index.html'
html = page.read_text(encoding='utf-8')
rules = {p:(root/p).read_text(encoding='utf-8') for p in ['AGENTS.md', '.gitignore']}
value = json.dumps(rules, ensure_ascii=False).replace('<', r'\u003c')
new, count = re.subn(r'(?s)// BEGIN KIT\n.*?\n// END KIT', lambda m:'// BEGIN KIT\nconst kit='+value+';\n// END KIT', html)
assert count == 1, 'Expected exactly one embedded kit'
if '--sync' in sys.argv:
    page.write_text(new, encoding='utf-8')
elif html != new:
    raise SystemExit('Embedded instructions changed. Run python3 tools/check.py --sync.')
assert not re.search(r'(?i)<(?:link|img|script|iframe)\b[^>]*(?:href|src)\s*=',new)
assert "connect-src 'none'" in new
assert 'work/' in rules['.gitignore']
assert len(rules['AGENTS.md'].encode())<32768
print('OK: standalone page and embedded project instructions agree.')
