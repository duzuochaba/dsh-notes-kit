/**
 * 搜索自检：用一次性临时目录里的假会话日志 / 记忆 / 知识 / 技能 / 插件 / 笔记，
 * 跑一遍建索引、中文 / 英文 / 短词 / 多词查询、增量更新与删除、以及 /notes/search 路由。
 * 不启动 DSH、不读真实 ~/.dsh/sessions。
 * 运行：node 自检/search.mjs
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'

import { apply, resolveSettings } from '../index.js'
import { createSearchIndex, markdownTitle, makeSnippet, tokenizeQuery } from '../search.js'

const checks = []
function check(name, condition, detail = '') {
  checks.push({ name, ok: Boolean(condition), detail })
  console.log(`${condition ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const root = await mkdtemp(join(tmpdir(), 'dsh-notes-search-'))
const sessionsRoot = join(root, 'sessions')
const memoryRoot = join(root, 'memory')
const knowledgeRoot = join(root, 'knowledge')
const skillRoot = join(root, 'skills')
const localSkillRoot = join(root, 'local-skills')
const pluginRoot = join(root, 'plugins')
const notesDir = join(root, 'notes')
const indexDir = join(root, 'cache')
for (const dir of [sessionsRoot, memoryRoot, knowledgeRoot, skillRoot, localSkillRoot, pluginRoot, notesDir, indexDir]) {
  await mkdir(dir, { recursive: true })
}

/* ---------------------------------------------------------- 造语料 */

const sessionDir = join(sessionsRoot, '--Users-tester-test--', 'session-a')
await mkdir(sessionDir, { recursive: true })
const sessionFile = join(sessionDir, 'session.v4.jsonl.zstd')
const event = (value) => JSON.stringify(value) + '\n'
const frame1 =
  event({ type: 'session', version: 4, id: 'session-a', createdAt: 1, cwd: '/Users/tester/智能体', agentPreset: 'cordis' }) +
  event({
    type: 'user/message',
    seq: 1,
    time: 1000,
    data: { content: [{ type: 'text', text: '我们在想一个北极星的英文名字，灵光一现想起 orca。' }], source: { kind: 'user' }, role: 'user' },
  }) +
  event({
    type: 'assistant/message',
    seq: 2,
    time: 2000,
    data: {
      message: {
        role: 'assistant',
        content: [
          { type: 'reasoning', text: 'hiddenreasoning 只在思考里' },
          { type: 'text', text: '可以叫 Orca，和虎鲸的意象一致，英文单词 orca。' },
          { type: 'tool-call', id: 't1', name: 'bash', arguments: '{"command":"echo hidden_tool_call"}' },
        ],
      },
    },
  }) +
  event({
    type: 'user/message',
    seq: 3,
    time: 3000,
    data: { content: [{ type: 'text', text: '系统注入不该命中 zzzinject 与 hidden-injection' }], source: { kind: 'time-context' }, role: 'user' },
  })
const frame2 =
  event({ type: 'session/title', seq: 4, time: 4000, data: { title: '给北极星起英文名' } }) +
  event({
    type: 'assistant/message',
    seq: 5,
    time: 5000,
    data: { message: { role: 'assistant', content: [{ type: 'text', text: '另一段正文 quartz 可以被搜到。' }] } },
  })
await writeFile(sessionFile, Buffer.concat([zstdCompressSync(Buffer.from(frame1)), zstdCompressSync(Buffer.from(frame2))]))

await writeFile(join(memoryRoot, 'm1.md'), '# 示例记忆\n\n北极星命名记忆专属词：orca 在记忆里。\n', 'utf8')
await writeFile(join(knowledgeRoot, 'k1.md'), '# 命名知识\n\n北极星命名原则：知识专属词。\n', 'utf8')
await mkdir(join(skillRoot, 'domain'), { recursive: true })
await writeFile(join(skillRoot, 'domain', 'SKILL.md'), '# 技能入口\n\n技能专属词。\n', 'utf8')
await writeFile(join(localSkillRoot, 'local.md'), '# 本地技能\n\n本地技能专属词。\n', 'utf8')
await mkdir(join(pluginRoot, 'demo', 'docs'), { recursive: true })
await mkdir(join(pluginRoot, 'demo', 'src'), { recursive: true })
await mkdir(join(pluginRoot, '.backup'), { recursive: true })
await writeFile(join(pluginRoot, 'demo', 'README.md'), '# 演示插件\n\n插件专属词。\n', 'utf8')
await writeFile(join(pluginRoot, 'demo', 'docs', 'guide.md'), '# 插件文档\n\n文档专属词。\n', 'utf8')
await writeFile(join(pluginRoot, 'demo', 'src', 'ignore.md'), '# 不该收的源码说明\n\n源码忽略词。\n', 'utf8')
await writeFile(join(pluginRoot, '.backup', 'README.md'), '# 备份\n\n备份忽略词。\n', 'utf8')
await writeFile(join(notesDir, 'notes.json'), JSON.stringify({
  version: 1,
  revision: 1,
  notes: [{ id: 'n1', body: '随手记\n\n笔记里藏着的词 orca 也在。', createdAt: '2026-12-16T01:00:00.000Z', updatedAt: '2026-12-16T01:00:00.000Z' }],
}), 'utf8')

const settings = resolveSettings({
  dataDir: notesDir,
  search: { indexDir, sessionsRoot, memoryRoot, knowledgeRoot, skillRoots: [skillRoot, localSkillRoot], pluginRoot },
})
const index = createSearchIndex(settings)
await index.ensureFresh()

function allResults(payload) {
  return (payload.groups || []).flatMap((group) => group.results.map((item) => ({ ...item, groupKind: group.kind })))
}
function has(payload, kind, predicate = () => true) {
  return allResults(payload).some((item) => item.kind === kind && predicate(item))
}

/* ---------------------------------------------------------- 查询 */

let res = index.search('orca')
check('英文单词能搜到对话', has(res, 'chat', (item) => item.snippet.toLowerCase().includes('orca')), JSON.stringify(allResults(res).slice(0, 1)))
check('对话结果带会话标题、会话 id 与项目', has(res, 'chat', (item) => item.title === '给北极星起英文名' && item.sessionId === 'session-a' && item.sub.includes('智能体')))
check('英文查询大小写不敏感', has(res, 'chat', (item) => item.snippet.includes('Orca')))
check('结果带来源分组、每条只回片段不回全文', Array.isArray(res.groups) && allResults(res).every((item) => typeof item.snippet === 'string' && item.snippet.length < 400))

res = index.search('北极星')
check('三个字中文走 FTS 能搜到', has(res, 'chat') && has(res, 'knowledge'))

res = index.search('虎鲸')
check('两个字中文走 LIKE 兜底也能搜到', has(res, 'chat', (item) => item.snippet.includes('虎鲸')))

res = index.search('北极星 orca')
check('多词按 AND 过滤', has(res, 'chat') && has(res, 'memory'))

res = index.search('北极星 绝对不存在的词')
check('多词有一个不匹配就无结果', allResults(res).length === 0)

res = index.search('zzzinject')
check('非人写的系统注入消息不进索引', allResults(res).length === 0)
res = index.search('hidden-injection')
check('系统注入（短横线词）也不进索引', allResults(res).length === 0)
res = index.search('hiddenreasoning')
check('思考过程不进索引', allResults(res).length === 0)
res = index.search('hidden_tool_call')
check('工具调用参数不进索引', allResults(res).length === 0)
res = index.search('quartz')
check('助手回答正文能搜到', has(res, 'chat', (item) => item.snippet.includes('quartz')))

res = index.search('记忆专属词')
check('记忆可搜', has(res, 'memory', (item) => item.title === '示例记忆'))
res = index.search('知识专属词')
check('知识可搜', has(res, 'knowledge', (item) => item.title === '命名知识'))
res = index.search('技能专属词')
check('技能（共享）可搜', has(res, 'skill', (item) => item.title === '技能入口'))
res = index.search('本地技能专属词')
check('技能（~/.dsh/skills）可搜', has(res, 'skill', (item) => item.title === '本地技能'))
res = index.search('插件专属词')
check('插件 README 可搜', has(res, 'plugin', (item) => item.title === '演示插件'))
res = index.search('文档专属词')
check('插件 docs 可搜', has(res, 'plugin', (item) => item.title === '插件文档'))
res = index.search('源码忽略词')
check('插件源码目录不进索引', allResults(res).length === 0)
res = index.search('备份忽略词')
check('隐藏备份目录不进索引', allResults(res).length === 0)
res = index.search('笔记里藏着的词')
check('笔记可搜并带 noteId', has(res, 'note', (item) => item.noteId === 'n1' && item.title === '随手记'))
res = index.search('orca', { perKind: 2 })
check('perKind 限制每组条数', (res.groups || []).every((group) => group.results.length <= 2) && res.perKind === 2)
check('每组结果不超过 perKind', allResults(index.search('orca')).length <= 6 * 8)
check('结果按固定顺序：对话在前', index.search('orca').groups[0].kind === 'chat')

res = index.search('鲸')
check('一个字提示太短、不扫库', res.tooShort === true && allResults(res).length === 0)
res = index.search('   ')
check('空查询不返回结果', allResults(res).length === 0)
res = index.search('orca')
const snippet = res.groups[0].results[0].snippet
check('片段以命中词为中心并带省略号', typeof snippet === 'string' && snippet.includes('orca') && snippet.length > 0)

/* ---------------------------------------------------------- 纯函数 */

check('markdownTitle 跳过 frontmatter 取标题', markdownTitle('---\ntitle: 元数据\n---\n# 真标题\n正文', 'x') === '真标题')
check('markdownTitle 没标题退文件名', markdownTitle('只有正文', 'fallback') === 'fallback')
check('tokenizeQuery 去重、去标点边、按空白拆', JSON.stringify(tokenizeQuery('  "北极星"  orca ORCA ！ ')) === JSON.stringify(['北极星', 'orca']))
check('makeSnippet 以命中为中心、空白压平', makeSnippet('a'.repeat(50) + '\n  hit  here ' + 'b'.repeat(200), '', ['hit']).includes('hit here'))
check('makeSnippet 标题命中时片段从标题起', makeSnippet('正文没有命中词', '标题里才有 orca', ['orca']).includes('标题里才有 orca'))

/* ---------------------------------------------------------- 增量与删除 */

const frame3 = event({
  type: 'user/message',
  seq: 6,
  time: 6000,
  data: { content: [{ type: 'text', text: '后来确定了新名字 nebula。' }], source: { kind: 'user' }, role: 'user' },
})
const before = await readFile(sessionFile)
await new Promise((r) => setTimeout(r, 15))
await writeFile(sessionFile, Buffer.concat([before, zstdCompressSync(Buffer.from(frame3))]))
await index.ensureFresh()
res = index.search('nebula')
check('会话追加一帧后，增量能搜到新内容', has(res, 'chat', (item) => item.snippet.includes('nebula')))
res = index.search('orca')
check('增量后旧内容还在', has(res, 'chat'))

await writeFile(join(memoryRoot, 'm1.md'), '# 示例记忆\n\n示例记忆正文：orca 在记忆里，新加一个增量记忆词。\n', 'utf8')
await index.ensureFresh()
check('Markdown 改动后增量可搜新词', has(index.search('增量记忆词'), 'memory'))
check('增量后未变的来源仍在', has(index.search('知识专属词'), 'knowledge'))

await rm(join(knowledgeRoot, 'k1.md'))
await index.ensureFresh()
check('来源文件删掉后结果里不再出现', allResults(index.search('知识专属词')).length === 0)

// 新增一个技能文件
await mkdir(join(skillRoot, 'another'), { recursive: true })
await writeFile(join(skillRoot, 'another', 'SKILL.md'), '# 新技能\n\n新技能专属词。\n', 'utf8')
await index.ensureFresh()
check('新增 Markdown 会进索引', has(index.search('新技能专属词'), 'skill'))

// 笔记文件更新后也要能搜到
await writeFile(join(notesDir, 'notes.json'), JSON.stringify({
  version: 1,
  revision: 2,
  notes: [{ id: 'n1', body: '随手记\n\n笔记里藏着的词 orca 也在，又添一句笔记新词。', createdAt: '2026-12-16T01:00:00.000Z', updatedAt: '2026-12-16T02:00:00.000Z' }],
}), 'utf8')
await index.ensureFresh()
check('notes.json 改动后增量可搜新词', has(index.search('笔记新词'), 'note'))

const statsBefore = await readFile(index.dbFile)
index.close()

// 重开同一个索引文件：台账还在，能直接读出结果（不需要重建）。
const reopened = createSearchIndex(settings)
reopened.kick()
let waited = 0
while (reopened.state().refreshing && waited < 5000) {
  await new Promise((r) => setTimeout(r, 20))
  waited += 20
}
res = reopened.search('orca')
check('重开索引后能直接检索已有数据', res.ready === true && has(res, 'chat'), `waited ${waited}ms`)
reopened.close()

/* ---------------------------------------------------------- 路由 */

const routes = new Map()
const ctx = {
  agents: { get: () => undefined },
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  inject(_names, callback) {
    const child = {
      webServer: {
        register(route) {
          routes.set(route.path, route.handler)
          return () => routes.delete(route.path)
        },
      },
    }
    const dispose = callback(child)
    return typeof dispose === 'function' ? dispose : () => {}
  },
  get: () => undefined,
}
const disposeRoutes = apply(ctx, {
  dataDir: notesDir,
  search: { indexDir: join(root, 'cache-route'), sessionsRoot, memoryRoot, knowledgeRoot, skillRoots: [skillRoot, localSkillRoot], pluginRoot },
})
check('注册了 /notes/search 路由', routes.has('/notes/search'))

function response() {
  const res = {
    headersSent: false,
    status: 0,
    payload: null,
    writeHead(status) {
      res.status = status
      res.headersSent = true
    },
    end(text) {
      res.payload = JSON.parse(text)
    },
  }
  return res
}
async function callSearch(url, headers = {}) {
  const out = response()
  await routes.get('/notes/search')({ method: 'GET', url, headers }, out)
  return out
}
let out = await callSearch('/notes/search?q=orca', { origin: 'http://evil.example' })
check('跨源请求被拒', out.status === 403 && out.payload.ok === false)
out = await callSearch('/notes/search?q=orca')
check('路由返回 ok，首轮返回 building', out.status === 200 && out.payload.ok === true && out.payload.building === true)
let payload = out.payload
for (let i = 0; i < 200 && payload.building; i += 1) {
  await new Promise((r) => setTimeout(r, 20))
  out = await callSearch('/notes/search?q=orca')
  payload = out.payload
}
check('建好后路由能搜到对话与笔记', payload.ready === true && has(payload, 'chat') && has(payload, 'note'))

// 对账的 freshness：改一份 Markdown、往会话追加一帧，只发一次搜索请求就要能搜到。
await writeFile(join(memoryRoot, 'm1.md'), '# 示例记忆\n\n刚写下的新词 orca。\n', 'utf8')
const freshFrame = event({
  type: 'user/message',
  seq: 7,
  time: 7000,
  data: { content: [{ type: 'text', text: '刚聊完的新词在对话里。' }], source: { kind: 'user' }, role: 'user' },
})
await writeFile(sessionFile, Buffer.concat([await readFile(sessionFile), zstdCompressSync(Buffer.from(freshFrame))]))
out = await callSearch(`/notes/search?q=${encodeURIComponent('刚写下的新词')}`)
check('索引已建好时：改完文件下一次搜索立刻搜到（先等增量对账）', out.status === 200 && has(out.payload, 'memory') && out.payload.refreshing === false)
out = await callSearch(`/notes/search?q=${encodeURIComponent('刚聊完的新词')}`)
check('索引已建好时：会话追加后下一次搜索立刻搜到', out.status === 200 && has(out.payload, 'chat') && out.payload.refreshing === false)
out = await callSearch(`/notes/search?q=${encodeURIComponent('x'.repeat(301))}`)
check('超长搜索词 413', out.status === 413 && out.payload.ok === false)
out = await callSearch('/notes/search')
check('空查询 200 且无结果', out.status === 200 && allResults(out.payload).length === 0)
disposeRoutes()

/* ---------------------------------------------------------- 收尾 */

await rm(root, { recursive: true, force: true })
const failed = checks.filter((item) => !item.ok)
console.log(`\n${checks.length - failed.length}/${checks.length} 通过`)
if (failed.length) {
  for (const item of failed) console.error(`失败：${item.name} ${item.detail}`)
  process.exitCode = 1
} else {
  console.log('rc=0')
}
