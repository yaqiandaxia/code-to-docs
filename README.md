# 从代码生成业务文档

`$code-to-business-docs` 是一个 Codex 技能，用于从项目源码整理中文业务功能手册，供业务、产品、测试、开发和管理人员阅读，也适合后续导入知识库。

每项功能集中在一篇文档里。正文说明业务条件、操作结果、异常和回写，上下游关系同时提供中文图示和可独立检索的文字。表结构、字段含义和赋值依据放在文末。

## 安装

在 Codex 中输入下面的指令。

```text
请用 $skill-installer 安装 https://github.com/yaqiandaxia/code-to-docs/tree/main/skills/code-to-business-docs
```

也可以下载仓库，把 [code-to-business-docs](skills/code-to-business-docs/) 整个文件夹放到 `~/.codex/skills/` 下，保留目录结构。重新启动 Codex 后，在目标项目中调用。

## 使用示例

**先生成一篇样稿**

```text
使用 $code-to-business-docs 分析当前仓库，选择一个核心功能，先生成一篇中文样稿供我审阅。
```

**生成全仓手册**

```text
使用 $code-to-business-docs 梳理当前仓库的全部业务功能，按业务域组织目录。每个功能一篇，包含上下游关系图、对应正文和字段释义，先保存到本地。
```

**只读查漏**

```text
使用 $code-to-business-docs 对照当前源码和现有手册，列出缺失或冲突的规则、业务影响和依据，不修改文件或线上页面。
```

**更新飞书原页**

```text
使用 $code-to-business-docs 对照当前仓库更新指定飞书目录中的原文档，保留页面链接和人工补充，完成后逐篇回读。目标目录为〔粘贴飞书链接〕。
```

## 运行条件与验证

- 本地检查脚本使用 Python 3，生成中文关系图另需 Pillow 和中文字体。详见[图文生成与校验](skills/code-to-business-docs/references/quality.md)。
- 飞书发布、知识库同步需要对应工具、访问权限和明确的目标。默认仅生成本地文档。
- 源码分析可说明系统具备哪些规则。线上生效配置、外部系统执行结果及知识库实际召回需要分别验证。

[技能入口](skills/code-to-business-docs/SKILL.md) · [源码核查清单](skills/code-to-business-docs/references/evidence.md) · [功能模板](skills/code-to-business-docs/assets/function.md)
