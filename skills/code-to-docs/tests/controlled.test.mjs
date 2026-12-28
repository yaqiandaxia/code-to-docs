import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { screen } from '../scripts/controlled.mjs';
import { validateFieldRules } from '../scripts/manifest.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const doc = 'examples/领书申请单.md';
const sample = readFileSync(root+doc,'utf8');
const audit = text => screen(text.split(/\r?\n/u),'ontology');
const run = args => spawnSync(process.execPath,['scripts/check_docs.mjs',doc,...args],{cwd:root,encoding:'utf8'});

test('旧版、通用和本体预检都能读取同一个样例',()=>{
  for(const args of [[],['--profile','general','--spec','references/example.json'],['--profile','ontology','--spec','references/example.json']]){
    const r=run(args);
    assert.equal(r.status,0,r.stdout+r.stderr);
  }
});
test('单篇最终稿缺少字段规则清单时不能通过',()=>assert.notEqual(run(['--profile','general']).status,0));
test('字段规则必须包含可核实的计算式和完整路径信息',()=>{
  const spec=JSON.parse(readFileSync(root+'references/example.json','utf8'));
  assert.throws(()=>validateFieldRules({...spec,fieldRules:spec.fieldRules.map((row,index)=>index===3?{...row,formula:'按规则取值'}:row)}),/必须写出运算式/u);
  assert.throws(()=>validateFieldRules({...spec,fieldRules:spec.fieldRules.map((row,index)=>index===0?{...row,source:''}:row)}),/缺少 source/u);
  assert.throws(()=>validateFieldRules({...spec,fieldRules:spec.fieldRules.map((row,index)=>index===0?{...row,status:'待核实'}:row)}),/不能通过验收/u);
});
test('字段表列名和对应正文陈述都必须由字段清单覆盖',()=>{
  const folder=mkdtempSync(join(tmpdir(),'code-to-docs-fields-'));
  try{
    const spec=JSON.parse(readFileSync(root+'references/example.json','utf8'));
    spec.fieldRules=spec.fieldRules.filter(row=>row.column!=='approved_count');
    const file=join(folder,'missing-field.json');
    writeFileSync(file,JSON.stringify(spec));
    const missingColumn=run(['--profile','general','--spec',file]);
    assert.notEqual(missingColumn.status,0,missingColumn.stdout+missingColumn.stderr);
    assert.match(missingColumn.stdout,/字段列 approved_count（领书申请明细｜册数）没有 fieldRules/u);

    spec.fieldRules=JSON.parse(readFileSync(root+'references/example.json','utf8')).fieldRules;
    spec.fieldRules[0].statement='这句字段说明没有写进正文。';
    writeFileSync(file,JSON.stringify(spec));
    const missingStatement=run(['--profile','general','--spec',file]);
    assert.notEqual(missingStatement.status,0,missingStatement.stdout+missingStatement.stderr);
    assert.match(missingStatement.stdout,/验收陈述未出现在业务正文/u);
  }finally{
    rmSync(folder,{recursive:true,force:true});
  }
});
test('指定小节范围必须完整覆盖该节且通过检查时只能代表该节',()=>{
  const spec=JSON.parse(readFileSync(root+'references/example.json','utf8'));
  spec.fieldScope={mode:'指定小节',fieldSections:['领书申请明细｜册数'],reason:'本次只更新这一字段小节'};
  const folder=mkdtempSync(join(tmpdir(),'code-to-docs-scope-'));
  const file=join(folder,'temporary-scope.json');
  writeFileSync(file,JSON.stringify(spec));
  try{
    const result=run(['--profile','general','--spec',file]);
    assert.equal(result.status,0,result.stdout+result.stderr);
  }finally{
    rmSync(folder,{recursive:true,force:true});
  }
});
test('指定字段范围只验收清单中列明的字段列',()=>{
  const spec=JSON.parse(readFileSync(root+'references/example.json','utf8'));
  spec.fieldScope={mode:'指定字段',columns:[{tableSection:'领书申请明细｜册数',column:'approved_count'}],reason:'本次只核对审批数量及其生成条件'};
  spec.fieldRules=spec.fieldRules.filter(row=>row.column==='approved_count');
  const folder=mkdtempSync(join(tmpdir(),'code-to-docs-columns-'));
  const file=join(folder,'selected-column.json');
  writeFileSync(file,JSON.stringify(spec));
  try{
    const result=run(['--profile','general','--spec',file]);
    assert.equal(result.status,0,result.stdout+result.stderr);
  }finally{
    rmSync(folder,{recursive:true,force:true});
  }
});
test('平台标题不被当作英文正文',()=>{
  assert.deepEqual(audit(sample.replace('# 领书申请单','<title>领书申请单</title>')).issues,[]);
});
test('本体配置识别层级错位和丢失的业务正文',()=>{
  assert.match(audit(sample.replace('# 业务流程','## 业务流程')).issues.join(),/P02/u);
  assert.match(audit(sample.replace('## 领书申请单','### 领书申请单')).issues.join(),/P02/u);
  assert.match(audit('# 申请\n# 业务流程与规则\n## 流程\n【唯一事实】').issues.join(),/P02/u);
});
test('字段表前置说明、重复列名和不完整行不能通过',()=>{
  for(const t of [sample.replace('| 业务信息','这段应该移到业务区。\n| 业务信息'),sample.replace('issued_count','approved_count'),sample.replace('（issued_count）','（issued_count）备注')])
    assert.match(audit(t).issues.join(),/P05/u);
});
test('长句、漏主语、动作混写和逻辑歧义触发人工复查',()=>{
  const text='# 样例\n# 业务流程与规则\n## 规则\n该单满足甲且乙或丙时，生成报告并更新档案。'+'长'.repeat(81);
  const {issues,hints}=audit(text);
  assert.deepEqual(issues,[]);
  for(const id of ['S03','S02','C02','S05'])assert.ok(hints.some(x=>x.includes(id)),id);
});
test('超过正文提取上限及缺失表行',()=>{
  assert.match(audit('# 样例\n# 业务流程与规则\n## 规则\n'+'长'.repeat(1501)).issues.join(),/P03/u);
  assert.match(audit('# 样例\n# 业务流程与规则\n## 规则\n正文。\n|一|二|\n|---|---|').issues.join(),/P03/u);
});
test('拒绝未知配置',()=>assert.notEqual(run(['--profile','bad']).status,0));
