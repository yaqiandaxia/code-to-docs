import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadManifest, readJson } from './manifest.mjs';

function* documents(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) yield* documents(file);
    else if (entry.isFile() && file.endsWith('.md') && !['目录.md','README.md'].includes(entry.name)) yield file;
  }
}

function inspect(file, budget, specs, chunks) {
  const paragraphs = [], issues = [];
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
  for (const [index, line] of lines.entries()) {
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
      title ||= section;
      appendix ||= section === '表结构与字段释义';
      size = 0;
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
  return { issues, title, images, paragraphs };
}

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    budget: { type: 'string', default: '512' }, spec: { type: 'string', multiple: true, default: [] }, chunks: { type: 'string' }
  } });
  const [target] = positionals, budget = Number(values.budget);
  if (positionals.length !== 1 || !Number.isSafeInteger(budget) || budget < 1) throw Error('需要功能文档及正整数预算');
  const files = statSync(target).isDirectory() ? [...documents(target)].sort() : [target];
  if (!files.length || (values.spec.length && files.length !== 1) || (values.chunks && !values.spec.length)) throw Error('请提供功能文档，按单篇指定清单和片段');
  const specs = values.spec.map(loadManifest);
  const chunks = values.chunks ? readJson(values.chunks) : undefined;
  if (values.chunks && !(Array.isArray(chunks) && chunks.every(s => typeof s === 'string'))) throw Error('片段须为字符串数组');
  const seen = new Map();
  let count = 0, images = 0, paragraphs = 0;
  for (const file of files) {
    const result = inspect(file, budget, specs, chunks);
    if (seen.has(result.title)) result.issues.push(`同名功能待核对 ${seen.get(result.title)}`);
    seen.set(result.title, file);
    result.issues.forEach(issue => console.log(`${file}　${issue}`));
    count += result.issues.length;
    images += result.images;
    paragraphs += result.paragraphs.length;
  }
  console.log(`检查 ${files.length} 篇，图片 ${images} 张，正文 ${paragraphs} 段，待核对 ${count} 项`);
  if (count) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
