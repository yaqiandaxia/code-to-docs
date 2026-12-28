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

export function validateFieldRules(spec) {
  if (!Array.isArray(spec?.fieldRules) || !spec.fieldRules.length) {
    throw Error('字段规则清单 fieldRules 不能为空');
  }
  const scope = spec.fieldScope;
  if (!scope || !['全篇', '指定小节', '指定字段'].includes(scope.mode)) throw Error('必须声明 fieldScope.mode 为“全篇”“指定小节”或“指定字段”');
  if (scope.mode === '指定小节' && (!Array.isArray(scope.fieldSections) || !scope.fieldSections.length || typeof scope.reason !== 'string' || !scope.reason.trim())) {
    throw Error('指定小节验收必须列明 fieldSections 和 scope.reason');
  }
  if (scope.mode === '指定字段' && (!Array.isArray(scope.columns) || !scope.columns.length || typeof scope.reason !== 'string' || !scope.reason.trim())) {
    throw Error('指定字段验收必须列明 columns 和 scope.reason');
  }
  if (scope.mode === '指定字段') {
    const scoped = new Set();
    for (const item of scope.columns) {
      if (typeof item?.tableSection !== 'string' || !item.tableSection.trim() ||
          typeof item?.column !== 'string' || !/^[A-Za-z_][A-Za-z_0-9]{0,63}$/u.test(item.column)) {
        throw Error('fieldScope.columns 中每项必须包含有效 tableSection 和 column');
      }
      const key = JSON.stringify([item.tableSection, item.column]);
      if (scoped.has(key)) throw Error(`fieldScope.columns 存在重复列：${item.tableSection}｜${item.column}`);
      scoped.add(key);
    }
  }
  const required = [
    'field', 'column', 'tableSection', 'section', 'entry', 'mode', 'source', 'timing', 'assignment',
    'formula', 'computed', 'unit', 'precision', 'nullZero', 'overwriteClear',
    'consumer', 'evidence', 'status', 'statement'
  ];
  const seen = new Set();
  for (const row of spec.fieldRules) {
    for (const key of required) {
      if (key === 'computed') {
        if (typeof row?.computed !== 'boolean') throw Error(`字段规则 ${row?.field || '未命名字段'} 缺少 computed 布尔值`);
      } else if (typeof row?.[key] !== 'string' || !row[key].trim()) {
        throw Error(`字段规则 ${row?.field || '未命名字段'} 缺少 ${key}`);
      }
    }
    if (row.column !== '不适用' && !/^[A-Za-z_][A-Za-z_0-9]{0,63}$/u.test(row.column)) {
      throw Error(`字段规则 ${row.field} 的列名无效`);
    }
    if (row.column !== '不适用' && (!row.tableSection.trim() || row.tableSection === '不适用')) {
      throw Error(`字段 ${row.field} 必须关联真实字段表小节`);
    }
    if (row.computed && (row.formula === '不适用' || !/[=+×÷*/-]/u.test(row.formula))) {
      throw Error(`计算字段 ${row.field} 必须写出运算式`);
    }
    if (!row.computed && row.formula !== '不适用') throw Error(`非计算字段 ${row.field} 须将公式标为“不适用”`);
    if (!['已核实', '范围受限', '待核实'].includes(row.status)) throw Error(`字段 ${row.field} 的验收状态无效`);
    if (row.status === '范围受限' && (typeof row.boundary !== 'string' || !row.boundary.trim())) {
      throw Error(`范围受限字段 ${row.field} 必须说明边界`);
    }
    if (row.status === '待核实') throw Error(`字段 ${row.field} 仍待核实，不能通过验收`);
    if (scope.mode === '指定小节' && row.column !== '不适用' && !scope.fieldSections.includes(row.tableSection)) {
      throw Error(`字段 ${row.field} 位于验收范围之外：${row.tableSection}`);
    }
    if (scope.mode === '指定字段' && row.column !== '不适用' && !scope.columns.some(item => item.tableSection === row.tableSection && item.column === row.column)) {
      throw Error(`字段 ${row.field} 位于指定字段范围之外：${row.tableSection}｜${row.column}`);
    }
    const key = JSON.stringify([row.field, row.column, row.entry]);
    if (seen.has(key)) throw Error(`字段规则重复：${row.field}｜${row.entry}`);
    seen.add(key);
  }
  return spec.fieldRules;
}
