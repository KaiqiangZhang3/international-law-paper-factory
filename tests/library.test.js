// Run with node --test tests/library.test.js. No network, storage or dependencies.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../tools/library.js');
const report = require('../examples/novelty.json');
const record = {title:'示例文章',project:'甲',type:'研究',identifier:'doi:10.1234/Ex',read:'题录'};
const first = (change={}) => L.add(L.empty(),{...record,...change});
const second = (change={}) => L.add(first(),{...record,project:'乙',...change});
const clone = value => JSON.parse(JSON.stringify(value));

test('the guide supplies a usable starter record, with a generated stable handle',()=>{
  const guide = require('node:fs').readFileSync(require.resolve('../LIBRARY.md'),'utf8');
  const db = L.parse(guide.split('```json')[1].split('```')[0]);
  assert.equal(db.sources.length,1);
  assert.ok(db.sources[0].id);
  assert.deepEqual(L.parse(JSON.stringify(db)),db);
});

test('old reviews keep project, scope of reading, exact link, limits and provenance',()=>{
  const db = L.fromReview(JSON.stringify(report),'外交承诺');
  assert.equal(db.sources.length,report.sources.length);
  for(const [i,s] of db.sources.entries()) {
    const n = s.notes[0];
    assert.equal(n.project,'外交承诺');
    assert.equal(n.asOf,report.asOf);
    assert.ok(n.origin.includes(report.question));
    for(const key of ['read','pinpoint','position','overlap','difference','url']) {
      assert.equal(n[key],report.sources[i][key]);
    }
  }
  assert.deepEqual(L.merge(db,L.fromReview(report,'外交承诺')),db);
  assert.deepEqual(L.parse('\uFEFF'+JSON.stringify(db)),db);
  const shared = L.merge(db,L.fromReview(report,'第二篇'));
  assert.ok(shared.sources.every(s=>s.notes.length===2));
  assert.ok(db.sources.every(s=>s.notes.length===1));
  assert.deepEqual(L.fromReview({...report,sources:[],closest:null},'甲'),L.empty());
  assert.throws(()=>L.fromReview({...report,version:0},'甲'));
  assert.throws(()=>L.fromReview(report,' '));
  assert.throws(()=>L.fromReview({...report,question:'q'.repeat(2000000)},'甲'),/过长/);
});

test('DOI aliases, stable IDs, append-only notes and exact repeat imports',()=>{
  const db = second({identifier:'',url:'https://dx.doi.org/10.1234/EX',read:'原文',pinpoint:'p. 7'});
  assert.equal(db.sources.length,1);
  const source = db.sources[0];
  assert.equal(source.identifier,'10.1234/ex');
  assert.equal(source.id,first().sources[0].id);
  assert.equal(source.id,first({identifier:'https://doi.org/10.1234/ex'}).sources[0].id);
  assert.equal(source.notes.length,2);
  assert.equal(source.notes[0].read,'题录');
  const expanded = L.add(db,{...record,read:'摘要',position:'只读了摘要'});
  assert.equal(expanded.sources[0].notes.length,3);
  assert.equal(source.notes.length,2);
  assert.deepEqual(L.merge(db,JSON.stringify(expanded)),expanded);
  assert.deepEqual(L.merge(expanded,db),expanded);
  assert.deepEqual(L.parse(expanded),expanded);
  assert.throws(()=>first({url:'https://doi.org/10.1234/other'}),/不一致/);
});

test('shared identifier never overrides another title, type, link or edition',()=>{
  for(const edit of [{title:'同刊另一篇'},{edition:'预印本'},{type:'法源'},{url:'https://example.org/preprint'}]){
    const db = second(edit);
    assert.equal(db.sources.length,2);
    assert.notEqual(db.sources[0].id,db.sources[1].id);
    assert.deepEqual(L.conflicts(db),db.sources.map(s=>s.id));
    assert.deepEqual(L.merge(db,db),db);
  }
  const court = {title:'甲诉乙',identifier:'某法院案件编号 1',type:'国际裁判'};
  const db = L.add(first({...court,edition:'判决'}),{...record,...court,edition:'个别意见'});
  assert.equal(db.sources.length,2);
  assert.equal(L.conflicts(db).length,2);
  assert.equal(second({identifier:'10.1234/different'}).sources.length,2);
});

test('a PDF page is a note locator, a case page anchor can identify a different document',()=>{
  const combine = (x,y)=>L.merge(first({url:x,identifier:''}),first({url:y,identifier:'',project:'乙'}));
  const pdf = 'https://example.org/record.pdf#page=';
  const db = combine(pdf+'2',pdf+'30');
  assert.equal(db.sources.length,1);
  assert.deepEqual(db.sources[0].notes.map(n=>n.url),[pdf+'2',pdf+'30']);
  assert.deepEqual(L.parse(db),db);
  assert.equal(combine('https://example.org/#opinion','https://example.org/#order').sources.length,2);
  assert.equal(combine('https://example.org/?id=12','https://example.org/?id=13').sources.length,2);
  const noKey = combine('','');
  assert.equal(noKey.sources.length,2);
  assert.equal(L.conflicts(noKey).length,2);
  assert.deepEqual(L.merge(noKey,noKey),noKey);
});

test('filters, export and selection never join different project notes to satisfy a query',()=>{
  const db = second({position:'乙的未发表想法',read:'原文',pinpoint:'第 9 段'});
  const id = db.sources[0].id;
  assert.equal(L.search(db,{project:'甲',query:'未发表'}).length,0);
  assert.equal(L.search(db,{project:'甲',read:'原文'}).length,0);
  assert.equal(L.search(db,{query:'EX 文章 未发表',type:'研究'})[0].notes.length,1);
  const rows = L.search(db,{project:'甲',type:'',query:'',read:''});
  assert.deepEqual(rows[0].notes.map(n=>n.project),['甲']);
  const clip = L.markdown({...db,sources:rows},[id]);
  assert.equal(clip,L.markdown(db,new Set([id]),'甲'));
  assert.match(clip,/只见题录/);
  assert.doesNotMatch(clip,/未发表|第 9 段/);
  assert.match(L.markdown(db,[id],'乙'),/第 9 段/);
  assert.doesNotMatch(L.markdown(db,[]),/示例文章/);
  assert.doesNotMatch(L.markdown(db,['bad-id']),/示例文章/);
  assert.match(L.markdown(first({read:'转引'})),/转引出处/);
  assert.match(L.markdown(first({read:'摘要'})),/只见摘要/);
});

test('bad records and changed identity fail before altering the existing library',()=>{
  for(const bad of [{title:''},{project:' '},{read:'阅读'},{type:'未分类'},{asOf:'2026-02-29'},
    {read:'原文',pinpoint:'待核'},{read:'原文'},{identifier:'doi:nonsense'},{extra:'not in schema'}]){
    assert.throws(()=>first(bad));
  }
  const db = first();
  for(const bad of [{id:'forged'},{title:'changed'},{notes:[]},{notes:[null]},{extra:true}]) {
    const incoming = clone(db);
    Object.assign(incoming.sources[0],bad);
    assert.throws(()=>L.merge(db,incoming));
    assert.deepEqual(db,first());
  }
  assert.throws(()=>L.parse(report));
  assert.throws(()=>L.parse({...db,version:2}));
  const copy = clone(db);
  delete copy.sources[0].id;
  assert.deepEqual(L.parse(copy),db);
});

test('unsafe URL schemes, login links and Markdown embeds cannot pass through',()=>{
  for(const url of ['javascript:alert(1)','data:text/html,hello','file:///private','https://a:b@example.org',
      '//example.org','https://example.org/\npath','https://example.org/\\']){
    assert.throws(()=>first({url}));
    const db = first();
    db.sources[0].notes[0].url=url;
    assert.throws(()=>L.markdown(db));
  }
  const content = '![img](https://example.org) <img src=x>\n# hidden [x](javascript:alert)';
  const output = L.markdown(first({title:content,origin:content,position:content,difference:content}));
  for(const unsafe of ['![img]','<img','\n# hidden','[x](']) assert.ok(!output.includes(unsafe));
});

test('a large shared link does not multiply by the number of project notes',()=>{
  const url='https://example.org/'+'x'.repeat(12000)+'.pdf';
  const item = {type:'法源',title:'同一份文件',url,notes:Array.from({length:1000},(_,i)=>({project:'P'+i,read:'题录'}))};
  const db = L.parse({...L.empty(),sources:[item]});
  assert.equal(db.sources[0].notes.length,1000);
  assert.ok(L.markdown(db).length<500000);
  item.url+='#page=2';
  assert.throws(()=>L.parse({...L.empty(),sources:[item]}),/过长/);
});
