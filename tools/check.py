"""Maintain the standalone HTML from repo files. Python 3.9+. No web access."""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
page = root / 'index.html'
html = page.read_text(encoding='utf-8')
rules = {p:(root/p).read_text(encoding='utf-8') for p in ['AGENTS.md', 'REVIEW-GUIDE.md', '.gitignore']}
sample = json.loads((root/'examples/novelty.json').read_text(encoding='utf-8'))
reader = (root/'tools/novelty.js').read_text(encoding='utf-8').strip()

def literal(value):
    return json.dumps(value, ensure_ascii=False).replace('<',r'\u003c')

def embed(source, key, payload):
    if '</script' in payload.lower():
        raise ValueError('Unsafe script boundary')
    marker = '// BEGIN '+key+'\n'
    end = '\n// END '+key
    if source.count(marker)!=1 or source.count(end)!=1:
        raise ValueError('Missing or duplicated marker for '+key)
    return source.split(marker)[0]+marker+payload+end+source.split(end)[1]

new = embed(html,'KIT','const kit='+literal(rules)+';')
new = embed(new,'REVIEW',reader+'\nconst sampleNovelty='+literal(sample)+';')
if '--sync' in sys.argv:
    page.write_text(new,encoding='utf-8')
elif html != new:
    raise SystemExit('Embedded content changed. Run python3 tools/check.py --sync.')
assert 'REVIEW-GUIDE.md' in rules['AGENTS.md']
assert 'REVIEW-GUIDE.md' in reader
assert not re.search(r'(?i)<(?:link|img|script|iframe)\b[^>]*(?:href|src)\s*=',new)
assert "connect-src 'none'" in new
assert 'work/' in rules['.gitignore']
assert len(rules['AGENTS.md'].encode())<32768
print('OK: standalone page, review code, example and embedded project instructions agree.')
