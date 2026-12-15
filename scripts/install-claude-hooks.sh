#!/usr/bin/env bash
# install-claude-hooks.sh — 把 claudeCode 写核验/审计划 hook 落盘到 ~/.claude/settings.json
# 用法: ./scripts/install-claude-hooks.sh [--dry-run]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SETTINGS_FILE="$HOME/.claude/settings.json"
DRY_RUN=false
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=true

HOOKS_BLOCK='"hooks": {
    "PreToolUse": [
      {
        "matcher": "^Edit$|^Write$|^str_replace_editor$",
        "hooks": [
          {
            "type": "command",
            "command": "echo \"[verify-mode] 只读核验会话禁止写文件；计划文档可修订\" && exit 1"
          }
        ]
      },
      {
        "matcher": "^(Bash|RunCommand)$",
        "hooks": [
          {
            "type": "command",
            "command": "if echo \"$CLAUDE_TOOL_INPUT\" | grep -qE \"(git\\s+commit|git\\s+push|npm\\s+install|pip\\s+install|yarn\\s+add)\"; then echo \"[verify-mode] 只读核验会话禁止变更命令\" && exit 1; fi"
          }
        ]
      }
    ]
  }'

if [[ ! -f "$SETTINGS_FILE" ]]; then
  echo "settings.json 不存在：$SETTINGS_FILE"
  exit 0
fi

if $DRY_RUN; then
  echo "[dry-run] 将向 $SETTINGS_FILE 注入 hooks 块"
  exit 0
fi

cp "$SETTINGS_FILE" "${SETTINGS_FILE}.bak-$(date +%Y%m%d%H%M%S)"
echo "已备份到 ${SETTINGS_FILE}.bak-$(date +%Y%m%d%H%M%S)"

if grep -q '"hooks"' "$SETTINGS_FILE"; then
  echo "hooks 块已存在，跳过注入"
else
  python3 -c "
import json, sys
with open('$SETTINGS_FILE', 'r') as f:
    data = json.load(f)
data['hooks'] = json.loads('''${HOOKS_BLOCK}''')
with open('$SETTINGS_FILE', 'w') as f:
    json.dump(data, f, indent=2, ensure_ascii=False)
"
  echo "hooks 块已注入"
fi

echo "完成。"
