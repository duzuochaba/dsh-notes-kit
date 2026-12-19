/**
 * Host 半自检：用假 ctx / 假 request / 假 response / 假 llm 跑一遍七条路由 + 存储。
 * 不启动 DSH、不写真实 ~/.dsh；数据落在一次性临时目录。
 * 运行：node 自检/run.mjs
 */
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  apply,
  buildTranslationSystem,
  createStore,
  createTranslationStore,
  detectSourceLang,
  parseTranslationResults,
  resolveDirection,
  resolveSettings,
} from '../index.js'

const checks = []
function check(name, condition, detail = '') {
  checks.push({ name, ok: Boolean(condition), detail })
  console.log(`${condition ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function request(method, body, headers = {}) {
  return {
    method,
    headers,
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(JSON.stringify(body))
    },
  }
}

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

const root = await mkdtemp(join(tmpdir(), 'dsh-notes-'))
const sent = []
const followup = { id: 'agent-1' }
const llmCalls = []
let llmScript = []
// 假 DSH 的模型目录与默认主模型选择；测试中途可改，模拟同事的不同机器。
let llmProviderRoutes = [
  { id: 'deepseek-account', name: 'DeepSeek' },
  { id: 'omlx-local', name: '本地 Qwen4' },
]
const llmModelCatalog = {
  'deepseek-account': [{ id: 'deepseek-flash', name: 'DeepSeek Flash' }],
  'omlx-local': [{ id: 'Qwen4-35B-A3B-oQ4e-mtp', name: '本地 Qwen4' }],
}
let defaultModelSelection = { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'low' }
const fakeLlm = {
  listProviders: () => llmProviderRoutes,
  async listModels(provider) {
    return llmModelCatalog[provider] || []
  },
  stream(options) {
    llmCalls.push(options)
    const next = llmScript.shift() || {}
    return (async function* () {
      if (next.fail) {
        yield { type: 'finish', reason: { kind: 'error', failure: { message: next.fail } } }
        return
      }
      const raw = next.raw !== undefined ? next.raw : JSON.stringify(next.texts || [])
      yield { type: 'text-delta', index: 0, text: raw }
      yield { type: 'finish', reason: { kind: next.truncated ? 'max-tokens' : 'stop' } }
    })()
  },
}

const routes = new Map()
const context = {
  agents: { get: (id) => (id === 'session-1' ? followup : undefined) },
  get(name) {
    if (name === 'llm') return fakeLlm
    if (name === 'agentDefaultModel') return { currentSelection: () => defaultModelSelection }
    return undefined
  },
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  inject(names, callback) {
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
}

// 把 followup 记在假 agent 上，验证正文原样送出。
followup.followup = (message) => {
  sent.push(message)
}

const dispose = apply(context, { dataDir: root, maxBody: 1000 })
check('四条路由都注册了', ['/notes/list', '/notes/save', '/notes/delete', '/notes/send'].every((path) => routes.has(path)))
check(
  '翻译三条路由都注册了',
  ['/notes/translations', '/notes/translate', '/notes/translations/select'].every((path) => routes.has(path)),
)

async function call(path, method, body, headers) {
  const res = response()
  await routes.get(path)(request(method, body, headers), res)
  return res
}

/* 1. 空账 */
let res = await call('/notes/list', 'GET')
check('空账：0 条、revision 0', res.status === 200 && res.payload.ok && res.payload.notes.length === 0 && res.payload.revision === 0)
check('空账带展示路径', res.payload.displayPath.endsWith('/notes.json'), res.payload.displayPath)

/* 2. 新建 */
res = await call('/notes/save', 'POST', { body: '第一行标题\n第二行内容' })
const first = res.payload.note
check('新建成功', res.status === 200 && res.payload.ok && first && first.id, first && first.id)
check('新建 revision +1', res.payload.revision === 1)
check('落盘文件存在且是合法 JSON', JSON.parse(await readFile(join(root, 'notes.json'), 'utf8')).notes.length === 1)

/* 3. 修改（带 revision） */
res = await call('/notes/save', 'POST', { id: first.id, body: '第一行标题\n改过的内容', baseRevision: 1 })
check('修改成功', res.status === 200 && res.payload.notes[0].body.includes('改过的内容') && res.payload.revision === 2)
const revisionAfterUpdate = res.payload.revision

/* 4. 新建不受旧 revision 影响：冲突闸只在改同一条时生效 */
res = await call('/notes/save', 'POST', { body: '第二条', baseRevision: 0 })
const second = res.payload.note
check('新建不被旧 revision 挡', res.status === 200 && res.payload.ok && res.payload.notes.length === 2)
check('新建照常 +1 revision', res.payload.revision === revisionAfterUpdate + 1)

/* 5. revision 对不上 → 409 且带最新账目 */
res = await call('/notes/save', 'POST', { id: first.id, body: '并发写', baseRevision: 1 })
check('并发写被挡下并回最新账目', res.status === 409 && !res.payload.ok && Array.isArray(res.payload.notes))

/* 6. 跨源页面被拒 */
res = await call('/notes/list', 'GET', undefined, { origin: 'http://evil.example' })
check('跨源请求 403', res.status === 403 && !res.payload.ok)

/* 7. 空正文拒收 */
res = await call('/notes/save', 'POST', { body: '   ' })
check('空正文 400', res.status === 400 && !res.payload.ok)

/* 8. 发到当前会话 */
res = await call('/notes/send', 'POST', { id: first.id, sessionId: 'session-1' })
check('发送成功', res.status === 200 && res.payload.ok && Boolean(res.payload.sentAt))
check('正文原样进会话', sent.length === 1 && sent[0].content[0].text === '第一行标题\n改过的内容')
check('发送后打上 lastSentAt', Boolean(res.payload.notes.find((note) => note.id === first.id).lastSentAt))

/* 9. 会话不在 → 409，不写脏数据 */
res = await call('/notes/send', 'POST', { id: first.id, sessionId: 'session-missing' })
check('会话不在时 409', res.status === 409 && !res.payload.ok)

/* 10. 删除两条（每条都带当时 revision） */
let current = (await call('/notes/list', 'GET')).payload.revision
res = await call('/notes/delete', 'POST', { id: first.id, baseRevision: current })
check('删除成功', res.status === 200 && res.payload.ok && res.payload.notes.length === 1)
current = res.payload.revision
res = await call('/notes/delete', 'POST', { id: second.id, baseRevision: current })
check('删到最后一条', res.status === 200 && res.payload.ok && res.payload.notes.length === 0)

/* 10.5 翻译：两个引擎（DSH 默认主模型 / 插件配置的本地模型），历史、选择与模型偏好落 translations.json */
const defaultSettings = resolveSettings({ dataDir: root })
check(
  '本地模型配置仍是 oMLX 的 Qwen4，主模型另有超时上限',
  defaultSettings.translation.provider === 'omlx-local' &&
    defaultSettings.translation.model === 'Qwen4-35B-A3B-oQ4e-mtp' &&
    defaultSettings.translation.reasoningEffort === 'off' &&
    defaultSettings.translation.defaultTimeoutMs === 120000 &&
    defaultSettings.translationFile === join(root, 'translations.json'),
)
const customSettings = resolveSettings({
  dataDir: root,
  translation: { provider: 'p', model: 'm', label: 'L', maxChars: 300, temperature: 0.3, reasoningEffort: 'default', defaultTimeoutMs: 45000 },
})
check(
  '翻译配置可覆盖（provider / model / 字数 / 温度 / 推理档 / 主模型超时）',
  customSettings.translation.provider === 'p' &&
    customSettings.translation.model === 'm' &&
    customSettings.translation.label === 'L' &&
    customSettings.translation.maxChars === 300 &&
    customSettings.translation.temperature === 0.3 &&
    customSettings.translation.reasoningEffort === 'default' &&
    customSettings.translation.defaultTimeoutMs === 45000,
)

check(
  '中文原文自动译成英文',
  resolveDirection('你好，世界').sourceLang === 'zh' && resolveDirection('你好，世界').targetLang === 'en',
)
check(
  '英文原文自动译成中文',
  resolveDirection('Hello world').sourceLang === 'en' && resolveDirection('Hello world').targetLang === 'zh',
)
check(
  '手动方向覆盖自动判断',
  resolveDirection('你好', 'en-zh').targetLang === 'zh' && resolveDirection('Hello', 'zh-en').targetLang === 'en',
)
check('中文夹英文术语仍算中文原文', detectSourceLang('把 App 打开') === 'zh')

const good = parseTranslationResults('```json\n["Hi","Hello there","Greetings","Hey","Good day"]\n```')
check(
  '解析 5 条译法并固定风格 key',
  Array.isArray(good) &&
    good.length === 5 &&
    good[0].style === 'literal' &&
    good[4].style === 'formal' &&
    good[1].text === 'Hello there',
)
check(
  '对象数组也能读',
  parseTranslationResults('[{"text":"甲"},{"text":"乙"},{"text":"丙"},{"text":"丁"},{"text":"戊"}]').length === 5,
)
check(
  '少于 / 多于 5 条不收',
  parseTranslationResults('["a","b","c","d"]') === null && parseTranslationResults('["a","b","c","d","e","f"]') === null,
)
check('重复译法不收', parseTranslationResults('["same","same","other","x","y"]') === null)
check('非 JSON 不收', parseTranslationResults('下面是译文：你好') === null)
check(
  'system 写明目标语言与 5 种译法',
  buildTranslationSystem('en').includes('英文') &&
    buildTranslationSystem('en').includes('恰好 5 个字符串') &&
    buildTranslationSystem('zh').includes('中文'),
)

res = await call('/notes/translations', 'GET')
check(
  '翻译历史初始为空',
  res.status === 200 && res.payload.ok && res.payload.entries.length === 0 && res.payload.revision === 0,
)
check(
  '返回两个引擎与各自可用性、显示名、默认偏好',
  res.payload.engines.length === 2 &&
    res.payload.engines[0].id === 'default' &&
    res.payload.engines[0].available === true &&
    res.payload.engines[0].name === 'DeepSeek Flash' &&
    res.payload.engines[1].id === 'local' &&
    res.payload.engines[1].available === true &&
    res.payload.engines[1].name === '本地 Qwen4' &&
    res.payload.preferredEngine === 'default' &&
    res.payload.limits.maxChars === 2000,
)

llmScript = [{ texts: ['Hello', 'Hi there', 'Greetings', 'Hey', 'Good day'] }]
const callsBefore = llmCalls.length
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto' })
const zhEntry = res.payload.entry
check(
  '中文输入 → 5 个英文译法',
  res.status === 200 &&
    res.payload.ok &&
    zhEntry &&
    zhEntry.sourceLang === 'zh' &&
    zhEntry.targetLang === 'en' &&
    zhEntry.results.length === 5 &&
    zhEntry.results[0].text === 'Hello',
)
check(
  '译法带固定顺序的风格 key',
  zhEntry.results.map((item) => item.style).join(',') === 'literal,natural,concise,casual,formal',
)
check('新记录未选择', zhEntry.selectedIndex === null && zhEntry.selectedAt === null)
const firstCall = llmCalls[callsBefore]
check(
  '没指定引擎时默认调 DSH 配置的主模型',
  firstCall.provider === 'deepseek-account' && firstCall.model === 'deepseek-flash',
)
check(
  '主模型沿用 DSH 的推理档，tokens / 温度按配置',
  firstCall.reasoningEffort === 'low' && firstCall.maxTokens === 2400 && firstCall.temperature === 0.8,
)
check(
  '翻译记录写明用过的引擎与模型',
  zhEntry.engine &&
    zhEntry.engine.id === 'default' &&
    zhEntry.engine.provider === 'deepseek-account' &&
    zhEntry.engine.model === 'deepseek-flash' &&
    zhEntry.engine.name === 'DeepSeek Flash',
)
check(
  '提示里指定译成英文并夹住原文',
  firstCall.system.includes('译成英文（English）') &&
    firstCall.messages[0].content[0].text.includes('<source>') &&
    firstCall.messages[0].content[0].text.includes('你好'),
)
check(
  '落盘 translations.json 有 5 个译法',
  JSON.parse(await readFile(join(root, 'translations.json'), 'utf8')).entries[0].results.length === 5,
)

llmScript = [{ texts: ['早上好', '早安', '你早', '早上好啊', '晨安'] }]
res = await call('/notes/translate', 'POST', { text: 'Good morning', direction: 'auto' })
const enEntry = res.payload.entry
check(
  '英文输入 → 5 个中文译法',
  res.status === 200 && enEntry.sourceLang === 'en' && enEntry.targetLang === 'zh' && enEntry.results[0].text === '早上好',
)
check('英文输入时 system 指定中文', llmCalls[llmCalls.length - 1].system.includes('译成中文（简体）'))
llmScript = [{ texts: ['你好', '您好', '哈喽', '嗨', '早安'] }]
res = await call('/notes/translate', 'POST', { text: 'Hello', direction: 'zh-en' })
check(
  '手动中→英：按所选方向译成英文',
  res.status === 200 && res.payload.entry.targetLang === 'en' && llmCalls[llmCalls.length - 1].system.includes('英文'),
)

llmScript = [{ raw: '我觉得这样翻译比较好：' }, { texts: ['谢谢', '多谢', '感谢', '太谢谢了', '谢啦'] }]
const callsBeforeRetry = llmCalls.length
res = await call('/notes/translate', 'POST', { text: 'Thank you', direction: 'auto' })
check(
  '第一次格式不对会自动重问一次',
  res.status === 200 &&
    llmCalls.length === callsBeforeRetry + 2 &&
    llmCalls[llmCalls.length - 1].system.includes('上一次输出不是合法的 JSON 数组'),
)
llmScript = [{ raw: '[]' }, { raw: '还是不对' }]
const countBeforeBad = (await call('/notes/translations', 'GET')).payload.entries.length
res = await call('/notes/translate', 'POST', { text: 'Thank you', direction: 'auto' })
check(
  '两次都拿不到 5 条：502 且不写脏记录',
  res.status === 502 && !res.payload.ok && (await call('/notes/translations', 'GET')).payload.entries.length === countBeforeBad,
)
llmScript = [
  { raw: JSON.stringify(['一样', '一样', '一样', '一样', '一样']) },
  { raw: JSON.stringify(['一样', '一样', '一样', '一样', '一样']) },
]
res = await call('/notes/translate', 'POST', { text: 'Thank you', direction: 'auto' })
check('5 条重复也算失败', res.status === 502 && !res.payload.ok)

llmScript = [{ fail: '模型没加载' }]
res = await call('/notes/translate', 'POST', { text: 'Hello', direction: 'auto' })
check(
  '模型报错回 502 带原因',
  res.status === 502 && res.payload.error.includes('主模型调用失败') && res.payload.error.includes('模型没加载'),
)
llmScript = [{ raw: '["被截断的译', truncated: true }]
res = await call('/notes/translate', 'POST', { text: 'Hello', direction: 'auto' })
check('输出被截断时说明上限', res.status === 502 && res.payload.error.includes('maxTokens'))

res = await call('/notes/translate', 'POST', { text: '   ' })
check('空输入 400', res.status === 400 && !res.payload.ok)
res = await call('/notes/translate', 'POST', { text: '字'.repeat(2001) })
check('超过 2000 字 413', res.status === 413 && !res.payload.ok)
res = await call('/notes/translate', 'POST', { text: '你好' }, { origin: 'http://evil.example' })
check('翻译跨源 403', res.status === 403 && !res.payload.ok)

const listBeforeSelect = await call('/notes/translations', 'GET')
const allEntries = listBeforeSelect.payload.entries
check(
  '翻译历史按新到旧排（同毫秒并列不强行定序）',
  allEntries.length === 4 &&
    allEntries.every(
      (entry, index) => index === 0 || Date.parse(allEntries[index - 1].createdAt) >= Date.parse(entry.createdAt),
    ) &&
    ['你好', 'Good morning', 'Hello', 'Thank you'].every((text) => allEntries.some((entry) => entry.text === text)),
)
const latestId = allEntries.find((entry) => entry.text === 'Thank you').id
res = await call('/notes/translations/select', 'POST', { id: latestId, index: 2 })
check(
  '选择成功并记下下标、时间与所选译文',
  res.status === 200 &&
    res.payload.entry.selectedIndex === 2 &&
    res.payload.entry.results[2].text === '感谢' &&
    Boolean(res.payload.entry.selectedAt),
)
res = await call('/notes/translations', 'GET')
check('选择已落盘，重读还在', res.payload.entries.find((entry) => entry.id === latestId).selectedIndex === 2)
res = await call('/notes/translations/select', 'POST', { id: latestId, index: 0 })
check('可以改选，保留最后一次选择', res.status === 200 && res.payload.entry.selectedIndex === 0)
res = await call('/notes/translations/select', 'POST', { id: latestId, index: 5 })
check('下标越界 400', res.status === 400 && !res.payload.ok)
res = await call('/notes/translations/select', 'POST', { id: 't-missing', index: 1 })
check('记录不存在 404', res.status === 404 && !res.payload.ok)
const selectedFile = JSON.parse(await readFile(join(root, 'translations.json'), 'utf8'))
check('translations.json 里存了最后一次选择', selectedFile.entries.find((entry) => entry.id === latestId).selectedIndex === 0)

/* 10.8 翻译模型选择：主模型 / 本地模型 / 同事的机器没有本地模型 */
res = await call('/notes/translations/engine', 'POST', { engine: 'local' })
check('可以把模型偏好记成本地模型', res.status === 200 && res.payload.ok && res.payload.preferredEngine === 'local')
check(
  '模型偏好落盘 translations.json',
  JSON.parse(await readFile(join(root, 'translations.json'), 'utf8')).preferredEngine === 'local',
)
check('记偏好时非法引擎值 400', (await call('/notes/translations/engine', 'POST', { engine: 'cloud' })).status === 400)

llmScript = [{ texts: ['Hello', 'Hi there', 'Greetings', 'Hey', 'Good day'] }]
let engineCallsBefore = llmCalls.length
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto' })
let engineCall = llmCalls[engineCallsBefore]
check(
  '没带引擎就按已存的本地偏好调用',
  res.status === 200 &&
    engineCall.provider === 'omlx-local' &&
    engineCall.model === 'Qwen4-35B-A3B-oQ4e-mtp' &&
    engineCall.reasoningEffort === 'off',
)
check(
  '本地引擎写进记录，且用本地自己的超时/推理档',
  res.payload.entry.engine.id === 'local' &&
    res.payload.entry.engine.name === '本地 Qwen4' &&
    res.payload.preferredEngine === 'local',
)

llmScript = [{ texts: ['Hello', 'Hi there', 'Greetings', 'Hey', 'Good day'] }]
engineCallsBefore = llmCalls.length
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto', engine: 'default' })
engineCall = llmCalls[engineCallsBefore]
check(
  '显式选 default 就用主模型，并把偏好改回主模型',
  res.status === 200 &&
    engineCall.provider === 'deepseek-account' &&
    engineCall.model === 'deepseek-flash' &&
    res.payload.preferredEngine === 'default' &&
    res.payload.entry.engine.id === 'default',
)
check(
  '显式选回 default 后不用再自动判定本地，默认仍走主模型',
  (await call('/notes/translations', 'GET')).payload.preferredEngine === 'default',
)

let engineEntriesBefore = (await call('/notes/translations', 'GET')).payload.entries.length
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto', engine: 'cloud' })
check(
  '翻译时给了未知引擎 400 且不写记录',
  res.status === 400 && (await call('/notes/translations', 'GET')).payload.entries.length === engineEntriesBefore,
)

// 同事的机器：DSH 里根本没有本地 provider（插件配置里却写着 omlx-local）。
llmProviderRoutes = [{ id: 'deepseek-account', name: 'DeepSeek' }]
res = await call('/notes/translations', 'GET')
const localInfo = res.payload.engines.find((item) => item.id === 'local')
check(
  '同事机器没有本地模型：主模型可用，本地标不可用并给原因',
  res.payload.engines.find((item) => item.id === 'default').available === true &&
    localInfo.available === false &&
    localInfo.reason.includes('没有配置本地模型'),
)
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto', engine: 'local' })
check(
  '显式选本地但本机没有：409 说明原因，不偷偷换主模型',
  res.status === 409 && res.payload.error.includes('没有配置本地模型') && !res.payload.entry,
)
check('不可用的引擎不能记为偏好', (await call('/notes/translations/engine', 'POST', { engine: 'local' })).status === 409)

llmScript = [{ texts: ['你好', '您好', '哈喽', '嗨', '早安'] }]
engineCallsBefore = llmCalls.length
res = await call('/notes/translate', 'POST', { text: 'Hello', direction: 'auto' })
check(
  '没有本地模型且请求没带引擎：照常走主模型',
  res.status === 200 &&
    llmCalls[engineCallsBefore].provider === 'deepseek-account' &&
    res.payload.entry.engine.id === 'default',
)

// 上次存在别的机器上的本地偏好，拿到没本地模型的机器：没显式指定时自动退回可用的主模型。
const prefFile = join(root, 'translations.json')
const stale = JSON.parse(await readFile(prefFile, 'utf8'))
stale.preferredEngine = 'local'
await writeFile(prefFile, JSON.stringify(stale, null, 2), 'utf8')
llmScript = [{ texts: ['你好', '您好', '哈喽', '嗨', '早安'] }]
engineCallsBefore = llmCalls.length
res = await call('/notes/translate', 'POST', { text: 'Hello', direction: 'auto' })
check(
  '残留的本地偏好在没有本地的机器上自动退回主模型并改存偏好',
  res.status === 200 &&
    llmCalls[engineCallsBefore].provider === 'deepseek-account' &&
    JSON.parse(await readFile(prefFile, 'utf8')).preferredEngine === 'default',
)

// 没有默认主模型（刚装好还没选默认模型）：default 不可用，本地可用时仍可选本地。
llmProviderRoutes = [
  { id: 'deepseek-account', name: 'DeepSeek' },
  { id: 'omlx-local', name: '本地 Qwen4' },
]
defaultModelSelection = null
res = await call('/notes/translations', 'GET')
const defaultInfo = res.payload.engines.find((item) => item.id === 'default')
check(
  '没配默认主模型：default 标不可用并给原因',
  defaultInfo.available === false && defaultInfo.reason.includes('默认主模型'),
)
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto', engine: 'default' })
check('显式选主模型但没配：409 不写记录', res.status === 409)
llmScript = [{ texts: ['Hello', 'Hi there', 'Greetings', 'Hey', 'Good day'] }]
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto', engine: 'local' })
check(
  '主模型没配时本地模型仍可用',
  res.status === 200 && res.payload.entry.engine.id === 'local' && res.payload.preferredEngine === 'local',
)

// 两个都不可用时给一句可执行的错，不抛 500。
llmProviderRoutes = []
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto', engine: 'local' })
check('本地 provider 不存在时 409 而不是 500', res.status === 409)
defaultModelSelection = null
res = await call('/notes/translate', 'POST', { text: '你好', direction: 'auto' })
check('两个引擎都不可用时返回 409 与原因', res.status === 409 && res.payload.error.includes('模型'))

// 还原，后面的坏文件测试不再调模型。
llmProviderRoutes = [
  { id: 'deepseek-account', name: 'DeepSeek' },
  { id: 'omlx-local', name: '本地 Qwen4' },
]
defaultModelSelection = { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'low' }

/* 11. 坏文件：留备份，不静默清空 */
await writeFile(join(root, 'notes.json'), '{ 坏掉的 json', 'utf8')
const store = createStore(resolveSettings({ dataDir: root }), () => {})
const recovered = await store.read()
const names = await readdir(root)
check('坏文件读成空账', recovered.notes.length === 0)
check('坏文件留了备份', names.some((name) => name.startsWith('notes.json.broken-')), names.join(', '))

await writeFile(join(root, 'translations.json'), '{ 坏掉的 json', 'utf8')
const translationStore = createTranslationStore(resolveSettings({ dataDir: root }), () => {})
const recoveredTranslations = await translationStore.read()
const namesAfter = await readdir(root)
check('翻译坏文件读成空账', recoveredTranslations.entries.length === 0)
check('翻译坏文件留了备份', namesAfter.some((name) => name.startsWith('translations.json.broken-')))

if (typeof dispose === 'function') dispose()
await rm(root, { recursive: true, force: true })

const failed = checks.filter((item) => !item.ok)
console.log(`\n${checks.length - failed.length}/${checks.length} 通过`)
if (failed.length) {
  for (const item of failed) console.error(`失败：${item.name} ${item.detail}`)
  process.exitCode = 1
} else {
  console.log('rc=0')
}
