#!/usr/bin/env bash
# install-shortcuts.sh — 把短命令模板落盘到 Trae 与 Claude Code
# 用法: ./scripts/install-shortcuts.sh [--dry-run]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TEMPLATE_DIR="$SCRIPT_DIR/templates"
DRY_RUN=false
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=true

declare -A TARGETS=(
  [trae]="$HOME/.trae-cn/commands"
  [claudeCode]="$HOME/.claude/commands"
)

install_to() {
  local platform="$1" target_dir="$2"
  if [[ ! -d "$target_dir" ]]; then
    echo "[$platform] $target_dir 不存在，跳过"
    return 0
  fi
  local count=0
  for template in "$TEMPLATE_DIR"/*.md; do
    local name
    name="$(basename "$template")"
    local dest="$target_dir/$name"
    if [[ -f "$dest" ]]; then
      if cmp -s "$template" "$dest"; then
        echo "[$platform] $name 已是最新，跳过"
        continue
      fi
      local backup="${dest}.bak-$(date +%Y%m%d%H%M%S)"
      if ! $DRY_RUN; then
        cp "$dest" "$backup"
      fi
      echo "[$platform] $name 已备份到 $backup"
    fi
    if ! $DRY_RUN; then
      cp "$template" "$dest"
    fi
    echo "[$platform] $name 已落盘"
    count=$((count + 1))
  done
  echo "[$platform] 共落盘 $count 个文件"
}

echo "=== install-shortcuts.sh ==="
echo "模板源: $TEMPLATE_DIR"
$DRY_RUN && echo "(dry-run 模式，不实际写入)"
echo ""

for platform in "${!TARGETS[@]}"; do
  install_to "$platform" "${TARGETS[$platform]}"
done

echo ""
echo "完成。"
