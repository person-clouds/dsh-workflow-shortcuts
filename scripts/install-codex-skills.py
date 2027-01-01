#!/usr/bin/env python3
"""把统一短命令模板落盘为 Codex skills（ChatGPT 桌面端与 CLI 通用）。

桌面端 Codex 的自定义命令机制是 skills：写入 ``$CODEX_HOME/skills/<name>/SKILL.md``，
在 composer 里输入 ``$`` 调用或从侧边栏 Skills 进入。``~/.agents/skills`` 是文档路径，
但桌面端对它的索引 bug 仍 open（openai/codex#28505），故默认走官方 skill 安装器
同款的 ``$CODEX_HOME/skills``。
"""

import argparse
import os
from datetime import datetime
from pathlib import Path
import re
import shutil

COMMANDS = ("dd", "gg", "cc", "vv", "vvp", "up")
PLACEHOLDERS = {
    "{cwd}": "当前工作区",
    "{planPath}": "由用户在下一轮提供；未提供时先询问",
    "{instruction}": "由用户在下一轮提供；未提供时先询问",
    "{snapshot}": "由用户在下一轮提供；无快照时核验当前工作区改动",
    "{scope}": "由用户在下一轮提供；未提供时先询问",
    "{focus}": "由用户在下一轮提供；未提供时按通用计划审查",
    "$ARGUMENTS": "由用户在下一轮提供；未提供时先询问",
}


def split_frontmatter(text):
    """返回 (description, 去掉 frontmatter 的正文)；无 frontmatter 时 description 为 None。"""
    match = re.match(r"\A---\n.*?\n---\n*", text, re.DOTALL)
    if not match:
        return None, text
    description = None
    for line in match.group(0).splitlines():
        if line.startswith("description:"):
            description = line.split(":", 1)[1].strip().strip('"')
    return description, text[match.end():]


def render_template(path):
    description, body = split_frontmatter(path.read_text(encoding="utf-8"))
    for placeholder, replacement in PLACEHOLDERS.items():
        body = body.replace(placeholder, replacement)
    return description, body.strip()


def skill_markdown(name, description, body):
    return f"---\nname: {name}\ndescription: {description}\n---\n\n{body}\n"


def default_skills_dir():
    codex_home = os.environ.get("CODEX_HOME") or str(Path.home() / ".codex")
    return Path(codex_home) / "skills"


def install_one(skills_dir, template_dir, name, dry_run):
    template = template_dir / f"{name}.md"
    description, body = render_template(template)
    if description is None:
        print(f"[codexSkills] {name} 模板缺 description，跳过")
        return
    dest_dir = skills_dir / name
    dest = dest_dir / "SKILL.md"
    content = skill_markdown(name, description, body)

    if dest_dir.exists() and not dest.exists():
        print(f"[codexSkills] {dest_dir} 已存在且无 SKILL.md，跳过（不覆盖未知技能）")
        return
    if dest.exists() and dest.read_text(encoding="utf-8") == content:
        print(f"[codexSkills] {name} 已是最新，跳过")
        return

    if dry_run:
        print(f"[codexSkills] dry-run：将写入 {dest}")
        return
    dest_dir.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        backup = dest.with_name(f"SKILL.md.bak-{datetime.now():%Y%m%d%H%M%S}")
        shutil.copy2(dest, backup)
        print(f"[codexSkills] {name} 已备份到 {backup}")
    dest.write_text(content, encoding="utf-8")
    print(f"[codexSkills] {name} 已落盘到 {dest}；桌面端 composer 输入 ${name} 调用")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--template-dir", type=Path, required=True)
    parser.add_argument("--skills-dir", type=Path, default=default_skills_dir())
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    for name in COMMANDS:
        install_one(args.skills_dir, args.template_dir, name, args.dry_run)


if __name__ == "__main__":
    main()
