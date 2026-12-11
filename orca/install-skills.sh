#!/usr/bin/env bash
# 把 orca/skills/ 下的短命令技能软链到 Agent Skills 共享目录。
# 需要用户在宿主终端执行（~/.agents、~/.claude 在工作区沙箱外）。
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS_DIR="$HERE/skills"
DRY_RUN=0
UNINSTALL=0

usage() {
  sed -n '2,3p' "$0" | sed 's/^# \{0,1\}//'
  cat <<'EOF'
用法：
  ./install-skills.sh               安装/更新软链
  ./install-skills.sh --dry-run     只打印将要做的事，不写任何文件
  ./install-skills.sh --uninstall   只删除指向本仓 orca/skills 的软链
目录：~/.agents/skills（Orca 共享目录）；~/.claude/skills 存在时一并链接。
安全：不覆盖真实目录，也不覆盖指向别处的同名软链。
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
  for source in "$SKILLS_DIR"/*/; do
    [ -d "$source" ] || continue
    name="$(basename "$source")"
    source="${source%/}"
    target="$home/$name"

    if [ "$UNINSTALL" = 1 ]; then
      [ -L "$target" ] || continue
      current="$(readlink "$target" || true)"
      current="${current%/}"
      if [ "$current" = "$source" ]; then
        rm -f "$target"
        echo "已删除 $target"
      else
        echo "跳过：$target 指向 $current，不是本脚本创建的" >&2
      fi
      continue
    fi

    if [ -L "$target" ]; then
      current="$(readlink "$target" || true)"
      current="${current%/}"
      if [ "$current" != "$source" ]; then
        echo "跳过：$target 已指向 $current（不覆盖别人的软链）" >&2
        continue
      fi
    elif [ -e "$target" ]; then
      echo "跳过：$target 已存在且不是软链（避免覆盖真实目录）" >&2
      continue
    fi

    if [ "$DRY_RUN" = 1 ]; then
      echo "将链接 $target -> $source"
    else
      mkdir -p "$home"
      ln -sfn "$source" "$target"
      echo "已链接 $target -> $source"
    fi
  done
done
