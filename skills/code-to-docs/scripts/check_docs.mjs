import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { screen } from './controlled.mjs';
import { loadManifest, readJson, validateFieldRules } from './manifest.mjs';

function* documents(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) yield* documents(file);
    else if (entry.isFile() && file.endsWith('.md') && !['目录.md','README.md'].includes(entry.name)) yield file;
  }
}

function inspect(file, budget, specs, chunks, profile) {
  const paragraphs = [], issues = [], headings = [], fieldColumnsBySection = new Map();
  let title = '', section = '', size = 0, paragraph = '', images = 0, appendix = false;
  function flush() {
    if (paragraph) paragraphs.push(paragraph);
    paragraph = '';
  }
  function endSection() {
    flush();
    if (size > budget) issues.push(`章节超过试切预算 ${size}/${budget}　${section}`);
  }
  const lines = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/u);
  if (profile) {
    const audit = screen(lines, profile);
    issues.push(...audit.issues);
    for (const hint of audit.hints) console.log(file+'　人工复核 '+hint);
  }
  for (const [index, line] of lines.entries()) {
    if (profile === 'ontology' && !title && /^<title>[^<>]+<\/title>$/u.test(line.trim())) {
      title=line.trim().slice(7,-8).trim();
      continue;
    }
    const warn = message => issues.push(`第${index + 1}行${message}`);
    const body = line.replace(/!\[([^\]]*)\]\(([^)]+)\)/gu, (_, alt, uri) => {
      if (!appendix) images++;
      if (/[a-z?？]/iu.test(alt)) warn('图片标题含英文或问号');
      if (/^(?:[\w+.-]+:|\/\/)/u.test(uri)) warn('外部图片需单独回读');
      else {
        const info = statSync(resolve(dirname(file), decodeURIComponent(uri)), { throwIfNoEntry: false });
        if (!info?.isFile() || !info.size) warn('图片缺失或为空');
      }
      return '';
    }).replaceAll('**', '');
    const links = /\[([^\]]+)\]\(([^)]+)\)/gu;
    const text = body.replace(links, (_, name, uri) => {
      const path = decodeURIComponent(uri.split('#')[0]);
      if (path && !/^(?:[\w+.-]+:|\/\/)/u.test(path) && !existsSync(resolve(dirname(file), path))) warn('本地链接缺失');
      return name;
    }).trim();
    const heading = /^#{1,6}\s+(.+)$/u.exec(text);
    if (heading) {
      endSection();
      section = heading[1].trim();
      headings.push(section);
      title ||= section;
      appendix ||= section === '表结构与字段释义';
      size = 0;
    }
    if (appendix && text.startsWith('|')) {
      if (!fieldColumnsBySection.has(section)) fieldColumnsBySection.set(section, new Set());
      const columns = fieldColumnsBySection.get(section);
      for (const match of line.matchAll(/[（(]([A-Za-z_][A-Za-z_0-9]{0,63})[）)]/gu)) columns.add(match[1]);
    }
    if (/[〔〕]/u.test(text)) warn('仍有模板说明');
    if (/^\s*(?:`{3}|~{3})/u.test(line)) warn('含代码围栏');
    if (!appendix && /[a-z?`？]/iu.test(text)) warn('业务内容含英文、代码标记或问号');
    if (heading || !text || text.startsWith('|') || appendix) flush();
    else paragraph += body.replace(links, '').trim();
    if (text) size += [...text].length + 1;
  }
  endSection();
  if (!title || !paragraphs.length) issues.push('缺少功能名或独立正文');
  if (!images) issues.push('业务区缺少关系图片');
  if (specs.some(spec => spec.title !== title)) issues.push('关系清单与功能标题不匹配');
  if (images < specs.length) issues.push('业务区图片数量少于关系清单数');
  for (const [index, row] of specs.flatMap(spec => spec.relations).entries()) {
    if (!paragraphs.some(p => p.includes(row.text))) issues.push(`分支${index+1}缺少独立正文或文字与底稿不同`);
    if (chunks && !chunks.some(p => p.includes(row.text))) issues.push(`分支${index+1}未在任一实际片段中完整命中`);
  }
  return { issues, title, images, paragraphs, headings, fieldColumnsBySection };
}

function inspectFieldRules(spec, result) {
  const issues = [];
  const rules = validateFieldRules(spec);
  const scope = spec.fieldScope;
  const fieldSections = scope.mode === '全篇' ? [...result.fieldColumnsBySection.keys()] :
    scope.mode === '指定小节' ? scope.fieldSections : [...new Set(scope.columns.map(item => item.tableSection))];
  const declared = new Set(rules.filter(row => row.column !== '不适用').map(row => `${row.tableSection}\u0000${row.column}`));
  if (scope.mode === '指定字段') {
    for (const item of scope.columns) {
      const actual = result.fieldColumnsBySection.get(item.tableSection);
      if (!result.headings.includes(item.tableSection) || !actual?.has(item.column)) {
        issues.push(`指定验收字段不存在：${item.tableSection}｜${item.column}`);
      }
      if (!declared.has(`${item.tableSection}\u0000${item.column}`)) {
        issues.push(`指定字段 ${item.column} 没有 fieldRules 赋值记录：${item.tableSection}`);
      }
    }
  } else {
    for (const fieldSection of fieldSections) {
      const actual = result.fieldColumnsBySection.get(fieldSection);
      if (!result.headings.includes(fieldSection) || !actual?.size) {
        issues.push(`字段验收小节不存在或没有字段列：${fieldSection}`);
        continue;
      }
      for (const column of actual) {
        if (!declared.has(`${fieldSection}\u0000${column}`)) issues.push(`字段列 ${column}（${fieldSection}）没有 fieldRules 赋值记录`);
      }
      for (const row of rules.filter(row => row.column !== '不适用' && row.tableSection === fieldSection)) {
        if (!actual.has(row.column)) issues.push(`fieldRules 中的列 ${row.column} 未出现在字段表：${fieldSection}`);
      }
    }
  }
  for (const row of rules) {
    if (row.column !== '不适用' && !result.fieldColumnsBySection.has(row.tableSection)) {
      issues.push(`字段 ${row.field} 的字段表小节不存在：${row.tableSection}`);
    }
  }
  const body = result.paragraphs.join('\n');
  for (const row of rules) {
    if (!result.headings.includes(row.section)) issues.push(`字段 ${row.field} 的正文小节不存在：${row.section}`);
    if (!body.includes(row.statement)) issues.push(`字段 ${row.field} 的验收陈述未出现在业务正文`);
    if (row.status === '范围受限' && !body.includes(row.boundary)) issues.push(`字段 ${row.field} 的范围限制未写入业务正文`);
  }
  return issues;
}

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    profile: { type: 'string' }, budget: { type: 'string', default: '512' }, spec: { type: 'string', multiple: true, default: [] }, chunks: { type: 'string' }
  } });
  if (values.profile !== undefined && !['general','ontology'].includes(values.profile)) throw Error('profile 仅支持 general 或 ontology');
  const [target] = positionals, budget = Number(values.budget);
  if (positionals.length !== 1 || !Number.isSafeInteger(budget) || budget < 1) throw Error('需要功能文档及正整数预算');
  const files = statSync(target).isDirectory() ? [...documents(target)].sort() : [target];
  if (!files.length || (values.spec.length && files.length !== 1) || (values.chunks && !values.spec.length)) throw Error('请提供功能文档，按单篇指定清单和片段');
  const specs = values.spec.map(loadManifest);
  if (values.profile && files.length === 1 && specs.length !== 1) throw Error('单篇最终稿必须使用 --spec 提供关系与字段规则清单');
  const chunks = values.chunks ? readJson(values.chunks) : undefined;
  if (values.chunks && !(Array.isArray(chunks) && chunks.every(s => typeof s === 'string'))) throw Error('片段须为字符串数组');
  const seen = new Map();
  let count = 0, images = 0, paragraphs = 0;
  for (const file of files) {
    const result = inspect(file, budget, specs, chunks, values.profile);
    if (values.profile && specs.length === 1) result.issues.push(...inspectFieldRules(specs[0], result));
    if (seen.has(result.title)) result.issues.push(`同名功能待核对 ${seen.get(result.title)}`);
    seen.set(result.title, file);
    result.issues.forEach(issue => console.log(`${file}　${issue}`));
    count += result.issues.length;
    images += result.images;
    paragraphs += result.paragraphs.length;
  }
  if (values.profile) console.log('CZH-001 1.0 结构预检完成，人工复核提示不计入结构问题数');
  if (values.profile && files.length > 1 && !specs.length) console.log('批量目录预检不包含字段规则验收，最终稿须逐篇附 --spec');
  console.log(`检查 ${files.length} 篇，图片 ${images} 张，正文 ${paragraphs} 段，待核对 ${count} 项`);
  if (count) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
