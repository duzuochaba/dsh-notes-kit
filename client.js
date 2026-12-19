/**
 * 笔记 · Client
 *
 * 两个座位，一套数据：
 *   - 右栏 `sidebar.right.pane.tab`：写 / 改 / 存 / 发到当前对话；336 宽单列，编辑区在上，最近笔记在下。
 *   - 主面板 `main` + 左栏 `sidebar.panellist`：所有笔记平铺成卡片墙，点卡片进编辑弹层。
 *
 * 边界：主面板不负责「发到会话」——它拿不到当前会话 id，发送只放在右栏（session 座位）。
 * 数据只经 Host 的本机路由（笔记四条 + 翻译三条），Client 不直接写盘。
 */
window.__ModuleLoader__.load({
  id: 'dsh-notes-kit',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'notes'
    const PANEL_ID = 'notes'
    const ID = 'dsh-notes-kit'
    const KIND = 'notesBrowser'
    const STYLE_ID = 'dsh-notes-plugin-style'

    /* ------------------------------------------------------------ 文案 */

    const zh = {
      brand: '笔记',
      count: '{n} 条',
      new: '新建笔记',
      newNote: '新建',
      openNote: '打开编辑',
      editNote: '编辑笔记',
      save: '保存',
      saving: '保存中…',
      saved: '已保存',
      send: '发到当前会话',
      sendShort: '发到会话',
      sending: '发送中…',
      sent: '已发到当前对话',
      sentToDraft: '会话没开跑：内容已放回输入框，按发送即可',
      sentToNew: '没开会话：已新开一个会话，内容填进输入框，回车发送',
      sentFlag: '已发',
      noSession: '没有当前会话，不能发送',
      noWorkspace: '没有可开会话的项目空间，内容仍在编辑区',
      needBody: '先写点内容',
      draftHint: '写一条笔记…  ⌘/Ctrl + Enter 保存',
      editHint: '改完保存，或直接发到当前对话',
      editing: '编辑中',
      cancelEdit: '退出编辑，改成新笔记',
      cancel: '取消',
      delete: '删除',
      confirmDelete: '确认删除',
      deleted: '已删除',
      deleting: '删除中…',
      recent: '最近',
      writeTab: '写',
      edit: '编辑',
      startWriting: '去写一条',
      allNotes: '在整页看全部 {n} 条 ↗',
      openMain: '在整页打开 ↗',
      loading: '正在读笔记…',
      retry: '重试',
      emptyShort: '还没有笔记。写一条，保存后会出现在这里与整页。',
      emptyTitle: '还没有笔记',
      emptyBody: '在右栏「笔记」里写第一条；保存后，每一条都会在这里平铺成卡片。',
      untitled: '（无标题）',
      yesterday: '昨天',
      words: '{n} 字',
      unitNotes: '条笔记',
      today: '今天改过 {n} 条',
      lastSaved: '最近保存',
      hintSave: '写、改、存都在本机；存完可直接发到当前对话',
      editingHint: '改完保存，或直接发到当前对话',
      savedHint: '点保存后写入本机文件',
      emptyFootnote: '空笔记不占地方',
      localOnly: '本机',
      localSave: '本机保存',
      close: '关闭',
      sendInRight: '发到会话在右栏',
      unsavedHint: '有未保存的改动',
      discard: '放弃改动',
      keepEditing: '继续编辑',
      guideTitle: '笔记',
      floatTitle: '笔记窗口',
      floatOpen: '打开笔记窗口',
      floatClose: '收起笔记窗口',
      guideDesc: '写、改、存，然后直接发到当前对话；主面板把每一条平铺出来。',
      trTab: '翻译',
      trAuto: '自动',
      trZhEn: '中→英',
      trEnZh: '英→中',
      trZh: '中文',
      trEn: '英文',
      trPlaceholder: '输入中文译成英文，输入英文译成中文…',
      trRun: '翻译',
      trRunning: '正在翻译…',
      trRunningSec: '正在请{model}翻译… {n} 秒',
      trRunHint: '⌘/Ctrl + Enter 翻译',
      trChars: '{n}/{max}',
      trNeedText: '先输入要翻译的内容',
      trEngine: '{kind} · {name}',
      trModel: '翻译模型',
      trModelDefault: '主模型',
      trModelLocal: '本地模型',
      trLocalMissing: '这台电脑没配本地模型，只列出 DSH 主模型',
      trNoModel: '没有可用的翻译模型：{reason}',
      trModelPrefError: '模型选择没记上：{message}',
      trUsedModel: '模型：{name}',
      trHistory: '历史翻译',
      trHistoryCount: '{n} 条',
      trLoading: '正在读翻译记录…',
      trEmpty: '还没有翻译记录。输入中文或英文，选一个译法。',
      trRetry: '重试',
      trResults: '5 个译法',
      trFull: '原文',
      trChosen: '已选',
      trPick: '选这个',
      trUnchosen: '未选',
      trSelected: '已记录：选「{style}」',
      trPickError: '记录选择失败：{message}',
      trDone: '5 个译法已生成，点选一个记录你的选择',
      trMore: '再看 {n} 条',
      trStyleLiteral: '直译',
      trStyleNatural: '自然',
      trStyleConcise: '简洁',
      trStyleCasual: '口语',
      trStyleFormal: '书面',
      srTab: '搜索',
      srPlaceholder: '搜对话、记忆、知识、技能、插件、笔记…',
      srHint: '在本机搜智能体内的对话，以及记忆、知识、技能、插件和笔记。不调用模型。',
      srHintShort: '多个词用空格隔开，全部命中才算。至少 2 个字。',
      srBuilding: '正在建立本机索引… {n}%（第一次约 20–40 秒，之后每次检索都很快）',
      srBuildingPending: '正在准备本机索引…',
      srRefreshing: '索引在后台更新',
      srSummary: '{n} 条结果',
      srLocal: '本机检索，不调用模型',
      srNoResult: '没有找到「{q}」。换几个词试试，多个词用空格隔开。',
      srTooShort: '至少输入 2 个字（多个词用空格隔开）',
      srSearching: '正在搜索…',
      srError: '搜索失败：{message}',
      srRetry: '重试',
      srKindChat: '对话',
      srKindMemory: '记忆',
      srKindKnowledge: '知识',
      srKindSkill: '技能',
      srKindPlugin: '插件',
      srKindNote: '笔记',
      srUntitledChat: '（未命名对话）',
      srNoteGone: '这条笔记已经不在了',
      srNoWorkspace: '当前没有可跳转会话的入口',
      srNoSessionForFile: '先打开一个对话，才能在右侧栏预览文件',
      srOpenFailed: '打开失败：{message}',
    }

    const en = {
      brand: 'Notes',
      count: '{n} notes',
      new: 'New note',
      newNote: 'New note',
      openNote: 'Open note',
      editNote: 'Edit note',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      send: 'Send to conversation',
      sendShort: 'Send',
      sending: 'Sending…',
      sent: 'Sent to this conversation',
      sentToDraft: 'Conversation not running: text is back in the composer',
      sentToNew: 'No conversation open: started one with the text in the composer — press Enter to send',
      sentFlag: 'Sent',
      noSession: 'No current conversation to send to',
      noWorkspace: 'No project space to open a conversation in; the text stays in the editor',
      needBody: 'Write something first',
      draftHint: 'Write a note…  ⌘/Ctrl + Enter to save',
      editHint: 'Save your edits, or send them straight to the conversation',
      editing: 'Editing',
      cancelEdit: 'Leave editing and start a new note',
      cancel: 'Cancel',
      delete: 'Delete',
      confirmDelete: 'Confirm delete',
      deleted: 'Deleted',
      deleting: 'Deleting…',
      recent: 'Recent',
      writeTab: 'Write',
      edit: 'Edit',
      startWriting: 'Write one',
      allNotes: 'All {n} notes on the full page ↗',
      openMain: 'Open full page ↗',
      loading: 'Reading notes…',
      retry: 'Retry',
      emptyShort: 'No notes yet. Write one and it appears here and on the full page.',
      emptyTitle: 'No notes yet',
      emptyBody: 'Write your first note in the right sidebar; every saved note appears here as a card.',
      untitled: '(untitled)',
      yesterday: 'Yesterday',
      words: '{n} chars',
      unitNotes: 'notes',
      today: 'Edited today {n}',
      lastSaved: 'Last saved',
      hintSave: 'Write, edit and save locally; send when ready',
      editingHint: 'Save your edits, or send them to the conversation',
      savedHint: 'Writes to a local file on save',
      emptyFootnote: 'Empty notes take no space',
      localOnly: 'Local',
      localSave: 'Saved locally',
      close: 'Close',
      sendInRight: 'Send from the right sidebar',
      unsavedHint: 'Unsaved changes',
      discard: 'Discard changes',
      keepEditing: 'Keep editing',
      guideTitle: 'Notes',
      floatTitle: 'Notes window',
      floatOpen: 'Open the notes window',
      floatClose: 'Close the notes window',
      guideDesc: 'Write, edit, save, then send straight to the current conversation; the main panel tiles every note.',
      trTab: 'Translate',
      trAuto: 'Auto',
      trZhEn: 'ZH→EN',
      trEnZh: 'EN→ZH',
      trZh: 'Chinese',
      trEn: 'English',
      trPlaceholder: 'Chinese or English in — five translations out…',
      trRun: 'Translate',
      trRunning: 'Translating…',
      trRunningSec: '{model} is translating… {n}s',
      trRunHint: '⌘/Ctrl + Enter to translate',
      trChars: '{n}/{max}',
      trNeedText: 'Type something to translate first',
      trEngine: '{kind} · {name}',
      trModel: 'Translation model',
      trModelDefault: 'Main model',
      trModelLocal: 'Local model',
      trLocalMissing: 'No local model on this computer — showing the DSH main model only',
      trNoModel: 'No translation model available: {reason}',
      trModelPrefError: 'Could not save model choice: {message}',
      trUsedModel: 'Model: {name}',
      trHistory: 'History',
      trHistoryCount: '{n}',
      trLoading: 'Reading translations…',
      trEmpty: 'No translations yet. Type Chinese or English and pick one of five.',
      trRetry: 'Retry',
      trResults: '5 versions',
      trFull: 'Source',
      trChosen: 'Chosen',
      trPick: 'Pick',
      trUnchosen: 'Not chosen',
      trSelected: 'Recorded: “{style}”',
      trPickError: 'Could not record your choice: {message}',
      trDone: 'Five versions ready — pick one to record your choice',
      trMore: 'Show {n} more',
      trStyleLiteral: 'Literal',
      trStyleNatural: 'Natural',
      trStyleConcise: 'Concise',
      trStyleCasual: 'Casual',
      trStyleFormal: 'Formal',
      srTab: 'Search',
      srPlaceholder: 'Search chats, memory, knowledge, skills, plugins, notes…',
      srHint: 'Search conversations in this agent, plus memory, knowledge, skills, plugins and notes. All local, no model call.',
      srHintShort: 'Separate words with spaces — every word must match. Two characters minimum.',
      srBuilding: 'Building the local index… {n}% (about 20–40s the first time; fast afterwards)',
      srBuildingPending: 'Preparing the local index…',
      srRefreshing: 'Index refreshing in background',
      srSummary: '{n} results',
      srLocal: 'Local search, no model call',
      srNoResult: 'Nothing found for “{q}”. Try fewer or different words; separate multiple words with spaces.',
      srTooShort: 'Type at least 2 characters (separate words with spaces)',
      srSearching: 'Searching…',
      srError: 'Search failed: {message}',
      srRetry: 'Retry',
      srKindChat: 'Chats',
      srKindMemory: 'Memory',
      srKindKnowledge: 'Knowledge',
      srKindSkill: 'Skills',
      srKindPlugin: 'Plugins',
      srKindNote: 'Notes',
      srUntitledChat: '(untitled chat)',
      srNoteGone: 'That note is no longer there',
      srNoWorkspace: 'No way to jump to a conversation right now',
      srNoSessionForFile: 'Open a conversation first to preview files in the right sidebar',
      srOpenFailed: 'Could not open: {message}',
    }

    /* ------------------------------------------------------------ 样式 */

    const CSS = `
.nt-root{--nt-blue:#103060;--nt-green:#487048;--nt-orange:#d08030;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.45}
body[data-ds-dark-theme] .nt-root{--nt-blue:#7ea2dd;--nt-green:#8cbc93;--nt-orange:#e6a365}
.nt-root *,.nt-root *::before,.nt-root *::after{box-sizing:border-box}
.nt-head{flex:none;display:flex;align-items:center;gap:8px;padding:12px 12px 8px}
.nt-mark{flex:none;width:24px;height:24px;border-radius:7px;display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent)}
.nt-name{font-size:13px;font-weight:600;letter-spacing:.01em}
.nt-meta{font-size:10.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.nt-hint{font-size:10px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-hint-warn{color:var(--dsw-alias-state-warn-primary)}
.nt-grow{flex:1;min-width:0}
.nt-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:24px;padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;line-height:1;cursor:pointer;white-space:nowrap}
.nt-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.nt-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
.nt-btn:disabled{opacity:.45;cursor:default;background:transparent}
.nt-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.nt-btn-primary:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 88%,#000)}
.nt-btn-primary:disabled{background:var(--dsw-alias-brand-primary)}
.nt-btn-quiet{border-color:transparent;color:var(--dsw-alias-label-secondary)}
.nt-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent)}
.nt-icon-btn{appearance:none;flex:none;width:26px;height:26px;padding:0;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.nt-icon-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}
.nt-icon-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
.nt-icon-btn:disabled{opacity:.4;cursor:default;background:transparent}
.nt-icon-danger{color:var(--dsw-alias-state-error-primary)}
.nt-tabs{flex:none;display:flex;align-items:center;gap:3px;padding:12px 12px 6px}
.nt-tablist{display:flex;align-items:center;gap:3px}
.nt-tab{appearance:none;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;line-height:1;padding:4px 8px;cursor:pointer}
.nt-tab:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.nt-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);font-weight:600}
.nt-tab:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
.nt-root.nt-pane{container-type:inline-size}
@container (max-width:322px){.nt-open-main{display:none}}
.nt-sr-wrap{flex:1;min-height:0;display:flex;flex-direction:column;padding:0 12px 10px}
.nt-sr-host{flex:1;min-height:0;flex-direction:column}
.nt-sr-box{flex:none;display:flex;align-items:center;gap:6px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--nt-surface,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}
.nt-sr-box:focus-within{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 60%,var(--dsw-alias-border-l2))}
.nt-sr-icon{flex:none;color:var(--dsw-alias-label-secondary)}
.nt-sr-input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:inherit;font:inherit;font-size:12px;line-height:1.4;padding:7px 0}
.nt-sr-input::placeholder{color:var(--dsw-alias-label-secondary)}
.nt-sr-status{flex:none;display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-height:18px;padding:5px 1px 5px;font-size:10.5px;line-height:1.45;color:var(--dsw-alias-label-secondary)}
.nt-sr-status[data-tone="error"]{color:var(--dsw-alias-state-error-primary)}
.nt-sr-bar{flex:none;height:2px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);overflow:hidden;margin:0 1px 6px}
.nt-sr-bar>i{display:block;height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .2s ease}
.nt-sr-list{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:9px;padding:0 2px 4px 0}
.nt-sr-group{display:flex;flex-direction:column;gap:2px}
.nt-sr-head{display:flex;align-items:center;gap:5px;padding:1px 2px 2px;font-size:10.5px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.nt-sr-count{font-weight:400;font-variant-numeric:tabular-nums;opacity:.8}
.nt-sr-item{appearance:none;display:flex;flex-direction:column;gap:2px;width:100%;padding:6px 8px;border:1px solid transparent;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.nt-sr-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.nt-sr-item:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:-2px}
.nt-sr-title{font-size:11.5px;font-weight:600;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-sr-meta{display:flex;align-items:center;gap:5px;font-size:10px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-sr-meta-drop{overflow:hidden;text-overflow:ellipsis}
.nt-sr-snippet{font-size:11px;line-height:1.55;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere}
.nt-sr-mark{background:color-mix(in srgb,var(--nt-orange) 26%,transparent);border-radius:2px;padding:0 1px;color:inherit}
.nt-sr-empty{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px;padding:8px 2px;font-size:11.5px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.nt-sr-retry{appearance:none;border:0;padding:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:10.5px;cursor:pointer}
.nt-sr-retry:hover{text-decoration:underline}
.nt-float .nt-sr-box{background:var(--nt-surface)}
.nt-compose{flex:1;min-height:0;display:flex;flex-direction:column;margin:0 12px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.nt-compose[data-editing="1"],.nt-compose:focus-within{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1))}
.nt-compose-tip{flex:none;display:flex;align-items:center;gap:5px;padding:4px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.nt-edit-chip{display:inline-block;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 7px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,transparent);border-radius:999px;color:var(--dsw-alias-brand-primary);font-size:10.5px}
.nt-area{display:block;flex:1;min-height:120px;width:100%;padding:9px 10px;border:0;background:transparent;color:inherit;font:inherit;font-size:12px;line-height:1.55;resize:none;outline:none}
.nt-area:focus-visible,.nt-dialog-area:focus-visible,.nt-tr-area:focus-visible{outline:none}
.nt-area::placeholder{color:var(--dsw-alias-label-secondary)}
.nt-compose-bar{flex:none;display:flex;align-items:center;gap:6px;padding:6px 8px;border-top:1px solid var(--dsw-alias-border-l1)}
.nt-status{flex:none;display:flex;align-items:center;gap:6px;min-height:18px;padding:2px 12px 6px;font-size:10.5px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-status[data-tone="ok"]{color:var(--dsw-alias-state-success-primary)}
.nt-status[data-tone="warn"]{color:var(--dsw-alias-state-warn-primary)}
.nt-status[data-tone="error"]{color:var(--dsw-alias-state-error-primary)}
.nt-recent{flex:1;min-height:0;overflow:auto;padding:0 8px 10px}
.nt-item{border-bottom:1px solid var(--dsw-alias-border-l1)}
.nt-item:last-child{border-bottom:0}
.nt-item-head{display:flex;align-items:center;gap:6px;width:100%;padding:7px 6px;border:0;border-radius:7px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.nt-item-head:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.nt-item-head[aria-expanded="true"]{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}
.nt-item-head:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:-1px}
.nt-chevron{flex:none;color:var(--dsw-alias-label-secondary);transition:transform .15s ease}
.nt-item-title{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}
.nt-item-body{padding:0 6px 9px}
.nt-item-text{padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);font-size:11.5px;line-height:1.6;white-space:pre-wrap;word-break:break-word}
.nt-item-actions{display:flex;align-items:center;gap:6px;padding-top:6px}
.nt-row-title{font-size:11.5px;font-weight:600;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-row-meta{display:flex;align-items:center;gap:5px;font-size:10px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.nt-dot{flex:none;width:3px;height:3px;border-radius:50%;background:var(--dsw-alias-label-secondary);opacity:.5}
.nt-flag{font-size:9.5px;line-height:1.3;color:var(--dsw-alias-state-success-primary);border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 35%,transparent);border-radius:999px;padding:0 4px;white-space:nowrap}
.nt-foot{flex:none;display:flex;align-items:center;gap:6px;position:relative;padding:6px 12px 8px;font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.nt-foot::before{content:'';position:absolute;left:12px;right:12px;top:0;height:1px;background:linear-gradient(90deg,var(--nt-blue),var(--nt-green),var(--nt-orange));opacity:.38}
.nt-link{appearance:none;border:0;padding:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:10.5px;cursor:pointer}
.nt-link:hover{text-decoration:underline}
.nt-link:disabled{opacity:.45;cursor:default;text-decoration:none}
.nt-link-danger{color:var(--dsw-alias-state-error-primary)}
.nt-link:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
.nt-path{max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-page{position:relative}
.nt-page::before{content:'';position:absolute;inset:0 0 auto 0;height:200px;pointer-events:none;background:radial-gradient(120% 95% at 10% -10%,color-mix(in srgb,var(--nt-blue) 15%,transparent),transparent 66%),radial-gradient(110% 90% at 100% 0%,color-mix(in srgb,var(--nt-green) 10%,transparent),transparent 62%),radial-gradient(120% 85% at 58% -6%,color-mix(in srgb,var(--nt-orange) 8%,transparent),transparent 58%)}
.nt-overview{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;padding:0 12px 9px;font-size:10.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.nt-overview b{color:var(--dsw-alias-label-primary);font-weight:600;font-size:11.5px}
.nt-body{flex:1;min-height:0;overflow:auto;padding:0 12px 10px}
.nt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:9px;align-content:start}
.nt-card{appearance:none;display:flex;flex-direction:column;gap:5px;min-height:108px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;text-align:left;cursor:pointer}
.nt-card:hover{border-color:var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-layer-1))}
.nt-card:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
.nt-card-title{font-size:12.5px;font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.nt-card-preview{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;word-break:break-word}
.nt-card-foot{margin-top:auto;display:flex;align-items:center;gap:5px;font-size:10px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.nt-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;padding:24px 20px;text-align:center}
.nt-empty-icon{color:var(--dsw-alias-label-secondary);opacity:.7}
.nt-empty-title{font-size:12.5px;font-weight:600}
.nt-empty-body{max-width:300px;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.nt-overlay{position:absolute;inset:0;z-index:5;display:flex;align-items:stretch;justify-content:center;padding:16px;background:color-mix(in srgb,#000 15%,transparent)}
.nt-dialog:focus-within{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l2))}
.nt-dialog{display:flex;flex-direction:column;width:min(720px,100%);height:100%;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-base);box-shadow:0 18px 56px color-mix(in srgb,#000 20%,transparent),0 2px 8px color-mix(in srgb,#000 7%,transparent);overflow:hidden}
.nt-dialog-head{flex:none;display:flex;align-items:center;gap:8px;padding:12px 16px 10px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.nt-dialog-area{flex:1;min-height:0;padding:14px 18px;border:0;background:transparent;color:inherit;font:inherit;font-size:13px;line-height:1.7;resize:none;outline:none}
.nt-dialog-foot{flex:none;display:flex;align-items:center;gap:6px;padding:10px 16px;border-top:1px solid var(--dsw-alias-border-l1)}
.nt-error{max-width:260px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:10.5px;line-height:1.35;color:var(--dsw-alias-state-error-primary)}
.nt-float{-webkit-app-region:no-drag;--nt-shell:color-mix(in srgb,#FFFCEB 50%,#FFFFFF);--nt-surface:#FFFFFF;--dsw-alias-bg-base:var(--nt-shell);--dsw-alias-bg-layer-1:var(--nt-shell);position:fixed;z-index:40;display:flex;flex-direction:column;width:min(380px,calc(100vw - 24px));height:min(600px,calc(100vh - 120px));min-width:280px;min-height:320px;border:1px solid var(--dsw-alias-border-l2);border-radius:11px;background:var(--dsw-alias-bg-base);box-shadow:0 18px 56px color-mix(in srgb,#000 30%,transparent);overflow:hidden;pointer-events:auto}
body[data-ds-dark-theme] .nt-float{--nt-shell:#211D11;--nt-surface:#26241E;--dsw-alias-bg-base:#211D11;--dsw-alias-bg-layer-1:#2B2414}
.nt-float-bar{flex:none;display:flex;align-items:center;gap:6px;height:34px;padding:0 8px 0 10px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);cursor:grab;user-select:none;touch-action:none}
.nt-float-bar:active{cursor:grabbing}
.nt-float-grip{display:inline-flex;color:var(--dsw-alias-label-secondary)}
.nt-float-title{font-size:12px;font-weight:600;letter-spacing:.01em}
.nt-float-body{flex:1;min-height:0;display:flex;flex-direction:column}
.nt-float-body>.nt-root{flex:1;height:auto;min-height:0}
.nt-float-resize{position:absolute;z-index:2;touch-action:none}
.nt-float-resize-e{top:34px;right:0;bottom:14px;width:6px;cursor:ew-resize}
.nt-float-resize-s{left:14px;right:14px;bottom:0;height:6px;cursor:ns-resize}
.nt-float-resize-se{right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize}
.nt-float-resize-se::after{content:'';position:absolute;right:3px;bottom:3px;width:6px;height:6px;border-right:1.5px solid var(--dsw-alias-label-secondary);border-bottom:1.5px solid var(--dsw-alias-label-secondary);opacity:.55}
.nt-footer-btn{appearance:none;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.nt-footer-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}
.nt-footer-btn[aria-pressed="true"]{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent)}
.nt-footer-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
.nt-tr-wrap{flex:1;min-height:0;flex-direction:column}
.nt-tr{flex:1;min-height:0;overflow:auto;padding:0 12px 10px;display:flex;flex-direction:column;gap:8px}
.nt-tr-bar{flex:none;display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.nt-tr-seg{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.nt-tr-mode,.nt-tr-engopt{appearance:none;border:0;border-radius:6px;padding:3px 7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;line-height:1.25;cursor:pointer;white-space:nowrap}
.nt-tr-mode:hover,.nt-tr-engopt:hover{color:var(--dsw-alias-label-primary)}
.nt-tr-mode[aria-pressed="true"],.nt-tr-engopt[aria-pressed="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,transparent);color:var(--dsw-alias-label-primary);font-weight:600}
.nt-tr-mode:focus-visible,.nt-tr-engopt:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
.nt-tr-engine-line{flex:none;display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}
.nt-tr-engine{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;color:var(--dsw-alias-label-secondary)}
.nt-tr-note{min-width:0;font-size:10px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.nt-tr-input{flex:none;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.nt-tr-input:focus-within{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1))}
.nt-tr-area{display:block;width:100%;min-height:70px;max-height:200px;resize:vertical;padding:8px 10px;border:0;background:transparent;color:inherit;font:inherit;font-size:12px;line-height:1.55;outline:none}
.nt-tr-area::placeholder{color:var(--dsw-alias-label-secondary)}
.nt-tr-actions{flex:none;display:flex;align-items:center;gap:6px;padding-top:1px}
.nt-tr-count{font-size:10px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
.nt-tr .nt-status{padding:0;white-space:normal}
.nt-tr-section{flex:none;display:flex;align-items:center;gap:6px;padding:2px 0;font-size:10.5px;color:var(--dsw-alias-label-secondary);font-weight:600}
.nt-tr-entry{flex:none;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.nt-tr-head{appearance:none;display:flex;flex-direction:column;gap:2px;width:100%;padding:7px 9px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.nt-tr-head:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}
.nt-tr-head[aria-expanded="true"]{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.nt-tr-head:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:-1px}
.nt-tr-head-top{display:flex;align-items:center;gap:5px;min-width:0}
.nt-tr-dir{flex:none;padding:0 5px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;font-size:10px;line-height:1.5;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.nt-tr-src{font-size:11.5px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;word-break:break-word}
.nt-tr-headout{font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-tr-chosen{font-size:10px;color:var(--dsw-alias-state-success-primary);white-space:nowrap}
.nt-tr-pick{font-size:10px;color:var(--dsw-alias-label-secondary);white-space:nowrap;margin-left:auto}
.nt-tr-detail{display:flex;flex-direction:column;gap:6px;padding:0 9px 8px}
.nt-tr-label{font-size:10px;color:var(--dsw-alias-label-secondary)}
.nt-tr-full{padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);font-size:11.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word}
.nt-tr-results{display:flex;flex-direction:column;gap:5px}
.nt-tr-result{appearance:none;display:flex;flex-direction:column;gap:3px;width:100%;padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:inherit;font:inherit;text-align:left;cursor:pointer}
.nt-tr-result:hover{border-color:var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-base))}
.nt-tr-result:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
.nt-tr-result[aria-pressed="true"]{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-base))}
.nt-tr-result:disabled{opacity:.55;cursor:default}
.nt-tr-rhead{display:flex;align-items:center;gap:6px}
.nt-tr-style{font-size:10px;font-weight:600;letter-spacing:.02em;color:var(--dsw-alias-label-secondary)}
.nt-tr-result[aria-pressed="true"] .nt-tr-style{color:var(--dsw-alias-brand-primary)}
.nt-tr-text{font-size:12px;line-height:1.5;white-space:pre-wrap;word-break:break-word}
.nt-tr-empty{flex:none;padding:14px 10px;border:1px dashed var(--dsw-alias-border-l1);border-radius:9px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);text-align:center}
.nt-tr-more{flex:none;display:flex;justify-content:center;padding:2px 0 0}
/* 浮窗壳层仍是极淡黄；输入框、笔记正文、翻译记录用用户指定的 #FCFCFC（近白）内表面 */
.nt-float .nt-compose,.nt-float .nt-item-text,.nt-float .nt-tr-input,.nt-float .nt-tr-entry,.nt-float .nt-tr-full,.nt-float .nt-tr-result{background:var(--nt-surface)}
.nt-float .nt-tr-result:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--nt-surface))}
.nt-float .nt-tr-result[aria-pressed="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--nt-surface))}
`

    /* ------------------------------------------------------------ 图标 */

    function NoteIcon(props) {
      const size = props?.size ?? 16
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { display: 'block', flex: 'none' },
        },
        h('path', { d: 'M6 3.5h7.5L19 9v11.5H6z' }),
        h('path', { d: 'M13.5 3.5V9H19' }),
        h('path', { d: 'M9 12.5h6M9 16h4' }),
      )
    }

    function PlusIcon(props) {
      const size = props?.size ?? 16
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
          style: { display: 'block', flex: 'none' },
        },
        h('path', { d: 'M12 5.5v13M5.5 12h13' }),
      )
    }

    function SendIcon(props) {
      const size = props?.size ?? 16
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { display: 'block', flex: 'none' },
        },
        h('path', { d: 'M20 4 4 11l6 2.5L12.5 20 20 4Z' }),
        h('path', { d: 'M10 14l4-4' }),
      )
    }

    function CloseIcon(props) {
      const size = props?.size ?? 16
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
          style: { display: 'block', flex: 'none' },
        },
        h('path', { d: 'M6.5 6.5l11 11M17.5 6.5l-11 11' }),
      )
    }

    function ChevronIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: 14,
          height: 14,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          className: 'nt-chevron',
        },
        h('path', { d: props?.open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6' }),
      )
    }

    function TrashIcon(props) {
      const size = props?.size ?? 15
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { display: 'block', flex: 'none' },
        },
        h('path', { d: 'M5 7.5h14M9.5 7.5V5.5h5v2M7 7.5l.8 11h8.4l.8-11' }),
        h('path', { d: 'M10.5 11v4.5M13.5 11v4.5' }),
      )
    }

    function GuideIcon(props) {
      return h(NoteIcon, { size: props?.size ?? 20 })
    }

    function SearchIcon(props) {
      const size = props?.size ?? 14
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.9,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
          className: 'nt-sr-icon',
          style: { display: 'block', flex: 'none' },
        },
        h('circle', { cx: 11, cy: 11, r: 6.5 }),
        h('path', { d: 'M16 16l4.5 4.5' }),
      )
    }

    /* ------------------------------------------------------------ 数据 */

    async function api(path, body) {
      const init = body
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        : { headers: { accept: 'application/json' } }
      const response = await fetch(path, init)
      const text = await response.text()
      let data = null
      try {
        data = text ? JSON.parse(text) : null
      } catch {
        data = null
      }
      if (!data) {
        const hint =
          response.status === 404
            ? '宿主还没加载笔记接口（改过插件后要重启 DSH）'
            : `响应不是 JSON（HTTP ${response.status}）`
        throw new Error(hint)
      }
      if (!data.ok) {
        const error = new Error(data.error || '请求失败')
        error.status = response.status
        error.revision = data.revision
        error.notes = data.notes
        throw error
      }
      return data
    }

    /** 两个座位共用一份读法：写成功后通知同进程的另一处重新读。 */
    const bus = {
      listeners: new Set(),
      emit() {
        for (const listener of Array.from(this.listeners)) {
          try {
            listener()
          } catch {
            /* 某个座位的刷新失败不影响别的 */
          }
        }
      },
    }

    /* 右栏草稿按会话暂存在本窗口：收起右栏 / 切走再回来不丢正在写的那段。 */
    const DRAFT_PREFIX = 'dsh.notes.draft.v2:'

    function draftKeyOf(sessionKey, scope) {
      return `${DRAFT_PREFIX}${sessionKey || 'no-session'}:${scope || 'pane'}`
    }

    function readDraft(sessionKey, scope) {
      if (typeof sessionStorage === 'undefined') return null
      try {
        const raw = sessionStorage.getItem(draftKeyOf(sessionKey, scope))
        if (!raw) return null
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed.body !== 'string') return null
        return {
          body: parsed.body,
          editingId: typeof parsed.editingId === 'string' ? parsed.editingId : '',
        }
      } catch {
        return null
      }
    }

    function writeDraft(sessionKey, value, scope) {
      if (typeof sessionStorage === 'undefined') return
      try {
        sessionStorage.setItem(draftKeyOf(sessionKey, scope), JSON.stringify(value))
      } catch {
        /* 满 / 被禁：草稿不落暂存，正文仍在编辑区 */
      }
    }

    function clearDraft(sessionKey, scope) {
      if (typeof sessionStorage === 'undefined') return
      try {
        sessionStorage.removeItem(draftKeyOf(sessionKey, scope))
      } catch {
        /* 忽略 */
      }
    }

    function useNotes() {
      const [state, setState] = React.useState({
        loading: true,
        notes: [],
        revision: 0,
        error: '',
        displayPath: '',
      })
      const alive = React.useRef(true)

      React.useEffect(() => {
        alive.current = true
        return () => {
          alive.current = false
        }
      }, [])

      const apply = React.useCallback((data) => {
        if (!alive.current) return
        setState({
          loading: false,
          notes: Array.isArray(data.notes) ? data.notes : [],
          revision: Number.isInteger(data.revision) ? data.revision : 0,
          error: '',
          displayPath: data.displayPath || '',
        })
      }, [])

      const reload = React.useCallback(async () => {
        try {
          apply(await api('/notes/list'))
        } catch (error) {
          if (!alive.current) return
          setState((prev) => ({ ...prev, loading: false, error: error.message || '读取失败' }))
        }
      }, [apply])

      React.useEffect(() => {
        reload()
        const listener = () => {
          reload()
        }
        bus.listeners.add(listener)
        return () => {
          bus.listeners.delete(listener)
        }
      }, [reload])

      return { ...state, apply, reload }
    }

    /* ------------------------------------------------------------ 翻译数据 */

    /** 翻译记录变了：同进程里另一个座位（右栏 / 浮窗）也重新读。 */
    const translationBus = {
      listeners: new Set(),
      emit() {
        for (const listener of Array.from(this.listeners)) {
          try {
            listener()
          } catch {
            /* 某个座位的刷新失败不影响别的 */
          }
        }
      },
    }

    /**
     * 翻译历史与选择记录都在 Host 的 translations.json 里；这里只是读 + 合并回来。
     * enabled=false（还没切到翻译页签）时不发请求，也不订阅别人的刷新。
     */
    function useTranslations(enabled) {
      const [state, setState] = React.useState({
        loading: true,
        entries: [],
        revision: 0,
        engines: [],
        preferredEngine: 'default',
        maxChars: 2000,
        error: '',
      })
      const alive = React.useRef(true)

      React.useEffect(() => {
        alive.current = true
        return () => {
          alive.current = false
        }
      }, [])

      const apply = React.useCallback((data) => {
        if (!alive.current) return
        setState({
          loading: false,
          entries: Array.isArray(data.entries) ? data.entries : [],
          revision: Number.isInteger(data.revision) ? data.revision : 0,
          engines: Array.isArray(data.engines) ? data.engines : [],
          preferredEngine: typeof data.preferredEngine === 'string' ? data.preferredEngine : 'default',
          maxChars: data.limits && Number.isFinite(data.limits.maxChars) ? data.limits.maxChars : 2000,
          error: '',
        })
      }, [])

      const reload = React.useCallback(async () => {
        try {
          apply(await api('/notes/translations'))
        } catch (error) {
          if (!alive.current) return
          setState((prev) => ({ ...prev, loading: false, error: error.message || '读取翻译记录失败' }))
        }
      }, [apply])

      /** 翻译 / 选择 / 记模型偏好返回的内容直接换进来，不等整份历史重读。 */
      const merge = React.useCallback((data) => {
        if (!alive.current || !data) return
        setState((prev) => {
          const next = {
            ...prev,
            loading: false,
            error: '',
            revision: Number.isInteger(data.revision) ? data.revision : prev.revision,
            ...(typeof data.preferredEngine === 'string' ? { preferredEngine: data.preferredEngine } : {}),
            ...(Array.isArray(data.engines) ? { engines: data.engines } : {}),
          }
          if (!data.entry) return next
          const exists = prev.entries.some((entry) => entry.id === data.entry.id)
          next.entries = exists
            ? prev.entries.map((entry) => (entry.id === data.entry.id ? data.entry : entry))
            : [data.entry, ...prev.entries]
          return next
        })
      }, [])

      React.useEffect(() => {
        if (!enabled) return undefined
        reload()
        const listener = () => {
          reload().catch(() => {})
        }
        translationBus.listeners.add(listener)
        return () => {
          translationBus.listeners.delete(listener)
        }
      }, [enabled, reload])

      return { ...state, reload, merge }
    }

    /* ------------------------------------------------------------ 纯函数 */

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

    function sameDay(a, b) {
      return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
    }

    function timeShort(iso, t) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      const now = new Date()
      const clock = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
      if (sameDay(date, now)) return clock
      const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
      if (sameDay(date, yesterday)) return `${t('yesterday')} ${clock}`
      if (date.getFullYear() === now.getFullYear()) return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${clock}`
      return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    }

    /* ------------------------------------------------------------ 搜索小工具 */

    function searchTerms(query) {
      const out = []
      const seen = new Set()
      for (const piece of String(query || '').trim().split(/\s+/)) {
        const term = piece.replace(/^["'“”‘’「」『』（）()\[\]【】]+|["'“”‘’「」『』（）()\[\]【】]+$/g, '').trim()
        if (!term) continue
        const key = term.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        out.push(term)
        if (out.length >= 8) break
      }
      return out
    }

    function escapeRegExp(text) {
      return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }

    /** 把片段拆成 [{text, hit}]：界面据此用 <mark> 标命中词；不生成 HTML 字符串。 */
    function highlightParts(text, terms) {
      const source = String(text || '')
      const list = (terms || []).filter(Boolean).sort((a, b) => String(b).length - String(a).length)
      if (!source || !list.length) return [{ text: source, hit: false }]
      const matcher = new RegExp(`(${list.map(escapeRegExp).join('|')})`, 'gi')
      const parts = []
      let last = 0
      for (const match of source.matchAll(matcher)) {
        if (!match[0]) continue
        const at = match.index || 0
        if (at > last) parts.push({ text: source.slice(last, at), hit: false })
        parts.push({ text: match[0], hit: true })
        last = at + match[0].length
      }
      if (last < source.length) parts.push({ text: source.slice(last), hit: false })
      return parts.length ? parts : [{ text: source, hit: false }]
    }

    /** 与 文件浏览 同一个拼法：内置文档预览认会话地址，读取端允许工作区之外的绝对路径。 */
    function resourceAddress(sessionId, absolutePath) {
      const encodeSegment = (segment) => encodeURIComponent(segment).replace(/%3A/gi, ':')
      const normalized = String(absolutePath || '').replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')
      const path = normalized.split('/').map(encodeSegment).join('/')
      return `dsh-resource://file/session/${encodeSegment(String(sessionId || ''))}/${path}`
    }

    const SEARCH_KIND_KEYS = {
      chat: 'srKindChat',
      memory: 'srKindMemory',
      knowledge: 'srKindKnowledge',
      skill: 'srKindSkill',
      plugin: 'srKindPlugin',
      note: 'srKindNote',
    }

    const MARKER = /^\s*(?:#{1,6}\s*|[-*+]\s+|\d+[.)]\s*|>\s*)/

    /** 标题取第一条非空行，去掉常见的 Markdown 前缀，不单独存一份标题。 */
    function titleOf(body, t) {
      const line =
        String(body || '')
          .split('\n')
          .map((raw) => raw.replace(MARKER, '').trim())
          .find(Boolean) || ''
      if (!line) return t ? t('untitled') : ''
      return line.length > 56 ? `${line.slice(0, 56)}…` : line
    }

    function previewOf(body) {
      const lines = String(body || '').split('\n')
      const first = lines.findIndex((raw) => raw.trim())
      if (first < 0) return ''
      const rest = lines
        .slice(first + 1)
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
      if (!rest) return ''
      return rest.length > 260 ? `${rest.slice(0, 260)}…` : rest
    }

    function charCount(body) {
      return String(body || '').replace(/\s/g, '').length
    }

    function todayCountOf(notes) {
      const now = new Date()
      return notes.filter((note) => {
        const date = new Date(note.updatedAt)
        return !Number.isNaN(date.getTime()) && sameDay(date, now)
      }).length
    }

    function lastSavedOf(notes, t) {
      if (!notes.length) return '—'
      const newest = notes.reduce((best, note) => {
        const stamp = Date.parse(note.updatedAt) || 0
        return stamp > best.stamp ? { stamp, note } : best
      }, { stamp: 0, note: notes[0] })
      return timeShort(newest.note.updatedAt, t) || '—'
    }

    /** 宿主会话没跑起来时的退路：把正文放回输入框，不丢内容。 */
    function insertDraft(inputActions, text) {
      if (!inputActions) return false
      try {
        const span = typeof inputActions.captureInsertion === 'function' ? inputActions.captureInsertion() : undefined
        if (typeof inputActions.insertText === 'function' && span !== undefined) {
          if (inputActions.insertText(text, span)) return true
        }
      } catch {
        /* 插入失败退回草稿 */
      }
      try {
        if (typeof inputActions.setDraft === 'function') {
          inputActions.setDraft(text)
          return true
        }
      } catch {
        /* 交给界面上的提示 */
      }
      return false
    }

    /**
     * 没有当前会话时的退路：在当前（或最近）项目空间开一个新会话，
     * 把正文填进它的输入框——只填不发，发不发由人按回车决定。
     */
    function fillNewSession(uiWorkspace, text) {
      if (!uiWorkspace || typeof uiWorkspace.startSession !== 'function') return false
      uiWorkspace.startSession(undefined, { prompt: text, whenDraftExists: 'append' })
      return true
    }

    /**
     * 现读此刻屏幕上挂着的会话；挂载时订阅的那份可能早就过期，发送前要再读一次。
     * 参数可以是服务本身，也可以是「发送这一刻才去取服务」的 getter——sidebarRight
     * 可能比本插件晚就绪，注册时拿到的快照不能当永久值。
     */
    function currentMountedSession(sidebarRight) {
      let service = sidebarRight
      if (typeof sidebarRight === 'function') {
        try {
          service = sidebarRight()
        } catch {
          service = undefined
        }
      }
      const mounted = service && service.mounted
      if (!mounted || typeof mounted.getSnapshot !== 'function') return ''
      try {
        return String(mounted.getSnapshot() || '')
      } catch {
        return ''
      }
    }

    /* ------------------------------------------------------------ 右栏 */

    /** 最近页的一条：收起只看标题 / 时间，展开读全文并给「编辑 / 发到会话」。 */
    function RecentItem(props) {
      const t = props.t
      const note = props.note
      const open = Boolean(props.open)
      return h(
        'div',
        { className: 'nt-item' },
        h(
          'button',
          {
            type: 'button',
            className: 'nt-item-head',
            'aria-expanded': open ? 'true' : 'false',
            onClick: props.onToggle,
          },
          h(
            'span',
            { className: 'nt-item-title' },
            h('span', { className: 'nt-row-title' }, titleOf(note.body, t)),
            h(
              'span',
              { className: 'nt-row-meta' },
              h('span', null, timeShort(note.updatedAt, t)),
              note.lastSentAt ? h('span', { className: 'nt-flag' }, t('sentFlag')) : null,
            ),
          ),
          h(ChevronIcon, { open }),
        ),
        open
          ? h(
              'div',
              { className: 'nt-item-body' },
              h('div', { className: 'nt-item-text' }, note.body),
              h(
                'div',
                { className: 'nt-item-actions' },
                h('button', { type: 'button', className: 'nt-btn', onClick: props.onEdit }, t('edit')),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'nt-btn',
                    disabled: Boolean(props.busy) || !props.canSend,
                    title: props.canSend ? t('send') : t('noSession'),
                    onClick: props.onSend,
                  },
                  t('sendShort'),
                ),
                h('span', { className: 'nt-grow' }),
                h('span', { className: 'nt-meta' }, t('words').replace('{n}', String(charCount(note.body)))),
              ),
            )
          : null,
      )
    }

    /* ------------------------------------------------------------ 翻译 */

    const TRANSLATE_STYLE_ORDER = ['literal', 'natural', 'concise', 'casual', 'formal']
    const STYLE_LABEL_KEY = {
      literal: 'trStyleLiteral',
      natural: 'trStyleNatural',
      concise: 'trStyleConcise',
      casual: 'trStyleCasual',
      formal: 'trStyleFormal',
    }

    function styleLabelOf(t, result, index) {
      const key = result && result.style ? result.style : TRANSLATE_STYLE_ORDER[index]
      return t(STYLE_LABEL_KEY[key] || 'trStyleLiteral')
    }

    /** 历史里展示方向：中→英 / 英→中；手动方向造成同语种时退成「中文 → 中文」。 */
    function directionLabelOf(t, entry) {
      if (entry.sourceLang === 'zh' && entry.targetLang === 'en') return t('trZhEn')
      if (entry.sourceLang === 'en' && entry.targetLang === 'zh') return t('trEnZh')
      const from = entry.sourceLang === 'zh' ? t('trZh') : t('trEn')
      const to = entry.targetLang === 'zh' ? t('trZh') : t('trEn')
      return `${from} → ${to}`
    }

    /** 5 个译法排成一列，点一个就记录选择；已选中的再点不重复写。 */
    function TranslationResults(props) {
      const t = props.t
      const entry = props.entry
      const results = Array.isArray(entry.results) ? entry.results : []
      return h(
        'div',
        { className: 'nt-tr-results', role: 'group', 'aria-label': t('trResults') },
        results.map((result, index) => {
          const chosen = entry.selectedIndex === index
          return h(
            'button',
            {
              key: `${entry.id}-${index}`,
              type: 'button',
              className: 'nt-tr-result',
              'aria-pressed': chosen ? 'true' : 'false',
              disabled: Boolean(props.busy),
              title: chosen ? t('trChosen') : t('trPick'),
              onClick: () => {
                if (!chosen) props.onPick(entry, index)
              },
            },
            h(
              'span',
              { className: 'nt-tr-rhead' },
              h('span', { className: 'nt-tr-style' }, styleLabelOf(t, result, index)),
              chosen ? h('span', { className: 'nt-tr-chosen' }, `✓ ${t('trChosen')}`) : null,
              chosen ? null : h('span', { className: 'nt-tr-pick' }, t('trPick')),
            ),
            h('span', { className: 'nt-tr-text' }, result.text),
          )
        }),
      )
    }

    /** 一条历史：收起时看原文 / 已选译文，展开后读全文与 5 个译法（可改选）。 */
    function TranslationEntry(props) {
      const t = props.t
      const entry = props.entry
      const open = Boolean(props.open)
      const results = Array.isArray(entry.results) ? entry.results : []
      const chosen =
        Number.isInteger(entry.selectedIndex) && entry.selectedIndex >= 0 && entry.selectedIndex < results.length
          ? results[entry.selectedIndex]
          : null
      return h(
        'div',
        { className: 'nt-tr-entry' },
        h(
          'button',
          {
            type: 'button',
            className: 'nt-tr-head',
            'aria-expanded': open ? 'true' : 'false',
            onClick: props.onToggle,
          },
          h(
            'span',
            { className: 'nt-tr-head-top' },
            h('span', { className: 'nt-tr-dir' }, directionLabelOf(t, entry)),
            h('span', { className: 'nt-meta' }, timeShort(entry.createdAt, t)),
            h('span', { className: 'nt-grow' }),
            chosen
              ? h('span', { className: 'nt-tr-chosen' }, `✓ ${styleLabelOf(t, chosen, entry.selectedIndex)}`)
              : h('span', { className: 'nt-meta' }, t('trUnchosen')),
            h(ChevronIcon, { open }),
          ),
          open ? null : h('span', { className: 'nt-tr-src' }, entry.text),
          open || !chosen ? null : h('span', { className: 'nt-tr-headout' }, chosen.text),
        ),
        open
          ? h(
              'div',
              { className: 'nt-tr-detail' },
              entry.engine && entry.engine.name
                ? h('div', { className: 'nt-tr-label' }, t('trUsedModel').replace('{name}', entry.engine.name))
                : null,
              h('div', { className: 'nt-tr-label' }, t('trFull')),
              h('div', { className: 'nt-tr-full' }, entry.text),
              h('div', { className: 'nt-tr-label' }, t('trResults')),
              h(TranslationResults, { t, entry, busy: props.busy, onPick: props.onPick }),
            )
          : null,
      )
    }

    /** 翻译页签：方向 + 输入 + 历史（最新一条翻译完自动展开成 5 个可选译法）。 */
    function TranslateView(props) {
      const t = props.t
      const tr = props.tr
      const [text, setText] = React.useState('')
      const [mode, setMode] = React.useState('auto')
      const [pickedEngine, setPickedEngine] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [seconds, setSeconds] = React.useState(0)
      const [status, setStatus] = React.useState(null)
      const [openId, setOpenId] = React.useState('')
      const [pickingId, setPickingId] = React.useState('')
      const [visibleCount, setVisibleCount] = React.useState(50)
      const alive = React.useRef(true)

      React.useEffect(() => {
        alive.current = true
        return () => {
          alive.current = false
        }
      }, [])

      // 本地模型可能要几十秒：等待时计秒，让人确知还在跑，而不是以为卡住了。
      React.useEffect(() => {
        if (!busy) {
          setSeconds(0)
          return undefined
        }
        setSeconds(0)
        const timer = setInterval(() => setSeconds((value) => value + 1), 1000)
        return () => clearInterval(timer)
      }, [busy])

      const maxChars = tr.maxChars || 2000
      const entries = tr.entries || []
      const visible = entries.slice(0, visibleCount)
      const trimmed = text.trim()
      // 模型选项只认 Host 判定为「这台机器真可用」的引擎：同事没有本地模型时这里只剩主模型。
      const engines = Array.isArray(tr.engines) ? tr.engines : []
      const usable = engines.filter((item) => item && item.available && (item.id === 'default' || item.id === 'local'))
      const active =
        usable.find((item) => item.id === pickedEngine) ||
        usable.find((item) => item.id === tr.preferredEngine) ||
        usable[0] ||
        null
      const kindOf = (id) => t(id === 'local' ? 'trModelLocal' : 'trModelDefault')
      const engine = active
        ? t('trEngine').replace('{kind}', kindOf(active.id)).replace('{name}', active.name || active.model || '')
        : ''
      const localBlocked = engines.some((item) => item && item.id === 'local' && !item.available)
      const note = usable.length
        ? !usable.some((item) => item.id === 'local') && localBlocked
          ? t('trLocalMissing')
          : ''
        : engines.length
          ? t('trNoModel').replace(
              '{reason}',
              ((engines.find((item) => item && item.id === 'default' && !item.available) || engines[0] || {}).reason) || '',
            )
          : ''
      const modes = [
        ['auto', 'trAuto'],
        ['zh-en', 'trZhEn'],
        ['en-zh', 'trEnZh'],
      ]

      /** 切换翻译模型：先落盘偏好；写不上就退回原来的选择并说明原因。 */
      const chooseEngine = async (id) => {
        if (busy || (active && active.id === id)) return
        const previous = pickedEngine
        setPickedEngine(id)
        try {
          const data = await api('/notes/translations/engine', { engine: id })
          tr.merge(data)
          translationBus.emit()
        } catch (error) {
          if (alive.current) {
            setPickedEngine(previous)
            setStatus({ tone: 'error', text: t('trModelPrefError').replace('{message}', error.message || '') })
          }
        }
      }

      const translate = async () => {
        if (busy) return
        if (!trimmed) {
          setStatus({ tone: 'warn', text: t('trNeedText') })
          return
        }
        setBusy(true)
        setStatus(null)
        try {
          const data = await api('/notes/translate', {
            text: trimmed,
            direction: mode,
            ...(active ? { engine: active.id } : {}),
          })
          tr.merge(data)
          if (alive.current) {
            setOpenId(data.entry.id)
            setStatus({ tone: 'ok', text: t('trDone') })
          }
          translationBus.emit()
        } catch (error) {
          if (alive.current) setStatus({ tone: 'error', text: error.message || '翻译失败' })
        } finally {
          if (alive.current) setBusy(false)
        }
      }

      const pick = async (entry, index) => {
        if (pickingId) return
        setPickingId(entry.id)
        try {
          const data = await api('/notes/translations/select', { id: entry.id, index })
          tr.merge(data)
          if (alive.current) {
            const chosen = data.entry && data.entry.results ? data.entry.results[index] : null
            setStatus({ tone: 'ok', text: t('trSelected').replace('{style}', styleLabelOf(t, chosen, index)) })
          }
          translationBus.emit()
        } catch (error) {
          if (alive.current) {
            setStatus({ tone: 'error', text: t('trPickError').replace('{message}', error.message || '') })
          }
        } finally {
          if (alive.current) setPickingId('')
        }
      }

      return h(
        'div',
        { className: 'nt-tr' },
        h(
          'div',
          { className: 'nt-tr-bar' },
          h(
            'div',
            { className: 'nt-tr-seg', role: 'group', 'aria-label': t('trTab') },
            modes.map(([value, key]) =>
              h(
                'button',
                {
                  key: value,
                  type: 'button',
                  className: 'nt-tr-mode',
                  'aria-pressed': mode === value ? 'true' : 'false',
                  onClick: () => setMode(value),
                },
                t(key),
              ),
            ),
          ),
          usable.length > 1
            ? h(
                'div',
                { className: 'nt-tr-seg', role: 'group', 'aria-label': t('trModel') },
                usable.map((item) =>
                  h(
                    'button',
                    {
                      key: item.id,
                      type: 'button',
                      className: 'nt-tr-engopt',
                      'aria-pressed': active && active.id === item.id ? 'true' : 'false',
                      title: t('trEngine')
                        .replace('{kind}', kindOf(item.id))
                        .replace('{name}', item.name || item.model || ''),
                      onClick: () => chooseEngine(item.id),
                    },
                    kindOf(item.id),
                  ),
                ),
              )
            : null,
        ),
        engine || note
          ? h(
              'div',
              { className: 'nt-tr-engine-line' },
              engine ? h('span', { className: 'nt-tr-engine', title: engine }, engine) : null,
              note ? h('span', { className: 'nt-tr-note' }, note) : null,
            )
          : null,
        h(
          'div',
          { className: 'nt-tr-input' },
          h('textarea', {
            className: 'nt-tr-area',
            value: text,
            maxLength: maxChars,
            placeholder: t('trPlaceholder'),
            'aria-label': t('trTab'),
            onChange: (event) => setText(event.target.value),
            onKeyDown: (event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault()
                translate()
              }
            },
          }),
        ),
        h(
          'div',
          { className: 'nt-tr-actions' },
          h(
            'button',
            {
              type: 'button',
              className: 'nt-btn nt-btn-primary',
              disabled: busy || !trimmed || !active,
              onClick: translate,
            },
            busy ? t('trRunning') : t('trRun'),
          ),
          h('span', { className: 'nt-hint' }, t('trRunHint')),
          h('span', { className: 'nt-grow' }),
          h(
            'span',
            { className: 'nt-tr-count' },
            t('trChars').replace('{n}', String(text.length)).replace('{max}', String(maxChars)),
          ),
        ),
        h(
          'div',
          { className: 'nt-status', 'data-tone': status ? status.tone : '', 'aria-live': 'polite' },
          busy
            ? seconds > 0
              ? t('trRunningSec')
                  .replace('{model}', active ? active.name || active.model || '' : '')
                  .replace('{n}', String(seconds))
              : t('trRunning')
            : status
              ? status.text
              : '',
        ),
        h(
          'div',
          { className: 'nt-tr-section' },
          h('span', null, t('trHistory')),
          h('span', { className: 'nt-meta' }, t('trHistoryCount').replace('{n}', String(entries.length))),
          h('span', { className: 'nt-grow' }),
          tr.error
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'nt-link',
                  onClick: () => {
                    tr.reload()
                  },
                },
                t('trRetry'),
              )
            : null,
        ),
        tr.error
          ? h('div', { className: 'nt-status', 'data-tone': 'error', 'aria-live': 'polite' }, tr.error)
          : null,
        tr.loading && !entries.length
          ? h('div', { className: 'nt-tr-empty' }, t('trLoading'))
          : !entries.length
            ? h('div', { className: 'nt-tr-empty' }, t('trEmpty'))
            : visible.map((entry) =>
                h(TranslationEntry, {
                  key: entry.id,
                  t,
                  entry,
                  open: openId === entry.id,
                  busy: pickingId === entry.id,
                  onToggle: () => setOpenId(openId === entry.id ? '' : entry.id),
                  onPick: pick,
                }),
              ),
        entries.length > visible.length
          ? h(
              'div',
              { className: 'nt-tr-more' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'nt-link',
                  onClick: () => setVisibleCount((value) => value + 50),
                },
                t('trMore').replace('{n}', String(Math.min(50, entries.length - visible.length))),
              ),
            )
          : null,
      )
    }

    /* ------------------------------------------------------------ 搜索 */

    /**
     * 搜索页签：输入 → GET /notes/search → 按来源分组显示片段。
     * 本机索引第一次要现场建（building=true），界面每 1.2s 轮询一次进度；
     * 纯检索，不调用模型、不把结果送回会话，token 成本为 0。
     */
    function SearchView(props) {
      const t = props.t
      const [q, setQ] = React.useState('')
      const [state, setState] = React.useState({ loading: false, data: null, error: '' })
      const [actionError, setActionError] = React.useState('')
      const seqRef = React.useRef(0)
      const debounceRef = React.useRef(null)
      const trimmed = q.trim()

      const run = React.useCallback(async (raw) => {
        const needle = String(raw || '').trim()
        const seq = ++seqRef.current
        if (needle.length < 2) {
          setState({ loading: false, data: null, error: '' })
          return
        }
        setState((prev) => ({ ...prev, loading: true, error: '' }))
        try {
          const data = await api(`/notes/search?q=${encodeURIComponent(needle)}`)
          if (seq !== seqRef.current) return
          setState({ loading: false, data, error: '' })
        } catch (error) {
          if (seq !== seqRef.current) return
          setState({ loading: false, data: null, error: error.message || String(error) })
        }
      }, [])

      // 输入防抖 260ms；太短就清掉旧结果，不发请求。
      React.useEffect(() => {
        setActionError('')
        if (trimmed.length < 2) {
          seqRef.current += 1
          setState({ loading: false, data: null, error: '' })
          return undefined
        }
        debounceRef.current = setTimeout(() => {
          debounceRef.current = null
          run(trimmed)
        }, 260)
        return () => {
          if (debounceRef.current) {
            clearTimeout(debounceRef.current)
            debounceRef.current = null
          }
        }
      }, [trimmed, run])

      // 第一次建索引要二十秒左右：还没建好时持续轮询进度，建好后停下来。
      React.useEffect(() => {
        const data = state.data
        if (!data || data.ready || state.loading || trimmed.length < 2 || data.query !== trimmed) return undefined
        const timer = setTimeout(() => {
          run(trimmed)
        }, 1200)
        return () => clearTimeout(timer)
      }, [state, trimmed, run])

      const data = state.data
      const terms = searchTerms(data && data.query ? data.query : trimmed)
      const ready = Boolean(data && data.ready)
      const building = Boolean(data && !data.ready)
      const total = data && data.progress ? Number(data.progress.total) || 0 : 0
      const done = data && data.progress ? Number(data.progress.done) || 0 : 0
      const percent = total > 0 ? Math.min(100, Math.max(1, Math.round((done / total) * 100))) : 0

      let statusText = ''
      let tone = ''
      let canRetry = false
      if (trimmed.length > 0 && trimmed.length < 2) {
        statusText = t('srTooShort')
      } else if (state.error) {
        statusText = t('srError').replace('{message}', state.error)
        tone = 'error'
        canRetry = true
      } else if (data) {
        if (!data.ready) {
          if (data.lastError) {
            statusText = t('srError').replace('{message}', data.lastError)
            tone = 'error'
          } else {
            statusText = total > 0 ? t('srBuilding').replace('{n}', String(percent)) : t('srBuildingPending')
          }
          canRetry = true
        } else {
          statusText = `${t('srSummary').replace('{n}', String(data.total || 0))} · ${t('srLocal')}`
          if (data.refreshing) statusText += ` · ${t('srRefreshing')}`
        }
      } else if (state.loading) {
        statusText = t('srSearching')
      }
      if (actionError) {
        statusText = actionError
        tone = 'error'
      }

      const retry = () => {
        if (debounceRef.current) {
          clearTimeout(debounceRef.current)
          debounceRef.current = null
        }
        run(trimmed)
      }

      const openResult = (item) => {
        let message = ''
        try {
          if (item.kind === 'note') message = props.onOpenNote ? props.onOpenNote(item.noteId) : t('srNoteGone')
          else if (item.kind === 'chat') message = props.onOpenChat ? props.onOpenChat(item.sessionId) : t('srNoWorkspace')
          else message = props.onOpenFile ? props.onOpenFile(item.path) : t('srNoSessionForFile')
        } catch (error) {
          message = t('srOpenFailed').replace('{message}', (error && error.message) || String(error))
        }
        setActionError(message || '')
      }

      const resultNodes = []
      if (ready && Array.isArray(data.groups)) {
        for (const group of data.groups) {
          const items = Array.isArray(group.results) ? group.results : []
          if (!items.length) continue
          resultNodes.push(
            h(
              'div',
              { key: group.kind, className: 'nt-sr-group' },
              h(
                'div',
                { className: 'nt-sr-head' },
                h('span', null, t(SEARCH_KIND_KEYS[group.kind] || group.kind)),
                h('span', { className: 'nt-sr-count' }, String(items.length)),
              ),
              items.map((item) =>
                h(
                  'button',
                  {
                    key: item.uid,
                    type: 'button',
                    className: 'nt-sr-item',
                    title: item.title || '',
                    onClick: () => openResult(item),
                  },
                  h(
                    'span',
                    { className: 'nt-sr-title' },
                    item.title || (item.kind === 'chat' ? t('srUntitledChat') : t('untitled')),
                  ),
                  item.sub || item.time
                    ? h(
                        'span',
                        { className: 'nt-sr-meta' },
                        item.sub ? h('span', { className: 'nt-sr-meta-drop' }, item.sub) : null,
                        item.sub && item.time ? h('span', { className: 'nt-dot' }) : null,
                        item.time ? h('span', null, timeShort(new Date(Number(item.time)).toISOString(), t)) : null,
                      )
                    : null,
                  h(
                    'span',
                    { className: 'nt-sr-snippet' },
                    highlightParts(item.snippet || '', terms).map((part, index) =>
                      part.hit ? h('mark', { key: index, className: 'nt-sr-mark' }, part.text) : part.text,
                    ),
                  ),
                ),
              ),
            ),
          )
        }
      }

      let body = null
      if (!trimmed) {
        body = h(
          'div',
          { className: 'nt-sr-empty' },
          h('div', null, t('srHint')),
          h('div', null, t('srHintShort')),
        )
      } else if (trimmed.length >= 2 && ready && (data.total || 0) === 0) {
        body = h('div', { className: 'nt-sr-empty' }, t('srNoResult').replace('{q}', trimmed))
      } else if (resultNodes.length) {
        body = h('div', { className: 'nt-sr-list' }, resultNodes)
      }

      return h(
        'div',
        { className: 'nt-sr-wrap' },
        h(
          'div',
          { className: 'nt-sr-box' },
          h(SearchIcon, { size: 14 }),
          h('input', {
            type: 'search',
            className: 'nt-sr-input',
            value: q,
            placeholder: t('srPlaceholder'),
            'aria-label': t('srTab'),
            autoComplete: 'off',
            spellCheck: false,
            onChange: (event) => setQ(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter' && !(event.nativeEvent && event.nativeEvent.isComposing)) {
                event.preventDefault()
                retry()
              }
            },
          }),
        ),
        h(
          'div',
          { className: 'nt-sr-status', 'data-tone': tone, 'aria-live': 'polite' },
          h('span', null, statusText),
          canRetry && trimmed.length >= 2 ? h('button', { type: 'button', className: 'nt-sr-retry', onClick: retry }, t('srRetry')) : null,
        ),
        building
          ? h('div', { className: 'nt-sr-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.max(6, percent)}%` } }))
          : null,
        body,
      )
    }

    function NotesPane(props) {
      const t = props.t
      const store = useNotes()
      const [tab, setTab] = React.useState('write')
      const translations = useTranslations(tab === 'translate')
      const getUiWorkspace = typeof props.getUiWorkspace === 'function' ? props.getUiWorkspace : () => props.uiWorkspace
      const getSidebarRight = typeof props.getSidebarRight === 'function' ? props.getSidebarRight : () => props.sidebarRight
      const draftScope = props.draftScope || 'pane'
      const draftSession = props.draftSession || props.sessionId || 'no-session'
      const [restored] = React.useState(() => readDraft(draftSession, draftScope))
      const [draft, setDraft] = React.useState(() => (restored ? restored.body : ''))
      const [editingId, setEditingId] = React.useState(() => (restored ? restored.editingId : ''))
      const [openId, setOpenId] = React.useState('')
      const [busy, setBusy] = React.useState('')
      const [status, setStatus] = React.useState(null)
      const [confirmDelete, setConfirmDelete] = React.useState(false)
      const [focusTick, setFocusTick] = React.useState(0)
      const areaRef = React.useRef(null)

      const editing = React.useMemo(
        () => store.notes.find((note) => note.id === editingId) || null,
        [store.notes, editingId],
      )

      const dirty = editing ? draft !== editing.body : draft.trim().length > 0

      // 会话变了：换成那个会话自己的草稿，不把上一会话的内容带过去。
      const sessionRef = React.useRef(props.sessionId)
      React.useEffect(() => {
        if (props.fixedDraft) return
        if (sessionRef.current === props.sessionId) return
        sessionRef.current = props.sessionId
        const next = readDraft(draftSession, draftScope)
        setDraft(next ? next.body : '')
        setEditingId(next ? next.editingId : '')
        setStatus(null)
        setConfirmDelete(false)
        setOpenId('')
        setTab('write')
      }, [props.sessionId, props.fixedDraft, draftSession, draftScope])

      // 草稿落暂存；干净时清掉，避免下次打开看见早就保存过的旧文。
      React.useEffect(() => {
        if (dirty) writeDraft(draftSession, { body: draft, editingId }, draftScope)
        else clearDraft(draftSession, draftScope)
      }, [dirty, draft, editingId, draftSession, draftScope])

      React.useEffect(() => {
        if (!focusTick) return
        const node = areaRef.current
        if (node && typeof node.focus === 'function') node.focus()
      }, [focusTick])

      React.useEffect(() => {
        if (!confirmDelete) return undefined
        const timer = setTimeout(() => setConfirmDelete(false), 3000)
        return () => clearTimeout(timer)
      }, [confirmDelete])

      const focusEditor = () => setFocusTick((value) => value + 1)

      const startNew = () => {
        setEditingId('')
        setDraft('')
        setStatus(null)
        setConfirmDelete(false)
        setTab('write')
        focusEditor()
      }

      /** saved 是刚刚静默保存回来的那条：同一条笔记要用保存后的正文，不能用点击时的旧值。 */
      const startEdit = (note, saved) => {
        setEditingId(note.id)
        setDraft(saved && saved.id === note.id ? saved.body : note.body)
        setStatus(null)
        setConfirmDelete(false)
        setTab('write')
        focusEditor()
      }

      const applyFresh = (data) => {
        if (data && (Array.isArray(data.notes) || Number.isInteger(data.revision))) store.apply(data)
      }

      const refreshAfterError = (error) => {
        if (error && Array.isArray(error.notes)) {
          store.apply({ notes: error.notes, revision: error.revision, displayPath: store.displayPath })
          return
        }
        store.reload()
      }

      const save = async (options = {}) => {
        if (!dirty) {
          if (!options.silent) setStatus(editing ? { tone: 'ok', text: t('saved') } : { tone: 'warn', text: t('needBody') })
          return editing || null
        }
        if (!draft.trim()) {
          if (!options.silent) setStatus({ tone: 'warn', text: t('needBody') })
          return null
        }
        setBusy('save')
        if (!options.silent) setStatus(null)
        try {
          const data = await api('/notes/save', {
            id: editingId || undefined,
            body: draft,
            baseRevision: store.revision,
          })
          applyFresh(data)
          bus.emit()
          setEditingId(data.note.id)
          setStatus({ tone: 'ok', text: `${t('saved')} · ${timeShort(data.note.updatedAt, t)}` })
          return data.note
        } catch (error) {
          setStatus({ tone: 'error', text: error.message })
          refreshAfterError(error)
          return null
        } finally {
          setBusy('')
        }
      }

      /** 切换前先把未保存的改动存掉：写笔记最痛的是手一滑丢掉正文。 */
      const switchTo = async (next) => {
        if (dirty) {
          const saved = await save({ silent: true })
          if (!saved && draft.trim()) return
          next(saved)
          return
        }
        next()
      }

      /* ---- 搜索结果的去向：笔记进编辑区、对话切过去、Markdown 文件交给右侧栏文档预览 ---- */
      const openNoteFromSearch = (noteId) => {
        const note = store.notes.find((item) => item.id === noteId)
        if (!note) {
          store.reload()
          return t('srNoteGone')
        }
        switchTo((saved) => startEdit(note, saved))
        return ''
      }

      const openChatFromSearch = (sessionId) => {
        if (!sessionId) return t('srNoWorkspace')
        try {
          const workspace = getUiWorkspace()
          if (!workspace || typeof workspace.openSession !== 'function') return t('srNoWorkspace')
          workspace.openSession(sessionId)
          return ''
        } catch (error) {
          return t('srOpenFailed').replace('{message}', (error && error.message) || String(error))
        }
      }

      const openFileFromSearch = (path) => {
        const sessionId = props.sessionId
        if (!sessionId) return t('srNoSessionForFile')
        try {
          const sidebar = getSidebarRight()
          if (!sidebar || typeof sidebar.openResource !== 'function') return t('srNoSessionForFile')
          sidebar.openResource(resourceAddress(sessionId, path))
          return ''
        } catch (error) {
          return t('srOpenFailed').replace('{message}', (error && error.message) || String(error))
        }
      }

      const sendNote = async (note) => {
        if (!note) return
        const sessionId = props.resolveSessionId ? String(props.resolveSessionId() || '') : props.sessionId
        if (!sessionId && props.sendFallback) {
          setBusy('send')
          try {
            await props.sendFallback(note.body)
            setStatus({ tone: 'ok', text: t('sentToNew') })
          } catch (error) {
            setStatus({ tone: 'error', text: error instanceof Error ? error.message : t('noWorkspace') })
          } finally {
            setBusy('')
          }
          return
        }
        if (!sessionId) {
          setStatus({ tone: 'warn', text: t('noSession') })
          return
        }
        setBusy('send')
        try {
          const data = await api('/notes/send', { id: note.id, sessionId })
          applyFresh(data)
          bus.emit()
          setStatus({ tone: 'ok', text: data.warning || t('sent') })
        } catch (error) {
          // 只有「会话不在」才退回输入框；悬浮窗没有输入框，退到「开新会话填草稿」，
          // 与右栏「正文回到输入框」是同一层意思。其它失败留在编辑区，别假装没发出去。
          if (error.status === 409) {
            let recovered = false
            try {
              recovered = insertDraft(props.inputActions, note.body)
              if (!recovered && props.sendFallback) recovered = Boolean(await props.sendFallback(note.body))
            } catch {
              recovered = false
            }
            if (recovered) {
              setStatus({ tone: 'warn', text: t('sentToDraft') })
              return
            }
          }
          setStatus({ tone: 'error', text: error.message })
        } finally {
          setBusy('')
        }
      }

      const sendDraft = async () => {
        if (!draft.trim()) {
          setStatus({ tone: 'warn', text: t('needBody') })
          return
        }
        let note = editing
        if (!note || note.body !== draft) {
          note = await save({ silent: true })
          if (!note) return
        }
        await sendNote(note)
      }

      const removeEditing = async () => {
        if (!editing) return
        if (!confirmDelete) {
          setConfirmDelete(true)
          return
        }
        setBusy('delete')
        try {
          const data = await api('/notes/delete', { id: editing.id, baseRevision: store.revision })
          applyFresh(data)
          bus.emit()
          startNew()
          setStatus({ tone: 'ok', text: t('deleted') })
        } catch (error) {
          setStatus({ tone: 'error', text: error.message })
          refreshAfterError(error)
        } finally {
          setBusy('')
        }
      }

      const recent = store.notes.slice(0, 30)
      const more = store.notes.length > recent.length
      const canSend = Boolean(props.sessionId) || Boolean(props.sendFallback)

      /* ---- 写：编辑区占满，按钮只留底栏一行 ---- */
      const writeView = h(
        'div',
        { className: 'nt-compose', 'data-editing': editing ? '1' : '0' },
        editing
          ? h(
              'div',
              { className: 'nt-compose-tip' },
              h('span', null, t('editing')),
              h('span', { className: 'nt-edit-chip', title: titleOf(editing.body, t) }, titleOf(editing.body, t)),
              h('span', { className: 'nt-grow' }),
              h(
                'button',
                {
                  type: 'button',
                  className: 'nt-icon-btn',
                  style: { width: 22, height: 22 },
                  title: t('cancelEdit'),
                  'aria-label': t('cancelEdit'),
                  onClick: () => {
                    switchTo(startNew)
                  },
                },
                h(CloseIcon, { size: 13 }),
              ),
            )
          : null,
        h('textarea', {
          ref: areaRef,
          className: 'nt-area',
          value: draft,
          placeholder: editing ? t('editHint') : t('draftHint'),
          'aria-label': t('brand'),
          onChange: (event) => setDraft(event.target.value),
          onKeyDown: (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault()
              if (dirty && !busy) save()
            }
          },
        }),
        h(
          'div',
          { className: 'nt-compose-bar' },
          editing
            ? h(
                'button',
                {
                  type: 'button',
                  className: confirmDelete ? 'nt-icon-btn nt-icon-danger' : 'nt-icon-btn',
                  disabled: Boolean(busy),
                  title: confirmDelete ? t('confirmDelete') : t('delete'),
                  'aria-label': confirmDelete ? t('confirmDelete') : t('delete'),
                  onClick: removeEditing,
                },
                h(TrashIcon, { size: 15 }),
              )
            : null,
          h('span', { className: 'nt-grow' }),
          h(
            'button',
            {
              type: 'button',
              className: 'nt-btn nt-btn-primary',
              disabled: Boolean(busy) || !dirty,
              onClick: () => {
                save()
              },
            },
            busy === 'save' ? t('saving') : t('save'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'nt-btn',
              disabled: Boolean(busy) || !draft.trim() || !canSend,
              title: canSend ? t('send') : t('noSession'),
              onClick: () => {
                sendDraft()
              },
            },
            busy === 'send' ? t('sending') : t('sendShort'),
          ),
        ),
      )

      /* ---- 最近：列表可展开读全文 ---- */
      let recentView
      if (store.loading && !store.notes.length) {
        recentView = h('div', { className: 'nt-empty' }, h('span', { className: 'nt-empty-body' }, t('loading')))
      } else if (!store.notes.length) {
        recentView = h(
          'div',
          { className: 'nt-empty' },
          h('span', { className: 'nt-empty-icon' }, h(NoteIcon, { size: 28 })),
          h('span', { className: 'nt-empty-title' }, t('emptyTitle')),
          h('span', { className: 'nt-empty-body' }, t('emptyShort')),
          store.error
            ? h(
                'span',
                { className: 'nt-status', 'data-tone': 'error' },
                store.error,
                h('button', { type: 'button', className: 'nt-link', onClick: () => store.reload() }, t('retry')),
              )
            : null,
          h(
            'button',
            {
              type: 'button',
              className: 'nt-btn nt-btn-primary',
              onClick: () => {
                setTab('write')
                focusEditor()
              },
            },
            t('startWriting'),
          ),
        )
      } else {
        recentView = h(
          'div',
          { className: 'nt-recent' },
          store.error
            ? h(
                'div',
                { className: 'nt-status', 'data-tone': 'error' },
                store.error,
                h('button', { type: 'button', className: 'nt-link', onClick: () => store.reload() }, t('retry')),
              )
            : null,
          recent.map((note) =>
            h(RecentItem, {
              key: note.id,
              t,
              note,
              open: openId === note.id,
              busy,
              canSend,
              onToggle: () => setOpenId(openId === note.id ? '' : note.id),
              onEdit: () => switchTo((saved) => startEdit(note, saved)),
              onSend: () => sendNote(note),
            }),
          ),
          more
            ? h(
                'div',
                { className: 'nt-item-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'nt-link',
                    onClick: () => {
                      switchTo(props.onOpenMain)
                    },
                  },
                  t('allNotes').replace('{n}', String(store.notes.length)),
                ),
              )
            : null,
        )
      }

      return h(
        'div',
        { className: 'nt-root nt-pane' },
        h(
          'div',
          { className: 'nt-tabs' },
          h(
            'div',
            { className: 'nt-tablist', role: 'tablist', 'aria-label': t('brand') },
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: 'nt-tab',
                'aria-selected': tab === 'write' ? 'true' : 'false',
                onClick: () => setTab('write'),
              },
              t('writeTab'),
            ),
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: 'nt-tab',
                'aria-selected': tab === 'recent' ? 'true' : 'false',
                onClick: () => setTab('recent'),
              },
              t('recent'),
            ),
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: 'nt-tab',
                'aria-selected': tab === 'search' ? 'true' : 'false',
                onClick: () => setTab('search'),
              },
              t('srTab'),
            ),
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: 'nt-tab',
                'aria-selected': tab === 'translate' ? 'true' : 'false',
                onClick: () => setTab('translate'),
              },
              t('trTab'),
            ),
          ),
          h('span', { className: 'nt-grow' }),
          h(
            'button',
            {
              type: 'button',
              className: 'nt-icon-btn',
              title: t('new'),
              'aria-label': t('new'),
              onClick: () => {
                switchTo(startNew)
              },
            },
            h(PlusIcon, { size: 15 }),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'nt-link nt-open-main',
              onClick: () => {
                switchTo(props.onOpenMain)
              },
            },
            t('openMain'),
          ),
        ),
        tab === 'translate' || tab === 'search'
          ? null
          : h(
              'div',
              { className: 'nt-status', 'data-tone': status ? status.tone : '', 'aria-live': 'polite' },
              status ? status.text : editing ? t('editingHint') : t('hintSave'),
            ),
        tab === 'write' ? writeView : tab === 'recent' ? recentView : null,
        h(
          'div',
          { className: 'nt-sr-host', style: { display: tab === 'search' ? 'flex' : 'none' } },
          h(SearchView, {
            t,
            onOpenNote: openNoteFromSearch,
            onOpenChat: openChatFromSearch,
            onOpenFile: openFileFromSearch,
          }),
        ),
        // 翻译页签不卸载：切去写 / 最近再切回来，输入的原文与展开的历史还在。
        h(
          'div',
          { className: 'nt-tr-wrap', style: { display: tab === 'translate' ? 'flex' : 'none' } },
          h(TranslateView, { t, tr: translations }),
        ),
      )
    }

    /* ------------------------------------------------------------ 悬浮窗 */

    /** 全局开关：左栏脚的按钮、悬浮窗自己的关闭键共用这一个状态。 */
    const floatStore = {
      open: false,
      listeners: new Set(),
      set(value) {
        const next = Boolean(value)
        if (this.open === next) return
        this.open = next
        for (const listener of Array.from(this.listeners)) {
          try {
            listener()
          } catch {
            /* 某个订阅方失败不影响别的 */
          }
        }
      },
      toggle() {
        this.set(!this.open)
      },
      subscribe(listener) {
        this.listeners.add(listener)
        return () => {
          this.listeners.delete(listener)
        }
      },
    }

    function useFloatOpen() {
      const [open, setOpen] = React.useState(floatStore.open)
      React.useEffect(() => floatStore.subscribe(() => setOpen(floatStore.open)), [])
      return open
    }

    /**
     * 悬浮窗是 root 座位：当前会话从 sidebarRight.mounted 读，用于「发到当前会话」。
     * sidebarRight 会比本插件晚就绪（不声明 inject 的可选服务），所以先按 getter 取，
     * 取不到就短间隔重试，直到订阅上；发送本身另有现读，不依赖这里是否订阅成功。
     */
    function useMountedSession(getSidebarRight) {
      const [sessionId, setSessionId] = React.useState('')
      React.useEffect(() => {
        let dispose = () => {}
        let timer
        let stopped = false
        let attempts = 0
        const attach = () => {
          if (stopped) return
          const service = typeof getSidebarRight === 'function' ? getSidebarRight() : getSidebarRight
          const mounted = service && service.mounted
          if (!mounted || typeof mounted.getSnapshot !== 'function') {
            attempts += 1
            if (attempts < 40) timer = setTimeout(attach, 250)
            return
          }
          const read = () => {
            try {
              setSessionId(String(mounted.getSnapshot() || ''))
            } catch {
              setSessionId('')
            }
          }
          read()
          try {
            dispose = mounted.subscribe(read)
          } catch {
            dispose = () => {}
          }
        }
        attach()
        return () => {
          stopped = true
          if (timer) clearTimeout(timer)
          dispose()
        }
      }, [getSidebarRight])
      return sessionId
    }

    const FLOAT_RECT_KEY = 'dsh.notes.float.rect.v1'
    const FLOAT_POS_KEY = 'dsh.notes.float.pos.v1'
    const FLOAT_MIN_WIDTH = 280
    const FLOAT_MIN_HEIGHT = 320

    function viewportSize() {
      if (typeof window === 'undefined') return { width: 1200, height: 800 }
      return { width: window.innerWidth || 1200, height: window.innerHeight || 800 }
    }

    /** 位置与尺寸一起夹回视口：拖 / 拉都不能把窗留在屏幕外，也不能小到没法用。 */
    function clampFloatRect(rect) {
      const { width: vw, height: vh } = viewportSize()
      const maxWidth = Math.max(FLOAT_MIN_WIDTH, vw - 24)
      const maxHeight = Math.max(FLOAT_MIN_HEIGHT, vh - 120)
      const width = Math.min(Math.max(FLOAT_MIN_WIDTH, Number(rect && rect.width) || 380), maxWidth)
      const height = Math.min(Math.max(FLOAT_MIN_HEIGHT, Number(rect && rect.height) || 600), maxHeight)
      const maxX = Math.max(8, vw - width - 8)
      const maxY = Math.max(8, vh - height - 8)
      const x = Number(rect && rect.x)
      const y = Number(rect && rect.y)
      return {
        x: Math.min(Math.max(8, Number.isFinite(x) ? x : maxX), maxX),
        y: Math.min(Math.max(8, Number.isFinite(y) ? y : 76), maxY),
        width,
        height,
      }
    }

    function defaultFloatRect() {
      const { width } = viewportSize()
      return clampFloatRect({ x: width - 404, y: 76, width: 380, height: 600 })
    }

    function loadFloatRect() {
      if (typeof localStorage !== 'undefined') {
        try {
          const rawRect = localStorage.getItem(FLOAT_RECT_KEY)
          if (rawRect) {
            const parsed = JSON.parse(rawRect)
            if (parsed && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) return clampFloatRect(parsed)
          }
          // 旧版只存了位置：读出来补默认尺寸，不丢用户挪过的地方。
          const rawPos = localStorage.getItem(FLOAT_POS_KEY)
          if (rawPos) {
            const parsed = JSON.parse(rawPos)
            if (parsed && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
              return clampFloatRect({ x: parsed.x, y: parsed.y, width: 380, height: 600 })
            }
          }
        } catch {
          /* 坏记录用默认矩形 */
        }
      }
      return defaultFloatRect()
    }

    function saveFloatRect(rect) {
      if (typeof localStorage === 'undefined') return
      try {
        localStorage.setItem(FLOAT_RECT_KEY, JSON.stringify(rect))
      } catch {
        /* 存不下就只在这次窗口内记住 */
      }
    }

    /** 任意界面都能开的一块便签纸：拖动标题行移动，关闭后草稿仍在暂存里。 */
    function NotesFloat(props) {
      const t = props.t
      const open = useFloatOpen()
      // 注册时拿到的服务快照可能是 undefined：服务晚到，就在每次使用时现取。
      const getSidebarRight = React.useMemo(
        () => props.getSidebarRight || (() => props.sidebarRight),
        [props.getSidebarRight, props.sidebarRight],
      )
      const getUiWorkspace = props.getUiWorkspace || (() => props.uiWorkspace)
      const sessionId = useMountedSession(getSidebarRight)
      /** 发送前现读一次：屏幕上挂着会话就发那个；没有就开一个新会话填草稿。 */
      const mountedSessionId = () => currentMountedSession(getSidebarRight)
      const sendFallback = async (body) => {
        if (!fillNewSession(getUiWorkspace(), body)) throw new Error(t('noWorkspace'))
        return true
      }
      const [rect, setRect] = React.useState(loadFloatRect)
      const interactRef = React.useRef(null)

      React.useEffect(() => {
        if (!open) return undefined
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
        const onResize = () => setRect((current) => clampFloatRect(current))
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
      }, [open])

      if (!open) return null

      const nextRect = (session, event) => {
        const dx = event.clientX - session.startX
        const dy = event.clientY - session.startY
        const base = session.rect
        const next = { ...base }
        if (session.mode === 'move') {
          next.x = base.x + dx
          next.y = base.y + dy
        }
        if (session.mode === 'e' || session.mode === 'se') next.width = base.width + dx
        if (session.mode === 's' || session.mode === 'se') next.height = base.height + dy
        return next
      }

      const beginInteraction = (mode, event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture?.(event.pointerId)
        interactRef.current = { mode, startX: event.clientX, startY: event.clientY, rect }
      }

      const moveInteraction = (event) => {
        const session = interactRef.current
        if (!session) return
        setRect(clampFloatRect(nextRect(session, event)))
      }

      const endInteraction = (event) => {
        const session = interactRef.current
        if (!session) return
        interactRef.current = null
        const next = clampFloatRect(nextRect(session, event))
        setRect(next)
        saveFloatRect(next)
      }

      return h(
        'div',
        {
          className: 'nt-float',
          style: { left: rect.x, top: rect.y, width: rect.width, height: rect.height },
          role: 'dialog',
          'aria-label': t('floatTitle'),
          onPointerMove: moveInteraction,
          onPointerUp: endInteraction,
          onPointerCancel: endInteraction,
          onKeyDown: (event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              floatStore.set(false)
            }
          },
        },
        h(
          'div',
          {
            className: 'nt-float-bar',
            onPointerDown: (event) => {
              const target = event.target
              if (target && typeof target.closest === 'function' && target.closest('button')) return
              beginInteraction('move', event)
            },
          },
          h('span', { className: 'nt-float-grip' }, h(NoteIcon, { size: 14 })),
          h('span', { className: 'nt-float-title' }, t('brand')),
          h('span', { className: 'nt-grow' }),
          h(
            'button',
            {
              type: 'button',
              className: 'nt-icon-btn',
              title: t('close'),
              'aria-label': t('close'),
              onClick: () => floatStore.set(false),
            },
            h(CloseIcon, { size: 14 }),
          ),
        ),
        h(
          'div',
          { className: 'nt-float-body' },
          h(NotesPane, {
            t,
            sessionId,
            resolveSessionId: mountedSessionId,
            sendFallback,
            draftScope: 'float',
            draftSession: 'global',
            fixedDraft: true,
            getUiWorkspace,
            getSidebarRight,
            onOpenMain: props.onOpenMain,
          }),
        ),
        h('div', {
          className: 'nt-float-resize nt-float-resize-e',
          'aria-hidden': 'true',
          onPointerDown: (event) => beginInteraction('e', event),
        }),
        h('div', {
          className: 'nt-float-resize nt-float-resize-s',
          'aria-hidden': 'true',
          onPointerDown: (event) => beginInteraction('s', event),
        }),
        h('div', {
          className: 'nt-float-resize nt-float-resize-se',
          'aria-hidden': 'true',
          onPointerDown: (event) => beginInteraction('se', event),
        }),
      )
    }

    /** 左栏脚常驻入口：任何界面都能开 / 收这块便签。 */
    function NotesFloatButton(props) {
      const t = props.t
      const open = useFloatOpen()
      const label = open ? t('floatClose') : t('floatOpen')
      return h(
        'button',
        {
          type: 'button',
          className: 'nt-footer-btn',
          title: label,
          'aria-label': label,
          'aria-pressed': open ? 'true' : 'false',
          onClick: () => floatStore.toggle(),
        },
        h(NoteIcon, { size: 16 }),
      )
    }

    /* ------------------------------------------------------------ 主面板 */

    function NoteEditor(props) {
      const t = props.t
      const [body, setBody] = React.useState(props.initialBody || '')
      const [confirming, setConfirming] = React.useState(false)
      const [confirmDiscard, setConfirmDiscard] = React.useState(false)
      const areaRef = React.useRef(null)
      const dirty = body !== (props.initialBody || '')
      const unchanged = !props.isNew && !dirty

      React.useEffect(() => {
        const previous = typeof document !== 'undefined' ? document.activeElement : null
        const node = areaRef.current
        if (node && typeof node.focus === 'function') node.focus()
        return () => {
          if (previous && typeof previous.focus === 'function') previous.focus()
        }
      }, [])

      /** 有改动时先问一句再关，别让「取消 / Esc / 点遮罩」变成静默丢弃。 */
      const requestClose = () => {
        if (dirty && !confirmDiscard) {
          setConfirmDiscard(true)
          return
        }
        props.onCancel()
      }

      React.useEffect(() => {
        if (!confirming) return undefined
        const timer = setTimeout(() => setConfirming(false), 3000)
        return () => clearTimeout(timer)
      }, [confirming])

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          requestClose()
          return
        }
        if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && body.trim() && !props.busy) {
          event.preventDefault()
          props.onSave(body)
        }
      }

      return h(
        'div',
        {
          className: 'nt-overlay',
          role: 'presentation',
          onKeyDown,
          onClick: (event) => {
            if (event.target === event.currentTarget) requestClose()
          },
        },
        h(
          'div',
          {
            className: 'nt-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': props.isNew ? t('newNote') : t('editNote'),
          },
          h(
            'div',
            { className: 'nt-dialog-head' },
            h(NoteIcon, { size: 15 }),
            h('span', { className: 'nt-name' }, props.isNew ? t('newNote') : t('editNote')),
            h('span', { className: 'nt-meta' }, t('words').replace('{n}', String(charCount(body)))),
            h('span', { className: 'nt-grow' }),
            h(
              'button',
              { type: 'button', className: 'nt-icon-btn', title: t('close'), 'aria-label': t('close'), onClick: requestClose },
              h(CloseIcon, { size: 15 }),
            ),
          ),
          h('textarea', {
            ref: areaRef,
            className: 'nt-dialog-area',
            value: body,
            placeholder: t('draftHint'),
            'aria-label': t('brand'),
            onChange: (event) => setBody(event.target.value),
          }),
          h(
            'div',
            { className: 'nt-dialog-foot' },
            props.onDelete
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: confirming ? 'nt-btn nt-btn-danger' : 'nt-btn nt-btn-quiet',
                    disabled: props.busy,
                    onClick: () => {
                      if (!confirming) {
                        setConfirming(true)
                        return
                      }
                      props.onDelete()
                    },
                  },
                  confirming ? t('confirmDelete') : t('delete'),
                )
              : null,
            confirmDiscard
              ? h('span', { className: 'nt-hint nt-hint-warn' }, t('unsavedHint'))
              : h('span', { className: 'nt-hint' }, t('sendInRight')),
            h('span', { className: 'nt-grow' }),
            confirmDiscard ? null : props.error ? h('span', { className: 'nt-error', title: props.error }, props.error) : null,
            confirmDiscard
              ? h(
                  'button',
                  { type: 'button', className: 'nt-btn nt-btn-danger', onClick: props.onCancel },
                  t('discard'),
                )
              : h('button', { type: 'button', className: 'nt-btn', disabled: props.busy, onClick: requestClose }, t('cancel')),
            confirmDiscard
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'nt-btn nt-btn-primary',
                    onClick: () => {
                      setConfirmDiscard(false)
                      const node = areaRef.current
                      if (node && typeof node.focus === 'function') node.focus()
                    },
                  },
                  t('keepEditing'),
                )
              : h(
                  'button',
                  {
                    type: 'button',
                    className: 'nt-btn nt-btn-primary',
                    disabled: props.busy || !body.trim() || unchanged,
                    onClick: () => props.onSave(body),
                  },
                  props.busy ? t('saving') : t('save'),
                ),
          ),
        ),
      )
    }

    function NotesPanel(props) {
      const t = props.t
      const store = useNotes()
      const [editing, setEditing] = React.useState(null)
      const [error, setError] = React.useState('')
      const [busy, setBusy] = React.useState(false)

      const openNew = () => {
        setEditing({ id: '', body: '' })
        setError('')
      }

      const openNote = (note) => {
        setEditing({ id: note.id, body: note.body })
        setError('')
      }

      const closeEditor = () => {
        setEditing(null)
        setError('')
      }

      const refreshAfterError = (failure) => {
        if (failure && Array.isArray(failure.notes)) {
          store.apply({ notes: failure.notes, revision: failure.revision, displayPath: store.displayPath })
          return
        }
        store.reload()
      }

      const saveEditing = async (body) => {
        if (!editing) return
        setBusy(true)
        setError('')
        try {
          const data = await api('/notes/save', {
            id: editing.id || undefined,
            body,
            baseRevision: store.revision,
          })
          store.apply(data)
          bus.emit()
          closeEditor()
        } catch (failure) {
          setError(failure.message)
          refreshAfterError(failure)
        } finally {
          setBusy(false)
        }
      }

      const deleteEditing = async () => {
        if (!editing || !editing.id) return
        setBusy(true)
        setError('')
        try {
          const data = await api('/notes/delete', { id: editing.id, baseRevision: store.revision })
          store.apply(data)
          bus.emit()
          closeEditor()
        } catch (failure) {
          setError(failure.message)
          refreshAfterError(failure)
        } finally {
          setBusy(false)
        }
      }

      const today = todayCountOf(store.notes)
      const lastSaved = lastSavedOf(store.notes, t)

      return h(
        'div',
        { className: 'nt-root nt-page' },
        h(
          'div',
          { className: 'nt-head' },
          h('span', { className: 'nt-mark' }, h(NoteIcon, { size: 15 })),
          h('span', { className: 'nt-name' }, t('brand')),
          h('span', { className: 'nt-meta' }, t('count').replace('{n}', String(store.notes.length))),
          h('span', { className: 'nt-grow' }),
          h(
            'button',
            { type: 'button', className: 'nt-btn nt-btn-primary', onClick: openNew },
            h(PlusIcon, { size: 14 }),
            t('newNote'),
          ),
        ),
        h(
          'div',
          { className: 'nt-overview' },
          h('b', null, String(store.notes.length)),
          t('unitNotes'),
          h('span', { className: 'nt-dot' }),
          t('today').replace('{n}', String(today)),
          h('span', { className: 'nt-dot' }),
          `${t('lastSaved')} ${lastSaved}`,
        ),
        store.error
          ? h(
              'div',
              { className: 'nt-status', 'data-tone': 'error' },
              store.error,
              h('button', { type: 'button', className: 'nt-link', onClick: () => store.reload() }, t('retry')),
            )
          : null,
        store.loading && !store.notes.length
          ? h('div', { className: 'nt-empty' }, h('div', { className: 'nt-empty-body' }, t('loading')))
          : store.notes.length
            ? h(
                'div',
                { className: 'nt-body' },
                h(
                  'div',
                  { className: 'nt-grid' },
                  store.notes.map((note) => {
                    const title = titleOf(note.body, t)
                    const preview = previewOf(note.body)
                    const label = `${t('openNote')}：${title}`
                    return h(
                      'button',
                      {
                        key: note.id,
                        type: 'button',
                        className: 'nt-card',
                        title: label,
                        'aria-label': label,
                        onClick: () => openNote(note),
                      },
                      h('span', { className: 'nt-card-title' }, title),
                      preview ? h('span', { className: 'nt-card-preview' }, preview) : null,
                      h(
                        'span',
                        { className: 'nt-card-foot' },
                        h('span', null, timeShort(note.updatedAt, t)),
                        h('span', { className: 'nt-dot' }),
                        h('span', null, t('words').replace('{n}', String(charCount(note.body)))),
                        note.lastSentAt ? h('span', { className: 'nt-flag' }, t('sentFlag')) : null,
                      ),
                    )
                  }),
                ),
              )
            : h(
                'div',
                { className: 'nt-empty' },
                h('span', { className: 'nt-empty-icon' }, h(NoteIcon, { size: 30 })),
                h('span', { className: 'nt-empty-title' }, t('emptyTitle')),
                h('span', { className: 'nt-empty-body' }, t('emptyBody')),
                h(
                  'button',
                  { type: 'button', className: 'nt-btn nt-btn-primary', onClick: openNew },
                  h(PlusIcon, { size: 14 }),
                  t('newNote'),
                ),
              ),
        h(
          'div',
          { className: 'nt-foot' },
          h('span', { className: 'nt-path', title: store.displayPath }, store.displayPath || t('localOnly')),
          h('span', { className: 'nt-grow' }),
          h('span', null, store.notes.length ? t('savedHint') : t('emptyFootnote')),
        ),
        editing
          ? h(NoteEditor, {
              key: editing.id || 'new',
              t,
              initialBody: editing.body,
              isNew: !editing.id,
              busy,
              error,
              onSave: saveEditing,
              onCancel: closeEditor,
              onDelete: editing.id ? deleteEditing : null,
            })
          : null,
      )
    }

    /* ------------------------------------------------------------ 注册 */

    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, { zh, en }))

      // 检查_插件骨架: css-injected-elsewhere（在 ctx.effect 里手动挂 document.head）
      // 样式挂在插件上，不靠某个面板带进 DOM：左栏脚图标自己不带 <style>，
      // 笔记面板 / 悬浮窗没开时它会退回浏览器默认按钮外观，看起来像「一直选中」。
      ctx.effect(() => {
        if (typeof document === 'undefined' || !document.head) return undefined
        const existing = document.getElementById(STYLE_ID)
        if (existing) {
          existing.textContent = CSS
          return undefined
        }
        const style = document.createElement('style')
        style.id = STYLE_ID
        style.textContent = CSS
        document.head.appendChild(style)
        return () => {
          try {
            style.remove()
          } catch {
            /* 已经不在了 */
          }
        }
      })

      const openMain = () => {
        try {
          ctx.layout.selectPanel(PANEL_ID)
        } catch {
          /* 没有 layout 服务时保持原样 */
        }
      }

      /**
       * 可选服务可能比本插件晚就绪：注册座位时只留 getter，发送 / 开新会话那一刻再取。
       * 原先在 apply 里取一次快照，sidebarRight 晚到时悬浮窗会一直以为「没有当前会话」，
       * 于是把「发到会话」降级成「开新会话填草稿」——右栏页签却正常，两处行为就不一致了。
       */
      const serviceOf = (name) => (typeof ctx.get === 'function' ? ctx.get(name) : undefined)
      const getSidebarRight = () => serviceOf('sidebarRight')
      const getUiWorkspace = () => serviceOf('uiWorkspace')
      const openMainFromFloat = () => {
        floatStore.set(false)
        openMain()
      }

      ctx.effect(() =>
        ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, (props) =>
            h(NotesPanel, { ...props, t }),
          ),
        ),
      )

      ctx.effect(() =>
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: 7, label: () => t('brand'), locale: NS },
            () => h(NoteIcon, { size: 16 }),
          ),
        ),
      )

      // 任何界面都能用：左栏脚一个开关，点开是一块可拖动的便签窗口（root 座位，不依赖会话）。
      try {
        ctx.effect(() =>
          ctx.slots.inject('sidebar.footer.action', () =>
            ctx.slots.register(
              { name: 'sidebar.footer.action', id: 'notes-float', order: 2, label: () => t('floatTitle'), locale: NS },
              (props) => h(NotesFloatButton, { ...props, t }),
            ),
          ),
        )
        ctx.effect(() =>
          ctx.slots.inject('shell.overlay', () =>
              ctx.slots.register({ name: 'shell.overlay', id: 'notes-float', order: 40, locale: NS }, (props) =>
                h(NotesFloat, { ...props, t, getSidebarRight, getUiWorkspace, onOpenMain: openMainFromFloat }),
              ),
            ),
        )
      } catch (error) {
        console.warn('[notes] 注册笔记悬浮窗失败（右栏与主面板不受影响）', error)
      }

      try {
        ctx.effect(() =>
          ctx.inject(['sidebarRightTabs'], (child) => {
            const inner = []
            inner.push(
              child.sidebarRightTabs.register({
                id: ID,
                kind: KIND,
                priority: 'extension',
                title: () => t('brand'),
                guide: [
                  {
                    id: 'notes',
                    order: 44,
                    title: () => t('guideTitle'),
                    description: () => t('guideDesc'),
                    icon: GuideIcon,
                  },
                ],
              }),
            )
            inner.push(
              child.slots.inject('sidebar.right.pane.tab', () =>
                child.slots.register({ name: 'sidebar.right.pane.tab', key: ID, locale: NS }, (props) =>
                  h(NotesPane, { ...props, t, onOpenMain: openMain, getUiWorkspace, getSidebarRight }),
                ),
              ),
            )
            return () => {
              for (const dispose of inner.splice(0)) {
                try {
                  dispose()
                } catch {
                  /* 卸载时忽略清理错误 */
                }
              }
            }
          }),
        )
      } catch (error) {
        console.warn('[notes] 注册右侧栏标签失败（主面板不受影响）', error)
      }
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply,
      __test: {
        NotesPane,
        NotesPanel,
        RecentItem,
        NotesFloat,
        NotesFloatButton,
        floatStore,
        NoteEditor,
        NoteIcon,
        TranslateView,
        SearchView,
        highlightParts,
        searchTerms,
        resourceAddress,
        TranslationEntry,
        TranslationResults,
        translationBus,
        directionLabelOf,
        styleLabelOf,
        fillNewSession,
        currentMountedSession,
        titleOf,
        previewOf,
        charCount,
        timeShort,
        todayCountOf,
        lastSavedOf,
        CSS,
        zh,
        en,
      },
    }
  },
})
