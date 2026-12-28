// Mechanical screening only. The writer still verifies semantics and source evidence.
const business = /^# (业务范围与规则|业务流程与规则|单据流转与业务规则)$/u;
const fields = /^# (表结构与字段释义|字段释义|数据字典)$/u;
const id = '[A-Za-z_][A-Za-z_0-9]{0,63}';
const header = new RegExp('^\\|\\s*业务信息\\s*\\|\\s*(?:'+id+'\\.)?'+id+'\\s*[·・]\\s*字段释义\\s*\\|$','u');
const binding = new RegExp('^[^（）()|、,，]{1,96}[（(]('+id+'(?:[、,，]\\s*'+id+')*)[）)]','u');

function fieldTable(lines, warn) {
  if (!header.test(lines[0] || '') || !/^\|\s*:?-{3,}:?\s*\|\s*:?-{3,}:?\s*\|$/u.test(lines[1] || '') || lines.length < 3) {
    warn('P05 字段节需直接以两列字段释义表开始，其他字典格式需实测');
    return;
  }
  const columns = new Set();
  for (const line of lines.slice(2)) {
    const cells = line.split('|');
    if (cells.length !== 4 || cells[0] || cells[3] || !cells[1].trim() || !cells[2].trim()) {
      warn('P05 字段表行不完整');
      return;
    }
    let rest = cells[2].trim();
    while (rest) {
      const m = binding.exec(rest);
      if (!m) { warn('P05 字段必须写成中文含义（实际列名）'); return; }
      for (const col of m[1].split(/[、,，]\s*/u)) {
        if (columns.has(col)) warn('P05 同一字段节重复列名 '+col);
        columns.add(col);
      }
      rest = rest.slice(m[0].length);
      if (rest && !/^[、，,]\s*[^、，,\s]/u.test(rest)) { warn('P05 多个字段用顿号隔开，末尾不加说明'); return; }
      rest = rest.replace(/^[、，,]\s*/u, '');
    }
  }
}

export function screen(lines, profile) {
  const issues = [], hints = [], names = new Set();
  const ontology = profile === 'ontology';
  let area = '', section, start = false, bodyCount = 0, fieldCount = 0, previous = '';
  const first = lines.findIndex(line => line.trim());
  const title = /^(?:# (.+)|<title>([^<>]+)<\/title>)$/u.exec(lines[first]?.trim() || '');
  if (ontology && (!title || !(title[1] || title[2]).trim() || (title[1] || title[2]).trim().length > 128)) issues.push('P01 缺少有效的首行功能标题或标题超长');
  function finish() {
    if (!section) return;
    const { number, name, raw } = section;
    const warn = (s) => issues.push('第'+number+'行 '+s+'　'+name);
    const stripped = raw.map(x => x.trim());
    if (area === 'fields') {
      fieldCount++;
      const value = raw.join('\n').trim();
      if (value.length > 1500) warn('P04 字段节超过 1500');
      fieldTable(value.split('\n').map(s => s.trim()), warn);
    } else {
      bodyCount++;
      const content = stripped.filter(s => s && !s.startsWith('![') && !s.startsWith('【'));
      if (!content.some(s => !s.startsWith('|') && s.replace(/\[[^\]]*\]\([^)]*\)/gu,'').trim())) warn('P02 小节缺少独立业务正文');
      if (content.join('\n').length > 1500 || ('\n'+raw.join('\n')).trimEnd().length > 4096) warn('P03 业务节超出解析上限');
      let width = 0, count = 0;
      for (const s of [...content,'']) {
        if (!s.includes('|')) {
          if (count && count < 3) warn('P03 表格缺少表头、分隔行或数据');
          count = 0;
          continue;
        }
        const cells = s.slice(1,-1).split('|');
        if (!count) width = cells.length;
        if (!s.startsWith('|') || !s.endsWith('|') || width < 2 || cells.length !== width ||
            (count === 1 && cells.some(c => !/^:?-+:?$/u.test(c.trim())))) warn('P03 表格列数或分隔行不正确');
        count++;
      }
    }
    section = undefined;
  }
  for (const [i,line] of lines.entries()) {
    const t = line.trim(), number = i+1;
    if (i <= first) continue;
    const head = /^(#+)\s+(.+)$/u.exec(t);
    if (head) {
      previous = '';
      if (ontology) {
        finish();
        if (line.trimStart() !== line) issues.push('第'+number+'行 P02 标题不得缩进');
        if (business.test(t)) {
          if (start || area) issues.push('第'+number+'行 P02 重复或错序的业务区');
          area='business'; start=true;
        } else if (fields.test(t)) {
          if (!start || area === 'fields') issues.push('第'+number+'行 P04 重复或错序的字段区');
          area='fields';
        } else if (area && head[1]==='##') {
          const name = head[2].trim(), key=area+'|'+name;
          if (name.length>128 || names.has(key)) issues.push('第'+number+'行 P02 小节标题重复或超长');
          names.add(key);
          section={ number, name, raw:[] };
        } else issues.push('第'+number+'行 P02 区域用一级标题，区内业务和字段小节用二级标题');
      } else if (/^(表结构与字段释义|字段释义|数据字典)$/u.test(head[2])) area='fields';
      continue;
    }
    if (section) section.raw.push(line);
    if (ontology && area && t && !section) issues.push('第'+number+'行 P02 内容未置于二级小节');
    if (area==='fields' || !t || t.startsWith('|') || t.startsWith('![')) continue;
    if (t.startsWith('【') && ontology) hints.push('第'+number+'行 P03 此行会被业务解析器忽略，请确认没有唯一事实');
    const body=t.replace(/\[([^\]]+)\]\([^)]*\)/gu,'$1').replaceAll('**','');
    for (const sentence of body.split(/[。！？]/u).map(s=>s.trim()).filter(Boolean)) {
      const hint = msg => hints.push('第'+number+'行 '+msg);
      if (/同上|见上文|见下图|参见上节|其余照旧/u.test(sentence) || (!previous && /^(该单|原单|该记录|该业务|上述|其|它|前者|后者|审核后|完成后)/u.test(sentence))) hint('S03 核对省略的对象和跨节指代');
      if (/且|并且/u.test(sentence) && /或/u.test(sentence)) hint('C02 核对且与或的分组');
      if (/(生成|回写|更新|发送|撤销|扣减).{1,36}(并|同时|随后|再)(生成|回写|更新|发送|撤销|扣减)/u.test(sentence)) hint('S02 核对是否包含多个独立作用');
      if (/提交成功.{0,10}(即|表示).{0,10}(完成|成功)/u.test(sentence)) hint('E03 核对受理与完成的边界');
      if ([...sentence].length>80) hint('S05 单句超过 80 字，核对分句位置');
      previous=sentence;
    }
  }
  finish();
  if (ontology && (!start || !bodyCount)) issues.push('P02 缺少一级业务区或二级业务小节');
  if (ontology && area==='fields' && !fieldCount) issues.push('P04 字段区缺少二级小节');
  return {issues,hints};
}
