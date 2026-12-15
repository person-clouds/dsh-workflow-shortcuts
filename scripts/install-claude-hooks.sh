#!/usr/bin/env bash
# install-claude-hooks.sh — 把 claudeCode 写核验/审计划 hook 落盘到 ~/.claude/settings.json
# 用法: ./scripts/install-claude-hooks.sh [--dry-run]
set -euo pipefail

SETTINGS_FILE="$HOME/.claude/settings.json"
DRY_RUN=false
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=true

if [[ ! -f "$SETTINGS_FILE" ]]; then
  echo "settings.json 不存在：$SETTINGS_FILE"
  exit 0
fi

if $DRY_RUN; then
  echo "[dry-run] 将向 $SETTINGS_FILE 注入 PreToolUse hook"
  exit 0
fi

cp "$SETTINGS_FILE" "${SETTINGS_FILE}.bak-$(date +%Y%m%d%H%M%S)"
echo "已备份到 ${SETTINGS_FILE}.bak-$(date +%Y%m%d%H%M%S)"

python3 - <<'PYEOF'
import json, os, sys

settings_path = os.path.expanduser("~/.claude/settings.json")
with open(settings_path, "r") as f:
    data = json.load(f)

hooks = data.get("hooks", {})
pre_tool_use = hooks.get("PreToolUse", [])

# 检查是否已有我们的拦截 hook
has_write_guard = any(
    "verify-mode" in str(h.get("hooks", [{}])).lower()
    for entry in pre_tool_use
    for h in entry.get("hooks", [])
)
if has_write_guard:
    print("PreToolUse 拦截 hook 已存在，跳过注入")
else:
    pre_tool_use.extend([
        {
            "matcher": "^Edit$|^Write$|^str_replace_editor$",
            "hooks": [
                {
                    "type": "command",
                    "command": 'echo "[verify-mode] 只读核验会话禁止写文件；计划文档可修订" && exit 1'
                }
            ]
        },
        {
            "matcher": "^(Bash|RunCommand)$",
            "hooks": [
                {
                    "type": "command",
                    "command": 'if echo "$CLAUDE_TOOL_INPUT" | grep -qE "(git\\s+commit|git\\s+push|npm\\s+install|pip\\s+install|yarn\\s+add)"; then echo "[verify-mode] 只读核验会话禁止变更命令" && exit 1; fi'
                }
            ]
        }
    ])
    hooks["PreToolUse"] = pre_tool_use
    data["hooks"] = hooks
    with open(settings_path, "w") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print("PreToolUse 拦截 hook 已注入")
PYEOF

echo "完成。"
