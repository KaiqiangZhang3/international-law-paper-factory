// The reader and the offline tests use the same parser. No document content is executed.
const Review = (() => {
  const fields = (x, keys, name) => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw Error(name+' 须为对象。');
    const out = {};
    for(const k of keys.split(' ')){
      if (typeof x[k] !== 'string' || !x[k].trim()) throw Error(name+' 缺少文本字段 '+k+'。');
      out[k] = x[k].trim();
    }
    return out;
  };
  const oneOf = (value, allowed, label) => {
    if(!allowed.includes(value)) throw Error(label+' 可填 '+allowed.join('、')+'。');
  };
  function address(raw) {
    if (raw === '' || raw == null) return '';
    if (typeof raw !== 'string' || !/^https?:\/\/[^\s\\]+$/i.test(raw)) throw Error('来源链接限 HTTP(S)，也可填空串。');
    let url;
    try { url = new URL(raw); } catch { throw Error('请核对来源网址。'); }
    if(url.username || url.password) throw Error('请移除网址内的登录信息。');
    return url.href;
  }
  function parse(data) {
    const r = fields(data,'question claim asOf scope decision reason contribution objection next','报告');
    if (data.version !== 1) throw Error('请使用 REVIEW-GUIDE.md 中的 version 1 格式。');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.asOf) || !Number.isFinite(Date.parse(r.asOf)) ||
        new Date(r.asOf).toISOString().slice(0,10) !== r.asOf) throw Error('asOf 应为有效日期，格式 YYYY-MM-DD。');
    oneOf(r.decision,['继续','收窄','转向','搁置','待核'],'decision');
    if(!Array.isArray(data.searches)||!Array.isArray(data.sources)) throw Error('searches 和 sources 须为数组，尚未查证时可留空。');
    r.searches = data.searches.map((q,i)=>{
      const label='查询 '+(i+1);
      const a=fields(q,'where query status result',label);
      oneOf(a.status,['已执行','受限','计划'],label+' 的 status');
      return a;
    });
    r.sources = data.sources.map((s,i)=>{
      const label='材料 '+(i+1);
      const a=fields(s,'kind title read position overlap difference',label);
      oneOf(a.kind,['研究','法源'],label+' 的 kind');
      oneOf(a.read,['原文','摘要','题录','转引'],label+' 的 read');
      a.url=address(s.url);
      a.pinpoint=typeof s.pinpoint==='string'?s.pinpoint.trim():'';
      if(a.read==='原文' && /^(?:|未核|待查|未读|待核|未知|无|n\/a|tbd|unknown|-)$/i.test(a.pinpoint))
        throw Error(label+' 标为原文但缺少具体定位，请补填 pinpoint 或更正阅读状态。');
      return a;
    });
    const c = data.closest;
    if (c!==null && (!Number.isInteger(c)||c<1||c>r.sources.length)) throw Error('closest 须为材料序号（从 1 开始）或 null。');
    const first = r.sources[c-1];
    r.closest = first && first.kind==='研究' && first.read==='原文' ? c : null;
    r.gaps=[];
    if(!r.searches.some(q=>q.status==='已执行')) r.gaps.push('没有已执行的检索记录。');
    if(!r.closest) r.gaps.push('尚未指定读过原文并有定位的竞争研究。');
    r.advice = r.gaps.length ? '待核' : r.decision;
    return r;
  }
  // Escape any imported Markdown syntax, including raw HTML and image embeds.
  const md = t => String(t).replace(/\s+/g,' ').replace(/[\\\x60*_{}\[\]|~$^]/g,'\\$&')
                       .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  function markdown(r) {
    const lines=['# '+md(r.question),'','核查日期　'+r.asOf,'','## 阶段建议 · '+r.advice,'',
      '暂定主张　'+md(r.claim),'','检索范围　'+md(r.scope),''];
    if(r.gaps.length)lines.push(r.gaps.join(' '),'','以下为待核设想，不能作为新颖性结论。','');
    lines.push('判断依据　'+md(r.reason),'','待证差异　'+md(r.contribution),'',
      '最强异议　'+md(r.objection),'','下一步　'+md(r.next),'','## 竞争研究与法律依据','');
    if(!r.sources.length) lines.push('暂无可列材料。','');
    r.sources.forEach((s,i)=>{
      lines.push('### '+(i+1)+'. '+(r.closest===i+1?'最接近的研究 · ':'')+md(s.title),'',
        s.kind+' · '+s.read+' · '+md(s.pinpoint||'未定位'),'');
      if(s.url) lines.push('[公开链接](<'+s.url.replace(/\\/g,'%5C')+'>)','');
      lines.push('材料所述　'+md(s.position),'','重合　'+md(s.overlap),'','边界　'+md(s.difference),'');
    });
    lines.push('## 检索记录','');
    if(!r.searches.length)lines.push('尚无检索记录。');
    for(const q of r.searches)lines.push('- '+q.status+' · '+[q.where,q.query,q.result].map(md).join(' · '));
    lines.push('','本页按导入报告整理，未自动核对链接和原文。检索受限或未命中均不足以证明首创。','');
    return lines.join('\n');
  }
  return {parse,markdown};
})();
if(typeof module !== 'undefined' && module.exports) module.exports=Review;
