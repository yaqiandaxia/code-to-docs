# 从代码生成业务文档

`code-to-docs` 是一个可跨 Agent 使用的技能，用于从项目源码整理中文业务功能手册，供业务、产品、测试、开发和管理人员阅读，也适合后续导入知识库。

每项功能集中在一篇文档里。正文说明业务条件、操作结果、异常和回写，上下游关系同时提供中文图示和可独立检索的文字。表结构、字段含义和赋值依据放在文末。

## 安装

支持 Agent Skills 的客户端可将 [code-to-docs](skills/code-to-docs/) 整个目录放入客户端的技能目录，保留目录结构并重新加载技能。其他能读取项目文件的 Agent 可直接按 [SKILL.md](skills/code-to-docs/SKILL.md) 执行。

在 Codex 中也可以通过技能安装器安装。

```text
请用 $skill-installer 安装 https://github.com/yaqiandaxia/code-to-docs/tree/main/skills/code-to-docs
```

## 使用示例

**先生成一篇样稿**

```text
使用 code-to-docs 分析当前仓库，选择一个核心功能，先生成一篇中文样稿供我审阅。
```

**生成全仓手册**

```text
使用 code-to-docs 梳理当前仓库的全部业务功能，按业务域组织目录。每个功能一篇，包含上下游关系图、对应正文和字段释义，先保存到本地。
```

**只读查漏**

```text
使用 code-to-docs 对照当前源码和现有手册，列出缺失或冲突的规则、业务影响和依据，不修改文件或线上页面。
```

**更新飞书原页**

```text
使用 code-to-docs 对照当前仓库更新指定飞书目录中的原文档，保留页面链接和人工补充，完成后逐篇回读。目标目录为〔粘贴飞书链接〕。
```

## 运行条件与验证

- 分析和写作可直接按 Markdown 清单完成。可选脚本使用 Node.js 18.3 或更高版本的标准库生成 SVG 和校验正文，无需 Python 或 npm 包。显示图中文字需要中文字体。详见[图文生成与校验](skills/code-to-docs/references/quality.md)。
- 飞书发布、知识库同步需要对应工具、访问权限和明确的目标。默认仅生成本地文档。
- 源码分析可说明系统具备哪些规则。线上生效配置、外部系统执行结果及知识库实际召回需要分别验证。

[技能入口](skills/code-to-docs/SKILL.md) · [源码核查清单](skills/code-to-docs/references/evidence.md) · [功能模板](skills/code-to-docs/assets/function.md)
