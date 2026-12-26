import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { loadManifest } from './manifest.mjs';

function label(x, y, value, size = 24, color = '#193e50') {
  const escaped = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}">${escaped}</text>`;
}

function render({ title, relations }) {
  if ([...title].length > 32) throw Error('请缩短图中功能名');
  let y = 135;
  const rows = [label(36, 60, title, 36), label(36, 114, '关系'), label(235, 114, '关联对象'), label(665, 114, '触发条件与处理结果')];
  for (const row of relations) {
    if ([...row.object].length > 15) throw Error('请缩短图中对象名称');
    const lines = row.action.match(/.{1,22}/gu);
    const height = 36 + lines.length * 36;
    const middle = y + height / 2 + 8;
    const arrow = ['来源', '输入', '查询'].includes(row.kind) ? '←' : '→';
    rows.push(`<rect x="16" y="${y}" width="1250" height="${height}" rx="10" fill="white"/>`,
      label(36, middle, row.kind), label(150, middle, row.kind === '例外' ? '' : arrow), label(235, middle, row.object));
    lines.forEach((line, index) => rows.push(label(665, y + 45 + index * 36, line)));
    y += height + 12;
  }
  if (y > 2100) throw Error('按业务阶段分成多张关系图');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="${y}" viewBox="0 0 1280 ${y}" font-family="sans-serif"><rect width="100%" height="100%" fill="#edf3f6"/>${rows.join('\n')}</svg>\n`;
}

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { level: { type: 'string', default: '3' } } });
  const [source, file] = positionals;
  if (positionals.length !== 2 || !['2','3'].includes(values.level)) throw Error('用法：relations.mjs 清单.json 相对路径.svg [--level 2或3]');
  if (isAbsolute(file) || !file.endsWith('.svg') || /[()\s\\]/u.test(file)) throw Error('请使用无空格和括号的相对 SVG 路径，目录分隔符用 /');
  const spec = loadManifest(source);
  const svg = render(spec);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, svg, { flag: 'wx' });
  console.log(`![${spec.title}的业务关系](${file})`);
  for (const row of spec.relations) console.log(`\n${'#'.repeat(Number(values.level))} ${row.object}｜${row.action}\n\n${row.text}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
