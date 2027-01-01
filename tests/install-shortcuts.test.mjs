import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const installer = join(repoRoot, 'scripts', 'install-shortcuts.sh')

function fixture(t, config = '# user comment\nmodel = "gpt-test"\n') {
  const root = mkdtempSync(join(repoRoot, '.install-shortcuts-test-'))
  const home = join(root, 'home')
  const codexHome = join(home, '.codex')
  for (const dir of [
    join(home, '.trae-cn', 'commands'),
    join(home, '.claude', 'commands'),
    codexHome
  ]) mkdirSync(dir, { recursive: true })
  const configPath = join(codexHome, 'config.toml')
  writeFileSync(configPath, config)
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return { home, codexHome, configPath }
}

function install(home, codexHome, ...args) {
  return spawnSync('bash', [installer, ...args], {
    cwd: repoRoot,
    env: { ...process.env, HOME: home, CODEX_HOME: codexHome },
    encoding: 'utf8'
  })
}

function presets(configPath) {
  const result = spawnSync('python3', [
    '-c',
    'import json,sys,tomllib; print(json.dumps(tomllib.load(open(sys.argv[1], "rb")).get("tui", {}).get("presets", {})))',
    configPath
  ], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

test('安装器统一落盘三端，并保留 Codex 原有配置与 preset', (t) => {
  const { home, codexHome, configPath } = fixture(t, `# user comment
model = "gpt-test"

[tui]
raw_output_mode = true

[tui.presets.9]
input = "keep me"
label = "mine"
`)
  const result = install(home, codexHome)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(existsSync(join(home, '.trae-cn', 'commands', 'gg.md')), true)
  assert.equal(existsSync(join(home, '.claude', 'commands', 'gg.md')), true)

  const content = readFileSync(configPath, 'utf8')
  assert.match(content, /# user comment/)
  const values = presets(configPath)
  assert.deepEqual(Object.keys(values).sort(), ['1', '2', '3', '4', '5', '6', '9'])
  assert.equal(values['9'].input, 'keep me')
  assert.deepEqual(
    Object.fromEntries(['1', '2', '3', '4', '5', '6'].map((slot) => [slot, values[slot].label])),
    { 1: 'dd', 2: 'gg', 3: 'cc', 4: 'vv', 5: 'vvp', 6: 'up' }
  )
  assert.match(values['2'].input, /当前工作区/)
  assert.match(values['2'].input, /下一轮提供/)
  for (const slot of ['1', '2', '3', '4', '5', '6']) {
    assert.doesNotMatch(values[slot].input, /\{cwd\}|\{planPath\}|\{instruction\}|\{snapshot\}|\{scope\}|\{focus\}|\$ARGUMENTS/)
    assert.doesNotMatch(values[slot].input, /^description:/m)
  }
})

test('Codex presets 重复执行幂等，不重复备份', (t) => {
  const { home, codexHome, configPath } = fixture(t)
  const first = install(home, codexHome)
  assert.equal(first.status, 0, first.stderr)
  const before = readFileSync(configPath, 'utf8')
  const backups = readdirSync(codexHome).filter((name) => name.startsWith('config.toml.bak-'))
  assert.equal(backups.length, 1)

  const second = install(home, codexHome)
  assert.equal(second.status, 0, second.stderr)
  assert.match(second.stdout, /\[codex\].*已是最新/)
  assert.equal(readFileSync(configPath, 'utf8'), before)
  assert.deepEqual(
    readdirSync(codexHome).filter((name) => name.startsWith('config.toml.bak-')),
    backups
  )
})

test('dry-run 不写 Codex 配置，也不落盘命令文件', (t) => {
  const { home, codexHome, configPath } = fixture(t)
  const before = readFileSync(configPath, 'utf8')
  const result = install(home, codexHome, '--dry-run')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /\[codex\].*dry-run/)
  assert.equal(readFileSync(configPath, 'utf8'), before)
  assert.equal(existsSync(join(home, '.trae-cn', 'commands', 'gg.md')), false)
  assert.equal(readdirSync(codexHome).some((name) => name.startsWith('config.toml.bak-')), false)
})

test('Codex 默认槽位被占用或配置损坏时跳过且不覆盖', async (t) => {
  await t.test('槽位被占用', (t) => {
    const original = `[tui.presets.1]
input = "keep me"
`
    const { home, codexHome, configPath } = fixture(t, original)
    const result = install(home, codexHome)
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /\[codex\].*槽位.*跳过/)
    assert.equal(readFileSync(configPath, 'utf8'), original)
  })

  await t.test('TOML 无法解析', (t) => {
    const original = '[broken\n'
    const { home, codexHome, configPath } = fixture(t, original)
    const result = install(home, codexHome)
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /\[codex\].*无法解析.*跳过/)
    assert.equal(readFileSync(configPath, 'utf8'), original)
  })
})

test('安装器落盘 Codex skills，桌面端 $ 调用', (t) => {
  const { home, codexHome } = fixture(t)
  const result = install(home, codexHome)
  assert.equal(result.status, 0, result.stderr)

  for (const name of ['dd', 'gg', 'cc', 'vv', 'vvp', 'up']) {
    const skillPath = join(codexHome, 'skills', name, 'SKILL.md')
    assert.equal(existsSync(skillPath), true, skillPath)
    const content = readFileSync(skillPath, 'utf8')
    assert.match(content, new RegExp(`^---\\nname: ${name}\\n`))
    assert.match(content, /^description: .+$/m)
    assert.doesNotMatch(content, /\{cwd\}|\{planPath\}|\{instruction\}|\{snapshot\}|\{scope\}|\{focus\}|\$ARGUMENTS/)
    assert.doesNotMatch(content, /^description: "按计划/m)
  }
  assert.match(readFileSync(join(codexHome, 'skills', 'gg', 'SKILL.md'), 'utf8'), /当前工作区/)
})

test('Codex skills 重复执行幂等，不重复备份', (t) => {
  const { home, codexHome } = fixture(t)
  const first = install(home, codexHome)
  assert.equal(first.status, 0, first.stderr)
  const before = readFileSync(join(codexHome, 'skills', 'gg', 'SKILL.md'), 'utf8')
  const backups = readdirSync(join(codexHome, 'skills', 'gg'))
    .filter((name) => name.startsWith('SKILL.md.bak-'))
  assert.equal(backups.length, 0)

  const second = install(home, codexHome)
  assert.equal(second.status, 0, second.stderr)
  assert.match(second.stdout, /\[codexSkills\].*已是最新/)
  assert.equal(readFileSync(join(codexHome, 'skills', 'gg', 'SKILL.md'), 'utf8'), before)
})

test('dry-run 不写 Codex skills', (t) => {
  const { home, codexHome } = fixture(t)
  const result = install(home, codexHome, '--dry-run')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /\[codexSkills\].*dry-run/)
  assert.equal(existsSync(join(codexHome, 'skills', 'gg', 'SKILL.md')), false)
})

test('Codex skills 目录被未知技能占用时跳过', (t) => {
  const { home, codexHome } = fixture(t)
  const foreign = join(codexHome, 'skills', 'gg')
  mkdirSync(join(foreign, 'agents'), { recursive: true })
  writeFileSync(join(foreign, 'agents', 'openai.yaml'), 'interface: {}\n')

  const result = install(home, codexHome)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /\[codexSkills\].*gg.*跳过/)
  assert.equal(existsSync(join(foreign, 'SKILL.md')), false)
})
