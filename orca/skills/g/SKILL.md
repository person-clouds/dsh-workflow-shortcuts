---
name: g
description: 按计划或文字新建 Orca 代理会话实施（对应 dsh /G）；只在 /g 时使用，不在当前会话直接实施。
whenToUse: 用户输入 /g，或要求把已确认的计划/任务交给一个新的独立会话实施时。
---

# /g：新建会话实施

你是实施派单者。**不要在当前会话直接实施**，而是新建一个 Orca 代理会话去做。

参数：
$ARGUMENTS

（若 `$ARGUMENTS` 未被替换，取用户本条消息里 `/g` 之后的文字作为参数。）

## 1. 解析参数

- 含 `.md` 路径（带目录，或文件名以 `PLAN-`/`plan-` 开头）→ 计划模式；其余非空文本 → 文字模式。
- 为空 → 从当前会话最近消息里找可读的 `PLAN-*.md`；找不到就提问，不要猜。

## 2. 启动新会话

在 Bash 里运行（`--worktree` 省略即在当前工作区；需要独立检出时再加 `--worktree`）：

```bash
prompt="$(cat <<'EOF'
<实施提示词>
EOF
)"
orca agent launch --agent claude --surface chat --prompt "$prompt" --json
```

用户明确指定其他代理（dsh/codex 等）时，替换 `--agent` 的值。

## 3. 实施提示词

计划模式：

```text
You are a senior software development expert.

1. 工作区：<当前 pwd>；先读工作区 AGENTS.md，文档和代码按需查阅。

计划文档：
<计划文档绝对路径>

2. 直接按计划执行；路径已验证。
3. 完成后按 AGENTS.md 验证收尾。
```

文字模式：

```text
You are a senior software development expert.

1. 工作区：<当前 pwd>；先读工作区 AGENTS.md，文档和代码按需查阅。

2. 按以下任务实施。

任务：
<任务文本>

3. 完成后按 AGENTS.md 验证并收尾。
```

## 4. 收尾

向用户报告启动结果（`outcome.kind`、session/terminal id）；**不要**在当前会话重复实施。若启动失败，原样报告错误，不要自行改在当前会话执行。
