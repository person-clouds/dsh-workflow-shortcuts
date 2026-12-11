#!/usr/bin/env bash
# 把 orca/skills/ 下的短命令技能软链到 Agent Skills 共享目录。
# 需要用户在宿主终端执行（~/.agents、~/.claude 在工作区沙箱外）。
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS_DIR="$HERE/skills"
DRY_RUN=0
UNINSTALL=0

usage() {
  sed -n '2,4p' "$0" | sed 's/^# \{0,1\}//'
  cat <<'EOF'
用法：
  ./install-skills.sh               安装/更新软链
  ./install-skills.sh --dry-run     只打印将要做的事
  ./install-skills.sh --uninstall   删除本脚本创建的软链
目录：~/.agents/skills（Orca 共享目录）；~/.claude/skills 存在时一并链接。
EOF
}

for arg in "$@"; do
  case "$arg" in
    -n|--dry-run) DRY_RUN=1 ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "未知参数: $arg" >&2; usage >&2; exit 2 ;;
  esac
done

HOMES=("$HOME/.agents/skills")
[ -d "$HOME/.claude/skills" ] && HOMES+=("$HOME/.claude/skills")

if [ ! -d "$SKILLS_DIR" ]; then
  echo "找不到技能目录: $SKILLS_DIR" >&2
  exit 1
fi

for home in "${HOMES[@]}"; do
  mkdir -p "$home"
  for source in "$SKILLS_DIR"/*/; do
    [ -d "$source" ] || continue
    name="$(basename "$source")"
    target="$home/$name"
    if [ "$UNINSTALL" = 1 ]; then
      if [ -L "$target" ]; then
        rm -f "$target"
        echo "已删除 $target"
      fi
      continue
    fi
    if [ -e "$target" ] && [ ! -L "$target" ]; then
      echo "跳过：$target 已存在且不是软链（避免覆盖真实目录）" >&2
      continue
    fi
    if [ "$DRY_RUN" = 1 ]; then
      echo "将链接 $target -> $source"
    else
      ln -sfn "$source" "$target"
      echo "已链接 $target -> $source"
    fi
  done
done
