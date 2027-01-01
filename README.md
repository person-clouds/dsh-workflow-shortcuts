---
audience: shared
status: current
---

[中文](README.md) | [English](README.en.md)

# dsh-workflow-shortcuts

DSH Web 工作流快捷命令：`/D` 讨论并落计划，`/G` 按计划或文字新建会话，`/C` 在当前会话查问题并直接处理，`/V` 核验改动（空白会话就地只读核验，非空会话派只读子会话核验），`/VP` 审计划文档，`/end` 归档当前会话（归档前清掉标题的 TODO 前缀），`/P` 常用 prompt（保存与一键发送）。兼容 DSH `0.2.2-rc.5` 与 `0.3.0-rc.2`（`0.6.0` 起）。核验会话只读，但计划文档（`plans/` 目录下 `.md` 或 `PLAN-*.md`）可就地修订；`/V`、`/VP` 的只读与预算硬拦必须配套安装 `@fenghoer/dsh-context-guard` ≥ `0.5.0`；只装 shortcuts 只有提示词约束、没有真正硬拦；非空会话派出的子会话没有 `V：` 标题，同样只有提示词约束。

## 学习与实践

| 示例 | 用法 |
|---|---|
| `/L 5 分钟讲清任务重试` | 讲一个原理，画路径，给反例，最后留一题 |
| `/Q 继续刚才的内容` | 一次一道口述题，答后纠偏，无需准备题库 |
| `/W 本周进展，给负责人看` | 提炼成果、阻塞、待决策项和下一步 |
| `/B 验证一款小游戏能否留住新玩家` | 选一个瓶颈，给出低成本实验和停止条件 |
| `/S 用 30 秒向非技术听众介绍这个项目` | 练开场、演示与接话 |

仅 DSH Web，大写。沿用当前会话和附件，不改标题。空参优先承接当前主题。只发送提示，行为约束由模型遵循，不提供权限隔离、跨会话记忆或自动复习。

## 先说最要紧的

- `/D [任务]`：当前会话只讨论、不改文件，会话名改为 `D: <任务摘要>`，方案收敛后写 `PLAN-*.md`；提示词会分流说明：bugfix、线上异常处理改用 `/C`；提示词末尾引用交接协议（本阶段开始读 `<repo>/handoff/<task-id>/`，完成时更新 state.json 并追加 receipts）；输入框里的图片和文件可一起提交，随讨论提示词发送。
- `/G [计划路径 | 任务]`：新建独立会话去实施；留空时从最近消息里找计划文档，命中多个让你选；可带图片，文件附件会报错（文件回执只对当前会话有效），请改用文件路径或 `/D`；提示词末尾引用交接协议（本阶段开始读 `<repo>/handoff/<task-id>/`，完成时更新 state.json 并追加 receipts）。
- `/C [问题描述 | 收到的信息]`：在当前会话查线上/生产异常、定位 bug、核对收到的信息并直接处理，标题改为 `C：<摘要>`，不新建会话；生产/共享环境只读诊断，重启、删改数据、改权限、装依赖、发布需明确授权，不写计划文档；可带图片和文件。只读核验会话（`V：…`）会拒绝 `/C`，避免改名绕过只读硬拦。
- `/V [改动说明 | 快照 sha]`：当前会话空白（没有消息）时就地改名为 `V：…` 并进入只读核验；会话已有内容时不改名、不新建，主 Agent 会调用 `subagent` 开只读核验子会话，再把结论汇总回本会话。默认 1 个核验会话/1 轮、报告 ≤15 行、只核 diff + 验收命令 + 计划条目，只报告不改代码（计划文档可修订）；高风险改动在派单 prompt 显式写 `verify-again` 才加 1 个会话/1 轮并须注明理由；核验不过时以「需要你执行」收尾，主会话据此处理；空白会话可带图片，非空会话带图片会报错并建议新开空白会话；文件附件始终报错；提示词末尾引用交接协议（本阶段开始读 `<repo>/handoff/<task-id>/`，完成时更新 state.json 并追加 receipts）。
- `/VP [计划路径 | 核验重点]`：空白会话就地改名为 `V：计划：…` 并审计划的目标、事实、可执行性、验收、反例与安全（发现问题可就地修订计划）；会话已有内容时不改名、不新建，主 Agent 开只读计划核验子会话再汇总。留空时从最近消息里找计划让你选；图片与文件附件规则同 `/V`；提示词末尾引用交接协议（本阶段开始读 `<repo>/handoff/<task-id>/`，完成时更新 state.json 并追加 receipts）。
- 两个核验技能都不自动触发：只有 `/V`、`/VP` 或你明确要求核验时才进入；提交前自检（测试、门禁、入口回放）由实施会话自己做。
- `/end`：先把当前会话标题的 `TODO` 前缀清掉（清不掉也继续），再把会话归档到工作区的会话归档列表（可取消归档），不是结束或删除会话。
- `/P [add <名称> <内容> | del <名称> | <名称>]`：常用 prompt 库，存在浏览器 localStorage（键 `dsh-workflow-shortcuts.prompts`，名称→内容 JSON，上限 50 条、单条 4000 字符）；`/P add <名称> <内容>` 保存（同名覆盖并提示），`/P del <名称>` 删除，`/P <名称>` 把保存内容作为普通用户消息发到当前会话（不改标题、不新建会话）；输入 `/P` 后菜单列出已存名称（实时过滤、附内容预览），点选填入 `/P <名称> ` 回车发送，留空回车弹选择框（点选即发送，每条附「删除」按钮与「取消」）；名称非空、≤30 字符、不得与内置命令（`D`/`G`/`C`/`V`/`VP`/`P`/`end`，大小写不敏感）重名；JSON 损坏或存储不可用回退空库；子代理会话不显示 `/P` 候选；不支持附件。
- 助手回复带「需要你执行」小节时，Host 自动把会话标题标成 `TODO：<原标题>`；之后收到普通回复（不含标记与小节）时自动去掉该前缀，方便回头找没处理完的会话。
- 只对 DSH Web 客户端生效；终端/API 仍用普通提示词。

## 最短上手

```bash
dsh plugin --profile web add dsh-workflow-shortcuts
```

重启 `dsh web` 或刷新页面，在输入框依次使用：

```text
/D 把需求先讨论清楚
/G /home/zh/www/personalCloud/plans/agent/PLAN-foo.md
/C 线上 502，帮我查一下
/V 核验 guard 改动 快照：abc1234
/VP /home/zh/www/personalCloud/plans/agent/PLAN-foo.md
/end
/P add 代码审查 先跑 npm test 再改代码
/P 代码审查
```

安装脚本、GitHub Release tarball、本地 link 三种方式见 [`PUBLISHING.md`](/home/zh/www/dsh-workflow-shortcuts/PUBLISHING.md)。

## 功能

每个命令的首条提示词开头都有一句英文角色定位：`/D` 架构师、`/G` 开发专家、`/C` 问题处理专家、`/V` 测试专家、`/VP` 计划审查者；`/V`、`/VP` 在非空会话里改为「核验派单者」，只负责开子会话与汇总。

1. **`/D` 讨论**：发送固定的 4 条编号提示词（编号前有一条「只做内容探索与计划，bugfix/线上异常改用 `/C`」的分流说明，末尾附一行交接协议引用），要求先读 `PROJECT_INDEX`、只讨论不改文件、方案确认后写计划，并在交付计划前按 `plan-verify` 自检事实、反例、安全与验收可判定（未核实标「待验证」）；会话名改为 `D: <任务摘要>`，空任务用 `D: 新讨论`。
2. **`/G` 计划模式**：输入带目录的 `.md` 路径，或文件名以 `PLAN-`/`plan-` 开头，按计划文档处理；仍可追加补充要求，例如 `/G task/foo/PLAN-foo.md 只改后端并补测试`。
3. **`/G` 文字模式**：其余非空输入当作独立任务，新建会话并发送执行提示词。
4. **`/G` 空参**：从当前会话最近 N 条用户/助手消息中查找可读 `.md` 计划；命中 1 个直接执行，多个弹框选择，取消或未命中不建会话。N 可用浏览器 `localStorage` 的 `dsh-workflow-shortcuts.recentMessages` 调整（默认 5，范围 1–50）。
5. **会话标题**：计划模式新会话标题取计划文档开头 40 行的 H1（无 H1 取 H2，忽略代码围栏），去掉 `PLAN`/`计划` 前缀与连续分隔符后拼成「G：<标题>」；读取失败回退文件名。
6. **TODO 标题与 `/end`**：助手消息命中「需要你执行」隐藏标记或实质小节时，Host 监听 `session/event` 把当前会话标题改为 `TODO：<原标题>`（原标题以 `/D`、`/G` 等命令前缀开头时用 `TODO <原标题>`）；已带前缀幂等，子代理消息不触发。之后的普通回复会自动去掉开头一个前缀；`/end` 归档前也会先试着清掉前缀，清不掉不影响归档。
7. **`/V` 实施核验**：空白会话就地改名为 `V：<摘要>` 并发送只读核验提示词；已有内容的会话不改名、不新建，改为发送子会话派单提示词（`subagent` + `description: V：核验改动`），要求子会话原样使用内层提示词、只读、只报告不改代码（计划文档可修订），并把结论汇总回主会话。提示词只保留角色、只读红线（计划文档可修订）、快照、核验范围与报告格式；技能步骤由随包注册的 `change-verify` 自行提供，轮次预算由 `dsh-context-guard` 强制（默认 1 个会话/1 轮，高风险改动在派单 prompt 写 `verify-again` 才加 1 个会话/1 轮并须在提交说明写理由）；输入里带 `快照：<sha>` 时原样写进提示词，供 `context-guard` 做派单去重。空白会话的核验预算（提醒/硬拒/单轮输出）与只读限制（write/edit 仅放行计划文档目标）由 `dsh-context-guard` 按标题 `V：`/`TODO：V：` 强制；非空会话的子会话没有该标题，只读靠提示词约束，本插件不重复数字。
8. **`/VP` 计划核验**：空白会话就地改名为 `V：计划：<计划标题>` 并发送只读计划核验提示词；已有内容的会话不改名、不新建，改发子会话派单提示词（`description: V：计划核验`）。提示词只给角色、只读红线（计划文档可修订）、计划文档路径、核验重点与报告格式；`plan-verify` 技能随包注册，可由核验方自行加载，不在提示词里复述步骤。**只带计划文件路径与核验重点**，不粘贴计划正文或原消息摘录（计划通常很长，粘贴既费 token 又和核验重点重复）。`/VP [计划文档路径 | 核验重点]` 的显式参数必须命中计划路径，否则报用法错误；空参数从当前会话最近 5 条用户/助手消息里找可读 `.md` 计划（可用 `localStorage` 的 `dsh-workflow-shortcuts.recentMessages` 调整），1 个直接使用、多个弹「选择要核验的计划文档」选择框、取消不发提示词、0 个报错。提示词**不写可参与派单去重的 `快照：<sha>` 键**；输入里出现的快照文本会被替换为 `快照：<已省略>`，因此同一计划可反复审、不被派单去重拦截。
9. **提示词附加要求**：默认读取当前会话工作目录下 `.dsh/workflow-shortcuts/discussion.md`（追加到 `/D`）、`execution.md`（追加到 `/G`）和 `verify.md`（追加到 `/V`、`/VP`）；只改文件，下次输入即生效。
10. **内置技能**：随包携带 `skills/change-verify/SKILL.md`（从 agent-skills 迁入，唯一源）、`skills/plan-verify/SKILL.md` 与 `skills/multi-ai-workflow/SKILL.md`（多 AI 闭环与卡住协议）；Host 启动时由 `lib/bundled-skills.js` 解析 frontmatter，经 `ctx.inject(['skills'])` 以 `source: 'bundled'`、`provider: 'dsh-workflow-shortcuts'` 注册。无 skills 服务或单个技能缺失时静默跳过，不阻塞插件启动；`package.json` 的 `files` 已含 `skills`。
11. **附件**：`/D`、`/C` 原样转发输入框里的全部附件（图片按字节、文件按当前会话上传回执）；`/G` 只保留图片并随新会话首条提示词发送，出现文件附件时统一报错且不创建会话；`/V`、`/VP` 只在空白会话保留图片，非空会话带图片会报错并提示新开空白会话，文件附件始终报错——DSH 的文件回执按接收会话解析，跨会话无效，报错会提示改用 `/D`、`/C`。附件与文本按原生 composer 顺序组成消息（附件在前、文本在后），不改会话标题、提示词正文、计划解析与工作区逻辑；`/end` 不支持附件。
12. **`/C` 问题处理**：当前会话改名 `C：<摘要>`（空参 `C：查问题`）并发送 4 条提示词：先查证再下结论并核对收到的信息、小问题直接修、生产/共享环境只读诊断且高影响操作需授权、不写 `PLAN-*.md` 并报告验证方式；需要先出方案时交回 `/D`。只读与授权是提示词约束，不是硬拦；`V：`、`TODO：V：` 标题的只读核验会话会直接拒绝 `/C`，避免改名绕过 `context-guard` 只读硬拦。
13. **`/P` 常用 prompt 库**：`/P add <名称> <内容>` 保存、`/P del <名称>` 删除、`/P <名称>` 把保存内容作为普通用户消息发到当前会话（不改标题、不新建会话）；输入 `/P` 后菜单列出已存 prompt 名称（按输入实时过滤，附内容预览），点选即把 `/P <名称> ` 填入输入框，回车发送；留空回车弹选择框（点选即发送，每条附删除按钮）；存浏览器 localStorage 键 `dsh-workflow-shortcuts.prompts`（名称→内容 JSON），上限 50 条、单条 4000 字符；名称非空、≤30 字符、不得与内置命令（`D`/`G`/`C`/`V`/`VP`/`P`/`end`，大小写不敏感）重名；同名覆盖并提示；JSON 损坏或存储不可用回退空库；子代理会话不显示候选；不支持附件。
14. **交接自动化（层2）**：主会话写入 `PLAN-*.md`（write/edit 等写工具）时，Host 监听 `session/event` 自动派生 task-id 并执行 `personalCloud/workspace/scripts/handoff.py init <目标仓> <task-id>`，再把 `task_id` 写回计划 frontmatter；目标仓库按计划文件所属 git 仓库根派生（工作区根会话写子仓计划时 handoff 落子仓），已存在时幂等只回写 frontmatter；找不到 `handoff.py` 或 init 失败时告警，不阻塞会话。

## 短命令模板与安装脚本

- `scripts/templates/{dd,gg,cc,vv,vvp,up}.md`：六个短命令提示词唯一权威源（含交接行），frontmatter 带 description；`up` 是复盘对标命令（核验其他 AI 的产出并与自身结果对比，把结论沉淀成规则与技能），不是 DSH 插件命令，只随模板落盘到各客户端；
- `scripts/install-shortcuts.sh`：一键把模板落盘到 Trae（`~/.trae-cn/commands/`）、Claude Code（`~/.claude/commands/`）、Codex presets（`${CODEX_HOME:-~/.codex}/config.toml`）与 Codex skills（`${CODEX_HOME:-~/.codex}/skills/`）；模板目录按 `*.md` 自动遍历，新增模板无需改脚本的 Trae/Claude Code 分支；幂等、覆盖前备份、相同内容不重写；`--dry-run` 只打印；
- Codex 适配由 `scripts/install-codex-presets.py` 完成：按 Codex CLI `0.179.0` 的 `[tui.presets]` 格式写入数字槽位 `1`–`6`，依次对应 `dd`、`gg`、`cc`、`vv`、`vvp`、`up`，通过 `/presets` 选择数字调用（仅终端 TUI），不提供同名 `/gg` 等命令；preset 是固定文本、不接收命令参数，模板占位符会改成要求用户在下一轮提供任务/计划等信息；保留原配置与注释，默认槽位任一被占用、托管块重复或 TOML 无法解析时整组跳过；
- Codex skills 适配由 `scripts/install-codex-skills.py` 完成：面向 ChatGPT 桌面端（也兼容 CLI）的 skills 机制，把六个模板渲染成 `${CODEX_HOME:-~/.codex}/skills/<name>/SKILL.md`（frontmatter 含 `name` 与模板 description），桌面端 composer 输入 `$dd`、`$gg`、`$up` 等调用或从侧边栏 Skills 进入；不选 `~/.agents/skills` 是因为桌面端对该路径的索引 bug 仍 open（openai/codex#28505），`~/.codex/skills` 是官方 skill 安装器同款路径；技能目录被未知技能占用（无 SKILL.md）时跳过不覆盖，其余同 presets 的幂等与备份规则；
- `scripts/install-claude-hooks.sh`：向 `~/.claude/settings.json` 注入只读核验拦截 hook（PreToolUse 拦写工具与变更命令），幂等、块外不动。

## 配置

三项规范文档路径与四个附加要求文件都可省略；空值按未配置处理：

```yaml
- id: dsh-workflow-shortcuts
  name: dsh-workflow-shortcuts
  config:
    workflowDoc: /home/zh/www/doc/specs/task-workflow.md
    planDoc: /home/zh/www/doc/specs/documentation-rules.md
    planTemplate: ""
    discussionPromptFile: .dsh/workflow-shortcuts/discussion.md
    executionPromptFile: .dsh/workflow-shortcuts/execution.md
    verifyPromptFile: .dsh/workflow-shortcuts/verify.md
    checkPromptFile: .dsh/workflow-shortcuts/check.md
```

- `workflowDoc` / `planDoc` / `planTemplate`：只把已配置项写进 `/D` 第 2 条；三项全空时只要求「按当前工作区/仓库既有规范写 PLAN-*.md」。
- `discussionPromptFile` / `executionPromptFile` / `checkPromptFile` / `verifyPromptFile`：依次追加到 `/D`、`/G`、`/C`、`/V`、`/VP`；相对路径基于当前会话工作目录，`none`/`off`/`-` 关闭；每次提交读取前 200 行，超过 8000 字符截断并注明。
- 改配置需重新加载 Host 配置并刷新页面；改附加要求文件内容不需要重启。

## Orca 迁移（/d /c /v /vp /end）

Orca 聊天的代理是 Claude Code，短命令以 Agent Skills 形式与本插件并存：`orca/skills/` 下有 `d`、`c`、`v`、`vp`、`end` 五个 `SKILL.md`，`orca/install-skills.sh` 负责软链到 `~/.agents/skills`（Orca 共享技能目录）和 `~/.claude/skills`。安装、命令对照与已知差异见 [orca/README.md](/home/zh/www/dsh-workflow-shortcuts/orca/README.md)。

边界：Orca 的 `agent.prompt.before` 不拦截人手输入的 prompt，Orca 插件也不能贡献 skills，所以短命令只能走 Agent Skills；`D：`/`C：`/`V：` 会话标题与 `/end` 归档在 Orca 无对应 API，属降级项。

## 边界与限制

- 只注册 Client 侧 `/` 输入源，不新增公网端口、不新增 Host API（Host 只监听 `session/event` 改标题，并向 skills 服务注册随包技能）。
- `/D` 只发讨论提示词，不改文件；`/C` 只在当前会话改名并发提示词，不改文件；`/G` 只解析输入、新建会话并构造提示词，计划模式仅读计划文档开头 40 行做标题，空 `/G` 校验候选可读性；`/V`、`/VP` 只解析输入并构造提示词，空白会话改名、非空会话只发派单提示词，均不新建顶层会话；空白会话的只读实际由 `dsh-context-guard` 兜底，非空会话与子会话只靠提示词约束，不能只依赖提示词。
- `V：` 会话的只读与预算硬拦依赖 `dsh-context-guard`（write/edit 仅放行计划文档：`plans/` 目录下 `.md` 或 `PLAN-*.md`）；`/C` 自身不做硬拦，但会拒绝在 `V：` 标题下执行，避免改名绕过只读态。
- **必须配套安装**：空白会话 `/V`、`/VP` 的只读与预算硬拦依赖 `@fenghoer/dsh-context-guard` ≥ `0.5.0`，按标题 `V：`/`TODO：V：` 生效；核验态只读但放行计划文档（`plans/` 目录下 `.md` 或 `PLAN-*.md`），其余写目标仍拦截。只装 shortcuts 时只有提示词约束，没有真正的只读与预算硬拦；只装 guard 时没有 `/V`、`/VP` 入口（手动把会话标题改成 `V：` 同样启用）。非空会话派出的核验子会话没有 `V：` 标题，只读与预算都只靠提示词约束。
- `/VP` 只审计划文本与它引用的事实，不执行计划里的验收命令，发现不了实现期才暴露的运行时缺陷；同一计划可反复审，重复审查会消耗核验预算。
- 技能同名优先级：项目 `.dsh/skills`（rank 100）> 插件运行时注册（250）> 用户 `~/.dsh/skills`（400），插件版会覆盖用户目录旧副本。运行时注册是启动快照，改 `SKILL.md` 后需重启 `dsh web` 才生效（与文件系统技能热更新不同）。
- 不读取凭据、不访问网络资源、不注入 HTML；`/P` 的常用 prompt 只存浏览器 localStorage（键 `dsh-workflow-shortcuts.prompts`），不跨设备同步，浏览器清站点数据即清空。
- 会话依赖 DSH Client 的 `inputTriggers`、`sessions`、`workspaces`、`uiWorkspace`、`remote.workspaceFiles` 服务；DSH 升级后接口变化需要同步适配。

## 去哪看

- 状态与验收命令：[STATUS.md](/home/zh/www/dsh-workflow-shortcuts/STATUS.md)
- 目标、范围与接口：[SPEC.md](/home/zh/www/dsh-workflow-shortcuts/SPEC.md)
- 发布与市场 PR：[PUBLISHING.md](/home/zh/www/dsh-workflow-shortcuts/PUBLISHING.md)
- 市场条目：[market/person-clouds__dsh-workflow-shortcuts.yml](/home/zh/www/dsh-workflow-shortcuts/market/person-clouds__dsh-workflow-shortcuts.yml)
- 许可证：[MIT](LICENSE)
