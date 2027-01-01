# STATUS — dsh-workflow-shortcuts

- 更新时间：2027-01-01
- 版本：`0.6.1`（含 0.6.0 全部内容 + 交接自动化修复；DSH 0.3 兼容）
- 一句话：DSH Web 工作流快捷命令 `/D` 讨论并落成计划文档，`/G` 按计划文档或输入文字新建会话处理，`/C` 在当前会话查问题并直接处理，`/V` 核验改动（空白会话就地只读核验，非空会话派子会话核验），`/VP` 审计划文档，`/end` 归档当前会话，`/P` 保存与一键发送常用 prompt。
- 公开仓库：<https://github.com/person-clouds/dsh-workflow-shortcuts>
- 发布入口：[PUBLISHING.md](PUBLISHING.md)、[market 条目](market/person-clouds__dsh-workflow-shortcuts.yml)
- 兼容：DSH `0.2.2-rc.5` 与 `0.3.0-rc.2`。

## 2027-01-01：DSH Web 学习与实践提示

- 新增 [/L、/Q、/W、/B、/S](README.md)，当前会话发送，不新增存储与 Host 接口。npm test 113/113。未发布，未做真实宿主验收。

## 2027-01-01：新增 `/up` 复盘对标模板

- 背景：Trae 的斜杠命令是纯文件 `~/.trae-cn/commands/*.md`（`product.json` 的 `dataFolderName=.trae-cn`，frontmatter 只解析 `name`/`description`，参数走 `$ARGUMENTS`），用户建的 `/up` 在该目录缺失，回收站、备份与应用日志也无痕迹，需重建内容并纳入模板源。
- 新增 `scripts/templates/up.md`：复盘对标提示词——采集其他 AI/并行会话的可核验样本、与自身结果逐项对齐、区分可复用方法与偶然因素、把结论落盘到规则（`~/.trae-cn/user_rules/`、`personalCloud/workspace/AGENTS.md` 与 `doc/specs/`）与技能（`agent-skills/skills/`、`~/.trae-cn/skills/`），末尾 `$ARGUMENTS` 接对比对象；样本不足或结论只是常识复述时明确拒绝沉淀。
- 口径变更（用户定调）：`/up` 去掉「经验教训写 `project-experience`」与「动手前先跑 `dsh-exp context`」两个落盘位，只保留行为规则与技能两处；模板已同步并重装，Trae 与 Claude Code 副本与模板逐字节一致（用户副本末行的多余字符 `s` 一并去掉）。`dsh-exp context` 仍按工作区 `AGENTS.md` §0 在动手前取路标，只是复盘收尾不再产出经验条目。
- 登记：`install-shortcuts.sh` 的 Trae/Claude Code 分支按 `templates/*.md` 自动遍历，新增模板无需改脚本；Codex 两处是显式清单，`install-codex-presets.py` 增加槽位 `6`（`/presets` 变 1–6），`install-codex-skills.py` 的 `COMMANDS` 追加 `up`（`$up`）。
- 兼容与边界：`up` 不是 DSH 插件命令，`client.js`、`index.js` 与 `/D`…`/P` 行为未改；Codex 仍是只增不改，槽位被占用、托管块重复或 TOML 异常时整组跳过且不覆盖用户配置。
- 验证：`npm test` 112/112 通过（安装器用例改为六模板、六槽位）；`bash -n` 与 `python3 -m py_compile` 通过；`--dry-run` 与真实落盘各跑一次，Trae 现有 `up.md` 与模板逐字节一致，Claude Code 新增 `up.md`，Codex presets 得 `1`–`6`（`6 · up`）且 skills 落 `up/SKILL.md`，写入前已备份 `config.toml.bak-20270101105929`。

## 2026-12-31：统一安装器新增 Codex skills（桌面端）

- 背景：macOS 用户安装的是 ChatGPT 桌面端（内嵌 Codex），不是 Codex CLI 终端。桌面端与 CLI 共用 `~/.codex/config.toml`，但 presets 的 `[tui.presets.1]`–`[tui.presets.5]` 是终端 TUI 专属配置（`/presets` 仅 CLI 0.164.0+），桌面端 composer 永远看不到；桌面端的自定义命令机制是 skills（旧 custom prompts 已废弃）。
- 新增 `scripts/install-codex-skills.py`，由 `install-shortcuts.sh` 统一调用：把五项模板渲染成 `${CODEX_HOME:-~/.codex}/skills/<name>/SKILL.md`（frontmatter 含 `name` 与模板 `description`，占位符渲染规则同 presets），桌面端 composer 输入 `$dd`、`$gg`、`$cc`、`$vv`、`$vvp` 调用或从侧边栏 Skills 进入。
- 目标路径选 `~/.codex/skills` 而非文档路径 `~/.agents/skills`：后者是文档路径，但桌面端对该路径的索引 bug 仍 open（openai/codex#28505，2026-06 报告，2026-09 仍有复现），维护者 maciej 的变通方案即迁到 `~/.codex/skills`，与官方 skill 安装器默认目录（`$CODEX_HOME/skills`）一致；该路径 CLI 0.180.0 亦实测加载。
- 幂等与保护：SKILL.md 相同内容不重写不备份；内容不同覆盖前备份 `SKILL.md.bak-时间戳`；技能目录已存在且无 SKILL.md（未知技能占用）时跳过不覆盖；`--dry-run` 只打印。
- 验证：新增安装器用例 6/6（落盘与 frontmatter、幂等、dry-run、未知技能目录跳过）、完整 `npm test` 112/112 通过；Shell/Python 语法检查通过。桌面端实际可见性需在 macOS 实测：$ 调用或侧边栏 Skills 出现 `dd`–`vvp`（本机 Linux 无法验证 GUI，留待用户确认）。

## 2026-12-28：修复交接自动化（层2）并随 0.6.1 发布

- 背景：层2（计划落盘自动 init handoff）在 0.6.0 中从未随包发布；本机 probe-web profile 依赖写死 registry `0.6.0`，实际加载的副本不含 `onToolCallForHandoff`，导致 PLAN-*.md 落盘后无 task_id、无 handoff 目录。
- 修复 1：`index.js` 补 `import path from 'node:path'`——`findHandoffScript` 早已使用 `path` 但从未导入，自动化即使加载也会 ReferenceError。
- 修复 2：`onToolCallForHandoff` 目标仓库改为按计划文件所属 git 仓库根派生（`gitRootOf`），工作区根会话写子仓计划时 handoff 落子仓 `handoff/` 而非工作区根；找不到 git 根退回会话 cwd。函数改为导出便于测试。
- 测试：`tests/index.test.mjs` 新增两条用例（child_process stub 拦 execFile 验 repo 派生 + 已存在时仅回写 frontmatter），`npm test` 108/108 通过。
- 宿主机生效：`dsh-workflow-shortcuts/scripts/apply-profile.sh web` 或改 profile 依赖后重启 `dsh web`。

## 2026-12-27：统一安装器新增 Codex 数字 presets

- Trae、Claude Code 原有命令保留，`scripts/templates/` 仍是唯一提示词源；新增 `scripts/install-codex-presets.py`，由 `install-shortcuts.sh` 统一调用，把五项模板合并到 `${CODEX_HOME:-~/.codex}/config.toml` 的 `[tui.presets.1]`–`[tui.presets.5]`。
- 本机 Codex CLI `0.179.0` 与对应官方源码已确认：旧 `~/.codex/prompts` 加载器不存在，当前 `/presets` 使用数字槽位；因此 Codex 调用方式为 `/presets` 后选 `1`–`5`，不是同名 `/dd`、`/gg` 等命令。
- Codex preset 是固定文本，无参数替换；渲染时移除 frontmatter，并把模板占位符改为要求用户在下一轮提供任务、计划、快照或核验重点。保留原配置、注释和其他 presets；任一默认槽位被占用、托管块重复或 TOML 无法解析时整组跳过，覆盖前备份，重复执行不重复写入。
- 验证：新增安装器用例 6/6、完整 `npm test` 106/106 通过；Shell/Python 语法检查通过；文档门禁 6 篇 0 警告；真实配置安装成功并生成备份；Codex CLI `0.179.0` TUI 实测 `/presets` 显示 `1 · dd`、`2 · gg`、`3 · cc`、`4 · vv`、`5 · vvp`，验证后无残留 Codex 进程。

## 2026-12-15：四条工作流提示词追加交接协议引用

- `/D`、`/G`、`/V`、`/VP` 提示词末尾各追加一行：读 `<repo>/handoff/<task-id>/`，完成时更新 `state.json` 并追加 receipts（规则见 doc/specs/task-workflow.md §2），配合 handoff 骨架工具支撑多 AI 接力；只加一行，不改既有编号条目与分流说明。
- 验证：`npm test` 100/100 通过。

## 2026-12-15：交接协议自动化流转（层1+层2）

- 层1（提示词自动化）：`scripts/templates/{dd,gg,cc,vv,vvp}.md` 为短命令提示词唯一权威源，`install-shortcuts.sh` 一键落盘到 Trae（`~/.trae-cn/commands/`）与 Claude Code（`~/.claude/commands/`），幂等、覆盖前备份、相同内容不重写。
- 层2（index.js 自动 init）：dsh 侧 `session/event` 监听计划落盘事件，自动派生 task-id 并跑 `handoff.py init`，再写 task_id 到计划 frontmatter；幂等、只处理主会话。
- claudeCode hook：`install-claude-hooks.sh` 落盘写拦截 hook（PreToolUse 拦写工具与变更命令），幂等、块外不动。
- `client.js` 四条提示词交接行改为「开工先 check、收工更新 state.json+receipts、task_id 从计划 frontmatter 读」；新增 `readPlanTaskId` 解析计划 frontmatter。
- `skills/multi-ai-workflow/SKILL.md` 补「交接自动化」段。

## 2026-12-14 DSH 0.3 兼容（0.6.0）

- 0.3.0-rc.2 实测客户端契约未变：`sessions.using/create/list/subagentAddress`、`workspaces.archiveSession`、`remote.workspaceFiles`、`inputTriggers`、`webserver/index-inject` 均可用，代码未改。
- 0.3 灰度（18443）与 0.2 隔离（18444）新会话 `/` 菜单均含 D/G/C/V/VP；`npm test` 100/100。

## 2026-12-10：新增 multi-ai-workflow 内置技能

- [x] `skills/multi-ai-workflow/SKILL.md`：多 AI 闭环（计划→`/VP` 审→`/G` 做→`/V` 核）与卡住协议（2 次失败/超时 → HANDOFF 落盘 → 换会话或并行 2 个只读分析子会话），含台账模板；正文脱敏，路径用「工作区根」。
- [x] `lib/bundled-skills.js`：`SKILL_NAMES` 增加 `multi-ai-workflow`；`tests/index.test.mjs` 同步技能清单、注册数（3）与打包断言，并兼容 npm 12 `pack --json` 的对象结构；`npm test` 100/100。
- [x] 同步 `README.md`、`README.en.md`、`SPEC.md`；`package.json` 版本 `0.5.2`。
- [x] `0.5.2` 已发布 npm，并创建 GitHub Release `v0.5.2`（含无版本号 tarball）。
- [ ] 待验证：重启 `dsh web` 后技能列表出现 `multi-ai-workflow`。

## 2026-12-08：/P 菜单点选上拉（动态候选 + onPick 填文本）
- [x] `client.js`：`/P` 候选动态化——`candidates(session, {query})` 返回静态 `/P` 行 + 已存 prompt 名称（大小写不敏感子串过滤，附内容预览），`onPick` 点选名称返回 `{ text: "/P <名称> " }`、点选 `/P` 返回 `{ text: "/P " }`（仿 `dsh-client-ui-skill` 模式，不自造弹框）；移除 `matchSpace`（空格不再 claim 直发），回车 `matchEnter` 仍直发；新增 `promptCandidates`/`promptPreview`。
- [x] `tests/client.test.mjs`：注册用例改断言 `matchSpace` 为 undefined；新增候选过滤与 onPick 填文本两个用例；14 处 `matchSpace(...).claim.submit` 改 `matchEnter` 并补 await；`npm test` 100/100。
- [x] 同步 `README.md`、`README.en.md`、`SPEC.md`、本文件。
- [ ] 待验证：重启 `dsh web` 后 `/P` 后输入出现已存名称、点选填文本、回车发送。

## 2026-12-08：/end、/P 命令面板排序调整

- [x] `client.js`：`/end` 输入源 `dsh-workflow-shortcuts-end` order 30 → -1000（与主工作流分组同序、紧随其后渲染，面板里并入主工作流分组）；`/P` 输入源 `dsh-workflow-shortcuts-prompts` order 31 → -999，自成一组排在主工作流分组下面；`tests/client.test.mjs` 两处断言同步；`SPEC.md` 更新。

## 2026-12-08：/P 常用 prompt（localStorage，独立 /P 命令）

- [x] `client.js`：新增独立 `/P` 输入源 `dsh-workflow-shortcuts-prompts`（仿 `/end`，order -1001，子代理会话 candidates 返回空，不支持附件）；`readPrompts`/`writePrompts`（键 `dsh-workflow-shortcuts.prompts`，JSON 损坏或存储不可用回退空库，写失败返回 false）、`validatePromptName`（非空、≤30 字符、不得与 `D`/`G`/`C`/`V`/`VP`/`P`/`end` 重名，大小写不敏感）、`addPrompt`（上限 50 条、单条 4000 字符，同名覆盖并提示）、`delPrompt`、`usePrompt`（复用 `sendPrompt(sessionId, content, undefined)`，不改标题、不新建会话）、`promptCommandSubmit`（add/del/名称分发，空参弹框）、`choosePrompt` 弹框（全部 `textContent`，发送/删除/取消）。
- [x] `tests/client.test.mjs`：新增 13 个用例（add 保存、del、同名覆盖、空内容、名称超长、内置命令重名、内容超长、50 条上限、use 不改标题、未知名称、空参弹框发送/删除/取消、JSON 损坏回退、localStorage 读写抛错、子代理无候选）；`npm test` 98/98 通过。
- [x] 同步 `README.md`、`README.en.md`、`SPEC.md`、本文件；计划 [plans/PLAN-user-custom-prompts.md](plans/PLAN-user-custom-prompts.md) 已实现。
- [ ] 待验证：重启 `dsh web` 后命令面板出现 `/P`，`/P add` 后 `/P <名称>` 发送内容，空参弹框点选发送与删除（浏览器真实交互）。

## 2026-12-08：GitHub/npm/插件市场说明统一为当前功能集

- [x] `package.json` description 与 market yml 中英文统一为同一句定位并补上缺失的 `/C`（此前两者均缺 `/C`；npm 已发布的 0.4.0 description 仍是含 `/ok` 的旧文案）；README.md 与 README.en.md 首句已核对，覆盖全部六命令，无需改动。
- [x] `/P` 常用 prompt 尚在计划（[plans/PLAN-user-custom-prompts.md](plans/PLAN-user-custom-prompts.md)），未实现不进发布文案。
- [x] npm 页面 description：`npm publish` 0.5.0 报 E409 版本冲突，确认 0.5.0 已发布（E409 亦证明 auth/2FA 可用）；升 `0.5.1` 发布说明修正版，npm 页面 description 与 GitHub README 即刻生效。

## 2026-12-08：核验态放开「改计划」（配套 dsh-context-guard 同日改动）

- [x] 背景：用户要求「V 和 VP 可以修改计划，把这个口子放开」。核验会话只读但计划文档可就地修订：`write`/`edit` 目标在 `plans/` 目录下（任意深度 `.md`）或文件名为 `PLAN-*.md` 时放行，其余写目标仍拦截；硬拦在 `dsh-context-guard` 按路径判定（`isPlanWriteTarget`），本仓只改提示词与文档。
- [x] `client.js`：`verifyPrompt`/`planVerifyPrompt`/`subagentVerificationPrompt` 的只读红线改为「不改代码/不实施，计划文档可就地修订」；`/V`、`/VP` 命令面板描述补「计划文档可修订」。
- [x] `skills/change-verify/SKILL.md`、`skills/plan-verify/SKILL.md`：只读边界改为「禁止 edit/write 改文件（计划文档除外）」，description 同步。
- [x] 同步 `README.md`、`README.en.md`、`SPEC.md`；`npm test` 通过。

## 2026-11-29：第 2、3 条整改完成（TODO 自动清除、`/end` 归档、提示词瘦身）

按 [`FIX-BACKLOG-dsh-plugins.md`](/home/zh/www/personalCloud/bugfix/FIX-BACKLOG-dsh-plugins.md) 第 2、3 条完成整改。

第 2 条（TODO 语义 + `/ok`→`/end`）：

- [x] `index.js` 的 `onAssistantMessage` 改为每条非子代理 `assistant/message` 都维护标题：命中隐藏标记或「需要你执行」小节时加 `TODO` 前缀，否则用 `stripTodoPrefix` 去掉前缀，仅标题实际变化时 `rename`；保留 sessionTitle 缺失、空标题、异常兜底与 `warnOnce`。
- [x] `client.js` 的 `/ok` 改名 `/end`：候选名 `end`、token `/end `、输入源 `dsh-workflow-shortcuts-end`；归档前 best-effort 清 TODO 前缀（失败只 `console.warn`，不阻止归档），再调用 `workspaces.archiveSession(sessionId, { stopActivity: true })`；成功提示「已归档当前会话」，失败提示「归档失败：…」。
- [x] 归档语义是工作区归档列表（可取消归档），不是结束/删除会话；描述与文档均按归档表述。
- [x] 同步 `/ok` 落点：`client.js` 命令表、`README.md`、`README.en.md`、`SPEC.md`、`market/person-clouds__dsh-workflow-shortcuts.yml`、本文件；历史记录中的 `/ok` 保留为历史。

第 3 条（提示词瘦身）：

- [x] `verifyPrompt` 压到 ≤8 行：角色 + 只读红线 + 快照 + 核验范围 + 报告格式 + 附加要求；删技能步骤复述与「默认 1 轮 / verify-again」解释。
- [x] `planVerifyPrompt` 压到 ≤8 行：角色 + 只读红线 + 计划路径 + 核验重点 + 报告格式 + 附加要求；保留 `withoutSnapshotText`。
- [x] `subagentVerificationPrompt` 外层说明 ≤8 行：角色 + 派单方式 + 子会话只读 + 汇总后停止 + 无 `subagent` 工具兜底；内层提示词原样嵌入。
- [x] `npm test` 84/84 通过（新增普通回复清 TODO、`/end` 归档含 `stopActivity`、三个提示词行数与内层逐字一致断言）。

## 2026-11-23 最新：/V、/VP 改为空白会话就地核验 + 非空会话子会话核验（0.5.0）

- [x] 行为矩阵：空白会话（`summary.blank === true`）就地改名 `V：…`/`V：计划：…` 并发只读核验提示词，不再 `sessions.create`、不再 `uiWorkspace.openSession`；已有内容的会话不改名、不新建，向主 Agent 发子会话派单提示词（`subagent`，`description` 为 `V：核验改动`/`V：计划核验`），子会话只读、只报告，结论与问题清单汇总回主会话；
- [x] 安全：标题已是 `V：`/`TODO：V：` 时 `/V`、`/VP` 直接报错，避免嵌套核验；
- [x] 附件：非空会话带图片报错并提示新开空白会话；文件附件仍按原逻辑拒绝；空白会话图片照常随提示词发送；
- [x] 子会话兜底：派单提示词要求主 Agent 在无 `subagent` 工具时明确告知、不得自行在主会话核验；非空会话子会话没有 `V：` 标题，只读仅提示词约束；
- [x] `npm test` 82/82 通过（新增空白/非空分流、V 标题拦截、非空图片报错、子会话派单提示词断言；改写原 `/V`、`/VP` 建会话断言）；
- [x] SPEC.md、README.md、README.en.md 同步「空白就地、非空派子会话」与附件规则；版本仍为 `0.5.0`（`0.4.0` 与 `0.5.0` 均未发布）；
- [ ] 待验证：重启 `dsh web` 后在空白会话执行 `/V` 确认就地改名；在已有内容会话执行 `/V` 确认主 Agent 调用 `subagent` 并汇总、未新建顶层会话；`V：` 标题下 `/V` 被拒；非空会话带图片报错。

## 2026-11-23 最新：角色定位与 /C 问题处理（0.5.0）

- [x] `/D`、`/G`、`/V`、`/VP` 首条提示词各加一句英文角色定位：架构师、开发专家、测试专家、计划审查者；
- [x] `/D` 编号规则前加分流说明「本命令只做内容探索与计划；bugfix、线上异常处理请改用 /C。」，编号条目仍为 4 条；
- [x] 新增 `/C [问题描述 | 收到的信息]`：当前会话标题改为 `C：<摘要>`（空参 `C：查问题`），不新建会话、不切换会话；4 条提示词要求先查证再修并核对收到的信息、小问题直接修、生产/共享环境只读诊断且高影响操作需授权、不写 `PLAN-*.md` 并交回 `/D`；
- [x] `/C` 安全：标题为 `V：`、`TODO：V：`、`TODO: V：` 时先读标题并拒绝执行、不改标题、不发提示词，避免用改名绕过 `dsh-context-guard` 只读硬拦；生产只读与授权仅是提示词约束，不是硬拦；
- [x] 附件：`/D`、`/C` 原样转发全部附件（图片+文件）；`/G`、`/V`、`/VP` 仍拒绝文件附件，文案改为提示可改用 `/D`、`/C`；
- [x] Host `Config` 新增 `checkPromptFile`（默认 `.dsh/workflow-shortcuts/check.md`），注入对象改为七个字段；Client 支持默认、自定义与 `none`/`off`/`-` 关闭，`/C` 的「附加要求：」位于 `任务：` 之前；
- [x] TODO 前缀与 `/ok` 兼容 `TODO C：` / `TODO C:`；Host 与 Client 的正则同步扩到 `[DGC]`；
- [x] `npm test` 78/78 通过（新增 `/C` 改名/不建会话/空参/附件/附加要求/V： 拒绝、四条角色首行、Host 七字段、TODO `C：`）；SPEC.md、README.md、README.en.md 同步；版本仍为 `0.5.0`（`0.4.0` 与 `0.5.0` 均未发布）；
- [ ] 待验证：重启 `dsh web` 后命令面板出现 `/C`；普通会话 `/C` 改名并发提示词；`V：` 会话 `/C` 被拒；实际处理一次问题确认只读诊断与授权边界；装载旧 Client bundle 的 profile 需重启后复核。

## 2026-11-23 最新：核验收敛为 1 会话 1 轮

- [x] `change-verify`：默认一次改动只派 1 个核验会话、1 轮、报告 ≤15 行，只核 diff + 验收命令 + 计划条目、禁全仓翻查；原 L1/L2 双审与两轮封顶改为 `verify-again` 例外——仅高风险改动且派单 prompt 显式写 `verify-again` 才加 1 个会话/1 轮，并须在提交说明写理由；只读、不修、P0/P1 阻塞、证据节流与「核验记录」模板保留；
- [x] `plan-verify`：只核计划文本内的事实与命令；本地能读到就不联网；外部资料全程 ≤1 次；不可证标「待验证」；报告正文 ≤15 行；只读与不实施边界不变；
- [x] `README.md`、`README.en.md` 同步核验会话数、轮次、报告行数与 `verify-again` 例外，中英文语义一致；
- [x] 配套 `personalCloud/workspace/agent-action.md` §5 追加「结论锁」「交付模式」「长任务进度」，`doc/specs/task-workflow.md` §6 加「四句话后停止取证」、§7 改为 1 个/改动、默认 1 轮；
- [ ] 待验证：`V：` 会话实际跑一次只含 diff/验收命令/计划条目的核验，确认报告 ≤15 行且没有全仓翻查；装载旧版技能的 profile 需重启 `dsh web` 后复核。

## 2026-11-22 最新：核验技能改为手动触发（0.5.0）

- [x] `change-verify`、`plan-verify` 的 `description`/`whenToUse` 去掉「改动收尾时」「D 阶段交付计划前」等自动触发措辞，改为只在 `/V`、`/VP` 或用户明确要求时进入；
- [x] 两个技能的「何时用」各加一条「不自动」：提交前自检（测试、门禁、入口回放）由实施会话完成，不自动派发核验；
- [x] `README.md`、`README.en.md` 同步说明两个技能不自动触发；配套 `doc/specs/task-workflow.md` §7 同步改为实施会话自检 + 用户 `/V` 才派发；
- [x] 技能目录热更新已生效（本会话 available skills 中两条描述已是新版），但装载旧版的 profile 需重启 `dsh web` 后复核。

## 2026-11-22：命令输入支持附件（0.5.0）

- [x] `/D`、`/G`、`/V`、`/VP` 的 claim 声明 `attachments: true`，composer 才会序列化草稿附件并随 `submit` 传入；`/ok` 不声明，行为不变；
- [x] `/D` 原样转发全部附件：图片按字节、文件按当前会话上传回执，随讨论提示词发送（附件在前、文本在后，与原生 composer 一致）；只带附件不写文字时标题仍为 `D: 新讨论`；
- [x] `/G`、`/V`、`/VP` 只保留 `type === "image"` 的附件并随新会话首条提示词发送；出现文件附件时统一报错「/<key> 暂不支持文件附件（文件回执只对当前会话有效）…」，不创建会话、不发提示词；
- [x] `matchEnter()` 不再因附件抛错，附件类型统一交给 `submit` 判定；新增 `promptParts(text, attachments)`，`sendPrompt()` 与三个 `start*` 新会话提示词共用；
- [x] 会话标题、提示词正文、计划解析与工作区逻辑均未改动；`/G`、`/VP` 空参多选时取消返回 success、草稿与附件被清空的行为与当前一致，本次不改；
- [x] `npm test` 72/72 通过：新增 `/D` 图片+文件顺序与形状、仅附件标题、`matchEnter` 带附件不抛错、`claim.attachments` 声明、`/G`/`/V`/`/VP` 各一条图片成功与文件拒绝；原 `/V` 附件用例改为合法 file part 并匹配新文案；
- [x] SPEC.md、README.md、README.en.md 同步；`PROJECT_INDEX.md` 命令集未变（`/D`、`/G`、`/V`、`/VP`、`/ok`），已核对无改动；`package.json` 升 `0.5.0`；
- [ ] 发布：`0.4.0` 与 `0.5.0` 均未发布；`npm publish` 需用户执行 2FA；
- [ ] 待验证：更老 DSH 版本是否已有 `claim.attachments`（本机 `0.2.2-rc.1` 已确认存在）；新会话首条消息带图片字节时的实际渲染与预算；
- [ ] 浏览器手动验证（需先重启 `dsh web` 让新 Client bundle 生效）：`/D` 图片+文件发送、`/D` 仅附件标题仍为 `D: 新讨论`、`/G` 图片新会话成功、`/G` 带文件报错且不建会话，`/V`、`/VP` 同理。

## 2026-11-22 最新：/VP 计划核验与内置技能（0.4.0）

- [x] 新增 `/VP [计划文档路径 | 核验重点]`：标题 `V：计划：<计划标题>`；空参从当前会话最近 5 条消息里找可读 `.md` 计划，1 个直接使用、多个弹「选择要核验的计划文档」选择框、取消不建会话、0 个报错；显式参数必须命中计划路径，否则报用法错误；
- [x] `/VP` 提示词只带计划文件路径与核验重点，不粘贴计划正文或原消息摘录；引用内置 `plan-verify` 技能，**不写**可参与去重的 `快照：<sha>` 键（输入里的快照文本替换为 `快照：<已省略>`），同一计划可反复审、不被派单去重拦截；只读与预算仍由 `dsh-context-guard` 按 `V：`/`TODO：V：` 标题强制；
- [x] 内置 `skills/change-verify/SKILL.md`（从 agent-skills 迁入，唯一源）与 `skills/plan-verify/SKILL.md`；`lib/bundled-skills.js` 解析 frontmatter，`index.js` 经 `ctx.inject(['skills'])` 注册为 `source: 'bundled'`、`provider: 'dsh-workflow-shortcuts'`；无 skills 服务或单个技能缺失时静默跳过，不阻塞插件启动；
- [x] 同名优先级：项目 `.dsh/skills`（rank 100）> 插件运行时注册（250）> 用户 `~/.dsh/skills`（400）；运行时注册是启动快照，改 `SKILL.md` 后需重启 `dsh web`；
- [x] `/D` 提示词新增第 4 条：交付计划前按 `plan-verify` 自检事实、反例、安全、验收可判定，未核实写「待验证」；
- [x] `package.json` 升 `0.4.0`，description 补 `/V`、`/VP`，`files` 加 `skills`；命令集为 `/D`、`/G`、`/V`、`/VP`、`/ok`；
- [x] `npm test` 63/63 通过：覆盖 `/VP` 显式路径、空参单选/多选/取消/无候选、非计划路径、标题、只带路径不粘贴计划正文与原消息、快照文本替换，技能 frontmatter 解析与注册、注册抛错不阻塞，`npm pack --dry-run` 含两个 `SKILL.md` 与 `lib/bundled-skills.js`，D 提示词四条；
- [ ] 发布 `0.4.0`：版本已准备好、尚未发布；`npm publish` 需用户执行 2FA。硬拦依赖 `@fenghoer/dsh-context-guard` ≥ `0.5.0`，本机已是 `0.5.0`，npm `latest` 目前仍为 `0.4.4`，两仓按 guard → shortcuts 顺序发布。

## 2026-11-22：/D 第 1 条去掉 SPEC

- [x] `/D` 第 1 条由「读 PROJECT_INDEX 与 SPEC」改为「读 PROJECT_INDEX」，减少无关规范读取；
- [x] 测试断言、README.md、README.en.md 同步；
- [x] `npm test` 53/53 通过。

## 2026-11-22：/V 核验层

- [x] 新增 `/V [改动说明 | 快照 sha]`：新建会话、标题 `V：<摘要>`（空参数 `V：核验改动`）、发送只读核验提示词；
- [x] 提示词约定：按 `change-verify` 步骤核验、最多两轮、只报告不改、结论与问题清单分开、末段「需要你执行」；`快照：<sha>` 原样带入供 `context-guard` 派单去重；
- [x] Host `Config` 新增 `verifyPromptFile`（默认 `.dsh/workflow-shortcuts/verify.md`），注入对象改为六个字段；`/V` 与 `/D`、`/G`、`/ok` 输入源互不影响；
- [x] 只读与预算由 `dsh-context-guard` 按标题 `V：`/`TODO：V：` 强制，提示词不重复阈值；
- [x] SPEC.md、README.md、README.en.md 同步；测试新增 `/V` 建会话/标题/快照/空参/附件/附加要求用例；
- [x] `npm test` 53/53 通过。

## 2026-11-22：TODO 标题与 `/ok`（0.3.0 起）

- [x] 从 `dsh-workbench` 迁入 TODO 标题机制：Host 监听 `session/event`，助手消息末尾命中「需要你执行」隐藏标记时把会话标题改为 `TODO：<原标题>`；
- [x] 原标题以 `/D`、`/G` 等命令前缀开头时用 `TODO <原标题>`，避免冒号二次嵌套；已带 `TODO` 前缀时幂等，子代理消息不触发；
- [x] 新增独立输入源 `/ok`：只去掉标题开头一个 `TODO` 前缀，不改会话内容、不归档会话；无标记时提示「当前没有 TODO 标记」；
- [x] `/D`、`/G` 的行为与提示词保持不变，`/ok` 与两者输入源互不影响；
- [x] README.md、README.en.md、SPEC.md 同步说明；`npm test` 50/50 通过。

## 2026-11-21 最新：/D 默认提示词调整

- [x] 第 1 条改为「读 PROJECT_INDEX 与 SPEC，内容探索（并非既定流程的bugfix），讨论时不要直接干」；
- [x] 第 3 条改为「计划简短可执行；已定位的bugfix直接做并说明；维护好 README/STATUS/PROJECT_INDEX」；
- [x] `/D` 第 2 条与 `/G` 提示词、附加要求机制不变；测试断言与 README/README.en 同步。

## 2026-11-21：/D、/G 提示词支持工作区文件附加要求

- [x] Host `Config` 新增 `discussionPromptFile`、`executionPromptFile`，默认 `.dsh/workflow-shortcuts/discussion.md`、`.dsh/workflow-shortcuts/execution.md`，注入前一并清洗；
- [x] Client 在 `/D`、`/G` 提交时读取对应文件，非空内容以「附加要求：」段落追加：`/D` 位于 `任务：` 之前，`/G` 位于末尾；
- [x] 相对路径基于会话工作目录，绝对路径保留，`none`/`off`/`-` 关闭；文件缺失、不可读或空白时静默跳过；最多读取 200 行，超过 8000 字符截断并注明；
- [x] 内置三条要点不变，两个文件互不影响；
- [x] 新增 Client 测试覆盖默认/自定义/关闭、缺失/空白、截断与 `/D`、`/G` 隔离；Host 测试覆盖新默认值与清洗；
- [x] `npm test` 28/28 通过，`scripts/check.sh --repo dsh-workflow-shortcuts` 通过。

## 2026-11-19 最新：/D 规范文档改为 Host 配置

- [x] Host `index.js` 新增 `Config`：`workflowDoc`、`planDoc`、`planTemplate`，默认均为空字符串；
- [x] Host 监听 `webserver/index-inject`，向页面注入 `__DSH_WORKFLOW_SHORTCUTS_CONFIG__`，值只含清洗后的三个字段；
- [x] Client 每次 `/D` 提交时读取当前全局配置；空值/空白/非字符串视为未配置；
- [x] `/D` 第 2 条只引用已配置规范；三项均未配置时改为「按当前工作区/仓库既有规范写 PLAN-*.md。」；
- [x] 移除 `/D` 代码中硬编码的计划落点、frontmatter、H1 与 `## 改动记录` 约束；`/G` 提示词与行为不变；
- [x] 新增 Host 测试，覆盖默认值、字段清洗与全局注入；Client 测试覆盖空/单项/三项/空白/非字符串与热更新；
- [x] `npm test` 23/23 通过，`scripts/check.sh --repo dsh-workflow-shortcuts` 通过。

## 2026-11-19：/D 提示词进一步精简

- [x] 3 条要点压缩为短句，仍保留授权与只读、计划落点、frontmatter、H1、`## 改动记录`、Markdown 链接、顺手完成与收尾同步；
- [x] 测试断言同步更新，仍检查 3 条编号要点。

## 2026-11-19 最新：/D 提示词补齐计划规范与授权前置

- [x] `/D` 第 1 条补「只调查不改文件、先读工作区根 AGENTS/PROJECT_INDEX 与目标仓规范、确认目标仓和写权限、方案等确认」；
- [x] `/D` 第 2 条补计划落点（单仓放目标仓、跨仓放工作区 `doc/plans/`）、frontmatter 三字段、`## 改动记录`，链接显示名改为相对工作区根；
- [x] `/D` 第 3 条改为简单已定位改动可直接完成，收尾按仓库 AGENTS 验证，文档同步限「存在时」；
- [x] 测试改为断言上述关键约束，仍保持 3 条要点；
- [x] 对齐 `/home/zh/www/doc/specs/task-workflow.md` 的计划规范；`/G` 行为与提示词未变。

## 2026-11-18 最新：/D、/G 提示词精简为 3 条

- [x] `/D` 提示词缩为 3 条：先讨论澄清、写计划并给绝对路径链接、计划短而可执行且简单已定位改动顺手完成并同步文档；
- [x] `/G` 执行提示词缩为 3 条：工作区与 AGENTS.md、计划/文字模式执行、完成后验证收尾；
- [x] `/G` 选计划、创建并打开会话、计划/文字标题生成等行为不变；
- [x] 测试改为断言 3 条核心要点，不再依赖长句逐字匹配。

## 已完成

- [x] `/G` 计划/文字模式新会话标题统一为 `G：<标题>`，与 `/D` 的 `D: <摘要>` 对应；

- [x] Client 侧 `/` 输入源：候选、空格、回车与命令 chip 恢复；
- [x] `/D` 发送讨论提示词，要求不修改文件并落成 `PLAN-*.md`；
- [x] `/D` 将会话名统一改为 `D: <任务摘要>`，空任务使用 `D: 新讨论`，便于识别讨论阶段；
- [x] `/D` 提示词要求计划短而可执行；计划文档首个 H1 固定为 `# PLAN：<简短标题>`（全角冒号），最终回复链接显示名用相对路径、URL 用绝对全路径；
- [x] `/D` 允许讨论/调研中顺手完成简单且已定位的改动，但要求同步 README、STATUS、PROJECT_INDEX 等文档与状态；复杂改动仍先出计划并等待确认；
- [x] `/G` 空参数从最近 N 条用户/助手消息查找可读 `.md` 计划：兼容真实事件快照包装形态与旧扁平形态，单选直达、多选弹框、取消/未命中不建会话；
- [x] `/G` 最近消息条数支持 `localStorage` 配置 `dsh-workflow-shortcuts.recentMessages`（默认 5，范围 1–50）；
- [x] `/G` 计划引用支持裸路径、引号/反引号、Markdown 链接，只接受 `.md` 并拒绝 `http(s)`；
- [x] `/G` 支持计划模式：解析绝对/相对计划路径，自动登记工作区、创建并打开新会话；
- [x] `/G` 支持文字模式：无计划路径时把输入作为独立任务，创建并打开新会话；
- [x] `/G` 新会话按输入生成「G：<计划文档标题>」或「G：<摘要>」标题并发送对应提示词；
- [x] `/G` 计划模式读取计划开头取 H1/H2 作为标题，大小写不敏感地去掉 `PLAN` / `计划` 前缀及其后连续分隔符（空白、`：`、`:`、`、`、`·`、`｜`、`|`、`—`、`–`、`-`、`_`），`Planning` 不误伤；读取失败或清洗为空时回退文件名；
- [x] `/G` 提示词精简为 3 条：先读 `AGENTS.md`、按计划/文字执行、完成后验证收尾；
- [x] `/G` 计划模式提示词要求不再讨论方案或逐项复核路径，直接按已验证路径的计划文档执行；
- [x] 中文 README 优先展示，补充英文 `README.en.md`；
- [x] MIT LICENSE、PUBLISHING.md 与市场条目草稿；
- [x] `scripts/apply-profile.sh` 支持从脚本位置推导插件目录，不再写死本机路径；
- [x] 单元测试 23/23 通过，`client.js` 可通过普通脚本解析，`npm pack` 通过；
- [x] `/D` 计划规范文档路径改为 DSH profile 可配置，代码不再硬编码具体规范；
- [x] npm `dsh-workflow-shortcuts@0.1.0` 已发布；
- [x] GitHub Release `v0.1.0` 已发布，资产名 `dsh-workflow-shortcuts.tgz`；
- [x] GitHub Release `v0.2.0` 已发布，资产名 `dsh-workflow-shortcuts.tgz`（20925 字节）；
- [x] awesome-dsh-plugin PR #15389 已合并。

## 待办

| # | 事项 | 说明 |
|---|---|---|
| 1 | 宿主机安装验收 | 执行 `bash dsh-workflow-shortcuts/scripts/apply-profile.sh web`，浏览器验证 `/D`、`/G`、`/V`、`/VP` 与 `/end` 的真实交互（`/V`、`/VP` 需与 `dsh-context-guard` ≥ `0.5.0` 核验态一起验证；改技能后需重启 `dsh web`） |
| 2 | ~~市场 PR 合并~~ | #15389 已合并；市场按 `releases/latest` 自动取到 `v0.2.0` |
| 3 | ~~npm 发布 `0.2.0`~~ | 已发布，`latest` = `0.2.0`；`0.2.1` 被暂存未批准，已放弃 |
| 4 | npm 占位版本清理 | `0.0.0-stage` 是 npm 首次发布时的临时占位，不影响 `latest`；后续按 npm 支持情况清理 |
| 5 | ~~发布 `0.3.0`~~ | npm `0.3.0` 与 GitHub Release `v0.3.0` 已发布；市场条目描述已同步 | 2026-11-22 补 `0.3.1`（文档修订）并同步市场描述。
| 6 | 发布 `0.4.0` | 已准备好、未发布；需用户执行 `npm publish`（2FA），并按 guard `0.5.0` → shortcuts `0.4.0` 顺序发布 |

## 验证记录

| 时间 | 项 | 结果 |
|---|---|---|
| 2026-11-14 | `npm test` | 3/3 通过 |
| 2026-11-15 | `npm test` | 5/5 通过（新增 /G 模式与 /D 精简计划断言） |
| 2026-11-17 | `npm test` | 9/9 通过（新增 H1、H2、计划前缀、读取失败回退断言） |
| 2026-11-17 | `npm test` | 13/13 通过（新增空 /G、配置、多选、取消、未命中、不可读、Markdown 链接、消息过滤断言） |
| 2026-11-17 | `npm test` | 14/14 通过（新增 `/D` 会话名 `D:` 前缀断言） |
| 2026-11-17 | `client.js` `vm.Script` 解析 | 通过 |
| 2026-11-17 | `npm pack --dry-run` | `dsh-workflow-shortcuts@0.2.0`，9 文件 |
| 2026-11-17 | 浏览器 `/G` 计划路径 | 新会话标题为「G：优化 /G 计划会话标题：读取计划文档标题」 |
| 2026-11-15 | `client.js` `vm.Script` 解析 | 通过 |
| 2026-11-15 | `npm pack --dry-run` | `dsh-workflow-shortcuts@0.1.0`，9 文件 |
| 2026-11-15 | npm Registry | `dsh-workflow-shortcuts@0.1.0` 可查询，`latest=0.1.0` |
| 2026-11-15 | GitHub Release `v0.1.0` | `latest/download/dsh-workflow-shortcuts.tgz` 返回 200，10128 字节 |
| 2026-11-15 | awesome-dsh-plugin PR | 已创建 #15389，等待仓库年龄门槛后的自动重跑 |
| 2026-11-17 | `npm test`（/D 顺手改规则） | 通过；断言提示词包含简单改动直接完成与文档/状态同步要求 |
| 2026-11-18 | `npm test`（真实事件包装形态） | 通过；覆盖 `/G` 从包装事件解析工作区相对路径与 `/D` 半路径 Markdown 链接 |
| 2026-11-18 | `npm test`（计划标题清理） | 17/17 通过；覆盖 `PLAN：`、`PLAN —`、`PLAN -`、`计划：`、连续分隔符、`Planning` 不误伤、纯 `PLAN` 回退文件名与 `/D` 新链接格式断言 |
| 2026-11-18 | `client.js` `vm.Script` 解析 | 通过 |
| 2026-11-18 | `npm pack --dry-run` | `dsh-workflow-shortcuts@0.2.0`，9 文件 |
| 2026-11-18 | `npm test`（/D /G 3 条提示词） | 17/17 通过；断言两条提示词均只有 3 条要点 |
| 2026-11-19 | `npm test`（/D 计划规范与授权前置） | 17/17 通过；断言 3 条要点含 AGENTS/写权限、PLAN 落点与 frontmatter、文档同步条件 |
| 2026-11-19 | `npm test`（/D 提示词进一步精简） | 17/17 通过；断言精简后的 3 条要点 |
| 2026-11-19 | `npm test`（/D 规范文档可配置） | 23/23 通过；覆盖 Host 默认值/清洗/注入与 Client 空/单项/三项配置 |
| 2026-11-19 | `./scripts/check.sh --repo dsh-workflow-shortcuts` | 通过 |
| 2026-11-20 | `npm test` | 23/23 通过（0.2.0 发布前回归） |
| 2026-11-20 | npm publish `0.2.0` | 发布成功（页面批准暂存版本后生效），`latest` = `0.2.0` |
| 2026-11-20 | GitHub Release `v0.2.0` | 资产 `dsh-workflow-shortcuts.tgz` 20925 字节，`latest/download` 返回 200 |
| 2026-11-20 | npm publish `0.2.1` | 被 npm 暂存未批准；放弃该版本，`v0.2.1` Release 已删除 |
| 2026-11-21 | `npm test`（/D 默认提示词调整） | 28/28 通过；断言调整后的 3 条要点 |
| 2026-11-22 | `npm test`（0.3.0 TODO 标题与 /ok） | 50/50 通过；覆盖标记识别、标题前缀、幂等、子代理忽略与 `/ok` 清除 |
| 2026-11-22 | `client.js` `vm.Script` 解析 | 通过 |
| 2026-11-22 | `npm publish` / `npm view` | `dsh-workflow-shortcuts@0.3.0` 已发布，`latest` = `0.3.0` |
| 2026-11-22 | GitHub Release `v0.3.0` | 资产 `dsh-workflow-shortcuts.tgz` 31778 字节，`latest/download` 返回 200 |
| 2026-11-22 | `npm test`（0.3.1 文档与描述修订） | 50/50 通过 |
| 2026-11-22 | `npm publish` / `npm view` | `dsh-workflow-shortcuts@0.3.1` 已发布，`latest` = `0.3.1` |
| 2026-11-22 | GitHub Release `v0.3.1` | 资产 `dsh-workflow-shortcuts.tgz` 28165 字节，`latest/download` 返回 200，内含 `version: 0.3.1` |
| 2026-11-22 | `npm test`（/V 核验层） | 53/53 通过；覆盖 `/V` 新会话/标题/快照提取/空参/附件拒绝/附加要求拼接 |
| 2026-11-22 | `npm test`（0.4.0 `/VP` 与内置技能） | 63/63 通过；覆盖 `/VP` 显式路径/空参单选/多选/取消/无候选/非计划路径/标题/只带路径不粘贴正文/快照文本替换、技能解析与注册、注册抛错不阻塞、打包内容、D 提示词四条 |
| 2026-11-22 | `./scripts/check.sh --repo dsh-workflow-shortcuts` | 通过；4 篇文档，0 警告 |
| 2026-12-08 | `npm test`（/P 常用 prompt） | 98/98 通过；覆盖 add/del/覆盖/名称与内容校验/上限/use 不改标题/空参弹框/JSON 损坏回退/localStorage 读写抛错/子代理无候选 |
| 2026-12-08 | `client.js` `vm.Script` 解析 | 通过 |
| 2026-12-08 | `npm pack --dry-run` | 通过；`client.js` 与 `tests/` 均在打包内容 |
| 2026-12-08 | `./scripts/check.sh --repo dsh-workflow-shortcuts` | 通过 |
| 2026-12-08 | `skills/plan-verify/SKILL.md` 事实核验补两条（核验到实现本体不凭二手概括；否定式结论必查代码本体） | 文档改动，无需 npm test；教训来源：guard post-tool hook 误判事件 |
| 2026-12-11 | Orca 短命令迁移（`orca/skills/*`、`orca/install-skills.sh`） | 6 个技能 frontmatter/名称校验通过；`bash -n` 通过；`npm test` 100/100；未装机（`~/.agents` 在工作区沙箱外，需用户执行安装脚本） |
| 2026-12-11 | `./scripts/check.sh --repo dsh-workflow-shortcuts` | PASS（5 篇文档，0 项警告） |
| 2026-12-11 | Orca 迁移加固（安装脚本防覆盖、`$ARGUMENTS` 未替换时从消息取参） | `bash -n`/`--dry-run` 通过；`npm test` 100/100；`check.sh` PASS（6 篇文档，0 项警告） |
| 2026-12-26 | 断开 Trae → Orca `/g` 派发链路，保留 DSH `/G` 与 Trae `/gg` | 删除 `orca/skills/g`；现有同名软链因源目录删除失效；安装器 dry-run 仅列 5 个技能且不含 `g`；`bash -n` 通过；`npm test` 100/100；`check.sh` PASS（6 篇文档，0 项警告）；未写仓外配置 |
