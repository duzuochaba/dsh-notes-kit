/**
 * 笔记 · 本机搜索索引（Host 侧派生数据）
 *
 * 目标：把一个念头变成能找回原话的检索——对话 + 记忆 / 知识 / 技能 / 插件 / 笔记，
 * 全部在本机完成，不调用模型、不注册模型工具、不注入系统提示：token 成本为 0。
 *
 * 做法：
 *   - 对话读 ~/.dsh/sessions 下的会话日志，只抽「人写的 user 消息正文 + 助手回答的 text 正文
 *     + 会话标题」，跳过 reasoning / tool call / tool result / 系统提示；
 *   - 记忆 / 知识 / 技能 / 插件 / 笔记读本机 Markdown 与 notes.json；
 *   - 存进 ~/.dsh/cache/notes-search/index.db（SQLite FTS5 trigram），派生数据可删重建；
 *   - 增量：按 (mtimeMs, size) 只重建变过的来源，其余跳过；
 *   - 查询：≥3 字的词走 FTS5 三元组子串匹配，更短的词用 LIKE 兜底（FTS5 trigram 只索引 3 字以上）。
 *
 * 索引一律懒建：第一次搜索才开工，不拖慢插件加载；建索引是异步的，搜索用旧索引，返回 building 状态。
 */
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { zstdDecompressSync } from 'node:zlib'

const DB_FILE = 'index.db'
const SCHEMA_VERSION = 1
const ZSTD_MAGIC = 0xfd2fb528
const MAX_QUERY_CHARS = 300
const MIN_QUERY_CHARS = 2
const DEFAULT_PER_KIND = 8
const MAX_FILE_BYTES = 1_500_000
const MAX_TERMS = 8
/** 会话正文中一条消息最长参与索引的字符数：有些粘贴内容或长回复几十万字，留前 20 万足够搜。 */
const MAX_DOC_CHARS = 200_000

/** 结果分组顺序（客户端也按这个顺序排）。 */
export const SEARCH_KINDS = ['chat', 'memory', 'knowledge', 'skill', 'plugin', 'note']

export const DEFAULT_SEARCH_ROOTS = {
  indexDir: '~/.dsh/cache/notes-search',
  sessionsRoot: '~/.dsh/sessions',
  memoryRoot: '~/智能体/记忆',
  knowledgeRoot: '~/智能体/知识',
  skillRoots: ['~/智能体/技能', '~/.dsh/skills'],
  pluginRoot: '~/智能体/插件',
}

function expandHome(value) {
  const text = String(value || '')
  if (text === '~') return homedir()
  if (text.startsWith('~/') || text.startsWith('~\\')) return join(homedir(), text.slice(2))
  return text
}

function shortenHome(value) {
  const home = homedir()
  const text = String(value || '')
  const norm = (s) => (process.platform === 'win32' ? s.replace(/\\/g, '/').toLowerCase() : s)
  const t = norm(text)
  const h = norm(home)
  if (t === h) return '~'
  if (t.startsWith(h + '/')) return `~${text.slice(home.length)}`
  return text
}

/** cordis.patch.yml 的 search 段只覆盖差异；测试里用它把根指到临时目录。 */
export function resolveSearchSettings(raw) {
  const cfg = raw && typeof raw === 'object' ? raw : {}
  const text = (value, fallback) => (typeof value === 'string' && value.trim() ? value.trim() : fallback)
  const roots = (value, fallback) => {
    if (!Array.isArray(value)) return fallback
    const list = value.filter((item) => typeof item === 'string' && item.trim()).map((item) => resolve(expandHome(item)))
    return list.length ? list : fallback
  }
  return {
    indexDir: resolve(expandHome(text(cfg.indexDir, DEFAULT_SEARCH_ROOTS.indexDir))),
    sessionsRoot: resolve(expandHome(text(cfg.sessionsRoot, DEFAULT_SEARCH_ROOTS.sessionsRoot))),
    memoryRoot: resolve(expandHome(text(cfg.memoryRoot, DEFAULT_SEARCH_ROOTS.memoryRoot))),
    knowledgeRoot: resolve(expandHome(text(cfg.knowledgeRoot, DEFAULT_SEARCH_ROOTS.knowledgeRoot))),
    skillRoots: roots(cfg.skillRoots, DEFAULT_SEARCH_ROOTS.skillRoots.map((item) => resolve(expandHome(item)))),
    pluginRoot: resolve(expandHome(text(cfg.pluginRoot, DEFAULT_SEARCH_ROOTS.pluginRoot))),
    maxFileBytes: Math.max(10_000, Number(cfg.maxFileBytes) > 0 ? Number(cfg.maxFileBytes) : MAX_FILE_BYTES),
  }
}

/* ---------------------------------------------------------------- 工具 */

function safeReaddir(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

function safeStat(file) {
  try {
    return statSync(file)
  } catch {
    return null
  }
}

function yieldToLoop() {
  return new Promise((resolvePromise) => setImmediate(resolvePromise))
}

/** 查一个值的 Unicode 码点数（中文一个字算 1，代理对算 1）。 */
function cpLength(text) {
  return Array.from(String(text)).length
}

/**
 * 扫出 zstd 容器里每个独立帧的 [start, end)。DSH 的会话日志是多帧拼接，zstdDecompressSync
 * 对多帧只解第一帧且不报错，必须自己按帧结构走边界（与 @deepseek-ai/dsh-session-persistence-jsonl 同一规则）。
 */
function scanZstdFrames(buffer) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) break
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) break
    offset += 4
    if (offset === buffer.length) break
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 24) !== 0) break
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 32) !== 0
    const checksum = (descriptor & 4) !== 0
    const dictionaryFlag = descriptor & 3
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    if (buffer.length - offset < (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes) break
    offset += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    let complete = false
    for (;;) {
      if (buffer.length - offset < 3) return frames
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 3
      const blockSize = blockHeader >>> 3
      if (blockType === 3) return frames
      const payload = blockType === 1 ? 1 : blockSize
      if (buffer.length - offset < payload) return frames
      offset += payload
      if (lastBlock) {
        complete = true
        break
      }
    }
    if (!complete) return frames
    if (checksum) {
      if (buffer.length - offset < 4) return frames
      offset += 4
    }
    frames.push({ start, end: offset })
  }
  return frames
}

function findLogFile(sessionDir) {
  const names = safeReaddir(sessionDir)
    .filter((entry) => entry.isFile() && /^session\..*\.jsonl(\.zstd)?$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
  return names.find((name) => name.endsWith('.zstd')) ?? names[0]
}

/** 增量台账里一个来源的指纹：文件大小 + mtime（毫秒）。 */
function fingerprint(stat) {
  return { mtimeMs: Math.floor(stat.mtimeMs), size: stat.size }
}

/**
 * 扫会话目录：~/.dsh/sessions/<project>/<session>/session.v4.jsonl(.zstd)。
 * 一个会话是一个来源（uid = chat:<sessionDirName>），重新解析时整会话替换。
 */
function scanSessionSources(root) {
  const out = []
  for (const project of safeReaddir(root)) {
    if (!project.isDirectory() || project.name.startsWith('.')) continue
    const projectDir = join(root, project.name)
    for (const entry of safeReaddir(projectDir)) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const sessionDir = join(projectDir, entry.name)
      const logName = findLogFile(sessionDir)
      if (!logName) continue
      const file = join(sessionDir, logName)
      const stat = safeStat(file)
      if (!stat?.isFile() || stat.size === 0) continue
      out.push({
        uid: `chat:${entry.name}`,
        kind: 'chat',
        path: file,
        sessionId: entry.name,
        ...fingerprint(stat),
      })
    }
  }
  return out
}

/** 递归收一个目录下的 Markdown（跳过隐藏目录、node_modules）。 */
function walkMarkdown(dir, out, accept) {
  for (const entry of safeReaddir(dir)) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      walkMarkdown(full, out, accept)
      continue
    }
    if (!entry.isFile()) continue
    if (!/\.(md|markdown)$/i.test(entry.name)) continue
    if (accept && !accept(full)) continue
    out.push(full)
  }
}

function scanDocSources(cfg) {
  const out = []
  const addFiles = (kind, files) => {
    for (const file of files) {
      const stat = safeStat(file)
      if (!stat?.isFile() || stat.size === 0 || stat.size > cfg.maxFileBytes) continue
      out.push({ uid: `file:${kind}:${file}`, kind, path: file, ...fingerprint(stat) })
    }
  }
  const memory = []
  walkMarkdown(cfg.memoryRoot, memory)
  addFiles('memory', memory)

  const knowledge = []
  walkMarkdown(cfg.knowledgeRoot, knowledge)
  addFiles('knowledge', knowledge)

  const skills = []
  for (const root of cfg.skillRoots) walkMarkdown(root, skills)
  addFiles('skill', skills)

  const plugins = []
  for (const dir of safeReaddir(cfg.pluginRoot)) {
    if (!dir.isDirectory() || dir.name.startsWith('.')) continue
    const pluginDir = join(cfg.pluginRoot, dir.name)
    const readme = join(pluginDir, 'README.md')
    const stat = safeStat(readme)
    if (stat?.isFile()) plugins.push(readme)
    const docs = join(pluginDir, 'docs')
    walkMarkdown(docs, plugins)
  }
  addFiles('plugin', plugins)

  return out
}

/* ---------------------------------------------------------------- 文本抽取 */

function firstLine(text, limit = 56) {
  const line =
    String(text || '')
      .split('\n')
      .map((raw) => raw.replace(/^\s*(?:#{1,6}\s*|[-*+]\s+|\d+[.)]\s*|>\s*)/, '').trim())
      .find(Boolean) || ''
  return line.length > limit ? `${line.slice(0, limit)}…` : line
}

/** Markdown 标题：跳过 YAML frontmatter，取第一个一级/任意级标题，退到文件名。 */
export function markdownTitle(text, fallback) {
  let body = String(text || '').replace(/\r\n/g, '\n')
  if (body.startsWith('---\n')) {
    const end = body.indexOf('\n---\n', 4)
    if (end >= 0) body = body.slice(end + 5)
  }
  for (const line of body.split('\n')) {
    const match = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)
    if (match && match[1].trim()) {
      const title = match[1].trim()
      return title.length > 100 ? `${title.slice(0, 100)}…` : title
    }
  }
  return fallback
}

function projectLabel(cwd) {
  if (!cwd) return ''
  return shortenHome(String(cwd))
}

/** 从会话日志抽可搜索的对话正文（只人类 user 源 + 助手 text 块）。 */
function extractConversation(text, sessionId) {
  let cwd = ''
  let preset = ''
  let title = ''
  let fallbackTitle = ''
  const docs = []
  const consume = (chunk) => {
    for (const line of chunk.split('\n')) {
      if (line.length < 12) continue
      if (line.startsWith('{"type":"session"')) {
        try {
          const header = JSON.parse(line)
          if (typeof header.cwd === 'string') cwd = header.cwd
          if (typeof header.agentPreset === 'string') preset = header.agentPreset
        } catch {
          /* 头部读坏不影响后续抽取 */
        }
        continue
      }
      if (line.includes('"type":"session/title"')) {
        try {
          const event = JSON.parse(line)
          const next = event?.data?.title
          if (typeof next === 'string' && next.trim()) title = next.trim()
        } catch {
          /* 标题读坏忽略 */
        }
        continue
      }
      if (line.includes('"type":"user/message"')) {
        let event
        try {
          event = JSON.parse(line)
        } catch {
          continue
        }
        if (event?.data?.source?.kind !== 'user') continue
        const time = Number(event.time) || 0
        const seq = Number(event.seq)
        const body = []
        for (const block of Array.isArray(event.data.content) ? event.data.content : []) {
          if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) body.push(block.text)
        }
        const joined = body.join('\n').trim().slice(0, MAX_DOC_CHARS)
        if (!joined) continue
        if (!fallbackTitle) fallbackTitle = firstLine(joined, 40)
        docs.push({ seq, time, role: 'user', text: joined })
        continue
      }
      if (line.includes('"type":"assistant/message"')) {
        let event
        try {
          event = JSON.parse(line)
        } catch {
          continue
        }
        const time = Number(event.time) || 0
        const seq = Number(event.seq)
        const body = []
        for (const block of Array.isArray(event?.data?.message?.content) ? event.data.message.content : []) {
          if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) body.push(block.text)
        }
        const joined = body.join('\n').trim().slice(0, MAX_DOC_CHARS)
        if (!joined) continue
        docs.push({ seq, time, role: 'assistant', text: joined })
      }
    }
  }
  consume(text)
  return { sessionId, cwd, preset, title: title || fallbackTitle, docs }
}

async function readConversationLog(file, sessionId) {
  const buffer = await readFile(file)
  if (file.endsWith('.zstd')) {
    const frames = scanZstdFrames(buffer)
    if (frames.length === 0) throw new Error('没有可解压的 zstd 帧')
    let text = ''
    for (const frame of frames) {
      text += zstdDecompressSync(buffer.subarray(frame.start, frame.end)).toString('utf8')
    }
    return extractConversation(text, sessionId)
  }
  return extractConversation(buffer.toString('utf8'), sessionId)
}

/* ---------------------------------------------------------------- 查询解析 */

function chars(text) {
  return Array.from(String(text || ''))
}

/** 把输入拆成关键词：空白分隔，去首尾引号与标点边，最多 8 个。 */
export function tokenizeQuery(query) {
  const raw = String(query || '').trim().slice(0, MAX_QUERY_CHARS)
  if (!raw) return []
  const seen = new Set()
  const terms = []
  for (const piece of raw.split(/\s+/)) {
    let term = piece.replace(/^["'“”‘’「」『』（）()\[\]【】]+|["'“”‘’「」『』（）()\[\]【】]+$/g, '').trim()
    if (!term) continue
    if (!/[\p{L}\p{N}]/u.test(term)) continue
    const key = term.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    terms.push(term)
    if (terms.length >= MAX_TERMS) break
  }
  return terms
}

function escapeLike(term) {
  return `%${String(term).replace(/[\\%_]/g, '\\$&')}%`
}

function quoteFts(term) {
  return `"${String(term).replace(/"/g, '""')}"`
}

/** 命中片段：以第一个命中的关键词为中心，前后取一段纯文本；关键词不落进 HTML，高亮由界面做。 */
export function makeSnippet(text, title, terms) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim()
  const titleText = String(title || '').replace(/\s+/g, ' ').trim()
  const lowTerms = terms.map((term) => String(term).toLowerCase()).filter(Boolean)
  const inText = lowTerms.some((term) => flat.toLowerCase().includes(term))
  const full = inText || !titleText ? flat : `${titleText} · ${flat}`
  const fullLow = full.toLowerCase()
  let hit = -1
  for (const term of lowTerms) {
    const at = fullLow.indexOf(term)
    if (at >= 0 && (hit < 0 || at < hit)) hit = at
  }
  if (hit < 0) {
    const head = chars(full).slice(0, 120).join('')
    return chars(full).length > 120 ? `${head}…` : head
  }
  const hitCp = chars(full.slice(0, hit)).length
  const all = chars(full)
  const before = 42
  const after = 120
  const start = Math.max(0, hitCp - before)
  const end = Math.min(all.length, hitCp + after)
  return `${start > 0 ? '…' : ''}${all.slice(start, end).join('')}${end < all.length ? '…' : ''}`
}

/* ---------------------------------------------------------------- 索引 */

const SCHEMA = `
CREATE TABLE IF NOT EXISTS docs (
  id INTEGER PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  sub TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '',
  time INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS docs_kind_time ON docs(kind, time DESC);
CREATE INDEX IF NOT EXISTS docs_source ON docs(source);
CREATE VIRTUAL TABLE IF NOT EXISTS docs_fts USING fts5(
  text, title, content='docs', content_rowid='id', tokenize='trigram'
);
CREATE TRIGGER IF NOT EXISTS docs_ai AFTER INSERT ON docs BEGIN
  INSERT INTO docs_fts(rowid, text, title) VALUES (new.id, new.text, new.title);
END;
CREATE TRIGGER IF NOT EXISTS docs_ad AFTER DELETE ON docs BEGIN
  INSERT INTO docs_fts(docs_fts, rowid, text, title) VALUES ('delete', old.id, old.text, old.title);
END;
CREATE TRIGGER IF NOT EXISTS docs_au AFTER UPDATE ON docs BEGIN
  INSERT INTO docs_fts(docs_fts, rowid, text, title) VALUES ('delete', old.id, old.text, old.title);
  INSERT INTO docs_fts(rowid, text, title) VALUES (new.id, new.text, new.title);
END;
CREATE TABLE IF NOT EXISTS sources (
  uid TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  mtimeMs INTEGER NOT NULL DEFAULT 0,
  size INTEGER NOT NULL DEFAULT 0
);
`

export function createSearchIndex(settings, options = {}) {
  const warn = options.warn || (() => {})
  const cfg = settings.search
  const dbFile = join(cfg.indexDir, DB_FILE)

  let db = null
  let opened = false
  let closed = false
  let refreshing = false
  let ready = false
  let docsCount = 0
  let lastError = ''
  const progress = { phase: 'idle', done: 0, total: 0 }
  let lastFinishedAt = 0
  let ensurePromise = null

  const stmt = {}

  function open() {
    if (opened) return
    opened = true
    mkdirSync(cfg.indexDir, { recursive: true, mode: 0o700 })
    db = new DatabaseSync(dbFile)
    db.exec('PRAGMA journal_mode = WAL')
    db.exec('PRAGMA synchronous = NORMAL')
    db.exec('PRAGMA busy_timeout = 4000')
    const versionRow = db.prepare('PRAGMA user_version').get() || {}
    if (Number(versionRow.user_version) !== SCHEMA_VERSION) {
      db.exec('DROP TABLE IF EXISTS docs_fts; DROP TABLE IF EXISTS docs; DROP TABLE IF EXISTS sources;')
    }
    db.exec(SCHEMA)
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)
    stmt.countDocs = db.prepare('SELECT COUNT(*) AS n FROM docs')
    stmt.known = db.prepare('SELECT uid, kind, mtimeMs, size FROM sources')
    stmt.deleteSource = db.prepare('DELETE FROM sources WHERE uid = ?')
    stmt.upsertSource = db.prepare(
      'INSERT INTO sources (uid, kind, mtimeMs, size) VALUES (?, ?, ?, ?) ON CONFLICT(uid) DO UPDATE SET kind = excluded.kind, mtimeMs = excluded.mtimeMs, size = excluded.size',
    )
    stmt.deleteDocs = db.prepare('DELETE FROM docs WHERE source = ?')
    stmt.insertDoc = db.prepare(
      'INSERT OR REPLACE INTO docs (uid, kind, title, sub, path, time, text, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    stmt.countKind = db.prepare('SELECT COUNT(*) AS n FROM docs WHERE kind = ?')
    docsCount = Number(stmt.countDocs.get()?.n) || 0
    // 盘上已有建好的索引：先当可用（查询路由会先等一次增量对账再查），
    // 重开 DSH 后第一次搜索不用再空等一轮 building 轮询；空库仍是 false，走建索引路径。
    if (docsCount > 0) ready = true
  }

  async function scanAll() {
    const sessions = scanSessionSources(cfg.sessionsRoot)
    const docs = scanDocSources(cfg)
    const out = [...sessions, ...docs]
    // 笔记是一个来源：notes.json 变了整份重建（条数上限 2000，很小）。
    if (settings.dataFile) {
      const stat = safeStat(settings.dataFile)
      if (stat?.isFile() && stat.size > 0) {
        out.push({ uid: 'notes:file', kind: 'note', path: settings.dataFile, ...fingerprint(stat) })
      }
    }
    return out
  }

  function deleteSourceDocs(sourceUid) {
    stmt.deleteDocs.run(sourceUid)
    stmt.deleteSource.run(sourceUid)
  }

  function insertDocRow(doc) {
    stmt.insertDoc.run(doc.uid, doc.kind, doc.title || '', doc.sub || '', doc.path || '', doc.time || 0, doc.text || '', doc.source)
  }

  /** 把一个来源重建进索引（调用方已开事务）。 */
  async function reindexSource(source) {
    if (source.kind === 'chat') {
      const parsed = await readConversationLog(source.path, source.sessionId)
      stmt.deleteDocs.run(source.uid)
      const title = parsed.title || ''
      const sub = projectLabel(parsed.cwd)
      for (const doc of parsed.docs) {
        if (!doc.text) continue
        insertDocRow({
          uid: `${source.sessionId}#${doc.seq}`,
          kind: 'chat',
          title,
          sub,
          path: source.sessionId,
          time: doc.time,
          text: doc.text,
          source: source.uid,
        })
      }
      stmt.upsertSource.run(source.uid, source.kind, source.mtimeMs, source.size)
      return
    }
    if (source.kind === 'note') {
      const raw = await readFile(settings.dataFile, 'utf8')
      let parsed = null
      try {
        parsed = JSON.parse(raw)
      } catch {
        throw new Error('notes.json 不是合法 JSON')
      }
      const notes = Array.isArray(parsed?.notes) ? parsed.notes : []
      stmt.deleteDocs.run(source.uid)
      for (const note of notes) {
        if (!note || typeof note.body !== 'string' || !note.body.trim()) continue
        const id = String(note.id || '')
        if (!id) continue
        insertDocRow({
          uid: `note:${id}`,
          kind: 'note',
          title: firstLine(note.body),
          sub: '',
          path: id,
          time: Date.parse(note.updatedAt) || Date.parse(note.createdAt) || 0,
          text: note.body.slice(0, MAX_DOC_CHARS),
          source: source.uid,
        })
      }
      stmt.upsertSource.run(source.uid, source.kind, source.mtimeMs, source.size)
      return
    }
    // memory / knowledge / skill / plugin：一份 Markdown 一条文档
    const text = await readFile(source.path, 'utf8')
    const title = markdownTitle(text, basename(source.path, extname(source.path)))
    stmt.deleteDocs.run(source.uid)
    insertDocRow({
      uid: source.uid,
      kind: source.kind,
      title,
      sub: shortenHome(source.path),
      path: source.path,
      time: source.mtimeMs,
      text: text.slice(0, MAX_DOC_CHARS),
      source: source.uid,
    })
    stmt.upsertSource.run(source.uid, source.kind, source.mtimeMs, source.size)
  }

  /**
   * 增量刷新：扫一遍来源清单与台账比指纹，只重建变过的；删掉消失的。
   * 整个刷新在一个事务里；按文件 await，期间不会卡死事件循环。
   */
  async function runRefresh() {
    lastError = ''
    const started = Date.now()
    progress.phase = 'scan'
    progress.done = 0
    progress.total = 0
    try {
      open()
      const sources = await scanAll()
      if (closed) return
      progress.total = sources.length
      progress.phase = 'index'
      const known = new Map()
      for (const row of stmt.known.all()) known.set(row.uid, row)
      const present = new Set(sources.map((item) => item.uid))

      db.exec('BEGIN IMMEDIATE')
      try {
        for (const uid of known.keys()) {
          if (!present.has(uid)) deleteSourceDocs(uid)
        }
        for (const source of sources) {
          if (closed) throw new Error('index closed')
          const previous = known.get(source.uid)
          if (previous && previous.kind === source.kind && Number(previous.mtimeMs) === source.mtimeMs && Number(previous.size) === source.size) {
            progress.done += 1
            continue
          }
          try {
            await reindexSource(source)
          } catch (error) {
            warn(`索引 ${source.uid} 失败（保留旧数据）`, error)
          }
          progress.done += 1
          if (progress.done % 16 === 0) await yieldToLoop()
        }
        db.exec('COMMIT')
      } catch (error) {
        try {
          db.exec('ROLLBACK')
        } catch {
          /* 事务可能已结束 */
        }
        throw error
      }
      docsCount = Number(stmt.countDocs.get()?.n) || 0
      ready = true
      lastFinishedAt = Date.now()
      progress.phase = 'idle'
      void started
    } catch (error) {
      progress.phase = 'idle'
      if (!closed) {
        lastError = error?.message || String(error)
        warn('建立搜索索引失败', error)
      }
    }
  }

  function ensureFresh() {
    if (closed) return Promise.resolve()
    if (refreshing) return ensurePromise
    refreshing = true
    ensurePromise = runRefresh().finally(() => {
      refreshing = false
      ensurePromise = null
    })
    return ensurePromise
  }

  /** 不等刷新完成，只保证有一个刷新在跑（搜索路由用）。 */
  function kick() {
    if (closed || refreshing) return
    ensureFresh().catch(() => {})
  }

  function stateOf() {
    return {
      ready,
      building: !ready && refreshing,
      refreshing,
      phase: progress.phase,
      progress: { done: progress.done, total: progress.total },
      docs: docsCount,
      lastError,
      lastFinishedAt,
    }
  }

  function queryKind(kind, longTerms, shortTerms, limit) {
    const cols = ['d.uid', 'd.kind', 'd.title', 'd.sub', 'd.path', 'd.time', 'd.text']
    const select = `SELECT ${cols.join(', ')} FROM `
    if (longTerms.length > 0) {
      const match = longTerms.map(quoteFts).join(' AND ')
      const shortCond = shortTerms.map(() => `(d.text LIKE ? ESCAPE '\\' OR d.title LIKE ? ESCAPE '\\')`).join(' AND ')
      const sql = `${select}docs_fts JOIN docs d ON d.id = docs_fts.rowid WHERE docs_fts MATCH ? AND d.kind = ?${shortCond ? ` AND ${shortCond}` : ''} ORDER BY docs_fts.rank LIMIT ?`
      const params = [match, kind]
      for (const term of shortTerms) {
        const pattern = escapeLike(term)
        params.push(pattern, pattern)
      }
      params.push(limit)
      return db.prepare(sql).all(...params)
    }
    const cond = shortTerms.map(() => `(d.text LIKE ? ESCAPE '\\' OR d.title LIKE ? ESCAPE '\\')`).join(' AND ')
    const sql = `${select}docs d WHERE d.kind = ?${cond ? ` AND ${cond}` : ''} ORDER BY d.time DESC LIMIT ?`
    const params = [kind]
    for (const term of shortTerms) {
      const pattern = escapeLike(term)
      params.push(pattern, pattern)
    }
    params.push(limit)
    return db.prepare(sql).all(...params)
  }

  /**
   * 同步查询当前索引（最多等一次已落盘的查询，几百毫秒内）。
   * 没建好索引时返回 ready:false / building:true，界面据此显示进度并轮询。
   */
  function search(query, opts = {}) {
    const started = Date.now()
    const text = String(query || '').trim()
    const state = stateOf()
    const resultBase = {
      query: text,
      elapsedMs: 0,
      total: 0,
      groups: [],
      perKind: Math.max(1, Math.min(20, Number(opts.perKind) || DEFAULT_PER_KIND)),
      ...state,
    }
    if (!opened || !ready) return { ...resultBase, elapsedMs: Date.now() - started }
    const terms = tokenizeQuery(text)
    if (chars(text).length < MIN_QUERY_CHARS || terms.length === 0) {
      return { ...resultBase, tooShort: true, elapsedMs: Date.now() - started }
    }
    const longTerms = terms.filter((term) => cpLength(term) >= 3)
    const shortTerms = terms.filter((term) => cpLength(term) < 3)
    const perKind = resultBase.perKind
    const groups = []
    let total = 0
    for (const kind of SEARCH_KINDS) {
      let rows
      try {
        rows = queryKind(kind, longTerms, shortTerms, kind === 'chat' ? perKind * 3 : perKind)
      } catch (error) {
        lastError = error?.message || String(error)
        continue
      }
      const results = []
      const perSession = new Map()
      for (const row of rows) {
        let sessionId = ''
        if (kind === 'chat') {
          sessionId = String(row.path || '')
          const seen = perSession.get(sessionId) || 0
          if (seen >= 2) continue
          perSession.set(sessionId, seen + 1)
        }
        results.push({
          uid: row.uid,
          kind,
          title: row.title || '',
          sub: row.sub || '',
          path: row.path || '',
          time: Number(row.time) || 0,
          snippet: makeSnippet(row.text, row.title, terms),
          ...(kind === 'chat' ? { sessionId } : {}),
          ...(kind === 'note' ? { noteId: row.path } : {}),
        })
        if (results.length >= perKind) break
      }
      if (results.length > 0) {
        groups.push({ kind, results })
        total += results.length
      }
    }
    return { ...resultBase, total, groups, elapsedMs: Date.now() - started }
  }

  function close() {
    closed = true
    for (const key of Object.keys(stmt)) {
      try {
        stmt[key].close?.()
      } catch {
        /* 已关闭 */
      }
    }
    try {
      db?.close()
    } catch {
      /* 已关闭 */
    }
    db = null
    opened = false
  }

  return {
    dbFile,
    ensureFresh,
    kick,
    search,
    state: stateOf,
    close,
    get closed() {
      return closed
    },
  }
}
