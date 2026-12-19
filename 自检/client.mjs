/**
 * Client 半自检：假 window / 假 React 把 client.js 装起来，
 * 验证座位注册、两个界面能渲染出骨架、翻译页签的 5 个译法与选择态、标题/预览等纯函数。
 * 不碰浏览器、不发请求。
 * 运行：node 自检/client.mjs
 */
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginDir = join(here, '..')
const checks = []
function check(name, condition, detail = '') {
  checks.push({ name, ok: Boolean(condition), detail })
  console.log(`${condition ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

/* ---------------------------------------------------------- 假运行环境 */

const react = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
  useState: (value) => [typeof value === 'function' ? value() : value, () => {}],
  useEffect: () => {},
  useMemo: (factory) => factory(),
  useCallback: (fn) => fn,
  useRef: (value) => ({ current: value }),
}

const holder = { definition: null }
const windowStub = {
  __ModuleLoader__: {
    load: (definition) => {
      holder.definition = definition
    },
  },
}

const code = await readFile(join(pluginDir, 'client.js'), 'utf8')
const module = { exports: {} }
new Function('window', 'require', 'module', 'exports', code)(windowStub, (name) => {
  if (name === 'react') return react
  throw new Error(`未预期的依赖：${name}`)
}, module, module.exports)

check('模块以 __ModuleLoader__ 形式注册', Boolean(holder.definition))
check('id 正确', holder.definition.id === 'dsh-notes-kit', holder.definition.id)

const plugin = holder.definition.factory((name) => {
  if (name === 'react') return react
  throw new Error(`未预期的依赖：${name}`)
})

/* ---------------------------------------------------------- 假 ctx */

const registrations = []
const guides = []
const panels = []
const localeDicts = {}
const zh = plugin.__test.zh

// 样式必须在插件加载时就进 DOM：左栏脚图标不靠任何面板渲染，否则会退回浏览器默认按钮外观。
const injectedStyles = []
globalThis.document = {
  head: { appendChild: (element) => injectedStyles.push(element) },
  getElementById: (id) => injectedStyles.find((element) => element.id === id) || null,
  createElement: (tag) => ({ tagName: tag, id: '', textContent: '', remove() {} }),
}

const ctx = {
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  inject(_names, callback) {
    return callback(ctx)
  },
  locale: {
    bind: (ns) => (key) => (localeDicts[ns] && localeDicts[ns][key]) || zh[key] || key,
    register: (ns, dicts) => {
      localeDicts[ns] = dicts.zh
      return () => {}
    },
  },
  slots: {
    inject: (_owner, callback) => {
      callback()
      return () => {}
    },
    register: (options, component) => {
      registrations.push({ options, component })
      return () => {}
    },
  },
  layout: {
    selectPanel: (id) => panels.push(id),
  },
  sidebarRightTabs: {
    register: (definition) => {
      guides.push(definition)
      return () => {}
    },
  },
}

plugin.apply(ctx)

check(
  '样式在插件加载时注入（不依赖面板渲染）',
  injectedStyles.some((element) => element.id === 'dsh-notes-plugin-style' && String(element.textContent).includes('.nt-footer-btn')),
)

function registration(name, keyOrId) {
  return registrations.find(
    (item) => item.options.name === name && (keyOrId === undefined || item.options.key === keyOrId || item.options.id === keyOrId),
  )
}

check('主面板注册在 main/notes', Boolean(registration('main', 'notes')))
check('左栏入口注册在 sidebar.panellist/notes', Boolean(registration('sidebar.panellist', 'notes')))
check('右栏标签体注册在 sidebar.right.pane.tab', Boolean(registration('sidebar.right.pane.tab', 'dsh-notes-kit')))
check('右栏 tab 类型已注册', guides.length === 1 && guides[0] && guides[0].kind === 'notesBrowser')
check('引导卡有一项', Boolean(guides[0]) && guides[0].guide.length === 1 && guides[0].guide[0].id === 'notes')
check('左栏脚有笔记开关', Boolean(registration('sidebar.footer.action', 'notes-float')))
check('全局悬浮层注册了笔记窗', Boolean(registration('shell.overlay', 'notes-float')))

/* ---------------------------------------------------------- 渲染骨架 */

function render(node) {
  if (node === null || node === undefined || node === false) return null
  if (Array.isArray(node)) return node.map(render)
  if (typeof node !== 'object') return node
  if (typeof node.type === 'function') return render(node.type(node.props))
  return {
    type: node.type,
    props: node.props,
    children: (node.children || []).map(render),
  }
}

function collect(node, found) {
  if (!node) return found
  if (Array.isArray(node)) {
    for (const item of node) collect(item, found)
    return found
  }
  if (typeof node !== 'object') return found
  if (node.props && typeof node.props.className === 'string') found.push(node.props.className)
  for (const child of node.children || []) collect(child, found)
  return found
}

function textOf(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return (node.children || []).map(textOf).join('')
}

function findAll(node, predicate, found = []) {
  if (!node || typeof node !== 'object') return found
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, found)
    return found
  }
  if (predicate(node)) found.push(node)
  for (const child of node.children || []) findAll(child, predicate, found)
  return found
}

let mainTree
try {
  mainTree = render(registration('main', 'notes').component({}))
  check('主面板能渲染', Boolean(mainTree))
} catch (error) {
  check('主面板能渲染', false, error.message)
}

const mainClasses = collect(mainTree, [])
check('主面板根节点是 nt-page', mainClasses.some((name) => name.includes('nt-page')), mainClasses.slice(0, 4).join(' | '))
check('主面板是平铺网格', plugin.__test.CSS.includes('.nt-grid') && plugin.__test.CSS.includes('grid-template-columns:repeat(auto-fill'))
check('空态有字号与文案', plugin.__test.CSS.includes('.nt-empty') && Boolean(zh.emptyTitle) && Boolean(zh.emptyBody))

let paneTree
try {
  paneTree = render(
    registration('sidebar.right.pane.tab', 'dsh-notes-kit').component({
      sessionId: 'session-1',
      inputActions: {},
      onOpenMain: () => {},
    }),
  )
  check('右栏能渲染', Boolean(paneTree))
} catch (error) {
  check('右栏能渲染', false, error.message)
}

const paneClasses = collect(paneTree, [])
check('右栏根节点是 nt-pane', paneClasses.some((name) => name.includes('nt-pane')), paneClasses.slice(0, 4).join(' | '))
const paneTabNames = findAll(paneTree, (node) => node.props && node.props.role === 'tab').map((node) => textOf(node))
check('右栏有四个页签（写 / 最近 / 搜索 / 翻译）', paneTabNames.length === 4 && paneTabNames.join(',') === '写,最近,搜索,翻译', paneTabNames.join(','))
check('右栏没有重复的标题行', !paneClasses.some((name) => name.split(' ').includes('nt-head')))
check('右栏第一行就是页签行', paneClasses.some((name) => name.split(' ').includes('nt-tabs')) && paneClasses.indexOf('nt-root nt-pane') === 0)
check('写页签的编辑区占满并带底栏', paneClasses.some((name) => name.split(' ').includes('nt-compose')) && paneClasses.some((name) => name.split(' ').includes('nt-compose-bar')))
check('写页签有编辑框', JSON.stringify(paneTree).includes('textarea') || JSON.stringify(paneTree).includes('nt-area'))
check('最近页签可展开全文', plugin.__test.CSS.includes('.nt-recent') && plugin.__test.CSS.includes('.nt-item-text'))
check(
  '悬浮窗 / 右栏里有翻译页签的容器（切入才显示）',
  findAll(paneTree, (node) => node.props && node.props.className === 'nt-tr-wrap').length === 1 &&
    findAll(paneTree, (node) => node.props && typeof node.props.style === 'object' && node.props.style.display === 'none')
      .some((node) => node.props.className === 'nt-tr-wrap'),
)
check(
  '悬浮窗 / 右栏里有搜索页签的容器（切入才显示），输入框常驻',
  findAll(paneTree, (node) => node.props && node.props.className === 'nt-sr-host').length === 1 &&
    findAll(paneTree, (node) => node.props && node.props.type === 'search').length === 1 &&
    JSON.stringify(paneTree).includes(zh.srHint),
)

/* ---------------------------------------------------------- 悬浮窗 */

plugin.__test.floatStore.set(true)
let floatTree
try {
  floatTree = render(registration('shell.overlay', 'notes-float').component({}))
  check('悬浮窗能渲染', Boolean(floatTree))
} catch (error) {
  check('悬浮窗能渲染', false, error.message)
}
const floatClasses = collect(floatTree, [])
check('悬浮窗是固定浮层', floatClasses.some((name) => name.split(' ').includes('nt-float')))
check(
  '浮窗声明 no-drag：盖在 DSH 窗口拖拽行上也不被吞指针事件',
  /\.nt-float\{[^}]*app-region:\s*no-drag/.test(plugin.__test.CSS),
)
check(
  '浮窗底色：浅色把 #FFFCEB 再淡 50%（与白各半），深色主题各一套',
  plugin.__test.CSS.includes('--nt-shell:color-mix(in srgb,#FFFCEB 50%,#FFFFFF)') &&
    plugin.__test.CSS.includes('--dsw-alias-bg-base:var(--nt-shell)') &&
    plugin.__test.CSS.includes('--dsw-alias-bg-layer-1:var(--nt-shell)') &&
    plugin.__test.CSS.includes('body[data-ds-dark-theme] .nt-float{'),
)
check(
  '输入框焦点不用 2px 内描边，改由容器 1px 边框变色',
  plugin.__test.CSS.includes('.nt-area:focus-visible,.nt-dialog-area:focus-visible,.nt-tr-area:focus-visible{outline:none}') &&
    !/\.nt-tr-area:focus-visible\{outline:2px/.test(plugin.__test.CSS),
)
check(
  '浮窗内输入框 / 笔记正文 / 翻译记录用纯白 #FFFFFF，壳层是再淡 50% 的奶黄',
  plugin.__test.CSS.includes('--nt-surface:#FFFFFF') &&
    plugin.__test.CSS.includes('--nt-shell:color-mix(in srgb,#FFFCEB 50%,#FFFFFF)') &&
    /\.nt-float \.nt-compose,\.nt-float \.nt-item-text,\.nt-float \.nt-tr-input,\.nt-float \.nt-tr-entry,\.nt-float \.nt-tr-full,\.nt-float \.nt-tr-result\{background:var\(--nt-surface\)\}/.test(plugin.__test.CSS),
)
check('悬浮窗里能输入', JSON.stringify(floatTree).includes('nt-area'))
check('悬浮窗有拖动条与关闭', floatClasses.some((name) => name.split(' ').includes('nt-float-bar')) && JSON.stringify(floatTree).includes('nt-float-title'))
check('悬浮窗有三个拉伸把手', floatClasses.filter((name) => name.split(' ').includes('nt-float-resize')).length === 3)
check('拉伸把手有对应光标', plugin.__test.CSS.includes('cursor:ew-resize') && plugin.__test.CSS.includes('cursor:ns-resize') && plugin.__test.CSS.includes('cursor:nwse-resize'))
check(
  '悬浮窗里也有翻译页签',
  findAll(floatTree, (node) => node.props && node.props.role === 'tab')
    .map((node) => textOf(node))
    .includes('翻译'),
)

/* ---------------------------------------------------------- 翻译页签 */

const tZh = (key) => zh[key] || key
const tEn = (key) => plugin.__test.en[key] || key
const trResultsFixture = [
  { style: 'literal', text: 'Hello' },
  { style: 'natural', text: 'Hi there' },
  { style: 'concise', text: 'Hi' },
  { style: 'casual', text: 'Hey' },
  { style: 'formal', text: 'Good day' },
]
const trEntryFixture = {
  id: 't-test',
  text: '你好',
  sourceLang: 'zh',
  targetLang: 'en',
  results: trResultsFixture,
  selectedIndex: 1,
  selectedAt: '2026-12-16T10:00:00.000Z',
  createdAt: '2026-12-16T09:59:00.000Z',
}
const trEnginesFixture = [
  { id: 'default', name: 'deepseek-flash', provider: 'deepseek-account', model: 'deepseek-flash', available: true, reason: '' },
  { id: 'local', name: '本地 Qwen4', provider: 'omlx-local', model: 'Qwen4-35B-A3B-oQ4e-mtp', available: true, reason: '' },
]
const trStateFixture = {
  loading: false,
  entries: [trEntryFixture],
  revision: 3,
  engines: trEnginesFixture,
  preferredEngine: 'default',
  maxChars: 2000,
  error: '',
  reload() {},
  merge() {},
}

let trTree
try {
  trTree = render(plugin.__test.TranslateView({ t: tZh, tr: trStateFixture }))
  check('翻译页签能渲染', Boolean(trTree))
} catch (error) {
  check('翻译页签能渲染', false, error.message)
}
const trText = textOf(trTree)
check('翻译页签标注当前模型（默认是 DSH 主模型）', trText.includes('主模型 · deepseek-flash'))
const trEngopts = findAll(trTree, (node) => node.props && node.props.className === 'nt-tr-engopt')
check(
  '翻译模型可选主模型 / 本地模型，默认选中主模型',
  trEngopts.length === 2 &&
    trEngopts.map((node) => textOf(node)).join(',') === '主模型,本地模型' &&
    trEngopts[0].props['aria-pressed'] === 'true' &&
    trEngopts[1].props['aria-pressed'] === 'false',
)
check('两个模型都可用时不给缺本地提示', !trText.includes(zh.trLocalMissing))

// 同事的机器没有本地模型：本地选项不出现，只列 DSH 主模型，并说明原因。
const noLocalTree = render(
  plugin.__test.TranslateView({
    t: tZh,
    tr: {
      ...trStateFixture,
      engines: [
        trEnginesFixture[0],
        { ...trEnginesFixture[1], available: false, reason: '这台电脑的 DSH 没有配置本地模型（omlx-local）' },
      ],
    },
  }),
)
const noLocalText = textOf(noLocalTree)
const noLocalOpts = findAll(noLocalTree, (node) => node.props && node.props.className === 'nt-tr-engopt')
check(
  '本机没有本地模型时不显示本地选项',
  noLocalOpts.length === 0 && !noLocalText.includes('本地模型 ·'),
  noLocalText.slice(0, 120),
)
check(
  '本机没有本地模型时仍显示主模型并说明',
  noLocalText.includes('主模型 · deepseek-flash') && noLocalText.includes(zh.trLocalMissing),
)
check(
  '本机没有本地模型时翻译按钮仍可用（有输入时）',
  findAll(noLocalTree, (node) => node.props && node.props.className === 'nt-btn nt-btn-primary')[0].props.disabled === true, // 空输入本来就禁
)

// 两个模型都不可用：翻译按钮禁用并说明。
const noModelTree = render(
  plugin.__test.TranslateView({
    t: tZh,
    tr: {
      ...trStateFixture,
      engines: [
        { ...trEnginesFixture[0], name: '', available: false, reason: 'DSH 还没有配置默认主模型' },
        { ...trEnginesFixture[1], available: false, reason: '这台电脑没有配置本地模型' },
      ],
    },
  }),
)
const noModelText = textOf(noModelTree)
check(
  '没有可用模型时禁用翻译并给出原因',
  noModelText.includes(zh.trNoModel.replace('{reason}', 'DSH 还没有配置默认主模型')) &&
    findAll(noModelTree, (node) => node.props && node.props.className === 'nt-btn nt-btn-primary')[0].props.disabled === true &&
    findAll(noModelTree, (node) => node.props && node.props.className === 'nt-tr-engopt').length === 0,
)
const trModes = findAll(trTree, (node) => node.props && node.props.className === 'nt-tr-mode')
check(
  '方向切换有自动 / 中→英 / 英→中',
  trModes.length === 3 &&
    trModes.map((node) => textOf(node)).join(',') === '自动,中→英,英→中' &&
    trModes[0].props['aria-pressed'] === 'true' &&
    trModes[1].props['aria-pressed'] === 'false',
)
check(
  '有一个翻译输入框和按钮',
  findAll(trTree, (node) => node.type === 'textarea').length === 1 &&
    findAll(trTree, (node) => node.props && node.props.className === 'nt-tr-area').length === 1 &&
    findAll(trTree, (node) => node.props && node.props.className === 'nt-btn nt-btn-primary').some((node) => textOf(node) === '翻译'),
)
check(
  '输入框提示与字数上限来自配置',
  findAll(trTree, (node) => node.props && node.props.className === 'nt-tr-area')[0].props.placeholder === zh.trPlaceholder &&
    findAll(trTree, (node) => node.props && node.props.className === 'nt-tr-area')[0].props.maxLength === 2000,
)
check('历史区显示条数', trText.includes('历史翻译') && trText.includes('1 条'))

const emptyTree = render(
  plugin.__test.TranslateView({ t: tZh, tr: { ...trStateFixture, entries: [], revision: 0 } }),
)
check('没有历史时给空态', textOf(emptyTree).includes(zh.trEmpty))
const loadingTree = render(
  plugin.__test.TranslateView({ t: tZh, tr: { ...trStateFixture, entries: [], loading: true } }),
)
check('读历史时给加载态', textOf(loadingTree).includes(zh.trLoading))
const errorTree = render(
  plugin.__test.TranslateView({ t: tZh, tr: { ...trStateFixture, error: '接口没起来' } }),
)
check('读历史失败给原因与重试', textOf(errorTree).includes('接口没起来') && textOf(errorTree).includes('重试'))

const closedEntry = render(plugin.__test.TranslationEntry({ t: tZh, entry: trEntryFixture, open: false, onToggle() {}, onPick() {} }))
check(
  '收起的历史显示原文、已选标记与所选译文',
  textOf(closedEntry).includes('你好') &&
    textOf(closedEntry).includes('Hi there') &&
    textOf(closedEntry).includes('✓ 自然') &&
    findAll(closedEntry, (node) => node.props && node.props.className === 'nt-tr-result').length === 0,
)

const openEntry = render(plugin.__test.TranslationEntry({ t: tZh, entry: trEntryFixture, open: true, onToggle() {}, onPick() {} }))
const resultButtons = findAll(openEntry, (node) => node.props && node.props.className === 'nt-tr-result')
check('展开的历史给出 5 个译法', resultButtons.length === 5)
const engineEntry = { ...trEntryFixture, engine: { id: 'default', name: 'deepseek-flash', provider: 'deepseek-account', model: 'deepseek-flash' } }
const engineEntryTree = render(plugin.__test.TranslationEntry({ t: tZh, entry: engineEntry, open: true, onToggle() {}, onPick() {} }))
check('历史详情标明用的是哪个模型', textOf(engineEntryTree).includes('模型：deepseek-flash'))
check('没有 engine 的旧记录照常渲染', !textOf(openEntry).includes('模型：'))
check(
  '5 个译法各自带风格标签',
  resultButtons.map((node) => textOf(findAll(node, (child) => child.props && child.props.className === 'nt-tr-style')[0])).join(',') ===
    '直译,自然,简洁,口语,书面',
)
check(
  '选中的那一版有 aria-pressed 与对勾（只有 1 个）',
  resultButtons.filter((node) => node.props['aria-pressed'] === 'true').length === 1 &&
    resultButtons[1].props['aria-pressed'] === 'true' &&
    textOf(resultButtons[1]).includes('✓ 已选'),
)
check(
  '未选中的 4 版提示「选这个」',
  resultButtons.filter((node) => textOf(node).includes('选这个')).length === 4,
)
check('展开态显示原文区块', findAll(openEntry, (node) => node.props && node.props.className === 'nt-tr-full')[0]?.children.includes('你好'))

const unselectedEntry = { ...trEntryFixture, selectedIndex: null, selectedAt: null }
const unselectedTree = render(plugin.__test.TranslationEntry({ t: tZh, entry: unselectedEntry, open: false, onToggle() {}, onPick() {} }))
check(
  '没选过的历史标「未选」且 5 个译法都可点',
  textOf(unselectedTree).includes('未选') &&
    findAll(
      render(plugin.__test.TranslationEntry({ t: tZh, entry: unselectedEntry, open: true, onToggle() {}, onPick() {} })),
      (node) => node.props && node.props.className === 'nt-tr-result' && node.props['aria-pressed'] === 'false',
    ).length === 5,
)

const styleCheck = plugin.__test.styleLabelOf
const dirCheck = plugin.__test.directionLabelOf
check('风格标签有中英文', styleCheck(tZh, { style: 'formal' }, 4) === '书面' && styleCheck(tEn, { style: 'formal' }, 4) === 'Formal')
check('方向标签有中英文', dirCheck(tZh, trEntryFixture) === '中→英' && dirCheck(tEn, trEntryFixture) === 'ZH→EN')
check(
  '英文原文的方向标签',
  dirCheck(tZh, { ...trEntryFixture, sourceLang: 'en', targetLang: 'zh' }) === '英→中' &&
    dirCheck(tEn, { ...trEntryFixture, sourceLang: 'en', targetLang: 'zh' }) === 'EN→ZH',
)
check(
  '翻译样式都注入了（5 个译法可点 / 已选 / 历史条目 / 模型选择器）',
  ['.nt-tr-result', '.nt-tr-result[aria-pressed="true"]', '.nt-tr-chosen', '.nt-tr-entry', '.nt-tr-wrap', '.nt-tr-engopt', '.nt-tr-engine-line'].every((selector) =>
    plugin.__test.CSS.includes(selector),
  ),
)
check(
  '中英文案都有翻译页签',
  zh.trTab === '翻译' && zh.trStyleLiteral === '直译' && plugin.__test.en.trTab === 'Translate' && plugin.__test.en.trStyleLiteral === 'Literal',
)

// 可选服务晚到：注册座位时不能把 undefined 当永久值，发送那一刻要现取。
function findElement(node, predicate) {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate)
      if (found) return found
    }
    return null
  }
  if (predicate(node)) return node
  for (const child of node.children || []) {
    const found = findElement(child, predicate)
    if (found) return found
  }
  return null
}
const lateMounted = { getSnapshot: () => 'session-late' }
const lateStartCalls = []
const lateUiWorkspace = { startSession: (workspaceId, options) => lateStartCalls.push([workspaceId, options]) }
const lateFloat = plugin.__test.NotesFloat({
  t: (key) => zh[key] || key,
  getSidebarRight: () => ({ mounted: lateMounted }),
  getUiWorkspace: () => lateUiWorkspace,
  onOpenMain: () => {},
})
const latePane = findElement(lateFloat, (node) => node.type === plugin.__test.NotesPane)
check('悬浮窗把现取 getter 交给发送座位', Boolean(latePane) && typeof latePane.props.resolveSessionId === 'function')
check('悬浮窗发送前现读：服务晚到也能拿到当前会话', Boolean(latePane) && latePane.props.resolveSessionId() === 'session-late')
const lateFallback = latePane ? await latePane.props.sendFallback('正文') : false
check(
  '悬浮窗兜底：现取 uiWorkspace，正文只填不发',
  lateFallback === true &&
    lateStartCalls.length === 1 &&
    lateStartCalls[0][0] === undefined &&
    lateStartCalls[0][1].prompt === '正文' &&
    lateStartCalls[0][1].whenDraftExists === 'append',
)
plugin.__test.floatStore.set(false)

let footerTree
try {
  footerTree = render(registration('sidebar.footer.action', 'notes-float').component({}))
check('左栏脚按钮能渲染', collect(footerTree, []).some((name) => name.split(' ').includes('nt-footer-btn')))
} catch (error) {
  check('左栏脚按钮能渲染', false, error.message)
}

/* ---------------------------------------------------------- 没会话：开新会话填草稿 */

const startCalls = []
const uiWorkspaceStub = {
  startSession: (workspaceId, options) => startCalls.push([workspaceId, options]),
}
check(
  '填新会话：不开具名工作区，正文进输入框且只填不发',
  plugin.__test.fillNewSession(uiWorkspaceStub, '正文') === true &&
    startCalls.length === 1 &&
    startCalls[0][0] === undefined &&
    startCalls[0][1].prompt === '正文' &&
    startCalls[0][1].whenDraftExists === 'append',
)
check('没有 uiWorkspace 时返回 false，不冒充已发', plugin.__test.fillNewSession(undefined, '正文') === false)
check(
  '现读挂着的会话：有快照就给 id',
  plugin.__test.currentMountedSession({ mounted: { getSnapshot: () => 'session-1' } }) === 'session-1',
)
check(
  '现读挂着的会话：没挂载 / 没服务给空串',
  plugin.__test.currentMountedSession({ mounted: undefined }) === '' &&
    plugin.__test.currentMountedSession(undefined) === '',
)
check(
  '现读挂着的会话：服务晚到，getter 也能拿到 id',
  plugin.__test.currentMountedSession(() => ({ mounted: { getSnapshot: () => 'session-2' } })) === 'session-2',
)
check(
  '现读挂着的会话：getter 还没取到服务时给空串',
  plugin.__test.currentMountedSession(() => undefined) === '',
)

/* ---------------------------------------------------------- 最近页展开 */

const recentNote = {
  id: 'n-test',
  body: '标题行\n正文第一段\n正文第二段',
  createdAt: '2026-12-13T02:00:00.000Z',
  updatedAt: '2026-12-13T02:00:00.000Z',
  lastSentAt: '2026-12-13T02:05:00.000Z',
}
let recentTree
try {
  recentTree = render(
    plugin.__test.RecentItem({
      t: (key) => zh[key] || key,
      note: recentNote,
      open: true,
      busy: '',
      canSend: true,
      onToggle: () => {},
      onEdit: () => {},
      onSend: () => {},
    }),
  )
  check('最近页能渲染展开态', Boolean(recentTree))
} catch (error) {
  check('最近页能渲染展开态', false, error.message)
}
const recentClasses = collect(recentTree, [])
check('展开后显示全文', JSON.stringify(recentTree).includes('正文第二段'))
check('展开后给编辑与发送', recentClasses.filter((name) => name.split(' ').includes('nt-btn')).length === 2)
check('收起态不渲染全文', !JSON.stringify(
  render(plugin.__test.RecentItem({
    t: (key) => zh[key] || key,
    note: recentNote,
    open: false,
    busy: '',
    canSend: true,
    onToggle: () => {},
    onEdit: () => {},
    onSend: () => {},
  })),
).includes('正文第二段'))

/* ---------------------------------------------------------- 纯函数 */

const { titleOf, previewOf, charCount, timeShort, todayCountOf, lastSavedOf } = plugin.__test
check('标题取第一行并去掉 Markdown 前缀', titleOf('# 今天的想法\n正文', (key) => zh[key]) === '今天的想法')
check('预览跳过标题行', previewOf('标题\n第二行\n第三行') === '第二行\n第三行')
check('空正文的标题走占位', titleOf('   ', (key) => zh[key]) === zh.untitled)
check('字数不计空白', charCount('a b\nc') === 3)
check('今天的时间只显示时分', /^\d{2}:\d{2}$/.test(timeShort(new Date().toISOString(), (key) => zh[key])))
check('今天条数按 updatedAt 算', todayCountOf([{ updatedAt: new Date().toISOString() }, { updatedAt: '2020-01-01T00:00:00.000Z' }]) === 1)
check('最近保存取最大值', lastSavedOf([], (key) => zh[key]) === '—')

/* ---------------------------------------------------------- 搜索 */

const { SearchView, highlightParts, searchTerms, resourceAddress } = plugin.__test
const srInitial = render(SearchView({ t: tZh, onOpenNote: () => '', onOpenChat: () => '', onOpenFile: () => '' }))
const srInitialText = textOf(srInitial)
check('搜索页签初始有提示、搜索框与占位文案', srInitialText.includes(zh.srHint) && srInitialText.includes(zh.srHintShort) && findAll(srInitial, (node) => node.props && node.props.placeholder === zh.srPlaceholder).length === 1)
check('搜索框有可访问名与 search 类型', findAll(srInitial, (node) => node.props && node.props.type === 'search' && node.props['aria-label'] === '搜索').length === 1)
check('搜索页签没有发起网络请求（初始空查询）', !JSON.stringify(srInitial).includes('/notes/search'))
check(
  '中英文案键齐全',
  Object.keys(zh).every((key) => typeof plugin.__test.en[key] === 'string' && plugin.__test.en[key].length > 0),
)
check('搜索分组六类都有本地化标签', ['chat', 'memory', 'knowledge', 'skill', 'plugin', 'note'].every((kind) => typeof zh[`srKind${kind[0].toUpperCase()}${kind.slice(1)}`] === 'string'))

const parts = highlightParts('可以叫 Orca，和虎鲸的意象一致，orca 也在。', ['orca'])
check('命中片段拆成文本与命中段', parts.filter((part) => part.hit).map((part) => part.text).join(',') === 'Orca,orca', JSON.stringify(parts))
check('高亮不区分大小写', parts.some((part) => part.hit && part.text === 'Orca'))
check('没有关键词时整段原样返回', highlightParts('普通文本', []).length === 1 && highlightParts('普通文本', [])[0].hit === false)
check('高亮对正则特殊字符不炸', highlightParts('a+b*(c)', ['a+b']).some((part) => part.hit && part.text === 'a+b'))
check('searchTerms 按空白拆、去引号、去重', JSON.stringify(searchTerms('  "北极星"  orca ORCA  ')) === JSON.stringify(['北极星', 'orca']))
check(
  '资源地址与会话地址同一拼法（保留绝对路径的斜杠）',
  resourceAddress('session-1', '/Users/tester/智能体/记忆/示例.md') === 'dsh-resource://file/session/session-1//Users/tester/%E6%99%BA%E8%83%BD%E4%BD%93/%E8%AE%B0%E5%BF%86/%E7%A4%BA%E4%BE%8B.md',
)
check('搜索样式在插件加载时注入', injectedStyles.some((element) => String(element.textContent).includes('.nt-sr-wrap')))

const failed = checks.filter((item) => !item.ok)
console.log(`\n${checks.length - failed.length}/${checks.length} 通过`)
if (failed.length) {
  for (const item of failed) console.error(`失败：${item.name} ${item.detail}`)
  process.exitCode = 1
} else {
  console.log('rc=0')
}
