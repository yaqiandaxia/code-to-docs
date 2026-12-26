import { readFileSync } from 'node:fs';

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
}

export function loadManifest(path) {
  const spec = readJson(path);
  const kinds = '来源 输入 生成 可选 执行 通知 回写 逆向 查询 用途 例外'.split(' ');
  if (!Array.isArray(spec?.relations) || !spec.relations.length) throw Error('需要非空的关系清单');
  const seen = new Set();
  for (const row of spec.relations) {
    if (!kinds.includes(row?.kind)) throw Error('关系类型不正确');
    for (const value of [spec.title, row.object, row.action, row.text]) {
      if (typeof value !== 'string' || !value.trim() || /[A-Za-z\r\n<>#`|？?]/u.test(value)) throw Error('须为单行中文业务描述');
    }
    const key = JSON.stringify([row.kind, row.object, row.action]);
    if (seen.has(key) || seen.has(row.text)) throw Error('存在重复分支');
    seen.add(key);
    seen.add(row.text);
    if (![spec.title, row.object].every(name => row.text.includes(name))) throw Error('正文需包含功能名和关联对象');
  }
  return spec;
}
