import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

function loadPlugin(globals = {}) {
  let plugin
  const icons = {
    IconPlanOutlineRegular: () => null,
    IconPlayOutlineRegular: () => null,
    IconChecklistOutlineRegular: () => null
  }
  const window = {
    __ModuleLoader__: {
      load({ factory }) {
        plugin = factory((id) => id === '@deepseek-ai/dsh-client-ui-primitives' ? icons : {})
      }
    },
    ...(globals.window ?? {})
  }
  const sandbox = {
    console,
    ...globals,
    window
  }
  vm.runInNewContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), sandbox)
  assert.ok(plugin, 'client.js 应通过 __ModuleLoader__ 注册')
  return { plugin, window }
}

function createElement(tag) {
  return {
    tagName: tag,
    children: [],
    listeners: {},
    parentNode: undefined,
    className: '',
    textContent: '',
    type: '',
    open: false,
    appendChild(child) {
      this.children.push(child)
      child.parentNode = this
      return child
    },
    addEventListener(type, handler) {
      ;(this.listeners[type] ??= []).push(handler)
    },
    remove() {
      if (!this.parentNode) return
      const index = this.parentNode.children.indexOf(this)
      if (index !== -1) this.parentNode.children.splice(index, 1)
      this.parentNode = undefined
    },
    close() {
      this.open = false
      for (const handler of this.listeners.close ?? []) handler({})
    },
    showModal() {
      this.open = true
    }
  }
}

function userMessage(text) {
  return { type: 'user/message', data: { message: { content: [{ type: 'text', text }] } } }
}

function assistantMessage(text) {
  return { type: 'assistant/message', data: { message: { content: [{ type: 'text', text }] } } }
}

function wrappedMessage(type, text) {
  return { type: 'event', event: { type, data: { message: { content: [{ type: 'text', text }] } } } }
}

function toolMessage(text) {
  return { type: 'tool/message', data: { message: { content: [{ type: 'text', text }] } } }
}

// composer 序列化后随 submit 传入的附件形状，与 PromptContentPart 同形。
const IMAGE = { type: 'image', mediaType: 'image/png', data: 'iVBORw0KGgo=', name: 'shot.png' }
const FILE = { type: 'file', receiptId: 'receipt-1' }

function createHarness(options = {}) {
  options.localStorage ??= {}
  const calls = { prompts: [], renames: [], creates: [], opened: [], reads: [], dialogs: [], archives: [] }
  const entries = options.entries ?? []
  const sessions = {
    subagentAddress: () => (options.subagent !== undefined ? 'sa:s1' : undefined),
    list: {
      getSnapshot: () => ({ byId: { s1: { cwd: '/repo', blank: options.blank ?? true } } })
    },
    async using(id, _options, operation) {
      return operation({
        binding: {
          session: {
            projections: {
              faceOf: (name) => ({ getSnapshot: () => name === 'title' ? (options.title ?? '') : undefined })
            },
            async rename(title) {
              calls.renames.push({ id, title })
              return { ok: true, value: { title, seq: 1 } }
            },
            async prompt(content) {
              calls.prompts.push({ id, content })
              return { ok: true, value: { accepted: true } }
            }
          },
          eventSource: {
            getSnapshot: () => ({ entries })
          }
        }
      })
    },
    async create(createOptions) {
      calls.creates.push(createOptions)
      return 's2'
    }
  }
  const workspaces = {
    environments: options.environments ? {getSnapshot:()=>options.environments} : undefined,
    list: { getSnapshot: () => ({ items: options.items ?? [{ workspaceId: 'w1', path: '/repo' }] }) },
    async create() {
      throw new Error('不应创建已存在的工作区')
    },
    async archiveSession(sessionId, archiveOptions) {
      // 拷贝到测试 realm，避免 deepStrictEqual 因 vm 跨 realm 原型不同而失败。
      calls.archives.push({ sessionId, options: { ...archiveOptions } })
      return undefined
    }
  }
  const uiWorkspace = { openSession: (id) => calls.opened.push(id) }
  const remote = {
    workspaceFiles: {
      async read(sessionId, path, range) {
        calls.reads.push({ id: sessionId, path, range })
        if (options.readError !== undefined) throw options.readError
        if (Object.hasOwn(options.files ?? {}, path)) {
          return { ok: true, value: { text: options.files[path] } }
        }
        if (path.includes('/.dsh/workflow-shortcuts/')) {
          return { ok: false, error: { code: 'ENOENT', message: 'not found' } }
        }
        if (Array.isArray(options.unreadable) && options.unreadable.includes(path)) {
          return { ok: false, error: { code: 'ENOENT', message: 'not found' } }
        }
        return { ok: true, value: { text: options.planText ?? '' } }
      }
    }
  }
  const localStorage = {
    getItem(key) {
      if (options.localStorageGetItemError !== undefined) throw options.localStorageGetItemError
      return Object.hasOwn(options.localStorage ?? {}, key) ? options.localStorage[key] : null
    },
    setItem(key, value) {
      if (options.localStorageSetItemError !== undefined) throw options.localStorageSetItemError
      options.localStorage ??= {}
      options.localStorage[key] = value
    }
  }
  const document = {
    body: {
      children: [],
      appendChild(element) {
        this.children.push(element)
        element.parentNode = this
        calls.dialogs.push(element)
        options.onDialog?.(element)
        return element
      },
      removeChild(element) {
        const index = this.children.indexOf(element)
        if (index !== -1) this.children.splice(index, 1)
      }
    },
    createElement
  }
  const sources = []
  const ctx = {
    sessions,
    workspaces,
    uiWorkspace,
    remote,
    get: () => ({
      registerSource(value) {
        sources.push(value)
        return () => {}
      }
    }),
    effect: (factory) => factory()
  }
  const { plugin, window } = loadPlugin({ localStorage, document, window: options.window })
  plugin.apply(ctx)
  // /D、/G 源与 /end 源是两个独立输入源，测试分别取用。
  const source = sources.find((value) => value.name === 'workflow-shortcuts')
  const okSource = sources.find((value) => value.name === 'dsh-workflow-shortcuts-end')
  const pSource = sources.find((value) => value.name === 'dsh-workflow-shortcuts-prompts')
  assert.ok(source, '应注册 /D、/G 输入源')
  assert.ok(okSource, '应注册 /end 输入源')
  assert.ok(pSource, '应注册 /P 输入源')
  return { source, okSource, pSource, sources, calls, storage: options.localStorage ?? {}, window }
}

function clickPlan(dialog, index) {
  const list = dialog.children[1]
  list.children[index].listeners.click[0]()
}

function clickCancel(dialog) {
  dialog.children[2].listeners.click[0]()
}

test('/D：claim 后发送讨论提示词，未配置规范时不输出具体路径', async () => {
  const { source, calls } = createHarness()
  assert.equal(source.order, -1000)
  const rows = await source.candidates({ sessionId: 's1' }, { query: '', signal: { aborted: false } })
  assert.equal(JSON.stringify(rows.map((row) => row.name)), JSON.stringify(['D', 'G', 'C', 'V', 'VP', 'L', 'Q', 'W', 'B', 'S']))
  assert.equal(typeof rows[0].icon, 'function')
  assert.equal(typeof rows[1].icon, 'function')
  assert.equal(typeof rows[2].icon, 'function')
  assert.equal(typeof rows[3].icon, 'function')
  const outcome = source.matchEnter({ sessionId: 's1' }, '/D 实现登录', undefined, { attachments: 0 })
  assert.deepEqual(outcome.claim.token, '/D ')
  const result = await outcome.claim.submit('实现登录', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.renames.length, 1)
  assert.equal(calls.renames[0].id, 's1')
  assert.equal(calls.renames[0].title, 'D: 实现登录')
  assert.equal(calls.prompts.length, 1)
  assert.equal(calls.prompts[0].id, 's1')
  const prompt = calls.prompts[0].content[0].text
  // 首行是角色定位，第二行空行，随后是分流行与四条编号要点。
  assert.equal(prompt.split('\n')[0], 'You are a senior software architect.')
  assert.equal(prompt.split('\n')[1], '')
  assert.match(prompt, /^说明：本命令只做内容探索与计划；bugfix、线上异常处理请改用 \/C。$/m)
  // 四条要点：探索类先讨论不动手、按当前规范写计划、bugfix 直接做并维护文档、交付前自检。
  assert.match(prompt, /^1\. 读 PROJECT_INDEX，内容探索（并非既定流程的bugfix），讨论时不要直接干$/m)
  assert.match(prompt, /^2\. 确认后按当前工作区\/仓库既有规范写 PLAN-\*\.md。$/m)
  assert.match(prompt, /^3\. 计划简短可执行；已定位的bugfix直接做并说明；维护好 README\/STATUS\/PROJECT_INDEX$/m)
  assert.match(prompt, /plan-verify/)
  assert.match(prompt, /^4[.] 交付计划前按 plan-verify 自检：事实、反例、安全、验收可判定；未核实的标「待验证」。$/m)
  assert.equal(prompt.match(/^\d+\. /gm)?.length, 4)
  assert.doesNotMatch(prompt, /_meta\/doc\/task-workflow\.md/)
  assert.doesNotMatch(prompt, /documentation-rules\.md/)
  assert.doesNotMatch(prompt, /implementation_status|## 改动记录/)
  assert.match(prompt, /实现登录/)
})

test('/D：只配置 planDoc 时只出现计划规范', async () => {
  const { source, calls } = createHarness({
    window: {
      __DSH_WORKFLOW_SHORTCUTS_CONFIG__: {
        planDoc: '  /home/example/www/doc/specs/documentation-rules.md  '
      }
    }
  })
  await source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('写计划', {}, [])
  const prompt = calls.prompts[0].content[0].text
  assert.match(prompt, /^2\. 确认后写 PLAN-\*\.md，遵循以下规范：$/m)
  assert.match(prompt, /^- 计划规范：\/home\/example\/www\/doc\/specs\/documentation-rules\.md$/m)
  assert.doesNotMatch(prompt, /工作流规范：|计划模板：/)
  assert.equal(prompt.match(/^\d+\. /gm)?.length, 4)
})

test('/D：三项配置按顺序进入第 2 条，且空值与非字符串被忽略', async () => {
  const { source, calls, window } = createHarness({
    window: {
      __DSH_WORKFLOW_SHORTCUTS_CONFIG__: {
        workflowDoc: ' /home/example/www/_meta/doc/task-workflow.md ',
        planDoc: ' /home/example/www/doc/specs/documentation-rules.md ',
        planTemplate: ' /home/example/www/_meta/doc/plan-template.md '
      }
    }
  })
  await source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('写计划', {}, [])
  const prompt = calls.prompts[0].content[0].text
  assert.match(prompt, /- 工作流规范：\/home\/example\/www\/_meta\/doc\/task-workflow\.md\n- 计划规范：\/home\/example\/www\/doc\/specs\/documentation-rules\.md\n- 计划模板：\/home\/example\/www\/_meta\/doc\/plan-template\.md/)
  assert.equal(prompt.match(/^\d+\. /gm)?.length, 4)

  window.__DSH_WORKFLOW_SHORTCUTS_CONFIG__ = {
    workflowDoc: '   ',
    planDoc: 42,
    planTemplate: null
  }
  await source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('再看一次', {}, [])
  const updated = calls.prompts[1].content[0].text
  assert.match(updated, /^2\. 确认后按当前工作区\/仓库既有规范写 PLAN-\*\.md。$/m)
  assert.doesNotMatch(updated, /工作流规范：|计划规范：|计划模板：/)
  assert.equal(updated.match(/^\d+\. /gm)?.length, 4)
})

test('/D：空任务时使用 D: 新讨论 标题', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.renames[0].title, 'D: 新讨论')
  assert.equal(calls.prompts.length, 1)
})

test('/G：计划标题清洗支持全角冒号、横线与连续分隔符', async () => {
  const cases = [
    ['PLAN：修复软链', 'G：修复软链'],
    ['PLAN — 修复软链', 'G：修复软链'],
    ['PLAN - 修复软链', 'G：修复软链'],
    ['PLAN、修复软链', 'G：修复软链'],
    ['PLAN·修复软链', 'G：修复软链'],
    ['PLAN｜修复软链', 'G：修复软链'],
    ['计划：修复软链', 'G：修复软链'],
    ['pLaN: 修复软链', 'G：修复软链'],
    ['PLAN：—、修复软链', 'G：修复软链']
  ]
  for (const [heading, expected] of cases) {
    const { source, calls } = createHarness({ planText: `# ${heading}\n` })
    await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('task/foo/PLAN-foo.md', {}, [])
    assert.equal(calls.renames[0].title, expected, heading)
  }
})

test('/G：Planning 不剥离前缀，纯 PLAN 回退文件名', async () => {
  const planning = createHarness({ planText: '# Planning 修复软链\n' })
  await planning.source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('task/foo/PLAN-foo.md', {}, [])
  assert.equal(planning.calls.renames[0].title, 'G：Planning 修复软链')

  const onlyPrefix = createHarness({ planText: '# PLAN\n' })
  await onlyPrefix.source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('task/foo/PLAN-foo.md', {}, [])
  assert.equal(onlyPrefix.calls.renames[0].title, 'G：PLAN-foo.md')
})

test('/G：显式相对路径并新建实施会话', async () => {
  const { source, calls } = createHarness()
  const outcome = source.matchSpace({ sessionId: 's1' }, '/G')
  assert.equal(outcome.claim.token, '/G ')
  const result = await outcome.claim.submit('task/foo/PLAN-foo.md', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(JSON.stringify(calls.creates), JSON.stringify([{ workspaceId: 'w1' }]))
  assert.equal(calls.renames[0].id, 's2')
  assert.equal(calls.renames[0].title, 'G：PLAN-foo.md')
  assert.equal(calls.prompts[0].id, 's2')
  const prompt = calls.prompts[0].content[0].text
  assert.equal(prompt.split('\n')[0], 'You are a senior software development expert.')
  assert.equal(prompt.split('\n')[1], '')
  assert.match(prompt, /^1\. 工作区：\/repo；先读工作区 AGENTS\.md/m)
  assert.match(prompt, /计划文档：\n\/repo\/task\/foo\/PLAN-foo\.md/)
  assert.match(prompt, /^2\. 直接按计划执行；路径已验证。$/m)
  assert.match(prompt, /^3\. 完成后按 AGENTS\.md 验证收尾。$/m)
  assert.equal(prompt.match(/^\d+\. /gm)?.length, 3)
  assert.equal(JSON.stringify(calls.opened), JSON.stringify(['s2']))
})

test('/G：输入文字时新建任务会话', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('修复登录失败问题', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.renames[0].title, 'G：修复登录失败问题')
  assert.equal(calls.prompts[0].content[0].text.split('\n')[0], 'You are a senior software development expert.')
  assert.match(calls.prompts[0].content[0].text, /任务：/)
  assert.match(calls.prompts[0].content[0].text, /修复登录失败问题/)
  assert.doesNotMatch(calls.prompts[0].content[0].text, /计划文档：/)
  assert.equal(JSON.stringify(calls.opened), JSON.stringify(['s2']))
})

test('/G：计划标题优先取第一个 H1，读取失败时回退文件名', async () => {
  const { source, calls } = createHarness({ planText: '# 归档会话标题缓存\n\n## 背景\n正文\n' })
  await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('task/foo/PLAN-foo.md', {}, [])
  assert.equal(calls.renames[0].title, 'G：归档会话标题缓存')
  assert.equal(calls.reads[0].id, 's1')
  assert.equal(calls.reads[0].path, '/repo/task/foo/PLAN-foo.md')
  assert.equal(JSON.stringify(calls.reads[0].range), JSON.stringify({ offset: 1, limit: 40 }))

  const fallback = createHarness({ readError: new Error('文件不可读') })
  await fallback.source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('task/foo/PLAN-foo.md', {}, [])
  assert.equal(fallback.calls.renames[0].title, 'G：PLAN-foo.md')
})

test('/G 空参数：默认读取最近 5 条消息并命中唯一计划', async () => {
  const { source, calls } = createHarness({
    entries: [
      userMessage('旧消息'),
      userMessage('再看 task/foo/PLAN-foo.md'),
      assistantMessage('收到'),
      userMessage('没有路径'),
      assistantMessage('准备执行')
    ],
    planText: '# 空参数最近计划\n'
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.dialogs.length, 0)
  assert.equal(calls.creates.length, 1)
  assert.equal(calls.renames[0].title, 'G：空参数最近计划')
  assert.equal(calls.reads[0].range.limit, 1)
  assert.equal(calls.reads[0].path, '/repo/task/foo/PLAN-foo.md')
})

test('/G 空参数：localStorage 自定义条数生效', async () => {
  const entries = [
    userMessage('看 /repo/task/a/PLAN-a.md'),
    userMessage('无关 1'),
    userMessage('无关 2'),
    userMessage('无关 3'),
    userMessage('无关 4'),
    userMessage('无关 5')
  ]
  const { source, calls } = createHarness({
    entries,
    localStorage: { 'dsh-workflow-shortcuts.recentMessages': '6' }
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 1)
})

test('/G 空参数：非法配置回退默认 5 条，并且只读取上限内的消息', async () => {
  const entries = [
    userMessage('看 /repo/task/a/PLAN-a.md'),
    userMessage('无关 1'),
    userMessage('无关 2'),
    userMessage('无关 3'),
    userMessage('无关 4'),
    userMessage('无关 5')
  ]
  const { source, calls } = createHarness({
    entries,
    localStorage: { 'dsh-workflow-shortcuts.recentMessages': 'abc' }
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(result.kind, 'error')
  assert.match(result.text, /最近 5 条消息未找到可读的 \.md 计划文档/)
  assert.equal(calls.creates.length, 0)
})

test('/G 空参数：Markdown 链接可识别并执行', async () => {
  const { source, calls } = createHarness({
    entries: [assistantMessage('计划已生成：[PLAN-b](/repo/task/b/PLAN-b.md)')]
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.match(calls.prompts[0].content[0].text, /\/repo\/task\/b\/PLAN-b\.md/)
})

test('/G 空参数：多个候选只弹一次选择框，选中后执行对应路径', async () => {
  const { source, calls } = createHarness({
    entries: [
      userMessage('看 /repo/task/a/PLAN-a.md'),
      assistantMessage('也可以看 [PLAN-b](/repo/task/b/PLAN-b.md)')
    ],
    onDialog(dialog) {
      assert.equal(calls.dialogs.length, 1)
      clickPlan(dialog, 0)
    }
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.dialogs.length, 1)
  assert.equal(calls.creates.length, 1)
  assert.match(calls.prompts[0].content[0].text, /\/repo\/task\/b\/PLAN-b\.md/)
})

test('/G 空参数：取消选择不创建会话', async () => {
  const { source, calls } = createHarness({
    entries: [
      userMessage('看 /repo/task/a/PLAN-a.md'),
      userMessage('看 /repo/task/b/PLAN-b.md')
    ],
    onDialog: clickCancel
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.dialogs.length, 1)
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.opened.length, 0)
})

test('/G 空参数：未命中或文件不可读均不创建会话', async () => {
  const missing = createHarness({ entries: [userMessage('这里没有计划')] })
  const missingResult = await missing.source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(missingResult.kind, 'error')
  assert.match(missingResult.text, /未找到可读的 \.md 计划文档/)
  assert.equal(missing.calls.reads.length, 0)
  assert.equal(missing.calls.creates.length, 0)

  const unreadable = createHarness({
    entries: [userMessage('看 /repo/task/a/PLAN-a.md')],
    unreadable: ['/repo/task/a/PLAN-a.md']
  })
  const unreadableResult = await unreadable.source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(unreadableResult.kind, 'error')
  assert.equal(unreadable.calls.creates.length, 0)
})

test('/G 空参数：排除 tool/system/developer 消息，按最近 N 条截断', async () => {
  const excluded = createHarness({
    entries: [
      { type: 'system/message', data: { message: { content: [{ type: 'text', text: '看 /repo/task/a/PLAN-a.md' }] } } },
      toolMessage('看 /repo/task/b/PLAN-b.md'),
      userMessage('普通消息')
    ]
  })
  const excludedResult = await excluded.source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(excludedResult.kind, 'error')
  assert.equal(excluded.calls.creates.length, 0)

  const limited = createHarness({
    entries: [
      userMessage('看 /repo/task/a/PLAN-a.md'),
      userMessage('无关 1'),
      userMessage('无关 2')
    ],
    localStorage: { 'dsh-workflow-shortcuts.recentMessages': '2' }
  })
  const limitedResult = await limited.source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(limitedResult.kind, 'error')
  assert.match(limitedResult.text, /最近 2 条消息/)
})

test('/G：只接受 .md，拒绝 http(s) 与 .markdown', async () => {
  const http = createHarness()
  const httpResult = await http.source.matchEnter({ sessionId: 's1' }, '/G', undefined, { attachments: 0 })
    .claim.submit('https://example.com/PLAN-a.md', {}, [])
  assert.equal(httpResult.kind, 'success')
  assert.equal(http.calls.creates.length, 1)
  assert.match(http.calls.prompts[0].content[0].text, /任务：/)

  const markdown = createHarness()
  const markdownResult = await markdown.source.matchSpace({ sessionId: 's1' }, '/G')
    .claim.submit('task/foo/PLAN-foo.markdown', {}, [])
  assert.equal(markdownResult.kind, 'success')
  assert.match(markdown.calls.prompts[0].content[0].text, /任务：/)
})

test('/G 空参数：真实事件包装形态解析工作区相对路径', async () => {
  const { source, calls } = createHarness({
    entries: [
      userMessage('旧消息'),
      wrappedMessage('assistant/message', '计划已生成：[PLAN-doc-audience-all-repos.md](PLAN-doc-audience-all-repos.md)')
    ],
    planText: '# 文档受众统一\n'
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.dialogs.length, 0)
  assert.equal(calls.creates.length, 1)
  assert.equal(calls.reads[0].id, 's1')
  assert.equal(calls.reads[0].path, '/repo/PLAN-doc-audience-all-repos.md')
  assert.equal(calls.renames[0].title, 'G：文档受众统一')
  assert.match(calls.prompts[0].content[0].text, /计划文档：\n\/repo\/PLAN-doc-audience-all-repos\.md/)
  assert.equal(JSON.stringify(calls.opened), JSON.stringify(['s2']))
})

test('/D：默认读取工作区附加要求文件并追加到任务之前', async () => {
  const overlay = '新想法先记到 doc/ideas.md；改代码前先说清影响面。'
  const { source, calls } = createHarness({
    files: { '/repo/.dsh/workflow-shortcuts/discussion.md': overlay }
  })
  await source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('记录新想法', {}, [])
  const prompt = calls.prompts[0].content[0].text
  assert.equal(calls.reads[0].id, 's1')
  assert.equal(calls.reads[0].path, '/repo/.dsh/workflow-shortcuts/discussion.md')
  assert.equal(calls.reads[0].range.limit, 200)
  assert.match(prompt, /^附加要求：$/m)
  assert.match(prompt, /新想法先记到 doc\/ideas\.md；改代码前先说清影响面。/)
  assert.ok(prompt.indexOf('附加要求：') < prompt.indexOf('任务：'))
  assert.equal(prompt.match(/^\d+\. /gm)?.length, 4)
})

test('/D：缺少附加要求文件或内容为空时不出现附加段落', async () => {
  const missing = createHarness()
  await missing.source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('正常讨论', {}, [])
  assert.doesNotMatch(missing.calls.prompts[0].content[0].text, /附加要求：/)

  const blank = createHarness({
    files: { '/repo/.dsh/workflow-shortcuts/discussion.md': '  \n\n  ' }
  })
  await blank.source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('空白要求', {}, [])
  assert.doesNotMatch(blank.calls.prompts[0].content[0].text, /附加要求：/)
})

test('/D：自定义相对路径生效，none 关闭且不读文件', async () => {
  const custom = createHarness({
    window: {
      __DSH_WORKFLOW_SHORTCUTS_CONFIG__: { discussionPromptFile: ' prompts/d.md ' }
    },
    files: {
      '/repo/prompts/d.md': '自定义讨论要求',
      '/repo/.dsh/workflow-shortcuts/discussion.md': '默认文件不应被读取'
    }
  })
  await custom.source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('自定义', {}, [])
  assert.equal(custom.calls.reads[0].path, '/repo/prompts/d.md')
  assert.match(custom.calls.prompts[0].content[0].text, /自定义讨论要求/)
  assert.doesNotMatch(custom.calls.prompts[0].content[0].text, /默认文件不应被读取/)

  const disabled = createHarness({
    window: {
      __DSH_WORKFLOW_SHORTCUTS_CONFIG__: { discussionPromptFile: 'NONE' }
    },
    files: { '/repo/.dsh/workflow-shortcuts/discussion.md': '不应出现' }
  })
  await disabled.source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('关闭', {}, [])
  assert.equal(disabled.calls.reads.length, 0)
  assert.doesNotMatch(disabled.calls.prompts[0].content[0].text, /不应出现|附加要求：/)
})

test('/G：执行提示词追加 execution 附加要求，且与 /D 文件互不影响', async () => {
  const { source, calls } = createHarness({
    files: {
      '/repo/.dsh/workflow-shortcuts/execution.md': '执行前先跑 npm test。',
      '/repo/.dsh/workflow-shortcuts/discussion.md': '讨论文件不应出现。'
    }
  })
  await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('修复登录问题', {}, [])
  const prompt = calls.prompts[0].content[0].text
  assert.match(prompt, /^附加要求：$/m)
  assert.match(prompt, /执行前先跑 npm test。/)
  assert.doesNotMatch(prompt, /讨论文件不应出现。/)
  assert.ok(prompt.indexOf('附加要求：') > prompt.indexOf('3. 完成后'))
})

test('/G：计划模式同样追加执行附加要求，超长内容截断', async () => {
  const { source, calls } = createHarness({
    planText: '# 登录改造\n',
    files: {
      '/repo/.dsh/workflow-shortcuts/execution.md': '甲'.repeat(9000)
    }
  })
  await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('task/PLAN-login.md', {}, [])
  const prompt = calls.prompts[0].content[0].text
  assert.match(prompt, /计划文档：\n\/repo\/task\/PLAN-login\.md/)
  assert.match(prompt, /附加要求：\n甲+/)
  assert.match(prompt, /已截断，超过 8000 字符/)
  assert.ok(prompt.length < 9000)
})

test('/end：先清 TODO 前缀，再以 stopActivity 归档当前会话', async () => {
  const { okSource, calls } = createHarness({ title: 'TODO：修复登录' })
  const outcome = await okSource.matchEnter({ sessionId: 's1' }, '/end', undefined, { attachments: 0 })
  const result = await outcome.claim.submit()
  assert.equal(result.kind, 'success')
  assert.equal(result.text, '已归档当前会话')
  assert.deepEqual(calls.renames, [{ id: 's1', title: '修复登录' }])
  assert.deepEqual(calls.archives, [{ sessionId: 's1', options: { stopActivity: true } }])
  assert.equal(calls.prompts.length, 0)
  assert.equal(calls.creates.length, 0)
})

test('/end：无 TODO 标记时不改名，直接归档', async () => {
  const { okSource, calls } = createHarness({ title: '修复登录' })
  const outcome = await okSource.matchSpace({ sessionId: 's1' }, '/end')
  const result = await outcome.claim.submit()
  assert.equal(result.kind, 'success')
  assert.equal(result.text, '已归档当前会话')
  assert.equal(calls.renames.length, 0)
  assert.deepEqual(calls.archives, [{ sessionId: 's1', options: { stopActivity: true } }])
})

test('/end：只匹配 /end，不影响 /D、/G', async () => {
  const { okSource } = createHarness()
  assert.equal(okSource.order, -1000)
  assert.equal(okSource.matchSpace({ sessionId: 's1' }, '/D'), undefined)
  assert.equal(await okSource.matchEnter({ sessionId: 's1' }, '/G 任务'), undefined)
  const rows = await okSource.candidates()
  assert.equal(JSON.stringify(rows.map((row) => row.label)), JSON.stringify(['/end']))
  assert.equal(rows[0].name, 'end')
})

test('/end：TODO D:、TODO C：前缀同样可清后归档', async () => {
  const d = createHarness({ title: 'TODO D: 写计划' })
  const dClaim = (await d.okSource.matchEnter({ sessionId: 's1' }, '/end', undefined, { attachments: 0 })).claim
  await dClaim.submit()
  assert.equal(d.calls.renames[0].title, 'D: 写计划')
  assert.equal(d.calls.archives.length, 1)

  const c = createHarness({ title: 'TODO C：查问题' })
  const cClaim = (await c.okSource.matchEnter({ sessionId: 's1' }, '/end', undefined, { attachments: 0 })).claim
  await cClaim.submit()
  assert.equal(c.calls.renames[0].title, 'C：查问题')
  assert.equal(c.calls.archives.length, 1)
})

test('/V：空白会话就地改名为 V：，不新建也不打开会话', async () => {
  const { source, calls } = createHarness()
  assert.equal(JSON.stringify(source.lexicon({ sessionId: 's1' })), JSON.stringify(['D', 'G', 'C', 'V', 'VP', 'L', 'Q', 'W', 'B', 'S']))
  const outcome = source.matchEnter({ sessionId: 's1' }, '/V 核验 guard 改动', undefined, { attachments: 0 })
  assert.equal(outcome.claim.token, '/V ')
  assert.equal(outcome.claim.hint, '[改动说明 | 快照 sha]')
  const result = await outcome.claim.submit('核验 guard 改动 快照：abc1234', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.renames.length, 1)
  assert.equal(calls.renames[0].id, 's1')
  assert.equal(calls.renames[0].title, 'V：核验 guard 改动')
  assert.equal(calls.prompts[0].id, 's1')
  assert.deepEqual(calls.opened, [])
  const prompt = calls.prompts[0].content[0].text
  assert.equal(prompt.split('\n')[0], 'You are a senior software testing expert.')
  assert.ok(prompt.split('\n').length <= 8, `核验提示词应 ≤8 行，实际 ${prompt.split('\n').length} 行`)
  assert.match(prompt, /只读核验会话/)
  assert.match(prompt, /^快照：abc1234$/m)
  assert.match(prompt, /只报告，不改代码/)
  assert.match(prompt, /报告格式：/)
  assert.match(prompt, /需要你执行/)
  assert.doesNotMatch(prompt, /默认 1 轮|verify-again/)
  assert.doesNotMatch(prompt, /最多 25 次|25 次|40 次/)
})

test('/V：空参数使用「核验改动」标题，文件附件直接报错', async () => {
  const { source, calls } = createHarness()
  const empty = await source.matchSpace({ sessionId: 's1' }, '/V').claim.submit('   ', {}, [])
  assert.equal(empty.kind, 'success')
  assert.equal(calls.renames[0].title, 'V：核验改动')
  const withAttachment = await source.matchSpace({ sessionId: 's1' }, '/V')
    .claim.submit('看下', {}, [{ type: 'file', receiptId: 'receipt-1' }])
  assert.equal(withAttachment.kind, 'error')
  assert.match(withAttachment.text, /^\/V 暂不支持文件附件/)
  assert.equal(calls.creates.length, 0)
})

test('/V：配置 verifyPromptFile 时把附加要求拼进提示词', async () => {
  const { source, calls } = createHarness({
    window: {
      __DSH_WORKFLOW_SHORTCUTS_CONFIG__: { verifyPromptFile: 'prompts/verify.md' }
    },
    files: { '/repo/prompts/verify.md': '附加：只看 lib/verify-mode.js' }
  })
  await source.matchSpace({ sessionId: 's1' }, '/V').claim.submit('核验预算', {}, [])
  const prompt = calls.prompts[0].content[0].text
  assert.match(prompt, /附加要求：/)
  assert.match(prompt, /只看 lib\/verify-mode\.js/)
})

test('/VP：空白会话就地改名 V：计划：，提示词不带快照', async () => {
  const { source, calls } = createHarness({ planText: '# 发布对齐\n' })
  const outcome = source.matchEnter(
    { sessionId: 's1' },
    '/VP /repo/task/a/PLAN-a.md 重点看回滚 快照：abc1234',
    undefined,
    { attachments: 0 }
  )
  assert.equal(outcome.claim.token, '/VP ')
  assert.equal(outcome.claim.hint, '[计划文档路径 | 空=最近消息选择]')
  const result = await outcome.claim.submit('/repo/task/a/PLAN-a.md 重点看回滚 快照：abc1234', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.renames.length, 1)
  assert.equal(calls.renames[0].id, 's1')
  assert.equal(calls.renames[0].title, 'V：计划：发布对齐')
  assert.equal(calls.prompts[0].id, 's1')
  assert.deepEqual(calls.opened, [])
  const prompt = calls.prompts[0].content[0].text
  assert.equal(prompt.split('\n')[0], 'You are a senior technical plan reviewer.')
  assert.ok(prompt.split('\n').length <= 8, `计划核验提示词应 ≤8 行，实际 ${prompt.split('\n').length} 行`)
  assert.match(prompt, /只读计划核验会话/)
  assert.match(prompt, /^计划文档：\/repo\/task\/a\/PLAN-a\.md$/m)
  assert.doesNotMatch(prompt, /\\n/)
  assert.match(prompt, /^核验重点：$/m)
  assert.match(prompt, /报告格式：/)
  assert.match(prompt, /阻断项/)
  assert.match(prompt, /需要你执行/)
  assert.match(prompt, /快照：<已省略>/)
  assert.doesNotMatch(prompt, /快照：abc1234/)
  assert.doesNotMatch(prompt, /默认 1 轮|verify-again/)
})

test('/VP 空参数：唯一候选自动使用，提示词只带路径不粘贴计划正文与原消息', async () => {
  const { source, calls } = createHarness({
    entries: [userMessage('看 /repo/task/a/PLAN-a.md 快照：deadbee'), assistantMessage('好')],
    planText: '# 唯一计划\n\n正文很长，不应出现在提示词里\n'
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/VP').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.dialogs.length, 0)
  assert.equal(calls.renames[0].title, 'V：计划：唯一计划')
  const prompt = calls.prompts[0].content[0].text
  assert.match(prompt, /^计划文档：\/repo\/task\/a\/PLAN-a\.md$/m)
  assert.doesNotMatch(prompt, /原始上下文/)
  assert.doesNotMatch(prompt, /正文很长/)
  assert.doesNotMatch(prompt, /看 \/repo/)
  assert.doesNotMatch(prompt, /deadbee/)
  assert.doesNotMatch(prompt, /快照：/)
})

test('/VP 空参数：多个候选弹出核验选择框，选中后使用对应路径', async () => {
  const { source, calls } = createHarness({
    entries: [
      userMessage('看 /repo/task/a/PLAN-a.md'),
      userMessage('也看 /repo/task/b/PLAN-b.md')
    ],
    files: {
      '/repo/task/a/PLAN-a.md': '# 计划A\n',
      '/repo/task/b/PLAN-b.md': '# 计划B\n'
    },
    onDialog(dialog) {
      assert.equal(calls.dialogs.length, 1)
      assert.equal(dialog.children[0].textContent, '选择要核验的计划文档')
      clickPlan(dialog, 1)
    }
  })
  const result = await source.matchSpace({ sessionId: 's1' }, '/VP').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.dialogs.length, 1)
  assert.equal(calls.creates.length, 0)
  assert.match(calls.prompts[0].content[0].text, /\/repo\/task\/a\/PLAN-a\.md/)
})

test('/VP 空参数：取消选择不创建会话；无候选直接报错', async () => {
  const cancelled = createHarness({
    entries: [
      userMessage('看 /repo/task/a/PLAN-a.md'),
      userMessage('也看 /repo/task/b/PLAN-b.md')
    ],
    onDialog: clickCancel
  })
  const cancelledResult = await cancelled.source.matchSpace({ sessionId: 's1' }, '/VP').claim.submit('', {}, [])
  assert.equal(cancelledResult.kind, 'success')
  assert.equal(cancelled.calls.dialogs.length, 1)
  assert.equal(cancelled.calls.creates.length, 0)
  assert.equal(cancelled.calls.opened.length, 0)

  const missing = createHarness({ entries: [userMessage('这里没有计划')] })
  const missingResult = await missing.source.matchSpace({ sessionId: 's1' }, '/VP').claim.submit('', {}, [])
  assert.equal(missingResult.kind, 'error')
  assert.match(missingResult.text, /最近 5 条消息未找到可读的 \.md 计划文档/)
  assert.equal(missing.calls.creates.length, 0)
})

test('/VP：不是计划路径时报错，不创建会话', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/VP').claim.submit('看看这个计划', {}, [])
  assert.equal(result.kind, 'error')
  assert.match(result.text, /未找到 \.md 计划文档路径/)
  assert.equal(calls.creates.length, 0)
})

test('/V：非空会话不改名、不新建，只发子会话派单提示词', async () => {
  const { source, calls } = createHarness({ blank: false })
  const result = await source.matchSpace({ sessionId: 's1' }, '/V')
    .claim.submit('核验 guard 改动 快照：abc1234', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.renames.length, 0)
  assert.deepEqual(calls.opened, [])
  assert.equal(calls.prompts.length, 1)
  assert.equal(calls.prompts[0].id, 's1')
  const prompt = calls.prompts[0].content[0].text
  assert.equal(
    prompt.split('\n')[0],
    'You are a senior software testing expert dispatching a read-only verification subagent.'
  )
  assert.match(prompt, /`subagent` 工具/)
  assert.match(prompt, /`V：核验改动`/)
  assert.match(prompt, /子会话提示词：/)
  assert.match(prompt, /^快照：abc1234$/m)
  assert.match(prompt, /只读核验会话/)
  assert.match(prompt, /不得自行在主会话核验/)
  // 外层说明 ≤8 行，内层提示词必须原样嵌入分隔线之间。
  assert.ok(prompt.split('子会话提示词：')[0].split('\n').length <= 8)
  const inner = prompt.split('子会话提示词：\n-----\n')[1].split('\n-----')[0]
  const blank = createHarness()
  await blank.source.matchSpace({ sessionId: 's1' }, '/V')
    .claim.submit('核验 guard 改动 快照：abc1234', {}, [])
  assert.equal(inner, blank.calls.prompts[0].content[0].text)
})

test('/VP：非空会话不改名、不新建，只发计划核验子会话派单提示词', async () => {
  const { source, calls } = createHarness({ blank: false, planText: '# 发布对齐\n' })
  const result = await source.matchSpace({ sessionId: 's1' }, '/VP')
    .claim.submit('/repo/task/a/PLAN-a.md 重点看回滚', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.renames.length, 0)
  assert.deepEqual(calls.opened, [])
  assert.equal(calls.prompts.length, 1)
  const prompt = calls.prompts[0].content[0].text
  assert.equal(
    prompt.split('\n')[0],
    'You are a senior technical plan reviewer dispatching a read-only plan-verification subagent.'
  )
  assert.match(prompt, /`V：计划核验`/)
  assert.match(prompt, /^计划文档：\/repo\/task\/a\/PLAN-a\.md$/m)
  assert.match(prompt, /只读计划核验会话/)
  assert.doesNotMatch(prompt, /快照：/)
  assert.ok(prompt.split('子会话提示词：')[0].split('\n').length <= 8)
  const inner = prompt.split('子会话提示词：\n-----\n')[1].split('\n-----')[0]
  const blank = createHarness({ planText: '# 发布对齐\n' })
  await blank.source.matchSpace({ sessionId: 's1' }, '/VP')
    .claim.submit('/repo/task/a/PLAN-a.md 重点看回滚', {}, [])
  assert.equal(inner, blank.calls.prompts[0].content[0].text)
})

test('/V、/VP：已带 V： 标题时拒绝嵌套核验，不改名也不发提示词', async () => {
  for (const [key, title] of [
    ['V', 'V：核验改动'],
    ['V', 'TODO：V：核验改动'],
    ['VP', 'V：计划：发布对齐']
  ]) {
    const { source, calls } = createHarness({ blank: false, title })
    const result = await source.matchSpace({ sessionId: 's1' }, `/${key}`).claim.submit('', {}, [])
    assert.equal(result.kind, 'error')
    assert.match(result.text, /只读核验会话/)
    assert.equal(calls.prompts.length, 0)
    assert.equal(calls.renames.length, 0)
    assert.equal(calls.creates.length, 0)
  }
})

test('/V、/VP：非空会话带图片时报错，提示新开空白会话', async () => {
  for (const key of ['V', 'VP']) {
    const { source, calls } = createHarness({ blank: false, planText: '# 发布对齐\n' })
    const result = await source.matchSpace({ sessionId: 's1' }, `/${key}`).claim.submit('核验', {}, [IMAGE])
    assert.equal(result.kind, 'error')
    assert.match(result.text, /已有内容/)
    assert.match(result.text, /请新开空白会话再带图片核验/)
    assert.equal(calls.prompts.length, 0)
    assert.equal(calls.renames.length, 0)
    assert.equal(calls.creates.length, 0)
  }
})

test('附件：/D、/G、/V、/VP 声明 attachments，/end 不声明', async () => {
  const { source, okSource } = createHarness()
  for (const token of ['/D 任务', '/G 任务', '/C 问题', '/V 核验', '/VP 计划']) {
    const outcome = source.matchEnter({ sessionId: 's1' }, token, undefined, { attachments: 2 })
    assert.equal(outcome.claim.attachments, true, token)
  }
  const end = await okSource.matchEnter({ sessionId: 's1' }, '/end', undefined, { attachments: 0 })
  assert.equal(end.claim.attachments, undefined)
})

test('/D：图片与文件按原顺序随讨论提示词发送，文本在最后', async () => {
  const { source, calls } = createHarness()
  const outcome = source.matchEnter({ sessionId: 's1' }, '/D 看下附件', undefined, { attachments: 2 })
  assert.equal(outcome.claim.attachments, true)
  const result = await outcome.claim.submit('看下附件', {}, [IMAGE, FILE])
  assert.equal(result.kind, 'success')
  assert.equal(calls.renames[0].title, 'D: 看下附件')
  assert.equal(calls.prompts.length, 1)
  const content = calls.prompts[0].content
  assert.equal(content.length, 3)
  assert.equal(JSON.stringify(content[0]), JSON.stringify(IMAGE))
  assert.equal(JSON.stringify(content[1]), JSON.stringify(FILE))
  assert.equal(content[2].type, 'text')
  assert.match(content[2].text, /^任务：\n看下附件$/m)
})

test('/D：仅附件不写文字时标题为 D: 新讨论，附件照常发送', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/D').claim.submit('', {}, [IMAGE])
  assert.equal(result.kind, 'success')
  assert.equal(calls.renames[0].title, 'D: 新讨论')
  const content = calls.prompts[0].content
  assert.equal(content.length, 2)
  assert.equal(JSON.stringify(content[0]), JSON.stringify(IMAGE))
  assert.equal(content[1].type, 'text')
  assert.match(content[1].text, /我还没想清楚/)
})

test('/G：图片附件随新会话首条消息发送，标题不变', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('修复登录', {}, [IMAGE])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 1)
  assert.equal(calls.renames[0].title, 'G：修复登录')
  const content = calls.prompts[0].content
  assert.equal(content.length, 2)
  assert.equal(JSON.stringify(content[0]), JSON.stringify(IMAGE))
  assert.equal(content[1].type, 'text')
  assert.match(content[1].text, /^任务：\n修复登录$/m)
})

test('/G：文件附件只报错，不创建会话也不发提示词', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/G').claim.submit('修复登录', {}, [IMAGE, FILE])
  assert.equal(result.kind, 'error')
  assert.match(result.text, /^\/G 暂不支持文件附件（文件回执只对当前会话有效）/)
  assert.match(result.text, /改用 \/D、\/C 在当前会话带文件；图片附件可以直接带。/)
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.prompts.length, 0)
  assert.equal(calls.renames.length, 0)
})

test('/V：图片附件随核验提示词发送', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/V').claim.submit('核验改动', {}, [IMAGE])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.renames[0].id, 's1')
  assert.equal(calls.renames[0].title, 'V：核验改动')
  const content = calls.prompts[0].content
  assert.equal(content.length, 2)
  assert.equal(JSON.stringify(content[0]), JSON.stringify(IMAGE))
  assert.match(content[1].text, /只读核验会话/)
})

test('/V：文件附件只报错，不创建会话', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/V').claim.submit('核验改动', {}, [FILE])
  assert.equal(result.kind, 'error')
  assert.match(result.text, /^\/V 暂不支持文件附件/)
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.prompts.length, 0)
})

test('/VP：图片附件随计划核验提示词发送', async () => {
  const { source, calls } = createHarness({ planText: '# 发布对齐\n' })
  const result = await source.matchSpace({ sessionId: 's1' }, '/VP')
    .claim.submit('/repo/task/a/PLAN-a.md', {}, [IMAGE])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.renames[0].id, 's1')
  assert.equal(calls.renames[0].title, 'V：计划：发布对齐')
  const content = calls.prompts[0].content
  assert.equal(content.length, 2)
  assert.equal(JSON.stringify(content[0]), JSON.stringify(IMAGE))
  assert.match(content[1].text, /只读计划核验会话/)
})

test('/VP：文件附件只报错，不创建会话', async () => {
  const { source, calls } = createHarness({ planText: '# 发布对齐\n' })
  const result = await source.matchSpace({ sessionId: 's1' }, '/VP')
    .claim.submit('/repo/task/a/PLAN-a.md', {}, [FILE])
  assert.equal(result.kind, 'error')
  assert.match(result.text, /^\/VP 暂不支持文件附件/)
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.prompts.length, 0)
})


test('/C：当前会话改名并发送问题处理提示词，不新建会话', async () => {
  const { source, calls } = createHarness()
  const outcome = await source.matchSpace({ sessionId: 's1' }, '/C')
  const result = await outcome.claim.submit('线上 502 报错，帮我查一下', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.creates.length, 0)
  assert.equal(JSON.stringify(calls.opened), JSON.stringify([]))
  assert.equal(calls.renames.length, 1)
  assert.equal(calls.renames[0].id, 's1')
  assert.equal(calls.renames[0].title, 'C：线上 502 报错，帮我查一下')
  assert.equal(calls.prompts[0].id, 's1')
  const prompt = calls.prompts[0].content[0].text
  assert.equal(prompt.split('\n')[0], 'You are a senior software troubleshooting expert.')
  assert.equal(prompt.split('\n')[1], '')
  assert.equal(prompt.match(/^\d+\. /gm)?.length, 4)
  assert.match(prompt, /先查证再下结论/)
  assert.match(prompt, /生产\/共享环境只读诊断/)
  assert.match(prompt, /不写 PLAN-\*\.md/)
  assert.match(prompt, /任务：\n线上 502 报错，帮我查一下$/)
})

test('/C：空参数标题为 C：查问题，并先提问补全信息', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/C').claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.renames[0].title, 'C：查问题')
  assert.match(calls.prompts[0].content[0].text, /请先通过提问帮我确认现象、环境与范围/)
})

test('/C：转发图片与文件附件，文本在最后', async () => {
  const { source, calls } = createHarness()
  const result = await source.matchSpace({ sessionId: 's1' }, '/C')
    .claim.submit('看下这个报错', {}, [IMAGE, FILE])
  assert.equal(result.kind, 'success')
  const content = calls.prompts[0].content
  assert.equal(content.length, 3)
  assert.equal(JSON.stringify(content[0]), JSON.stringify(IMAGE))
  assert.equal(JSON.stringify(content[1]), JSON.stringify(FILE))
  assert.match(content[2].text, /任务：\n看下这个报错$/)
})

test('/C：附加要求 check.md 在任务之前，none 关闭且不读文件', async () => {
  const overlay = '先确认影响面，再动数据。'
  const withOverlay = createHarness({
    files: { '/repo/.dsh/workflow-shortcuts/check.md': overlay }
  })
  await withOverlay.source.matchSpace({ sessionId: 's1' }, '/C').claim.submit('排查超时', {}, [])
  const prompt = withOverlay.calls.prompts[0].content[0].text
  assert.equal(withOverlay.calls.reads[0].path, '/repo/.dsh/workflow-shortcuts/check.md')
  assert.match(prompt, /^附加要求：$/m)
  assert.match(prompt, /先确认影响面，再动数据。/)
  assert.ok(prompt.indexOf('附加要求：') < prompt.indexOf('任务：'))

  const disabled = createHarness({
    window: { __DSH_WORKFLOW_SHORTCUTS_CONFIG__: { checkPromptFile: 'off' } },
    files: { '/repo/.dsh/workflow-shortcuts/check.md': '不应出现' }
  })
  await disabled.source.matchSpace({ sessionId: 's1' }, '/C').claim.submit('排查超时', {}, [])
  assert.equal(disabled.calls.reads.length, 0)
  assert.doesNotMatch(disabled.calls.prompts[0].content[0].text, /不应出现|附加要求：/)
})

test('/C：V：只读核验会话下拒绝执行且不改标题、不发提示词', async () => {
  for (const title of ['V：核验改动', 'TODO：V：核验改动', 'TODO: V：核验改动']) {
    const { source, calls } = createHarness({ title })
    const result = await source.matchSpace({ sessionId: 's1' }, '/C').claim.submit('查问题', {}, [])
    assert.equal(result.kind, 'error')
    assert.match(result.text, /只读核验会话/)
    assert.equal(calls.renames.length, 0)
    assert.equal(calls.prompts.length, 0)
  }
})

test('/C：普通会话与 D：、G： 标题不受只读检查影响', async () => {
  for (const title of ['D: 讨论', 'G：执行', 'TODO C：旧问题']) {
    const { source, calls } = createHarness({ title })
    const result = await source.matchSpace({ sessionId: 's1' }, '/C').claim.submit('继续查', {}, [])
    assert.equal(result.kind, 'success')
    assert.equal(calls.renames.length, 1)
  }
})

// ---------- /P 常用 prompt 库 ----------

const PROMPTS_KEY = 'dsh-workflow-shortcuts.prompts'

function promptRows(dialog) {
  return dialog.children[1].children
}

function clickPromptSend(dialog, index) {
  promptRows(dialog)[index].children[0].listeners.click[0]()
}

function clickPromptDelete(dialog, index) {
  promptRows(dialog)[index].children[1].listeners.click[0]()
}

function storedPrompts(harness) {
  return JSON.parse(harness.storage[PROMPTS_KEY] ?? '{}')
}

test('/P：注册独立输入源，matchEnter 只认 /P，onPick 点选填文本', async () => {
  const { pSource } = createHarness()
  assert.equal(pSource.order, -999)
  const rows = await pSource.candidates({ sessionId: 's1' }, { query: '', signal: { aborted: false } })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].name, 'P')
  assert.equal(rows[0].label, '/P')
  assert.equal(pSource.matchSpace, undefined)
  const enter = await pSource.matchEnter({ sessionId: 's1' }, '/P add 代码审查 先跑测试')
  assert.equal(enter.claim.token, '/P ')
  assert.equal(enter.claim.attachments, undefined)
  assert.equal(await pSource.matchEnter({ sessionId: 's1' }, '/D 任务'), undefined)
})

test('/P：候选列出已存 prompt 名称并按 query 过滤', async () => {
  const { pSource, storage } = createHarness()
  storage[PROMPTS_KEY] = JSON.stringify({ 代码审查: '请先跑 npm test', 复盘: '今天做对了什么' })
  const all = await pSource.candidates({ sessionId: 's1' }, { query: '', signal: { aborted: false } })
  assert.equal(all.length, 3)
  assert.equal(all[0].name, 'P')
  assert.equal(all[1].name, '代码审查')
  assert.equal(all[2].name, '复盘')
  assert.equal(all[1].description, '请先跑 npm test')
  const hit = await pSource.candidates({ sessionId: 's1' }, { query: '审查', signal: { aborted: false } })
  assert.equal(hit.length, 2)
  assert.equal(hit[0].name, 'P')
  assert.equal(hit[1].name, '代码审查')
  const none = await pSource.candidates({ sessionId: 's1' }, { query: '不存在的名称', signal: { aborted: false } })
  assert.equal(none.length, 1)
  assert.equal(none[0].name, 'P')
})

test('/P：onPick 点选已存名称填 /P 名称 文本，点选命令行填 /P ', async () => {
  const { pSource, storage } = createHarness()
  storage[PROMPTS_KEY] = JSON.stringify({ 代码审查: '请先跑 npm test' })
  const saved = await pSource.candidates({ sessionId: 's1' }, { query: '', signal: { aborted: false } })
  const picked = pSource.onPick({ candidate: saved[1], session: { sessionId: 's1' }, position: 'leading', via: 'menu', action: 'pick', span: { start: 0, end: 2 } })
  assert.equal(picked.text, '/P 代码审查 ')
  assert.equal(picked.claim, undefined)
  const cmd = await pSource.candidates({ sessionId: 's1' }, { query: '', signal: { aborted: false } })
  const pickedCmd = pSource.onPick({ candidate: cmd[0], session: { sessionId: 's1' }, position: 'leading', via: 'menu', action: 'pick', span: { start: 0, end: 2 } })
  assert.equal(pickedCmd.text, '/P ')
})

test('/P：add 保存后可从 localStorage 读回', async () => {
  const { pSource, calls, storage } = createHarness()
  const result = await (await pSource.matchEnter({ sessionId: 's1' }, '/P add 代码审查 请先跑 npm test 再改代码')).claim.submit('add 代码审查 请先跑 npm test 再改代码', {}, [])
  assert.equal(result.kind, 'success')
  assert.match(result.text, /已保存 prompt「代码审查」/)
  assert.deepEqual(storedPrompts({ storage }), { 代码审查: '请先跑 npm test 再改代码' })
  assert.equal(calls.prompts.length, 0)
  assert.equal(calls.renames.length, 0)
})

test('/P：同名覆盖并提示，内容更新', async () => {
  const { pSource, storage } = createHarness({
    localStorage: { [PROMPTS_KEY]: JSON.stringify({ 代码审查: '旧内容' }) }
  })
  const result = await (await pSource.matchEnter({ sessionId: 's1' }, '/P add 代码审查 新内容')).claim.submit('add 代码审查 新内容', {}, [])
  assert.equal(result.kind, 'success')
  assert.match(result.text, /已覆盖同名 prompt「代码审查」/)
  assert.deepEqual(storedPrompts({ storage }), { 代码审查: '新内容' })
})

test('/P：del 删除已存条目', async () => {
  const { pSource, storage } = createHarness({
    localStorage: { [PROMPTS_KEY]: JSON.stringify({ 代码审查: '内容' }) }
  })
  const result = await (await pSource.matchEnter({ sessionId: 's1' }, '/P del 代码审查')).claim.submit('del 代码审查', {}, [])
  assert.equal(result.kind, 'success')
  assert.deepEqual(storedPrompts({ storage }), {})
})

test('/P：空内容、空名称、名称超长、内置命令名均报错', async () => {
  const { pSource } = createHarness()
  const claim = (await pSource.matchEnter({ sessionId: 's1' }, '/P')).claim
  for (const args of ['add 空内容', 'add ', 'del', 'add d 内容', 'add P 内容', 'add end 内容', 'add vP 内容']) {
    const result = await claim.submit(args, {}, [])
    assert.equal(result.kind, 'error', args)
  }
  const longName = 'a'.repeat(31)
  const longResult = await claim.submit(`add ${longName} 内容`, {}, [])
  assert.equal(longResult.kind, 'error')
  assert.match(longResult.text, /名称最长 30 个字符/)
})

test('/P：内容超 4000 字符报错；50 条达上限报错，覆盖不占上限', async () => {
  const { pSource } = createHarness()
  const claim = (await pSource.matchEnter({ sessionId: 's1' }, '/P')).claim
  const longContent = 'x'.repeat(4001)
  const longResult = await claim.submit(`add 超长 ${longContent}`, {}, [])
  assert.equal(longResult.kind, 'error')
  assert.match(longResult.text, /超过 4000 字符上限/)
  const full = {}
  for (let i = 0; i < 50; i += 1) full[`名称${i}`] = '内容'
  const { pSource: capped, storage } = createHarness({ localStorage: { [PROMPTS_KEY]: JSON.stringify(full) } })
  const cappedClaim = (await capped.matchEnter({ sessionId: 's1' }, '/P')).claim
  const overResult = await cappedClaim.submit('add 新名字 内容', {}, [])
  assert.equal(overResult.kind, 'error')
  assert.match(overResult.text, /已存 50 条 prompt 达上限/)
  const overwrite = await cappedClaim.submit('add 名称0 覆盖内容', {}, [])
  assert.equal(overwrite.kind, 'success')
  assert.deepEqual(storedPrompts({ storage }), { ...full, 名称0: '覆盖内容' })
})

test('/P：名称发送内容且不改标题、不新建会话', async () => {
  const { pSource, calls } = createHarness({
    localStorage: { [PROMPTS_KEY]: JSON.stringify({ 代码审查: '请先跑 npm test 再改代码' }) }
  })
  const result = await (await pSource.matchEnter({ sessionId: 's1' }, '/P 代码审查')).claim.submit('代码审查', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.prompts.length, 1)
  assert.equal(calls.prompts[0].id, 's1')
  assert.equal(calls.prompts[0].content[0].text, '请先跑 npm test 再改代码')
  assert.equal(calls.renames.length, 0)
  assert.equal(calls.creates.length, 0)
  assert.equal(calls.opened.length, 0)
})

test('/P：未知名称报错', async () => {
  const { pSource, calls } = createHarness()
  const result = await (await pSource.matchEnter({ sessionId: 's1' }, '/P 没有这个')).claim.submit('没有这个', {}, [])
  assert.equal(result.kind, 'error')
  assert.match(result.text, /未找到 prompt「没有这个」/)
  assert.equal(calls.prompts.length, 0)
})

test('/P 空参：弹框点选即发送保存内容', async () => {
  const { pSource, calls } = createHarness({
    localStorage: { [PROMPTS_KEY]: JSON.stringify({ 代码审查: '先跑 npm test' }) },
    onDialog(dialog) {
      assert.equal(promptRows(dialog).length, 1)
      assert.equal(promptRows(dialog)[0].children[0].textContent, '发送：代码审查')
      clickPromptSend(dialog, 0)
    }
  })
  const result = await (await pSource.matchEnter({ sessionId: 's1' }, '/P ')).claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.prompts.length, 1)
  assert.equal(calls.prompts[0].content[0].text, '先跑 npm test')
  assert.equal(calls.renames.length, 0)
})

test('/P 空参：弹框删除条目后列表刷新，取消不发提示词', async () => {
  let dialog
  const { pSource, calls, storage } = createHarness({
    localStorage: { [PROMPTS_KEY]: JSON.stringify({ a: '内容甲', b: '内容乙' }) },
    onDialog(d) { dialog = d }
  })
  const pending = (await pSource.matchEnter({ sessionId: 's1' }, '/P')).claim.submit('', {}, [])
  const rows = promptRows(dialog)
  assert.equal(rows.length, 2)
  clickPromptDelete(dialog, 0)
  assert.deepEqual(storedPrompts({ storage }), { b: '内容乙' })
  assert.equal(promptRows(dialog).length, 1)
  dialog.children[2].listeners.click[0]()
  const result = await pending
  assert.equal(result.kind, 'success')
  assert.equal(calls.prompts.length, 0)
})

test('/P 空参：弹框取消不发提示词', async () => {
  const { pSource, calls } = createHarness({
    localStorage: { [PROMPTS_KEY]: JSON.stringify({ a: '内容甲' }) },
    onDialog(dialog) { dialog.children[2].listeners.click[0]() }
  })
  const result = await (await pSource.matchEnter({ sessionId: 's1' }, '/P ')).claim.submit('', {}, [])
  assert.equal(result.kind, 'success')
  assert.equal(calls.prompts.length, 0)
})

test('/P：JSON 损坏回退空库，弹框提示空库，add 可重新写入', async () => {
  const { pSource, calls, storage } = createHarness({
    localStorage: { [PROMPTS_KEY]: '不是 JSON{{' },
    onDialog(dialog) {
      assert.match(promptRows(dialog)[0].textContent, /还没有保存的 prompt/)
      dialog.children[2].listeners.click[0]()
    }
  })
  const empty = await (await pSource.matchEnter({ sessionId: 's1' }, '/P ')).claim.submit('', {}, [])
  assert.equal(empty.kind, 'success')
  assert.equal(calls.prompts.length, 0)
  const add = await (await pSource.matchEnter({ sessionId: 's1' }, '/P add 新名字 内容')).claim.submit('add 新名字 内容', {}, [])
  assert.equal(add.kind, 'success')
  assert.deepEqual(storedPrompts({ storage }), { 新名字: '内容' })
})

test('/P：localStorage 读取抛错回退空库；写入抛错报保存失败', async () => {
  const { pSource, storage } = createHarness({ localStorageGetItemError: new Error('denied') })
  const use = await (await pSource.matchEnter({ sessionId: 's1' }, '/P 已有名字')).claim.submit('已有名字', {}, [])
  assert.equal(use.kind, 'error')
  assert.match(use.text, /未找到 prompt「已有名字」/)
  const { pSource: writeBroken } = createHarness({ localStorageSetItemError: new Error('quota') })
  const add = await (await writeBroken.matchEnter({ sessionId: 's1' }, '/P add 新名字 内容')).claim.submit('add 新名字 内容', {}, [])
  assert.equal(add.kind, 'error')
  assert.match(add.text, /保存失败/)
})

test('/P：子代理会话不提供候选', async () => {
  const { pSource } = createHarness({ subagent: true })
  const rows = await pSource.candidates({ sessionId: 's1' }, { query: '', signal: { aborted: false } })
  assert.equal(rows.length, 0)
})

test('学习与实践提示在当前会话发送，保留附件、标题与参数', async () => {
  for (const [key, expected] of Object.entries({ L: '原理', Q: '一次只问一道题', W: '待决策', B: '付费', S: '听众' })) {
    const { source, calls } = createHarness()
    const session = { sessionId: 's1' }
    const token = '/' + key
    assert.equal(source.matchEnter(session, token + 'x'), undefined)
    const claim = source.matchSpace(session, token).claim
    const args = '输入示例\n保留第二行'
    const file = { type: 'file', name: 'test.md' }
    assert.equal((await claim.submit(args, {}, [file])).kind, 'success')
    assert.equal(calls.prompts[0].id, 's1')
    assert.equal(calls.prompts[0].content[0].name, file.name)
    const text = calls.prompts[0].content[1].text
    assert.ok(text.includes(expected) && text.includes(args))
    await source.matchEnter(session, token).claim.submit('', {}, [])
    assert.match(calls.prompts[1].content[0].text, /当前会话/)
    assert.equal(calls.renames.length + calls.creates.length + calls.opened.length, 0)
  }
})

test('/G：0.4 同目录多工作区按会话归属派单，目录不匹配时拒绝', async () => {
  for (const path of ['/repo', '/other']) {
    const { source, calls } = createHarness({
      items: [
        { workspaceId:'wrong', path:'/repo', sessionIds:[], defaultEnvironmentId:'e1' },
        { workspaceId:'right', sessionIds:['s1'], defaultEnvironmentId:'e2' },
      ],
      environments: [{environmentId:'e2', resources:[{kind:'dir',path}]}],
    })
    const result=await source.matchSpace({sessionId:'s1'}, '/G').claim.submit('检查工作区',{},[])
    if (path === '/repo') {
      assert.equal(result.kind,'success')
      assert.equal(calls.creates[0].workspaceId,'right')
    } else {
      assert.equal(calls.creates.length,0)
    }
  }
})
