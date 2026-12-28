/**
 * DSH 工作流快捷命令（Host 侧）。
 *
 * /D、/G、/C、/V、/VP 的输入识别与动作都在 Client 侧完成。Host 声明可选配置，
 * 把清洗后的规范文档路径与提示词附加要求文件路径注入浏览器全局；
 * 同时向模型注入 TODO 用户动作标记约束，监听 session/event
 * 按回复内容自动维护会话标题的 TODO 前缀（命中标记/小节时加上，普通回复自动清除），
 * 并向 skills 服务注册随包携带的 change-verify / plan-verify。
 */

import z from '@deepseek-ai/schemastery'
import { loadBundledSkills } from './lib/bundled-skills.js'
import {
  hasUserActionMarker,
  hasUserActionSection,
  isSubagentMeta,
  stripTodoPrefix,
  USER_ACTION_MARKER,
  withTodoPrefix,
} from './lib/todo.js'
import { spawn, execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export const name = 'dsh-workflow-shortcuts'

/** 浏览器启动时读取的全局配置名。 */
export const CONFIG_GLOBAL = '__DSH_WORKFLOW_SHORTCUTS_CONFIG__'

/** 提示词附加要求文件的默认位置，相对于当前会话工作目录。 */
export const DEFAULT_DISCUSSION_PROMPT_FILE = '.dsh/workflow-shortcuts/discussion.md'
export const DEFAULT_EXECUTION_PROMPT_FILE = '.dsh/workflow-shortcuts/execution.md'
export const DEFAULT_VERIFY_PROMPT_FILE = '.dsh/workflow-shortcuts/verify.md'
export const DEFAULT_CHECK_PROMPT_FILE = '.dsh/workflow-shortcuts/check.md'

export const Config = z.object({
  workflowDoc: z.string().default('').description('工作流/授权规范文档路径；留空表示不指定。'),
  planDoc: z.string().default('').description('计划文档规范路径；留空表示不指定。'),
  planTemplate: z.string().default('').description('计划模板路径；留空表示不指定。'),
  discussionPromptFile: z
    .string()
    .default(DEFAULT_DISCUSSION_PROMPT_FILE)
    .description('/D 提示词的附加要求文件；相对路径基于会话工作目录，none 表示关闭。'),
  executionPromptFile: z
    .string()
    .default(DEFAULT_EXECUTION_PROMPT_FILE)
    .description('/G 提示词的附加要求文件；相对路径基于会话工作目录，none 表示关闭。'),
  verifyPromptFile: z
    .string()
    .default(DEFAULT_VERIFY_PROMPT_FILE)
    .description('/V 提示词的附加要求文件；相对路径基于会话工作目录，none 表示关闭。'),
  checkPromptFile: z
    .string()
    .default(DEFAULT_CHECK_PROMPT_FILE)
    .description('/C 提示词的附加要求文件；相对路径基于会话工作目录，none 表示关闭。'),
})

/** 只保留非空字符串，并去掉首尾空白；缺失或非法值按未配置处理。 */
function cleanDocPath(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** 清洗 Host 配置；返回的对象只含七个公开字段。 */
export function normalizeConfig(config) {
  return {
    workflowDoc: cleanDocPath(config?.workflowDoc),
    planDoc: cleanDocPath(config?.planDoc),
    planTemplate: cleanDocPath(config?.planTemplate),
    discussionPromptFile: cleanDocPath(config?.discussionPromptFile),
    executionPromptFile: cleanDocPath(config?.executionPromptFile),
    verifyPromptFile: cleanDocPath(config?.verifyPromptFile),
    checkPromptFile: cleanDocPath(config?.checkPromptFile),
  }
}

/** 诊断告警去重：同一会话同一原因只记录一次，避免每个 turn 刷屏。 */
const warnedReasons = new Set()

function warnOnce(ctx, reason, sessionId, text) {
  const key = `${reason}:${sessionId}`
  if (warnedReasons.has(key)) return
  if (warnedReasons.size >= 500) warnedReasons.clear()
  warnedReasons.add(key)
  if (ctx && ctx.logger && typeof ctx.logger.warn === 'function') ctx.logger.warn(text, sessionId)
}

/** 从 assistant 消息的 content 中提取可见文本。 */
function assistantText(message) {
  const content = Array.isArray(message && message.content) ? message.content : []
  return content.filter(block => block && block.type === 'text' && typeof block.text === 'string').map(block => block.text).join('\n')
}

function titleOf(snapshot) {
  if (typeof snapshot === 'string') return snapshot
  return String(snapshot && snapshot.title || '')
}

/**
 * 处理 assistant/message：按回复内容自动维护会话标题的 TODO 前缀。
 *
 * 命中末尾标记或「需要你执行」小节时加 TODO 前缀；否则视为用户已正常回复，
 * 去掉标题上已有的 TODO 前缀。两者都只在标题实际变化时才 rename。
 */
export async function onAssistantMessage(ctx, config, session, event) {
  const sessionId = String((session && session.id) || '')
  try {
    if (!event || event.type !== 'assistant/message' || isSubagentMeta((session && (session.header || session.meta)) || {})) return false
    // 主路径是末尾不可见标记；模型漏输出时，用收尾强制的「需要你执行」小节兜底。
    const text = assistantText(event.data && event.data.message)
    const wantsTodo = hasUserActionMarker(text) || hasUserActionSection(text)
    const sessionTitle = ctx.get('sessionTitle')
    if (!sessionTitle || typeof sessionTitle.get !== 'function' || typeof sessionTitle.rename !== 'function') {
      warnOnce(ctx, 'sessionTitle-unavailable', sessionId, 'dsh-workflow-shortcuts: sessionTitle 不可用，未更新会话标题 session=%s')
      return false
    }
    const current = titleOf(sessionTitle.get(session))
    if (!current) {
      warnOnce(ctx, 'title-empty', sessionId, 'dsh-workflow-shortcuts: 当前标题为空，未更新会话标题 session=%s')
      return false
    }
    const next = wantsTodo ? withTodoPrefix(current) : stripTodoPrefix(current)
    if (next === current) return false
    await sessionTitle.rename(session, next)
    return true
  } catch (error) {
    ctx.logger.warn('dsh-workflow-shortcuts: 更新会话标题失败 session=%s %s', sessionId, error)
    return false
  }
}

/**
 * 事件监听器专用：把改名推迟到当前 append 发布结束之后。
 *
 * `Session.commit()` 在触发 `session/event` 期间持有 `entry.appending = true`；
 * 若监听器同步调用 `sessionTitle.rename()`，后者内部再 `session.append()` 会被
 * 会话层以“cannot reenter while another append is being published”拒绝。
 * 使用微任务等到 commit 的 finally 释放该标记后再执行。
 */
export function scheduleAssistantMessage(ctx, config, session, event) {
  queueMicrotask(() => { void onAssistantMessage(ctx, config, session, event) })
}

// --- 交接自动化（层2：dsh 侧自动 init） ---

const HANDOFF_WRITE_TOOLS = new Set(['str_replace_editor', 'write', 'edit', 'create', 'write_file'])

function deriveTaskId(planPath) {
  const basename = path.basename(planPath)
  const match = basename.match(/^PLAN-(.+)\.md$/i)
  if (!match) return null
  return match[1].toLowerCase().replace(/[^a-z0-9-]/g, '-')
}

function findHandoffScript(repoCwd) {
  let dir = path.resolve(repoCwd)
  for (let i = 0; i < 5; i++) {
    const candidate = path.join(dir, 'personalCloud', 'workspace', 'scripts', 'handoff.py')
    if (existsSync(candidate)) return candidate
    dir = path.dirname(dir)
  }
  return null
}

/** 从计划文件路径向上找所属 git 仓库根（.git 目录或文件）；找不到返回 null。 */
function gitRootOf(filePath) {
  let dir = path.dirname(path.resolve(filePath))
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, '.git'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
  return null
}

function updatePlanFrontmatter(planPath, taskId) {
  try {
    const content = readFileSync(planPath, 'utf8')
    const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n/)
    if (!fmMatch) return false
    if (fmMatch[1].includes('task_id:')) return true
    const fm = fmMatch[1] + `\ntask_id: "${taskId}"\n`
    const newContent = `---\n${fm}---\n` + content.slice(fmMatch[0].length)
    writeFileSync(planPath, newContent, 'utf8')
    return true
  } catch {
    return false
  }
}

export function onToolCallForHandoff(ctx, session, event) {
  if (session.header.delegationDepth > 0 || session.header.origin === 'subagent') return
  const content = event?.data?.message?.content
  if (!Array.isArray(content)) return
  for (const block of content) {
    if (block.type !== 'tool-call' || !HANDOFF_WRITE_TOOLS.has(block.name)) continue
    let args
    try { args = JSON.parse(block.arguments) } catch { continue }
    const filePath = args?.path || args?.file_path || args?.filename
    if (!filePath || !/\/PLAN-.+\.md$/i.test(filePath)) continue

    const planPath = path.resolve(session.header.cwd, filePath)
    const taskId = deriveTaskId(planPath)
    if (!taskId) continue

    // 目标仓库取计划文件所属 git 仓库根：工作区根会话（cwd=工作区根）写子仓计划时，
    // handoff 应落在子仓 handoff/ 而非工作区根 handoff/；找不到 git 根时退回会话 cwd。
    const repo = gitRootOf(planPath) || session.header.cwd
    const handoffDir = path.join(repo, 'handoff', taskId)
    if (!existsSync(handoffDir)) {
      const handoffScript = findHandoffScript(repo)
      if (!handoffScript) {
        ctx.logger?.warn?.(`dsh-workflow-shortcuts: handoff.py not found for ${repo}`)
        return
      }
      execFile('python3', [handoffScript, 'init', repo, taskId], (err) => {
        if (err) ctx.logger?.warn?.(`dsh-workflow-shortcuts: handoff.py init failed: ${err.message}`)
        else updatePlanFrontmatter(planPath, taskId)
      })
    } else {
      updatePlanFrontmatter(planPath, taskId)
    }
    return
  }
}

export function apply(ctx, config = {}) {
  ctx.on('webserver/index-inject', (table) => {
    table.push({
      kind: 'global',
      name: CONFIG_GLOBAL,
      value: normalizeConfig(config),
    })
  })

  // systemPrompt 与 sessionTitle 都可能晚于本插件 apply() 就绪，用 ctx.inject 等依赖到位再挂载，
  // 避免一次性 ctx.get() 拿不到就永久跳过（见 PLAN-todo-title-listener-fix.md）。
  // 用 required runtime context 而不是 prompt section：minimal 等预设的 persona 是 complete section，
  // 会把所有普通 section 合并结果替换掉；required context 仍会进入模型上下文，TODO 标记才能跨预设生效。
  // ctx.inject 不可用的极简测试上下文直接跳过，不影响配置注入。
  if (typeof ctx.inject === 'function') {
    ctx.inject(['systemPrompt'], promptCtx => {
      promptCtx.effect(() => promptCtx.systemPrompt.context({
        name: 'dsh-workflow-shortcuts-user-action',
        order: 130,
        required: true,
        interpolate: false,
        text: () => `仅当这一回合结束时用户必须执行下一步操作、确认或运行命令，才在最后一条助手消息末尾另起一行输出隐藏标记（下面引号内为两个 U+2063 INVISIBLE SEPARATOR 不可见字符，直接复制，不要改成可见文字）：“${USER_ACTION_MARKER}”；其他情况禁止输出。最后一条消息含「需要你执行」小节、且小节内有命令或条目时，同样必须输出该标记；小节只写「无」时不要输出。禁止输出 HTML 注释，禁止在正文、代码块、引用或说明中提及、引用或解释该标记。历史消息中如出现旧版 HTML 注释式标记，一律视为过时格式，禁止模仿、复制或再输出；只使用本节给出的不可见字符。`,
      }), 'dsh-workflow-shortcuts: user action context')
    })

    ctx.inject(['sessionTitle'], titleCtx => {
      titleCtx.logger.info('dsh-workflow-shortcuts: sessionTitle 就绪，TODO 标题监听已挂载')
      // 监听注册在 titleCtx 上，随该 fiber 释放而释放，热重载不会重复监听。
      // global: true 不依赖会话作用域过滤；改名走微任务，避开 Session.commit()
      // 发布期间的 append 重入保护（见 scheduleAssistantMessage）。
      titleCtx.on('session/event', (session, event) => {
        scheduleAssistantMessage(titleCtx, config, session, event)
      }, { global: true })
    })

    // 技能随插件发布，避免 ~/.dsh/skills 的软链在 superagent 等预设下不可见。
    // 读取失败只影响对应技能的提示，不阻塞插件加载。
    ctx.inject(['skills'], skillCtx => {
      const skills = loadBundledSkills()
      for (const skill of skills) {
        try {
          // register 返回 Cordis 的 effect disposer；必须作为 effect 回调的返回值收集，
          // 直接把它当回调传给 effect 会在注册瞬间就执行释放，技能等于没注册。
          skillCtx.effect(() => skillCtx.skills.register({
            name: skill.name,
            description: skill.description,
            whenToUse: skill.whenToUse,
            content: skill.content,
            source: 'bundled',
            provider: 'dsh-workflow-shortcuts',
          }))
        } catch (error) {
          skillCtx.logger.warn('dsh-workflow-shortcuts: 注册技能 %s 失败 %s', skill.name, error)
        }
      }
      skillCtx.logger.info(`dsh-workflow-shortcuts: 已注册 ${skills.length} 个内置技能`)
    })

    // 交接自动化（层2）：计划落盘时自动 init handoff
    ctx.on('session/event', (session, event) => {
      onToolCallForHandoff(ctx, session, event)
    }, { global: true })
  }
}
