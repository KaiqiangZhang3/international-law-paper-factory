"""Maintain the standalone HTML from repo files. Python 3.9+. No web access."""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
page = root / 'index.html'
html = page.read_text(encoding='utf-8')
rules = {p:(root/p).read_text(encoding='utf-8') for p in [
    'AGENTS.md', 'REVIEW-GUIDE.md', 'LIBRARY.md', 'WRITING.md', '.gitignore'
]}
sample = json.loads((root/'examples/novelty.json').read_text(encoding='utf-8'))
reader = (root/'tools/novelty.js').read_text(encoding='utf-8').strip()
library = (root/'tools/library.js').read_text(encoding='utf-8').strip()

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
new = embed(new,'LIBRARY',library)
if '--sync' in sys.argv:
    page.write_text(new,encoding='utf-8')
elif html != new:
    raise SystemExit('Embedded content changed. Run python3 tools/check.py --sync.')
for guide in ('REVIEW-GUIDE.md', 'LIBRARY.md', 'WRITING.md'):
    assert guide in rules['AGENTS.md'], f'Missing guide in AGENTS.md: {guide}'
assert 'REVIEW-GUIDE.md' in reader
assert not re.search(r'(?i)<(?:link|img|script|iframe)\b[^>]*(?:href|src)\s*=',new)
markup, script = new.split('<script>', 1)
for boundary in ('default-src', 'connect-src', 'base-uri', 'form-action'):
    assert boundary+" 'none'" in markup, f'Missing CSP rule: {boundary}'
ids = re.findall(r'\bid="([^"]+)"', markup)
assert len(ids) == len(set(ids)), 'Duplicate element id'
missing = set(re.findall(r"\$\('([\w-]+)'\)", script)) - set(ids)
assert not missing, f'Unknown element ids: {sorted(missing)}'
assert 'work/' in rules['.gitignore']
assert 'library*.json' in rules['.gitignore']
assert len(rules['AGENTS.md'].encode())<32768
print('OK: standalone page, review and library code, example and project instructions agree.')
