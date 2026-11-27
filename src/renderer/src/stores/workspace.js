import { computed, reactive } from 'vue'

const SAVE_DELAY = 250
const WORKSPACE_VERSION = 13

const fallbackApi = {
  loadWorkspace: async () => null,
  saveWorkspace: () => Promise.reject(new Error('当前环境不支持持久化')),
  runTool: () => Promise.reject(new Error('当前环境不支持运行工具')),
  pickToolScript: () => Promise.reject(new Error('当前环境不支持选择文件')),
  revealToolDir: () => Promise.reject(new Error('当前环境不支持打开目录')),
  inspectScript: () => Promise.reject(new Error('当前环境不支持路径校验')),
  listInterpreters: () => Promise.reject(new Error('当前环境不支持读取解释器版本')),
  openInterpreterShell: () => Promise.reject(new Error('当前环境不支持打开终端')),
  loadHistory: () => Promise.reject(new Error('当前环境不支持读取历史记录')),
  openHistoryWindow: () => Promise.reject(new Error('当前环境不支持打开历史窗口')),
  onHistoryChanged: () => () => {}
}

const api = typeof window !== 'undefined' && window.api ? window.api : fallbackApi

const state = reactive({
  ready: false,
  saving: false,
  savedAt: null,
  error: '',
  root: null,
  selectedId: null,
  settings: { python: '', java: '' }
})

let saveTimer = null
let saveChain = Promise.resolve()

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `node-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function isWorkspace(value) {
  if (!value || typeof value !== 'object') return false
  const root = value.root
  if (!root || typeof root !== 'object') return false
  return (
    value.version === WORKSPACE_VERSION &&
    root.type === 'folder' &&
    typeof root.id === 'string' &&
    Array.isArray(root.children)
  )
}

function createFallbackRoot() {
  return { id: 'root', name: '我的工具', type: 'folder', expanded: true, children: [] }
}

function findNode(id, node = state.root) {
  if (!node || !id) return null
  if (node.id === id) return node
  if (node.type !== 'folder') return null
  for (const child of node.children) {
    const found = findNode(id, child)
    if (found) return found
  }
  return null
}

function findParent(id, node = state.root) {
  if (!node || node.type !== 'folder') return null
  for (const child of node.children) {
    if (child.id === id) return node
    const found = findParent(id, child)
    if (found) return found
  }
  return null
}

function pathOf(id) {
  const path = []
  if (!state.root) return path

  function walk(node) {
    path.push(node)
    if (node.id === id) return true
    if (node.type === 'folder') {
      for (const child of node.children) {
        if (walk(child)) return true
      }
    }
    path.pop()
    return false
  }

  return walk(state.root) ? path : []
}

const currentFolder = computed(() => {
  const root = state.root
  if (!root) return null
  const node = state.selectedId ? findNode(state.selectedId) : root
  if (!node) return root
  if (node.type === 'folder') return node
  return findParent(node.id) || root
})

const currentPath = computed(() => {
  const folder = currentFolder.value
  return folder ? pathOf(folder.id) : []
})

const stats = computed(() => {
  const totals = { folders: 0, tools: 0 }

  function walk(nodes) {
    for (const node of nodes) {
      if (node.type === 'folder') {
        totals.folders += 1
        walk(node.children)
      } else {
        totals.tools += 1
      }
    }
  }

  if (state.root) walk(state.root.children)
  return totals
})

const statusText = computed(() => {
  if (!state.ready) return '加载中…'
  if (state.error) return state.error
  if (state.saving) return '保存中…'
  if (state.savedAt) {
    const time = new Date(state.savedAt).toLocaleTimeString('zh-CN', { hour12: false })
    return `已保存 ${time}`
  }
  return '就绪'
})

function snapshot() {
  return JSON.parse(
    JSON.stringify({
      version: WORKSPACE_VERSION,
      selectedId: state.selectedId,
      root: state.root,
      settings: state.settings
    })
  )
}

async function persist() {
  state.saving = true
  try {
    await api.saveWorkspace(snapshot())
    state.savedAt = Date.now()
    state.error = ''
  } catch (error) {
    state.error = `保存失败：${error?.message || String(error)}`
  } finally {
    state.saving = false
  }
}

function scheduleSave() {
  if (!state.ready) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    saveChain = saveChain.then(persist).catch(() => {})
  }, SAVE_DELAY)
}

async function load() {
  try {
    const data = await api.loadWorkspace()
    if (!isWorkspace(data)) throw new Error('工作区数据无效')
    state.root = data.root
    const storedSettings = data.settings && typeof data.settings === 'object' ? data.settings : {}
    state.settings = { python: '', java: '', ...storedSettings }
    const storedSelection = data.selectedId
    state.selectedId =
      typeof storedSelection === 'string' && findNode(storedSelection)
        ? storedSelection
        : data.root.id
    state.error = ''
  } catch (error) {
    state.error = `加载失败：${error?.message || String(error)}`
    state.root = createFallbackRoot()
    state.selectedId = state.root.id
  } finally {
    state.ready = true
  }
}

function select(id) {
  const node = findNode(id)
  if (!node) return
  state.selectedId = id
  if (node.type === 'folder' && !node.expanded) node.expanded = true
  scheduleSave()
}

function toggle(id) {
  const node = findNode(id)
  if (!node || node.type !== 'folder') return
  node.expanded = !node.expanded
  scheduleSave()
}

function uniqueName(parent, base, ignoreId = null) {
  const taken = new Set(
    parent.children.filter((child) => child.id !== ignoreId).map((child) => child.name)
  )
  if (!taken.has(base)) return base
  let index = 2
  while (taken.has(`${base} ${index}`)) index += 1
  return `${base} ${index}`
}

function createFolder(rawName, parentId = null) {
  const parent = parentId ? findNode(parentId) : currentFolder.value
  if (!parent || parent.type !== 'folder') return null
  const base = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : '新建文件夹'
  const folder = {
    id: createId(),
    name: uniqueName(parent, base),
    type: 'folder',
    expanded: false,
    children: []
  }
  parent.children.push(folder)
  parent.expanded = true
  state.selectedId = parent.id
  scheduleSave()
  return folder.id
}

function renameFolder(id, rawName) {
  const root = state.root
  if (!root || id === root.id) return false
  const node = findNode(id)
  if (!node || node.type !== 'folder') return false
  const name = typeof rawName === 'string' ? rawName.trim() : ''
  if (!name || name === node.name) return false
  const parent = findParent(id)
  if (!parent) return false
  node.name = uniqueName(parent, name, id)
  scheduleSave()
  return true
}

function moveNode(id, targetId, position = null) {
  const root = state.root
  if (!root || !id || !targetId || id === targetId) return false
  if (id === root.id) return false
  const node = findNode(id)
  const target = findNode(targetId)
  if (!node || !target || target.type !== 'folder') return false
  if (node.type === 'folder' && findNode(target.id, node)) return false
  const parent = findParent(id)
  if (!parent) return false
  if (parent.id === target.id && position !== 'before' && position !== 'after') return false

  // 同层 / 跨层排序：把文件夹插到目标项的前后。
  if ((position === 'before' || position === 'after') && node.type === 'folder') {
    const targetParent = findParent(targetId)
    if (!targetParent) return false
    const from = parent.children.findIndex((child) => child.id === id)
    if (from === -1) return false
    parent.children.splice(from, 1)

    const to = targetParent.children.findIndex((child) => child.id === targetId)
    if (to === -1) return false
    node.name = uniqueName(targetParent, node.name)
    targetParent.children.splice(position === 'after' ? to + 1 : to, 0, node)
    targetParent.expanded = true
    state.selectedId = node.id
    scheduleSave()
    return true
  }

  const index = parent.children.findIndex((child) => child.id === id)
  if (index === -1) return false
  parent.children.splice(index, 1)
  node.name = uniqueName(target, node.name)
  target.children.push(node)
  target.expanded = true
  state.selectedId = node.id
  scheduleSave()
  return true
}

function reorderNode(draggedId, targetId, position = 'before') {
  if (!draggedId || !targetId || draggedId === targetId) return false
  const dragged = findNode(draggedId)
  const target = findNode(targetId)
  if (!dragged || !target) return false
  if (dragged.type !== 'tool') return false

  const draggedParent = findParent(draggedId)
  const targetParent = findParent(targetId)
  if (!draggedParent || !targetParent || draggedParent.id !== targetParent.id) return false

  const from = draggedParent.children.findIndex((child) => child.id === draggedId)
  if (from === -1) return false
  draggedParent.children.splice(from, 1)

  const to = draggedParent.children.findIndex((child) => child.id === targetId)
  if (to === -1) return false
  draggedParent.children.splice(position === 'after' ? to + 1 : to, 0, dragged)

  scheduleSave()
  return true
}

function parentName(id) {
  const parent = findParent(id)
  return parent ? parent.name : ''
}

function removeNode(id) {
  const root = state.root
  if (!root || !id || id === root.id) return false
  const parent = findParent(id)
  if (!parent) return false
  const index = parent.children.findIndex((child) => child.id === id)
  if (index === -1) return false

  const node = parent.children[index]
  parent.children.splice(index, 1)

  // 删除文件夹不级联：其中的工具与子文件夹迁移到上一级，同名自动加后缀。
  if (node.type === 'folder' && Array.isArray(node.children)) {
    node.children.forEach((child, offset) => {
      child.name = uniqueName(parent, child.name)
      parent.children.splice(index + offset, 0, child)
    })
    if (node.children.length) parent.expanded = true
  }

  if (!state.selectedId || !findNode(state.selectedId)) state.selectedId = parent.id
  scheduleSave()
  return true
}

function isAbsoluteScript(value) {
  return /^[a-zA-Z]:[\\/]/.test(value) || /^[\\/]{2}/.test(value) || value.startsWith('/')
}

function normalizeScript(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return ''
  if (isAbsoluteScript(raw)) return raw
  return raw
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^tools\//i, '')
}

function normalizeUrl(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return ''
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`
}

function normalizeVersion(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function defaultArgs(kind) {
  return kind === 'java' ? '-jar' : ''
}

// 参数模板（网页 / Python / Java / 命令行）：一个工具可以有多个命名模板，每个模板各有自己的参数行。
// 行字段：name 显示名、key 参数名、value 默认值、type 网页拼接方式、join 命令行连接方式、customize 启动时重新自定义。

// 参数模板的下拉选项：编辑弹窗与运行弹窗共用同一份，避免两处各写一遍。
export const TEMPLATE_TYPE_OPTIONS = [
  { value: 'query', label: '查询参数' },
  { value: 'path', label: '路径参数' },
  { value: 'hash', label: '哈希参数' }
]

export const TEMPLATE_JOIN_OPTIONS = [
  { value: 'space', label: '空格' },
  { value: 'equals', label: '等号' }
]

// 校验用的取值集合从选项派生，避免两处枚举不同步。
const TEMPLATE_TYPES = TEMPLATE_TYPE_OPTIONS.map((item) => item.value)
const TEMPLATE_JOINS = TEMPLATE_JOIN_OPTIONS.map((item) => item.value)

function normalizeTemplateType(value) {
  return TEMPLATE_TYPES.includes(value) ? value : 'query'
}

function normalizeTemplateJoin(value) {
  return TEMPLATE_JOINS.includes(value) ? value : 'space'
}

function normalizeTemplateRows(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .map((row) => {
      const type = normalizeTemplateType(row?.type)
      return {
        name: typeof row?.name === 'string' ? row.name.trim() : '',
        // 路径参数直接追加到网址末尾，不存参数名。
        key: type === 'path' ? '' : typeof row?.key === 'string' ? row.key.trim() : '',
        value: typeof row?.value === 'string' ? row.value : '',
        type,
        join: normalizeTemplateJoin(row?.join),
        customize: Boolean(row?.customize)
      }
    })
    .filter((row) => row.name || row.key || row.value)
}

function createTemplateId() {
  return `template-${createId()}`
}

function normalizeTemplateSets(list) {
  if (!Array.isArray(list)) return []
  // v11 及更早：templates 直接是参数行数组（没有 id / rows），包成一份「默认模板」。
  const isRowList = list.length > 0 && list.every((item) => item && !item.id && !Array.isArray(item.rows))
  if (isRowList) {
    return [{ id: createTemplateId(), name: '默认模板', rows: normalizeTemplateRows(list) }]
  }
  return list.map((item) => ({
    id: typeof item?.id === 'string' && item.id ? item.id : createTemplateId(),
    name: typeof item?.name === 'string' && item.name.trim() ? item.name.trim() : '未命名模板',
    rows: normalizeTemplateRows(item?.rows)
  }))
}

// 默认模板：传入的 id 有效就用它，否则退回第一份模板。
function resolveDefaultTemplateId(templates, value) {
  if (!Array.isArray(templates) || !templates.length) return ''
  if (typeof value === 'string' && templates.some((item) => item.id === value)) return value
  return templates[0].id
}

function templateRowsOf(tool, templateId) {
  const sets = tool && Array.isArray(tool.templates) ? tool.templates : []
  if (!sets.length) return []
  const id = resolveDefaultTemplateId(sets, templateId || tool?.defaultTemplateId)
  const found = sets.find((item) => item.id === id)
  return found && Array.isArray(found.rows) ? found.rows : []
}

function createTool(input) {
  const options = input || {}
  const parent = options.parentId ? findNode(options.parentId) : currentFolder.value
  if (!parent || parent.type !== 'folder') return null
  const base =
    typeof options.name === 'string' && options.name.trim() ? options.name.trim() : '新建工具'
  const script = normalizeScript(options.script)
  const kind =
    options.kind === 'web'
      ? 'web'
      : options.kind === 'python'
        ? 'python'
        : options.kind === 'java'
          ? 'java'
          : options.kind === 'shortcut'
            ? 'shortcut'
            : 'command'
  // 类型只按用户选择保存；扩展名自动归类只发生在「浏览…」首次选文件时（App.browseScript）。

  const tool = {
    id: createId(),
    name: uniqueName(parent, base),
    type: 'tool',
    kind,
    description: typeof options.description === 'string' ? options.description.trim() : '',
    updatedAt: new Date().toISOString()
  }
  if (kind !== 'web') {
    tool.args = typeof options.args === 'string' ? options.args.trim() : defaultArgs(kind)
  }

  if (kind === 'web') {
    const url = normalizeUrl(options.url)
    if (url) tool.url = url
  } else {
    if (script) tool.script = script
    if (kind === 'python') {
      const python = normalizeVersion(options.python)
      if (python) tool.python = python
    } else if (kind === 'java') {
      const java = normalizeVersion(options.java)
      if (java) tool.java = java
    }
  }

  // 网页、Python、Java 与命令行支持参数模板（命令行常常直接跑 exe）。
  if (kind === 'web' || kind === 'python' || kind === 'java' || kind === 'command') {
    tool.useTemplates = Boolean(options.useTemplates)
    tool.templates = normalizeTemplateSets(options.templates)
    tool.defaultTemplateId = resolveDefaultTemplateId(tool.templates, options.defaultTemplateId)
  }

  parent.children.push(tool)
  state.selectedId = tool.id
  scheduleSave()
  return tool.id
}

function updateTool(id, input) {
  const options = input || {}
  const node = findNode(id)
  if (!node || node.type !== 'tool') return false
  const parent = findParent(id)
  if (!parent) return false
  const name = typeof options.name === 'string' ? options.name.trim() : ''
  if (!name) return false

  const script = normalizeScript(options.script)
  const kind =
    options.kind === 'web'
      ? 'web'
      : options.kind === 'python'
        ? 'python'
        : options.kind === 'java'
          ? 'java'
          : options.kind === 'shortcut'
            ? 'shortcut'
            : 'command'
  // 类型以用户选择为准；保存时不再按扩展名自动改类别。
  node.name = uniqueName(parent, name, id)
  node.kind = kind
  node.description =
    typeof options.description === 'string' ? options.description.trim() : node.description
  if (kind === 'web') {
    delete node.args
  } else {
    node.args =
      typeof options.args === 'string' ? options.args.trim() : node.args ?? defaultArgs(kind)
  }

  if (kind === 'web') {
    const url = normalizeUrl(options.url)
    if (url) node.url = url
    else delete node.url
    node.useTemplates = Boolean(options.useTemplates)
    node.templates = normalizeTemplateSets(options.templates)
    node.defaultTemplateId = resolveDefaultTemplateId(node.templates, options.defaultTemplateId)
    delete node.script
    delete node.python
    delete node.java
  } else if (kind === 'python') {
    if (script) node.script = script
    else delete node.script
    const python = normalizeVersion(options.python)
    if (python) node.python = python
    else delete node.python
    node.useTemplates = Boolean(options.useTemplates)
    node.templates = normalizeTemplateSets(options.templates)
    node.defaultTemplateId = resolveDefaultTemplateId(node.templates, options.defaultTemplateId)
    delete node.java
    delete node.url
  } else if (kind === 'java') {
    if (script) node.script = script
    else delete node.script
    const java = normalizeVersion(options.java)
    if (java) node.java = java
    else delete node.java
    node.useTemplates = Boolean(options.useTemplates)
    node.templates = normalizeTemplateSets(options.templates)
    node.defaultTemplateId = resolveDefaultTemplateId(node.templates, options.defaultTemplateId)
    delete node.python
    delete node.url
  } else {
    if (script) node.script = script
    else delete node.script
    delete node.python
    delete node.java
    delete node.url
    if (kind === 'command') {
      node.useTemplates = Boolean(options.useTemplates)
      node.templates = normalizeTemplateSets(options.templates)
      node.defaultTemplateId = resolveDefaultTemplateId(node.templates, options.defaultTemplateId)
    }
  }

  if (kind === 'shortcut') {
    delete node.useTemplates
    delete node.templates
    delete node.defaultTemplateId
  }

  node.updatedAt = new Date().toISOString()
  scheduleSave()
  return true
}

// 模板弹窗里点「保存 / 设为默认」时立即落盘，不需要关闭弹窗。
function updateToolTemplates(id, input) {
  const options = input || {}
  const node = findNode(id)
  if (!node || node.type !== 'tool') return false
  if (node.kind === 'shortcut') return false

  node.useTemplates = Boolean(options.useTemplates)
  node.templates = normalizeTemplateSets(options.templates)
  node.defaultTemplateId = resolveDefaultTemplateId(node.templates, options.defaultTemplateId)
  node.updatedAt = new Date().toISOString()
  scheduleSave()
  return true
}

function nodeById(id) {
  return findNode(id)
}

function searchTools(query) {
  const keyword = String(query || '').trim().toLowerCase()
  if (!keyword || !state.root) return []

  const results = []

  function walk(node, path) {
    for (const child of node.children) {
      if (child.type === 'folder') {
        walk(child, [...path, child.name])
        continue
      }
      const text = `${child.name} ${child.description || ''}`.toLowerCase()
      if (text.includes(keyword)) results.push({ tool: child, path: path.join(' / ') })
    }
  }

  walk(state.root, [state.root.name])
  return results
}

function updateSettings(patch) {
  state.settings = { ...state.settings, ...(patch || {}) }
  scheduleSave()
}

async function listInterpreters() {
  try {
    const result = await api.listInterpreters()
    return {
      python: result && Array.isArray(result.python) ? result.python : [],
      java: result && Array.isArray(result.java) ? result.java : []
    }
  } catch (error) {
    state.error = `读取解释器版本失败：${error?.message || String(error)}`
    return { python: [], java: [] }
  }
}

// 用所选版本打开终端并打印版本号（设置里的「运行」按钮）。
async function openInterpreterShell(kind, version) {
  if (!version) {
    state.error = '请先选择版本'
    return false
  }
  try {
    await api.openInterpreterShell({ kind, version })
    state.error = ''
    return true
  } catch (error) {
    state.error = `打开终端失败：${error?.message || String(error)}`
    return false
  }
}

async function inspectScript(script, kind) {
  if (typeof script !== 'string' || !script.trim()) return ''
  try {
    const result = await api.inspectScript({ script, kind })
    return result && typeof result.script === 'string' ? result.script : null
  } catch (error) {
    state.error = `路径校验失败：${error?.message || String(error)}`
    return null
  }
}

async function revealToolDir(script) {
  try {
    await api.revealToolDir(script ? { script } : {})
    state.error = ''
    return true
  } catch (error) {
    state.error = `打开目录失败：${error?.message || String(error)}`
    return false
  }
}

async function pickToolScript(kind) {
  try {
    const result = await api.pickToolScript(kind)
    return result && typeof result.script === 'string' ? result.script : null
  } catch (error) {
    state.error = `选择工具失败：${error?.message || String(error)}`
    return null
  }
}

// 单份模板里勾了「启动时重新自定义」的参数行：运行时需要弹框让用户重填默认值。
// 运行弹框（RunParamsDialog）按模板切换时也直接复用这个函数，所以单独导出。
// allowEmptyKey：命令行类允许参数名留空（只用参数值），网页不允许。
export function templateRunRows(template, allowEmptyKey = false) {
  const rows = template && Array.isArray(template.rows) ? template.rows : []
  const result = []
  rows.forEach((row, index) => {
    if (!row.customize) return
    const type = normalizeTemplateType(row.type)
    const key = typeof row.key === 'string' ? row.key.trim() : ''
    const value = typeof row.value === 'string' ? row.value : ''
    const name = typeof row.name === 'string' ? row.name.trim() : ''

    // 网页的查询 / 哈希参数必须有参数名；路径参数与命令行类允许留空。
    // 命令行类只要这一行不是全空（有名称 / 参数值），就给一个输入框让用户运行时填。
    if (type !== 'path' && !key) {
      if (!allowEmptyKey) return
      if (!value.trim() && !name) return
    }

    result.push({
      index,
      name: name || key || value.trim() || '路径参数',
      key,
      value,
      type,
      join: normalizeTemplateJoin(row.join)
    })
  })
  return result
}

// 命令行类模板拼成命令行片段：参数名 + 连接方式（空格 / 等号）+ 参数值。
// 横杠由用户在「参数名」里自己写；参数名留空时只把参数值拼在后面。
function composeArgs(tool, templateId, overrides = {}, skipped = null) {
  const skip = skipped instanceof Set ? skipped : new Set(Array.isArray(skipped) ? skipped : [])
  const rows = templateRowsOf(tool, templateId)
  const parts = []
  rows.forEach((row, index) => {
    if (skip.has(index)) return
    const key = typeof row.key === 'string' ? row.key.trim() : ''
    const custom = overrides[index]
    const value = String(typeof custom === 'string' ? custom : row.value ?? '')
    const quoted = /\s/.test(value) ? `"${value}"` : value

    // 参数名留空：直接把参数值拼在后面（空值不产生任何片段）。
    if (!key) {
      if (quoted) parts.push(quoted)
      return
    }

    const separator = normalizeTemplateJoin(row.join) === 'equals' ? '=' : ' '
    parts.push(`${key}${separator}${quoted}`)
  })
  return parts.join(' ')
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// 把值按路径参数追加到网址末尾（放在查询串与 hash 之前）。
function appendPathSegment(url, value) {
  const segment = String(value ?? '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
  if (!segment) return url

  const hashIndex = url.indexOf('#')
  const hash = hashIndex === -1 ? '' : url.slice(hashIndex)
  const withoutHash = hashIndex === -1 ? url : url.slice(0, hashIndex)
  const queryIndex = withoutHash.indexOf('?')
  const query = queryIndex === -1 ? '' : withoutHash.slice(queryIndex)
  const path = queryIndex === -1 ? withoutHash : withoutHash.slice(0, queryIndex)
  const nextPath = path.endsWith('/') ? `${path}${segment}` : `${path}/${segment}`
  return `${nextPath}${query}${hash}`
}

// hash 参数：有 #:参数名 占位符就替换，没有就自动补一个 #参数名=参数值。
function applyHashParam(url, key, value) {
  const text = String(value ?? '')
  const encoded = `${encodeURIComponent(key)}=${encodeURIComponent(text)}`
  const hashIndex = url.indexOf('#')

  if (hashIndex === -1) return `${url}#${encoded}`

  const head = url.slice(0, hashIndex)
  const hash = url.slice(hashIndex)
  const pattern = new RegExp(`:${escapeRegExp(key)}(?![\\w-])`, 'g')
  if (pattern.test(hash)) return head + hash.replace(pattern, text)
  return `${url}&${encoded}`
}

// 把模板参数拼到网址上：查询参数拼 ?k=v&k=v，路径参数追加到末尾，hash 参数替换或自动补。
// skipped 里的模板下标会被整行跳过（运行弹框里没勾「使用」的行）。
function composeWebUrl(tool, templateId, overrides = {}, skipped = null) {
  const base = tool && typeof tool.url === 'string' ? tool.url.trim() : ''
  if (!base) return ''

  const skip = skipped instanceof Set ? skipped : new Set(Array.isArray(skipped) ? skipped : [])
  const rows = templateRowsOf(tool, templateId)
  const queryParams = []
  let url = base

  rows.forEach((row, index) => {
    if (skip.has(index)) return

    const type = normalizeTemplateType(row.type)
    const custom = overrides[index]
    const value = typeof custom === 'string' ? custom : row.value ?? ''

    // 路径参数不需要参数名，直接追加到网址末尾。
    if (type === 'path') {
      url = appendPathSegment(url, value)
      return
    }

    const key = typeof row.key === 'string' ? row.key.trim() : ''
    if (!key) return

    if (type === 'hash') {
      url = applyHashParam(url, key, value)
    } else {
      queryParams.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    }
  })

  if (!queryParams.length) return url
  return appendQueryPairs(url, queryParams)
}

// 把 `k=v` 片段追加到网址（处理已有的 ? / & / #hash）。
function appendQueryPairs(url, pairs) {
  if (!pairs.length) return url
  const hashIndex = url.indexOf('#')
  const hash = hashIndex === -1 ? '' : url.slice(hashIndex)
  const head = hashIndex === -1 ? url : url.slice(0, hashIndex)
  const tail = head.endsWith('?') || head.endsWith('&') ? '' : head.includes('?') ? '&' : '?'
  return `${head}${tail}${pairs.join('&')}${hash}`
}

// 运行弹框选「不使用模板」时：把临时参数当成一份临时模板，复用同一套拼接规则。
function adhocTool(tool, rows) {
  const set = { id: 'adhoc', name: '临时参数', rows: normalizeTemplateRows(rows) }
  return { ...tool, templates: [set], defaultTemplateId: set.id }
}

function composeAdhocWebUrl(tool, rows) {
  const base = tool && typeof tool.url === 'string' ? tool.url.trim() : ''
  if (!base) return ''
  const temp = adhocTool(tool, rows)
  return composeWebUrl(temp, 'adhoc')
}

function composeAdhocArgs(rows) {
  return composeArgs(adhocTool({}, rows), 'adhoc')
}

// 读取运行历史（interpreter/data/history.json，由主进程维护）。
async function listHistory() {
  try {
    const entries = await api.loadHistory()
    return Array.isArray(entries) ? entries : []
  } catch (error) {
    state.error = `读取历史记录失败：${error?.message || String(error)}`
    return []
  }
}

// 打开独立的运行历史窗口。
async function openHistoryWindow() {
  try {
    await api.openHistoryWindow()
    state.error = ''
  } catch (error) {
    state.error = `打开历史窗口失败：${error?.message || String(error)}`
  }
}

// 订阅历史变更（主进程每次追加记录后推送）；返回取消订阅的函数。
function subscribeHistory(callback) {
  if (typeof api.onHistoryChanged !== 'function') return () => {}
  return api.onHistoryChanged(callback)
}

async function runTool(tool) {
  if (!tool) return false
  let payload = null
  const args = typeof tool.args === 'string' ? tool.args : defaultArgs(tool.kind)

  if (tool.kind === 'web') {
    if (!tool.url) return false
    payload = { kind: 'web', url: tool.url }
  } else if (tool.kind === 'python') {
    if (!tool.script) return false
    const version = tool.python || state.settings.python || ''
    if (!version) {
      state.error = '运行失败：未选择 Python 版本（可在设置中选择全局版本）'
      return false
    }
    payload = { kind: 'python', script: tool.script, python: version, args }
  } else if (tool.kind === 'java') {
    if (!tool.script) return false
    const version = tool.java || state.settings.java || ''
    if (!version) {
      state.error = '运行失败：未选择 Java 版本（可在设置中选择全局版本）'
      return false
    }
    // Java 的参数模板要放在 jar 之后，用 extraArgs 单独传给主进程。
    const extraArgs = typeof tool.extraArgs === 'string' ? tool.extraArgs.trim() : ''
    payload = { kind: 'java', script: tool.script, java: version, args, extraArgs }
  } else if (tool.kind === 'shortcut') {
    if (!tool.script) return false
    payload = { kind: 'shortcut', script: tool.script, args }
  } else {
    if (!tool.script) return false
    payload = { kind: 'command', script: tool.script, args }
  }

  // 运行历史里显示工具名。
  payload.name = typeof tool.name === 'string' ? tool.name : ''

  try {
    await api.runTool(payload)
    state.error = ''
    return true
  } catch (error) {
    state.error = `运行失败：${error?.message || String(error)}`
    return false
  }
}

export function useWorkspace() {
  return {
    state,
    currentFolder,
    currentPath,
    stats,
    statusText,
    load,
    select,
    toggle,
    createFolder,
    createTool,
    updateTool,
    updateToolTemplates,
    resolveDefaultTemplateId,
    nodeById,
    renameFolder,
    moveNode,
    removeNode,
    reorderNode,
    parentName,
    runTool,
    templateRunRows,
    composeArgs,
    composeWebUrl,
    composeAdhocWebUrl,
    composeAdhocArgs,
    pickToolScript,
    revealToolDir,
    inspectScript,
    listInterpreters,
    openInterpreterShell,
    listHistory,
    openHistoryWindow,
    subscribeHistory,
    updateSettings,
    searchTools
  }
}
