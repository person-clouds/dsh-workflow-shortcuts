#!/usr/bin/env python3
"""把统一短命令模板安全合并到 Codex config.toml 的数字 presets。"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import re
import shutil
import tomllib

COMMANDS = (
    ("1", "dd"),
    ("2", "gg"),
    ("3", "cc"),
    ("4", "vv"),
    ("5", "vvp"),
    ("6", "up"),
)
BEGIN = "# >>> dsh-workflow-shortcuts >>>"
END = "# <<< dsh-workflow-shortcuts <<<"
MANAGED_BLOCK = re.compile(
    rf"(?ms)^{re.escape(BEGIN)}\n.*?^{re.escape(END)}(?:\n|$)"
)
PLACEHOLDERS = {
    "{cwd}": "当前工作区",
    "{planPath}": "由用户在下一轮提供；未提供时先询问",
    "{instruction}": "由用户在下一轮提供；未提供时先询问",
    "{snapshot}": "由用户在下一轮提供；无快照时核验当前工作区改动",
    "{scope}": "由用户在下一轮提供；未提供时先询问",
    "{focus}": "由用户在下一轮提供；未提供时按通用计划审查",
    "$ARGUMENTS": "由用户在下一轮提供；未提供时先询问",
}


def render_template(path):
    text = path.read_text(encoding="utf-8")
    frontmatter = re.match(r"\A---\n.*?\n---\n*", text, re.DOTALL)
    if frontmatter:
        text = text[frontmatter.end():]
    for placeholder, replacement in PLACEHOLDERS.items():
        text = text.replace(placeholder, replacement)
    return text.strip()


def toml_string(value):
    return json.dumps(value, ensure_ascii=False)


def managed_block(template_dir):
    lines = [BEGIN]
    for slot, name in COMMANDS:
        lines.extend([
            f"[tui.presets.{slot}]",
            f"input = {toml_string(render_template(template_dir / f'{name}.md'))}",
            f"label = {toml_string(name)}",
            "",
        ])
    lines.append(END)
    return "\n".join(lines) + "\n"


def merge(config_text, block):
    matches = list(MANAGED_BLOCK.finditer(config_text))
    if len(matches) > 1:
        return None, "托管块重复"
    try:
        config = tomllib.loads(config_text)
    except tomllib.TOMLDecodeError:
        return None, "配置无法解析"

    presets = config.get("tui", {}).get("presets", {})
    managed_slots = set(dict(COMMANDS))
    if matches:
        for slot, name in COMMANDS:
            current = presets.get(slot)
            if current is not None and current.get("label") != name:
                return None, f"槽位 {slot} 已被占用"
        updated = config_text[:matches[0].start()] + block + config_text[matches[0].end():]
    else:
        occupied = sorted(managed_slots.intersection(presets))
        if occupied:
            return None, f"槽位 {', '.join(occupied)} 已被占用"
        separator = ""
        if config_text and not config_text.endswith("\n"):
            separator = "\n\n"
        elif config_text and not config_text.endswith("\n\n"):
            separator = "\n"
        updated = config_text + separator + block

    try:
        tomllib.loads(updated)
    except tomllib.TOMLDecodeError:
        return None, "合并后配置无法解析"
    return updated, None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--template-dir", type=Path, required=True)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    original = args.config.read_text(encoding="utf-8")
    updated, error = merge(original, managed_block(args.template_dir))
    if error:
        print(f"[codex] {error}，跳过")
        return
    if updated == original:
        print("[codex] presets 已是最新，跳过")
        return
    if args.dry_run:
        print(f"[codex] dry-run：将写入 {args.config}")
        return

    backup = args.config.with_name(
        f"{args.config.name}.bak-{datetime.now():%Y%m%d%H%M%S}"
    )
    shutil.copy2(args.config, backup)
    args.config.write_text(updated, encoding="utf-8")
    print(f"[codex] 已备份到 {backup}")
    print(f"[codex] presets 已落盘到 {args.config}；用 /presets 的 1–6 槽位调用")


if __name__ == "__main__":
    main()
