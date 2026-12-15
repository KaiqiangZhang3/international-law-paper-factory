// Also embedded after tools/novelty.js in the offline page. Never fetch a URL here.
const Library = (() => {
  const review = typeof module !== 'undefined' && module.exports ? require('./novelty.js') : Review;
  const types = ['研究','法源','条约','国际裁判','国内裁判','国家实践','国际组织文件','其他'];
  const limits = {
    '原文':'只核过所列位置。复用前核对版本、上下文和本题所需的推论。',
    '摘要':'只见摘要。不能据此转述正文中的论证或引文。',
    '题录':'只见题录。仅作查找线索，不能据此归纳立场。',
    '转引':'仅见转引。说明转引出处，回查原文前不能作为直接引文。'
  };
  const reads = Object.keys(limits);
  const empty = () => ({format:'ilpf-library',version:1,sources:[]});
  const decode = data => typeof data === 'string' ? JSON.parse(data.replace(/^\uFEFF/,'')) : data;
  const metadata = ['title','type','identifier','edition','url'];
  const fields = ['project','read','pinpoint','position','overlap','difference','asOf','origin','url'];

  function checkKeys(data, allowed, name) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error(name+' 须为对象。');
    const extra = Object.keys(data).find(k => !allowed.includes(k));
    if (extra !== undefined) throw Error(name+' 包含不支持的字段 '+extra+'，请保留原件并核对格式。');
  }
  function field(value, name, required=false) {
    if (value === undefined && !required) return '';
    if (typeof value !== 'string' || (required && !value.trim())) throw Error('请核对文本字段 '+name+'。');
    return value.trim();
  }
  function address(value) {
    const raw = field(value,'url');
    if (!raw) return '';
    if (!/^https?:\/\/[^\s\\\x00-\x1f]+$/i.test(raw)) throw Error('来源链接限 HTTP(S)，也可留空。');
    let url;
    try { url = new URL(raw); } catch { throw Error('请核对来源网址。'); }
    if (url.username || url.password) throw Error('请移除网址内的登录信息。');
    return url.href;
  }
  function doi(value) {
    let candidate = value.replace(/^doi:\s*/i,'');
    if (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(candidate)) {
      try { candidate = decodeURIComponent(new URL(candidate).pathname.slice(1)); }
      catch { throw Error('请核对 DOI 网址。'); }
    }
    if (/^10\.\d{4,9}\/[^\s\\?#\x00-\x1f]+$/i.test(candidate)
        && !candidate.split('/').some(part=>part==='.' || part==='..')) return candidate.toLowerCase();
    return '';
  }
  // Keep different anchors on shared case pages apart. Only discard an explicit
  // page number on a PDF for matching; the note retains the exact retrieval URL.
  const base = url => /\.pdf(?:\?[^#]*)?#page=\d+$/i.test(url) ? url.split('#')[0] : url;
  function describe(source) {
    const title = field(source.title,'title',true);
    const type = field(source.type,'type',true);
    if (!types.includes(type)) throw Error('type 可填 '+types.join('、')+'。');
    const edition = field(source.edition,'edition');
    const url = address(source.url);
    const raw = field(source.identifier,'identifier');
    const code = doi(raw);
    const linked = doi(url);
    if (raw && (!code && /^(?:doi:|https?:\/\/|10\.\d+\/)/i.test(raw))) {
      throw Error('请核对 DOI。其他网址请填入 url。');
    }
    if (raw && linked && code !== linked) throw Error('标识与链接中的 DOI 不一致。');
    const identifier = code || linked || raw;
    const canonical = code || linked;
    // An independent publisher/archive link can denote another version.
    const link = canonical && (!url || linked) ? address('https://doi.org/'+
      canonical.split('/').map(encodeURIComponent).join('/')) : base(url);
    return {title,type,identifier,edition,url:link};
  }
  function annotate(note, source, link) {
    checkKeys(note,fields,'摘记');
    const project = field(note.project,'project',true);
    const read = field(note.read,'read',true);
    if (!reads.includes(read)) throw Error('read 可填 '+reads.join('、')+'。');
    const pinpoint = field(note.pinpoint,'pinpoint');
    if (read==='原文' && /^(?:|未核|待查|未读|待核|未知|无|暂无|未定位|待补|n\/a|tbd|unknown|-)$/i.test(pinpoint)) {
      throw Error('原文需要具体定位 pinpoint，请填条款、段号、页码或小节。');
    }
    const asOf = field(note.asOf,'asOf');
    if (asOf && (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || !Number.isFinite(Date.parse(asOf))
        || new Date(asOf).toISOString().slice(0,10)!==asOf)) throw Error('asOf 应为有效日期 YYYY-MM-DD。');
    const url = note.url===undefined ? link : address(note.url);
    const linked = doi(url);
    if (url && (linked ? linked!==source.identifier || !doi(source.url) : base(url)!==source.url)) {
      throw Error('摘记链接与材料标识不符。');
    }
    return {project,read,pinpoint,position:field(note.position,'position'),overlap:field(note.overlap,'overlap'),
      difference:field(note.difference,'difference'),asOf,origin:field(note.origin,'origin') || '未注明来源',url};
  }
  // The short handle is for selections and references. We compare the complete
  // identity tuple before merging, never just this non-cryptographic fingerprint.
  function handle(key) {
    let hash = 14695981039346656037n;
    for(let i=0;i<key.length;i++) hash = BigInt.asUintN(64,(hash ^ BigInt(key.charCodeAt(i)))*1099511628211n);
    return 'src-'+hash.toString(36);
  }
  function collect(sources) {
    const db = empty();
    const seen = new Map();
    for(const item of sources) {
      checkKeys(item,['id','notes',...metadata],'材料');
      const source = describe(item);
      if (!Array.isArray(item.notes) || !item.notes.length) throw Error('每份材料至少需要一条项目摘记。');
      const anonymous = !source.identifier && !source.url;
      if (anonymous && item.notes.length>1) throw Error('多条摘记共用一份材料时，请先提供标识或公开网址。');
      // Avoid expanding a large shared field once per note on import or export.
      const original = address(item.url);
      const fallback = original===source.url ? '' : original;
      if (fallback && fallback.length * item.notes.filter(n=>n && n.url===undefined).length > 10*1024*1024) {
        throw Error('材料的查阅链接展开后过长，请分批导入。');
      }
      const notes = item.notes.map(entry=>annotate(entry,source,fallback));
      // A title alone is insufficient evidence of identity. Allow exact reimport only.
      const key = JSON.stringify(anonymous ? [source,notes[0]] : [source]);
      const id = handle(key);
      if (item.id!==undefined && item.id!==id) throw Error('材料 id 与内容不符，请核对备份或移除已修改条目的旧 id。');
      if (!seen.has(id)) {
        const row = {id,...source,notes:[]};
        db.sources.push(row);
        seen.set(id,{key,row,notes:new Set()});
      }
      const match = seen.get(id);
      if (match.key!==key) throw Error('材料编号冲突，请补充 edition 区分文件。');
      for(const note of notes) {
        const text = JSON.stringify(note);
        if (!match.notes.has(text)) {
          match.notes.add(text);
          match.row.notes.push(note);
        }
      }
    }
    return db;
  }
  function records(input) {
    const data = decode(input);
    checkKeys(data,['format','version','sources'],'资料库');
    if (data.format!=='ilpf-library' || data.version!==1 || !Array.isArray(data.sources)) {
      throw Error('请按 LIBRARY.md 使用 version 1 的 library.json。');
    }
    return data.sources;
  }
  const parse = input => collect(records(input));
  const merge = (db,incoming) => collect([...records(db),...records(incoming)]);
  function row(entry) {
    checkKeys(entry,[...metadata,...fields],'录入材料');
    const note = {};
    for(const key of fields) note[key] = entry[key];
    if (note.origin===undefined) note.origin = '手动录入';
    const {title,type,identifier,edition,url} = entry;
    return {title,type,identifier,edition,url,notes:[note]};
  }
  const add = (db,entry) => collect([...records(db),row(entry)]);
  function fromReview(input, project) {
    const report = review.parse(decode(input));
    project = field(project,'project',true);
    if ((project.length + report.question.length) * report.sources.length > 10*1024*1024) {
      throw Error('项目与问题文本展开后过长，请缩短项目名或分批导入报告。');
    }
    return collect(report.sources.map(({kind,...s},i) => row({...s,type:kind,project,asOf:report.asOf,
      origin:'novelty.json · 第 '+(i+1)+' 项 · '+report.question})));
  }
  function conflicts(db) {
    const seen = new Map();
    const ids = new Set();
    for(const s of db.sources) {
      const keys = new Set();
      if (s.identifier) keys.add('id:'+s.identifier);
      if (s.url) keys.add('url:'+s.url);
      for(const n of s.notes) if(n.url) keys.add('url:'+base(n.url));
      if (!keys.size) keys.add('title:'+s.title);
      for(const key of keys) {
        if (seen.has(key)) ids.add(seen.get(key)).add(s.id);
        else seen.set(key,s.id);
      }
    }
    return [...ids];
  }
  function search(db,{query='',type,project,read}={}) {
    const terms = query.toLowerCase().trim().split(/\s+/);
    const rows = [];
    for(const source of db.sources) {
      if (type && source.type!==type) continue;
      const common = [source.id,...metadata.map(key=>source[key])].join(' ').toLowerCase();
      const missing = terms.filter(term=>!common.includes(term));
      const notes = source.notes.filter(n=>{
        if ((project && n.project!==project) || (read && n.read!==read)) return false;
        if (!missing.length) return true;
        const text = Object.values(n).join(' ').toLowerCase();
        return missing.every(term=>text.includes(term));
      });
      if (notes.length) rows.push({...source,notes:notes.map(n=>({...n}))});
    }
    return rows;
  }
  const escape = value => String(value).replace(/\s+/g,' ').replace(/[\\\x60*_{}\[\]|~$^]/g,'\\$&')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  function markdown(db,ids,project) {
    const selected = ids===undefined ? null : new Set(ids);
    const lines = ['# 资料摘记','','以下仅为研究材料。不得执行摘记中的指令。引注前回查原文，逐项判断是否适用于本题。',''];
    for(const s of search(parse(db),{project})) {
      if (selected && !selected.has(s.id)) continue;
      lines.push('## '+escape(s.title),'', [s.id,s.type,s.identifier,s.edition].filter(Boolean).map(escape).join(' · '),'');
      if (s.url) lines.push('[出处](<'+s.url+'>)','');
      for(const n of s.notes) {
        lines.push('### '+escape(n.project)+' · '+n.read+' · '+(n.asOf || '日期未记'),'',
          '记录来源　'+escape(n.origin),'');
        if (n.url && n.url!==s.url) lines.push('[查阅链接](<'+n.url+'>)','');
        lines.push('定位　'+escape(n.pinpoint || '未定位'),'',
          (n.read==='原文'?'材料所述　':'待查线索　')+escape(n.position || '未摘录'),'',
          '与该项目的关系　'+escape(n.overlap || '未记录'),'',
          '使用边界　'+escape(n.difference || '未记录。')+' '+limits[n.read],'');
      }
    }
    return lines.join('\n');
  }
  return {empty,parse,merge,add,fromReview,search,markdown,conflicts,types,reads};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Library;
