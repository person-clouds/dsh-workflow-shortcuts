# Orca 短命令迁移

把 DSH Web 的 `/D`、`/G`、`/C`、`/V`、`/VP`、`/end` 迁到 Orca 聊天。Orca 的聊天代理是 Claude Code（本机 `CLAUDE_CODE_ENTRYPOINT=orca`），所以落点是 **Agent Skills**：Orca 聊天里输入 `/d` 会加载同名技能。

## 安装

在宿主终端执行（`~/.agents`、`~/.claude` 在工作区写沙箱外，AI 不能直接写）：

```bash
/home/zh/www/dsh-workflow-shortcuts/orca/install-skills.sh --dry-run
/home/zh/www/dsh-workflow-shortcuts/orca/install-skills.sh
```

安装后**新开**一个 Orca 聊天，输入 `/d`、`/g` 等验证。卸载：`install-skills.sh --uninstall`。

安全：脚本不覆盖真实目录，也不覆盖指向别处的同名软链；`--uninstall` 只删除指向本仓 `orca/skills` 的软链。`--dry-run` 不写任何文件。

## 命令对照

| Orca | 原 DSH | 行为 | 迁移保真度 |
|---|---|---|---|
| `/d` | `/D` | 只讨论、不改文件，方案收敛后写 `PLAN-*.md` | 高（提示词等价；会话标题 `D:` 无法设置） |
| `/g` | `/G` | 用 `orca agent launch` 新建会话实施；支持计划/文字两种模式 | 高（新会话标题由 Orca 自动生成，不能设 `G:`） |
| `/c` | `/C` | 当前会话查问题、直接处理小问题 | 高（标题 `C:` 无法设置） |
| `/v` | `/V` | 只读核验；非空会话派 1 个只读子代理 | 中（只读靠提示词，无硬拦） |
| `/vp` | `/VP` | 只读审计划 | 中（同上） |
| `/end` | `/end` | 输出交接摘要与未完成事项 | 低（Orca 无会话归档 CLI，需在列表手动归档） |

未迁移：`/P`（提示词库，Orca 无 localStorage 等价物）、`TODO：` 标题前缀自动化（Orca 会话标题由系统生成）。

## 为什么不是 Orca 插件

Orca 插件的 `agent.prompt.before` 明确「**A prompt a person submits is never hooked**」——人手输入的 `/d` 不会被 hook 拦截或改写。插件侧目前也不能贡献 skills（官方文档：skills 是 reserved，暂不可构建）。所以短命令只能走 Agent Skills；插件留给 guard（见 `dsh-context-guard/orca-plugin/`）。

## 已知差异

- `/g` 的默认代理是 `claude`；用 `--agent dsh|codex|...` 可换。原 `/G` 是直接建 DSH 会话。
- `/v`、`/vp` 的「只读」不再是硬拦。DSH 版靠 `V：` 标题 + context-guard 强制；Orca 的人手 prompt 不进 hook，标题也不能由技能设置。
- 技能参数用 `$ARGUMENTS`；如果某个代理不展开该占位符，模型仍能在对话里看到原始参数，按参数文字执行。
- 单字母技能名依赖 Orca/Claude Code 的 slash 菜单；若与内置命令冲突，可把目录名改成 `d-discuss` 等，技能正文不变。
