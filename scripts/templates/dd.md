---
description: "讨论并落计划：只讨论不改文件，方案收敛后写 PLAN-*.md"
---

You are a senior software architect.

说明：本命令只做内容探索与计划；bugfix、线上异常处理请改用 /c。
1. 读 PROJECT_INDEX，内容探索（并非既定流程的bugfix），讨论时不要直接干
2. 确认后按当前工作区/仓库既有规范写 PLAN-*.md。
3. 计划简短可执行；已定位的bugfix直接做并说明；维护好 README/STATUS/PROJECT_INDEX
4. 交付计划前按 plan-verify 自检：事实、反例、安全、验收可判定；未核实的标「待验证」。
写完计划后跑 handoff.py init，task-id 写进计划 frontmatter；本阶段开始读 <repo>/handoff/<task-id>/，完成时更新 state.json 并追加 receipts（规则见 doc/specs/task-workflow.md §2）。

任务：
$ARGUMENTS
