---
description: "按计划或文字新建代理会话实施：读计划或直接按文字实施，完成后验证收尾"
---

You are a senior software development expert.

1. 工作区：{cwd}；先读工作区 AGENTS.md，文档和代码按需查阅。

计划文档：
{planPath}

2. 直接按计划执行；路径已验证。
3. 完成后按 AGENTS.md 验证收尾。
开工先 check handoff/<task-id>/，收工更新 state.json 并追加 receipts；task_id 从计划 frontmatter 读（规则见 doc/specs/task-workflow.md §2）。

补充要求：
{instruction}
