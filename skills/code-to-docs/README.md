# code-to-docs

从项目源码整理员工能读懂的中文业务手册。每项功能一篇，说明从哪里发起、按什么条件办理、哪些单据或字段发生变化，以及异常和下游影响。可用于首次编写、核查现有手册和随代码变更更新原文。

## 默认写作标准

[《中文业务手册受控写作标准》CZH-001 1.0](references/controlled-chinese.md) 是本技能的项目内部标准，配有[受控句式及正反例](references/examples.md)、[术语与事件底稿](assets/fact-register.md)和[星界入库格式](references/ontology-profile.md)。新编、更新及只读核查均使用同一套编号。生成时沿用读者熟悉的自然中文，核查时用条款号定位问题。

从技能目录执行 `node --test tests/controlled.test.mjs` 验证预检工具。单篇手册运行 `node scripts/check_docs.mjs 路径 --profile general --spec 本篇清单.json`，对星界解析文本使用 `--profile ontology --spec 本篇清单.json`。首次生成的清单需全篇覆盖字段；增量更新可列出完整字段表小节，或列出本次核对的具体列名，并写清范围原因。范围内每个字段需包含入口、来源、赋值或公式、边界、证据和正文陈述。字段表列名没有规则、计算公式缺失、规则未写入正文或存在待核实项时，预检失败。批量目录检查只做结构预检。旧的无参数模式保持原有检查。没有 Node.js 时按 F01–F07 逐项核查即可。

## 在 Agent 中使用

- 支持 Agent Skills 的客户端可将整个 `code-to-docs/` 放入其技能目录，重新加载技能后按名称调用。保留目录结构，以便读取模板和核查清单。
- 支持读取项目文件的其他 Agent，可直接给出 `code-to-docs/SKILL.md` 的路径并要求按其中的流程执行。仅支持附件的客户端可上传解压后的说明、模板、清单和目标源码。
- 示例指令：“使用 code-to-docs 核查当前仓库的退货审核功能。先给一篇样稿，写清审核通过、驳回、库存回写和异常条件，源码依据放在核查底稿。”

## 运行条件与产物

分析和写作只需读取源码与 Markdown。生成关系图时可用 Agent 已有的绘图工具，也可用包内 Node.js 脚本生成 SVG 和配套正文、检查手册及切片。脚本仅用 Node.js 标准库，无需安装 npm 包或 Python。发布到飞书需有可用的连接工具和目标页面授权。

[技能入口](SKILL.md) · [功能模板](assets/function.md) · [图文生成与校验](references/quality.md)
