// Run with node --test tests/review.test.js. No network or dependencies.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, markdown } = require('../tools/novelty.js');
const sample = require('../examples/novelty.json');
const fixture = () => JSON.parse(JSON.stringify(sample));

test('sample records actual scope, competitor and limited conclusion', () => {
  const report = parse(fixture());
  assert.equal(report.advice,'收窄');
  assert.equal(report.sources[report.closest-1].kind,'研究');
  const text=markdown(report);
  for (const s of ['Kassoti','收窄','待证差异','计划','最强异议','https://']) assert.ok(text.includes(s));
});
test('no access or no executed searches always remains pending', () => {
  for (const status of ['受限','计划',null]) {
    const a=fixture();
    a.decision='继续';
    a.searches=status?[{...a.searches[0],status}]:[];
    assert.equal(parse(a).advice,'待核');
  }
});
test('abstract, indirect citation or authority cannot stand in for competitor', () => {
  for(const change of [{read:'摘要'},{read:'转引'},{read:'题录'},{kind:'法源'}]){
    const a=fixture();
    Object.assign(a.sources[0],change);
    assert.equal(parse(a).closest,null);
    assert.equal(parse(a).advice,'待核');
  }
  const a=fixture();
  a.sources=[];a.closest=null;
  assert.match(markdown(parse(a)),/暂无可列材料/);
});
test('correct date, schema, pinpoint and candidate reference are required', () => {
  for(const err of [{closest:0},{closest:99},{decision:'全球首创'},{version:0},{asOf:'2026-02-30'},{claim:' '}]) {
    assert.throws(()=>parse({...fixture(),...err}));
  }
  const a=fixture();a.sources[0].pinpoint='待核';
  assert.throws(()=>parse(a),/pinpoint/);
});
test('unsafe links refused, Markdown escapes image embeds, no arbitrary keys', () => {
  const a=fixture();
  for(const url of ['javascript:alert(1)','file:///etc','data:text/html,test','https://user:pass@example.org','//example.invalid']){
    a.sources[0].url=url; assert.throws(()=>parse(a));
  }
  a.sources[0].url='';
  a.sources[0].title='[x](javascript:alert) ![i](https://example.org) <img> \n# fake heading';
  a.sources[0].extra='ignore-me';
  const md=markdown(parse(a));
  for(const bad of ['[x](','![i](','<img>','\n# fake','ignore-me']) assert.ok(!md.includes(bad));
});
