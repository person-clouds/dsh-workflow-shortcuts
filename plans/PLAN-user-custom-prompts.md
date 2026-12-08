---
implementation_status: done
created_at: 2026-12-08 14:02:57
updated_at: 2026-12-08 14:45:00
---

# PLAN：用户自定义常用 prompt（/P 命令）

## 目标

在 dsh-workflow-shortcuts 增加「常用 prompt 库」：用户把反复使用的提示词存进浏览器 localStorage，用 `/P` 命令保存、查看、直接发送到当前会话。纯 Client 侧实现，不动五个既有命令的解析逻辑。

## 范围

- 新增 `/P` 命令（独立 `/` 输入源，仿 `/end` 模式）：
  - `/P add <名称> <内容...>`：保存一条；同名覆盖并提示；
  - `/P del <名称>`：删除一条；
  - `/P <名称>`：把保存内容作为普通用户消息发到当前会话（不改标题、不建会话）；
  - `/P`（空参）：弹选择框列出已存条目，点选即发送，附「删除」按钮与「取消」；
- 存储：localStorage 键 `dsh-workflow-shortcuts.prompts`，JSON 对象（名称→内容）；上限 50 条、单条 4000 字符（超限拒绝并提示）；
- 名称规则：非空、≤30 字符、不得是内置命令名（`D`/`G`/`C`/`V`/`VP`/`P`/`end`，大小写不敏感）；
- 子代理会话不提供 `/P` 候选（仿现有源 `subagentAddress` 检查）；`/P` 不支持附件（仿 `/end`）。

## 改动位置

- `client.js`：新增 `PROMPTS_KEY`、`MAX_PROMPT_ENTRIES`、`MAX_PROMPT_CHARS` 常量；`readPrompts()`/`writePrompts()`（localStorage 读写，JSON 损坏或存储不可用回退空库，写失败返回 false）；`promptCommandSubmit(key, session, args)`（add/del/use/弹框分发）；独立输入源 `dsh-workflow-shortcuts-prompts`（candidates/lexicon/matchSpace/matchEnter/onPick，子代理会话返回空）；picker dialog 仿 `choosePlan`（全部 `textContent`，不用 innerHTML）。
- `tests/client.test.mjs`：mock localStorage/document（已有模式）；新增用例——add 保存与读取、del 删除、同名覆盖、空内容报错、名称超长/内置命令名冲突报错、use 发送内容且不改标题、未知名称报错、空参弹框点选发送与删除、JSON 损坏回退空库、localStorage 抛错回退、子代理会话无候选。
- 文档：`README.md`、`README.en.md`（功能清单加一条）、`SPEC.md`（范围与接口）、`STATUS.md`（记录）。代码改动仅 `client.js` + 测试两文件。

## 实施步骤

1. `client.js` 加常量与 prompts 读写函数（try/catch 包裹所有 localStorage 访问）。
2. 实现 `promptCommandSubmit`：按 args 首词分发 add/del/use；空参走 dialog；发送复用 `sendPrompt(sessionId, text, undefined)`（不改标题）。
3. 注册独立输入源（`ctx.effect` + `inputTriggers.registerSource`），candidates 过滤子代理会话。
4. 补测试用例并运行 `npm test`。
5. 同步四份文档，跑验收命令。

## 验收

- `npm test` 全通过（上述用例逐条断言）。
- `node -e "new (require('vm').Script)(require('fs').readFileSync('client.js','utf8'))"` 通过。
- `npm pack --dry-run` 通过。
- `./scripts/check.sh --repo dsh-workflow-shortcuts` 通过。
- 浏览器真实交互（命令面板出现 `/P`、add 后 `/P <名称>` 发送内容、弹框删除）：**待验证**，由用户在重启 `dsh web` 后确认。

## 回滚

- `git revert <commit>`；浏览器删除 localStorage 键 `dsh-workflow-shortcuts.prompts` 即清空数据。

## 改动记录

- 2026-12-08 14:02:57：创建计划；形态（独立 /P 命令）与存储（localStorage）已经用户确认。
- 2026-12-08 14:45:00：实现完成——`client.js` 新增常量/读写/校验/分发/弹框/独立输入源；`tests/client.test.mjs` 补 13 用例，`npm test` 98/98；README、README.en、SPEC、STATUS 同步；`implementation_status` 按门禁枚举置 `done`。
- 2026-12-08 16:35:00：菜单点选上拉——`candidates` 改为动态（query 过滤已存名称 + 内容预览），`onPick` 点选填 `/P <名称> ` 文本（仿 skill 插件），移除 `matchSpace`；新增 2 用例、14 处测试入口改 `matchEnter`，`npm test` 100/100；README/README.en/SPEC/STATUS 同步。
