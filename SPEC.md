---
audience: shared
status: current
---

# SPEC：dsh-workflow-shortcuts

## 目标

为 DSH Web 提供 `/D`、`/G`、`/C`、`/V`、`/VP`、`/end`、`/P` 及下列学习与实践命令，把「先讨论、再落计划、开新会话实施、当前会话处理问题、再核验、归档收尾」固定成可重复的工作流，降低长上下文消耗；`/V` 核实施结果，`/VP` 审计划文档：空白会话就地进入只读核验（write/edit 仅放行计划文档目标），已有内容的会话由主 Agent 开只读子会话核验并把结果汇总回主会话，不再主动新建顶层会话；`/C` 在当前会话查问题并直接处理，`/end` 归档当前会话；`/P` 保存与一键发送用户自定义的常用 prompt。

- `/L` 短课、`/Q` 陪练、`/W` 工作梳理、`/B` 产品验证、`/S` 表达演练在当前会话排队发送，空参沿用主题，不改标题。

## 用户

- 习惯先讨论方案再实施、需要把讨论与实施拆到不同会话的 DSH 用户；
- 用 `PLAN-*.md` 作为实施契约的仓库维护者。

## 范围

- `/D [任务]`：当前会话进入讨论阶段，不改文件；会话名改为 `D: <任务摘要>`；讨论收敛后写 `PLAN-*.md`；提示词在编号规则前分流说明「本命令只做内容探索与计划；bugfix、线上异常处理请改用 /C」；输入框里的附件随讨论提示词一起发送，图片按字节、文件按当前会话上传回执转发；提示词末尾一行要求本阶段开始读 `<repo>/handoff/<task-id>/`，完成时更新 state.json 并追加 receipts（规则见 doc/specs/task-workflow.md §2）；
- `/C [问题描述 | 收到的信息]`：当前会话进入问题处理，标题 `C：<摘要>`（空参 `C：查问题`），不新建会话；提示词要求先查证后修、核对收到的信息、直接修小问题；生产/共享环境只读诊断，重启、删改数据、改权限、装依赖、发布需明确授权；不写 `PLAN-*.md`，需要先出方案时交回 `/D`；以上均为提示词约束，不是硬拦；`V：`、`TODO：V：` 等只读核验会话拒绝 `/C`，避免改名绕过 `context-guard` 只读硬拦；附件随当前会话提示词转发（图片与文件）；
- `/G <计划文档路径 | 任务描述>`：在当前工作区新建会话处理；留空时从最近消息自动查找计划文档；附件只接受图片并随新会话首条提示词发送，出现文件附件时报错且不创建会话；提示词末尾一行要求本阶段开始读 `<repo>/handoff/<task-id>/`，完成时更新 state.json 并追加 receipts；
- `/V [改动说明 | 快照 sha]`：空白会话（`summary.blank === true`）就地改名 `V：<摘要>` 并发送只读核验提示词；已有内容的会话不改名、不新建，向主 Agent 发送子会话派单提示词（`subagent` + `description: V：核验改动`），由子会话只读核验并把结论与问题清单汇总回主会话；提示词只保留角色、只读红线（计划文档可修订）、`快照：<sha>`、核验范围与报告格式，不复述 `change-verify` 技能步骤；提示词末尾一行引用交接协议（读 `<repo>/handoff/<task-id>/`，完成时更新 state.json 并追加 receipts）；轮次预算由 `dsh-context-guard` 核验态强制；含 `快照：<sha>` 供 `context-guard` 派单去重；非空会话带图片或文件时报错并提示新开空白会话，空白会话可随首条提示词发送图片；标题已是 `V：`/`TODO：V：` 时拒绝嵌套核验；
- `/VP [计划文档路径 | 核验重点]`：空白会话就地改名 `V：计划：<计划标题>` 并发送只读计划核验提示词；已有内容的会话不改名、不新建，向主 Agent 发送子会话派单提示词（`description: V：计划核验`）；显式参数必须命中计划路径，否则报用法错误；空参从当前会话最近 5 条用户/助手消息里找可读 `.md` 计划——1 个直接用、多个弹「选择要核验的计划文档」、取消不建会话、0 个报错；提示词只给角色、只读红线（计划文档可修订）、计划文件路径、核验重点与报告格式，不复述 `plan-verify` 技能步骤，也不粘贴计划正文或原消息摘录；提示词末尾一行引用交接协议（读 `<repo>/handoff/<task-id>/`，完成时更新 state.json 并追加 receipts）；提示词不写可参与去重的 `快照：<sha>` 键（输入里的快照文本替换为 `快照：<已省略>`），同一计划可反复审，不参与派单去重；附件与标题拦截规则同 `/V`；
- 内置技能：随包提供 `skills/change-verify/SKILL.md`（从 agent-skills 迁入，唯一源）、`skills/plan-verify/SKILL.md` 与 `skills/multi-ai-workflow/SKILL.md`，Host 启动时注册为 `source: 'bundled'`、`provider: 'dsh-workflow-shortcuts'`；
- Host 监听 `session/event`：助手消息命中「需要你执行」隐藏标记或实质小节时，把当前会话标题改为 `TODO：<原标题>`（原标题以 `/D`、`/G` 等命令前缀开头时用 `TODO <原标题>`）；普通回复（不含标记与小节）自动去掉一个 `TODO` 前缀；子代理消息不触发，已带前缀的标题保持幂等；
- `/end`：先 best-effort 清除当前会话标题的 `TODO` 前缀，再调用 Client 侧 `workspaces.archiveSession(sessionId, { stopActivity: true })` 把会话归档到工作区的会话归档列表（可取消归档）；不改会话内容，不是结束或删除会话；
- `/P`：常用 prompt 库（纯 Client 侧 localStorage，不新增 Host API）：`/P add <名称> <内容>` 保存、`/P del <名称>` 删除（同名覆盖并提示）、`/P <名称>` 把保存内容作为普通用户消息发到当前会话（不改标题、不新建会话）、空参弹选择框（点选即发送，附删除按钮与取消）；存储键 `dsh-workflow-shortcuts.prompts`（名称→内容 JSON），上限 50 条、单条 4000 字符；名称非空、≤30 字符、不得与内置命令（`D`/`G`/`C`/`V`/`VP`/`P`/`end`，大小写不敏感）重名；JSON 损坏或存储不可用回退空库，写失败报错；子代理会话不提供 `/P` 候选；不支持附件；
- Client UI bundle 承载命令与交互，Host 侧只声明可选配置并注入浏览器全局。

## 非目标

- 不修改仓库文件、不自动提交或推送；
- 不在用户未显式执行 `/end` 时自动归档会话；`/end` 只归档，不删除会话内容或日志，可取消归档；
- 不实现完整任务编排、不替代 DSH 原生会话管理；
- 不跨会话转发文件回执，不把附件内容拼进提示词文本，也不为新会话命令暂存文件；
- 不做多工作区批处理。

## 接口

- `package.json`：`dsh.bundle.patch` → `cordis.patch.yml` 插入 `id: dsh-workflow-shortcuts`；`dsh.client.platform=web`，`immediately: true`；
- 入口：`index.js`（Host `Config`、全局配置注入与技能注册）、`lib/bundled-skills.js`（读取并解析随包技能）、`client.js`（命令注册、配置读取与提示词）；
- 配置：
  - `workflowDoc`：工作流/授权规范文档路径，默认 `""`；
  - `planDoc`：计划文档规范路径，默认 `""`；
  - `planTemplate`：计划模板路径，默认 `""`；
  - `discussionPromptFile`：`/D` 附加要求文件，默认 `.dsh/workflow-shortcuts/discussion.md`；
  - `executionPromptFile`：`/G` 附加要求文件，默认 `.dsh/workflow-shortcuts/execution.md`；
  - `verifyPromptFile`：`/V`、`/VP` 附加要求文件，默认 `.dsh/workflow-shortcuts/verify.md`；
  - `checkPromptFile`：`/C` 附加要求文件，默认 `.dsh/workflow-shortcuts/check.md`。
- Host 监听 `webserver/index-inject`，向页面注入 `kind: "global"`、`name: "__DSH_WORKFLOW_SHORTCUTS_CONFIG__"` 的对象，只含清洗后的上述七个字段；
- Client 在每次 `/D`、`/G`、`/C`、`/V`、`/VP` 提交时读取该全局对象；空值、空白、非字符串按未配置处理；前三项均未配置时提示词只要求按当前工作区/仓库既有规范写 `PLAN-*.md`；
- 附加要求文件：相对路径基于当前会话工作目录，`none`/`off`/`-` 表示关闭；每次提交读取 `remote.workspaceFiles.read(sessionId, path, { offset: 1, limit: 200 })`，只接受 `ok === true` 的文本；缺失、不可读或空白时静默跳过；内容去首尾空白，超过 8000 字符截断并注明；非空时以「附加要求：」段落追加（`/D`、`/C` 在 `任务：` 之前，`/G`、`/V`、`/VP` 在末尾）；
- Host 通过 `sessions` 服务读取会话标题投影并调用 `rename`，只改标题，不写会话内容；`/end` 的归档走 Client 侧 `workspaces.archiveSession`，变更标题失败只记录、不阻止归档；
- 命令：`/D`、`/G`、`/C`、`/V`、`/VP`、`/end`、`/P`、`/L`、`/Q`、`/W`、`/B`、`/S`，行为与提示词见 `README.md`；十个命令的 claim 声明 `attachments: true`，五条学习与实践命令和 `/D`、`/C` 转发全部附件，`/G` 只保留图片并拒绝文件，`/V`、`/VP` 只在空白会话保留图片、非空会话带图片直接报错，三者拒绝文件时的文案统一说明「文件回执只对当前会话有效」并提示可改用 `/D`、`/C`；附件与文本按 composer 原生顺序（附件在前、文本在后）组成提示词内容；`/end` 不声明附件支持；`/P` 走独立输入源 `dsh-workflow-shortcuts-prompts`（order 31，不显示组标题），子代理会话 candidates 返回空；不声明附件，claim.submit 直接调用 Client 的 Session 服务把保存内容作为普通用户消息发到当前会话（不 rename、不 create），存储与弹框全在浏览器侧；源码仿 `dsh-client-ui-skill` 模式：candidates 按 query 实时过滤返回已存 prompt 名称（附内容预览），onPick 返回 `{ text: "/P <名称> " }` 点选即填文本、回车走 matchEnter 发送，命令行 `/P` 候选点选填 `/P `；matchSpace 不返回 claim（空格不直发）。`/C` 标题 `C：<摘要>`；`/V` 标题 `V：<摘要>`、`/VP` 标题 `V：计划：<计划标题>` 只在空白会话改名；空白会话的 `/V`、`/VP` 只读与预算上限由 `dsh-context-guard` 的核验态按 `V：`/`TODO：V：` 标题强制（write/edit 仅放行计划文档目标），非空会话的子会话与主会话都没有该标题，只读靠派单提示词约束；本插件只提供流程与提示词。
- 最低配套版本：`@fenghoer/dsh-context-guard` ≥ `0.5.0`；只装本插件时只有提示词约束，没有真正的只读与预算硬拦；非空会话派出的子会话没有 `V：` 标题，同样只有提示词约束，不能把子会话当成硬隔离。

## 技能

- 随包文件：`skills/change-verify/SKILL.md`（实施核验，从 agent-skills 迁入，唯一源）、`skills/plan-verify/SKILL.md`（计划核验）、`skills/multi-ai-workflow/SKILL.md`（多 AI 闭环与卡住协议）；`package.json` 的 `files` 含 `skills`；
- `lib/bundled-skills.js` 读取带 YAML frontmatter 的 `SKILL.md`，解析出 `name`、`description`、`whenToUse`、`content`、`path`；单个文件缺失、格式错误或 `name` 与目录名不一致时跳过，不抛错；
- `index.js` 在 `ctx.inject(['skills'])` 就绪后逐个 `skills.register({ ...skill, source: 'bundled', provider: 'dsh-workflow-shortcuts' })`；无 skills 服务时静默跳过，单个技能注册抛错只告警，不阻塞插件启动与其它技能；
- 同名优先级：项目 `.dsh/skills`（rank 100）> 插件运行时注册（250）> 用户 `~/.dsh/skills`（400）；插件版会覆盖用户目录旧副本；
- 运行时注册是启动快照：改 `SKILL.md` 后需重启 `dsh web` 才生效，与文件系统技能热更新不同。

## 短命令模板与安装脚本

- `scripts/templates/{dd,gg,cc,vv,vvp,up}.md`：六个短命令提示词唯一权威源（含交接行），frontmatter 带 description；`up` 为复盘对标命令（核验其他 AI 的产出并与自身结果对比，提炼可复用的规则与技能），不是 DSH 插件命令，仅随模板落盘；
- `scripts/install-shortcuts.sh`：统一安装脚本——检测 Trae、Claude Code 与 Codex 配置入口，把模板落到 `~/.trae-cn/commands/`、`~/.claude/commands/`，并调用 Codex presets 合并器更新 `${CODEX_HOME:-~/.codex}/config.toml`；模板目录按 `*.md` 自动遍历，新增模板无需改脚本的 Trae/Claude Code 分支；幂等、覆盖前备份 `.bak-时间戳`、相同内容不重写；`--dry-run` 只打印；
- `scripts/install-codex-presets.py`：按 Codex CLI `0.179.0` 的 `[tui.presets]` 配置契约写入数字槽位 `1`–`6`（依次 `dd`、`gg`、`cc`、`vv`、`vvp`、`up`），用户在 `/presets` 中按数字调用；不生成同名 `/gg` 等斜杠命令，不使用已移除的 `~/.codex/prompts` 机制。Codex preset 为固定文本、无参数替换，渲染时去掉 frontmatter，并把 `{cwd}`、`{planPath}`、`{instruction}`、`{snapshot}`、`{scope}`、`{focus}`、`$ARGUMENTS` 改为当前工作区或下一轮补充信息的提示；只更新标记块，保留其他 TOML 内容与注释，任一默认槽位已有用户 preset、托管块重复或解析失败时不写文件；
- `scripts/install-claude-hooks.sh`：claudeCode hook 落盘——检测 `~/.claude/settings.json` 存在则写 hooks 块（只读核验拦截：PreToolUse 拦写工具与变更命令）；幂等、块外不动、先备份。

## 运行方式

```bash
dsh plugin --profile web add link:/home/zh/www/dsh-workflow-shortcuts
# 重启 dsh web 后，命令面板出现 /D、/G、/C、/V、/VP 与 /end
```

## 验收命令

```bash
npm test
```

## 约束

- 中文文档与注释；英文版同步维护 `README.en.md`；
- 当前版本 `0.5.1`（命令集 `/D`、`/G`、`/C`、`/V`、`/VP`、`/end`、`/P`；`0.5.0` 已发布，`0.5.1` 为说明修正版，发布状态见 `STATUS.md`）；
- 发布流程见 `PUBLISHING.md`（npm 包名 `dsh-workflow-shortcuts`）。
