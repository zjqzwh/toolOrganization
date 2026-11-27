import { app, shell, dialog, BrowserWindow, ipcMain } from 'electron'
import { spawn } from 'child_process'
import { randomUUID } from 'crypto'
import { basename, delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'path'
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'fs/promises'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

const WORKSPACE_FILE = 'workspace.json'
const WORKSPACE_VERSION = 13
const MAX_WORKSPACE_BYTES = 5 * 1024 * 1024
const TOOLS_DIR = 'tools'
const INTERPRETER_DIR = 'interpreter'
const DATA_DIR = 'data'
const HISTORY_FILE = 'history.json'
const HISTORY_VERSION = 1
const MAX_HISTORY_ENTRIES = 200
// 参数模板的拼接方式：网页用 type（查询串、路径、hash），其余类型用 join（空格、等号）。
const TEMPLATE_TYPES = ['query', 'path', 'hash']
const TEMPLATE_JOINS = ['space', 'equals']

// 开发态：项目根目录的 tools/；打包后：resources/tools（由 electron-builder 的 extraResources 外显）。
function toolsRoot() {
  if (app.isPackaged) return join(process.resourcesPath, TOOLS_DIR)
  return resolve(app.getAppPath(), TOOLS_DIR)
}

// 解释器目录：开发态 <项目根>/interpreter，打包后 resources/interpreter。
function interpreterRoot() {
  if (app.isPackaged) return join(process.resourcesPath, INTERPRETER_DIR)
  return resolve(app.getAppPath(), INTERPRETER_DIR)
}

function pythonRoot() {
  return join(interpreterRoot(), 'python')
}

function javaRoot() {
  return join(interpreterRoot(), 'java')
}

// 数据目录：与解释器同级（interpreter/data），随 extraResources 外显，不进 asar，
// 装好后可直接替换其中的 json 后再启动生效。
function dataRoot() {
  return join(interpreterRoot(), DATA_DIR)
}

async function listVersionDirs(root) {
  let entries = []
  try {
    entries = await readdir(root, { withFileTypes: true })
  } catch {
    return []
  }
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
}

// 节点 id 全局唯一：加载旧数据时自动修复重复 id。
function ensureUniqueIds(root) {
  const ids = new Set()

  function walk(node) {
    if (!node || typeof node !== 'object') return
    if (typeof node.id === 'string') {
      if (ids.has(node.id)) {
        let id = `node-${randomUUID()}`
        while (ids.has(id)) id = `node-${randomUUID()}`
        node.id = id
        ids.add(id)
      } else {
        ids.add(node.id)
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child)
    }
  }

  walk(root)
}

function hasDuplicateIds(root) {
  const ids = new Set()
  let duplicated = false

  function walk(node) {
    if (!node || typeof node !== 'object') return
    if (typeof node.id === 'string') {
      if (ids.has(node.id)) duplicated = true
      else ids.add(node.id)
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child)
    }
  }

  walk(root)
  return duplicated
}

// 首次启动或数据损坏时重建的空工作区（不含任何演示工具）。
function createEmptyWorkspace() {
  return {
    version: WORKSPACE_VERSION,
    selectedId: '',
    settings: { python: '', java: '' },
    root: {
      id: 'root',
      name: '我的工具',
      type: 'folder',
      expanded: true,
      children: []
    }
  }
}

// 工作区数据统一放 interpreter/data，与解释器一起外显，方便直接替换。
function workspaceFilePath() {
  return join(dataRoot(), WORKSPACE_FILE)
}

// 旧版数据位置（userData/workspace.json）：新位置还没有数据时迁移一次。
function legacyWorkspaceFilePath() {
  return join(app.getPath('userData'), WORKSPACE_FILE)
}

function isValidShape(workspace) {
  if (!workspace || typeof workspace !== 'object') return false
  const root = workspace.root
  if (!root || typeof root !== 'object') return false
  return (
    root.type === 'folder' &&
    typeof root.id === 'string' &&
    typeof root.name === 'string' &&
    Array.isArray(root.children)
  )
}

function isValidWorkspace(workspace) {
  return isValidShape(workspace) && workspace.version === WORKSPACE_VERSION
}

// v2 / v3 升级到 v4：script 改为相对 tools/ 的路径。
function normalizeScripts(node) {
  if (!node || node.type !== 'folder' || !Array.isArray(node.children)) return
  for (const child of node.children) {
    if (child.type === 'folder') {
      normalizeScripts(child)
    } else if (typeof child.script === 'string') {
      child.script = child.script.replace(/^tools[\\/]/i, '')
    }
  }
}

// v2 ~ v4 升级到 v5：script 归一、工具补 kind（旧工具默认命令行）。
function normalizeKinds(node) {
  if (!node || node.type !== 'folder' || !Array.isArray(node.children)) return
  const knownKinds = new Set(['command', 'python', 'java', 'shortcut', 'web'])
  for (const child of node.children) {
    if (child.type === 'folder') {
      normalizeKinds(child)
    } else if (child.type === 'file') {
      child.type = 'tool'
      child.kind = 'command'
    } else if (child.type === 'tool' && !knownKinds.has(child.kind)) {
      child.kind = 'command'
    }
  }
}

// 指向 .py 的命令行工具统一按 Python 类型执行。
function normalizePythonScripts(node) {
  if (!node || node.type !== 'folder' || !Array.isArray(node.children)) return
  for (const child of node.children) {
    if (child.type === 'folder') {
      normalizePythonScripts(child)
    } else if (
      child.type === 'tool' &&
      child.kind !== 'web' &&
      typeof child.script === 'string' &&
      /\.py$/i.test(child.script)
    ) {
      child.kind = 'python'
    }
  }
}

// 指向 .jar 的工具统一按 Java 类型执行。
function normalizeJavaArchives(node) {
  if (!node || node.type !== 'folder' || !Array.isArray(node.children)) return
  for (const child of node.children) {
    if (child.type === 'folder') {
      normalizeJavaArchives(child)
    } else if (
      child.type === 'tool' &&
      child.kind !== 'web' &&
      typeof child.script === 'string' &&
      /\.jar$/i.test(child.script)
    ) {
      child.kind = 'java'
    }
  }
}

// 运行参数默认值：Java 需要 -jar，其余为空。
function defaultArgs(kind) {
  return kind === 'java' ? '-jar' : ''
}

// 把参数串解析成数组，支持双引号 / 单引号包裹。
function parseArgs(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) return []

  const tokens = []
  let current = ''
  let quote = ''

  for (const char of text) {
    if (quote) {
      if (char === quote) quote = ''
      else current += char
    } else if (char === '"' || char === "'") {
      quote = char
    } else if (/\s/.test(char)) {
      if (current) {
        tokens.push(current)
        current = ''
      }
    } else {
      current += char
    }
  }

  if (current) tokens.push(current)
  return tokens
}

function normalizeArgs(node) {
  if (!node || node.type !== 'folder' || !Array.isArray(node.children)) return
  for (const child of node.children) {
    if (child.type === 'folder') {
      normalizeArgs(child)
    } else if (child.type === 'tool' && child.kind !== 'web' && typeof child.args !== 'string') {
      child.args = defaultArgs(child.kind)
    }
  }
}

// v12 升级到 v13：参数模板从「只属于网页」扩到 Python；参数行新增 join（空格 / 等号）。
function normalizeTemplateRows(rows) {
  if (!Array.isArray(rows)) return []
  return rows.map((row) => {
    const type = TEMPLATE_TYPES.includes(row?.type) ? row.type : 'query'
    return {
      name: typeof row?.name === 'string' ? row.name : '',
      key: type === 'path' ? '' : typeof row?.key === 'string' ? row.key : '',
      value: typeof row?.value === 'string' ? row.value : '',
      type,
      join: TEMPLATE_JOINS.includes(row?.join) ? row.join : 'space',
      customize: Boolean(row?.customize)
    }
  })
}

function normalizeTemplateSets(list) {
  if (!Array.isArray(list)) return []
  // v11 及更早：templates 直接是参数行数组（没有 id / rows），包成一份「默认模板」。
  const isRowList = list.length > 0 && list.every((item) => item && !item.id && !Array.isArray(item.rows))
  if (isRowList) {
    return [
      { id: `template-${randomUUID()}`, name: '默认模板', rows: normalizeTemplateRows(list) }
    ]
  }
  return list.map((item) => ({
    id: typeof item?.id === 'string' && item.id ? item.id : `template-${randomUUID()}`,
    name: typeof item?.name === 'string' && item.name.trim() ? item.name.trim() : '未命名模板',
    rows: normalizeTemplateRows(item?.rows)
  }))
}

function resolveDefaultTemplateId(templates, value) {
  if (!Array.isArray(templates) || !templates.length) return ''
  if (typeof value === 'string' && templates.some((item) => item.id === value)) return value
  return templates[0].id
}

// 网页、Python、Java 与命令行工具的参数模板字段：快捷方式一律清掉。
function normalizeTemplates(node) {
  if (!node || node.type !== 'folder' || !Array.isArray(node.children)) return
  for (const child of node.children) {
    if (child.type === 'folder') {
      normalizeTemplates(child)
    } else if (
      child.type === 'tool' &&
      (child.kind === 'web' ||
        child.kind === 'python' ||
        child.kind === 'java' ||
        child.kind === 'command')
    ) {
      if (typeof child.useTemplates !== 'boolean') child.useTemplates = false
      child.templates = normalizeTemplateSets(child.templates)
      child.defaultTemplateId = resolveDefaultTemplateId(child.templates, child.defaultTemplateId)
    } else if (child.type === 'tool') {
      delete child.useTemplates
      delete child.templates
      delete child.defaultTemplateId
    }
  }
}

function migrateWorkspace(workspace) {
  if (!workspace || typeof workspace !== 'object') return null
  if (workspace.version === WORKSPACE_VERSION) return workspace
  if (!isValidShape(workspace)) return null
  if (![2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(workspace.version)) return null
  normalizeScripts(workspace.root)
  normalizeKinds(workspace.root)
  normalizePythonScripts(workspace.root)
  normalizeJavaArchives(workspace.root)
  normalizeArgs(workspace.root)
  normalizeTemplates(workspace.root)
  ensureUniqueIds(workspace.root)
  workspace.version = WORKSPACE_VERSION
  return workspace
}

async function writeWorkspace(workspace) {
  const file = workspaceFilePath()
  const tempFile = `${file}.tmp`
  await mkdir(dirname(file), { recursive: true })
  await writeFile(tempFile, JSON.stringify(workspace, null, 2), 'utf8')
  await rename(tempFile, file)
}

// 损坏的文件改名为 *_bak 后重建；_bak 已存在时追加时间戳避免覆盖上一次的备份。
async function backupWorkspace(file) {
  let target = `${file}_bak`
  try {
    await stat(target)
    target = `${file}_bak-${Date.now()}`
  } catch {
    // 目标不存在，直接用 _bak
  }
  try {
    await rename(file, target)
    return target
  } catch {
    // 备份失败不阻塞启动，下一次写入会覆盖原文件
    return null
  }
}

// 读取并解析 json 数据文件：不存在返回 exists=false，解析失败返回 data=null。
async function readJsonFile(file) {
  let text = null
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return { exists: false, data: null }
  }
  try {
    return { exists: true, data: JSON.parse(text) }
  } catch {
    return { exists: true, data: null }
  }
}

async function loadWorkspace() {
  const file = workspaceFilePath()
  const { exists, data } = await readJsonFile(file)

  if (exists) {
    const previousVersion = data?.version
    const migrated = data && isValidShape(data) ? migrateWorkspace(data) : null
    if (migrated) {
      if (migrated.version !== previousVersion) await writeWorkspace(migrated)
      return migrated
    }
    // 格式 / 结构 / 版本任一不合法：改名 _bak 后重建空工作区。
    await backupWorkspace(file)
    const rebuilt = createEmptyWorkspace()
    await writeWorkspace(rebuilt)
    return rebuilt
  }

  // 新位置还没有数据：把旧版 userData 里的数据迁移过来（只读旧文件，不删除）。
  const legacy = await readJsonFile(legacyWorkspaceFilePath())
  const carried = legacy.data && isValidShape(legacy.data) ? migrateWorkspace(legacy.data) : null
  const workspace = carried || createEmptyWorkspace()
  await writeWorkspace(workspace)
  return workspace
}

// ── 运行历史：与 workspace.json 同目录的 history.json，记录最近执行过的命令 ──

function historyFilePath() {
  return join(dataRoot(), HISTORY_FILE)
}

function isHistoryEntry(value) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    typeof value.at === 'string' &&
    typeof value.detail === 'string'
  )
}

async function readHistory() {
  const { data } = await readJsonFile(historyFilePath())
  const entries =
    data && Array.isArray(data.entries) ? data.entries.filter((item) => isHistoryEntry(item)) : []
  return { version: HISTORY_VERSION, entries: entries.slice(0, MAX_HISTORY_ENTRIES) }
}

async function writeHistory(history) {
  const file = historyFilePath()
  const tempFile = `${file}.tmp`
  await mkdir(dirname(file), { recursive: true })
  await writeFile(tempFile, JSON.stringify(history, null, 2), 'utf8')
  await rename(tempFile, file)
}

// 历史记录失败不影响工具运行，所以这里把异常吞掉。
async function appendHistory(entry) {
  try {
    const history = await readHistory()
    history.entries.unshift(entry)
    history.entries = history.entries.slice(0, MAX_HISTORY_ENTRIES)
    await writeHistory(history)
    broadcastHistory(history.entries)
  } catch {
    // 忽略
  }
}

function joinCommand(...parts) {
  return parts
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .join(' ')
}

async function recordRun(target, detail) {
  await appendHistory({
    at: new Date().toISOString(),
    name: typeof target.name === 'string' ? target.name : '',
    kind: typeof target.kind === 'string' ? target.kind : '',
    detail
  })
}

async function saveWorkspace(_event, workspace) {
  if (!isValidWorkspace(workspace)) throw new Error('工作区数据格式无效')
  if (hasDuplicateIds(workspace.root)) throw new Error('节点 id 重复，已拒绝保存')
  const serialized = JSON.stringify(workspace, null, 2)
  if (Buffer.byteLength(serialized, 'utf8') > MAX_WORKSPACE_BYTES) {
    throw new Error('工作区数据超过大小上限')
  }
  await writeWorkspace(workspace)
  return { ok: true, savedAt: new Date().toISOString() }
}

// 列出 interpreter 下的 Python 与 Java 版本目录，供设置与工具弹窗选择。
async function listInterpreters() {
  return {
    root: interpreterRoot(),
    python: await listVersionDirs(pythonRoot()),
    java: await listVersionDirs(javaRoot())
  }
}

// 用所选版本打开一个终端并打印版本号（设置里的「运行」按钮）。
async function openInterpreterShell(_event, payload) {
  if (process.platform !== 'win32') throw new Error('仅支持在 Windows 上打开终端')

  const kind = payload && payload.kind === 'java' ? 'java' : 'python'
  const version = payload && typeof payload.version === 'string' ? payload.version.trim() : ''
  if (!version) throw new Error('请先选择版本')
  if (!/^[A-Za-z0-9._-]+$/.test(version)) throw new Error('版本名非法')

  const dir = join(kind === 'java' ? javaRoot() : pythonRoot(), version)
  let info = null
  try {
    info = await stat(dir)
  } catch {
    throw new Error(`版本目录不存在：${version}`)
  }
  if (!info.isDirectory()) throw new Error(`版本目录不存在：${version}`)

  let exe = ''
  let env = null
  let command = []

  if (kind === 'java') {
    exe = await resolveJavaExe(version)
    if (!exe) throw new Error(`未找到 Java 解释器：interpreter/java/${version}/bin/java.exe`)
    env = javaEnv(exe)
    command = [exe, '-version']
  } else {
    exe = join(dir, 'python.exe')
    let exeInfo = null
    try {
      exeInfo = await stat(exe)
    } catch {
      throw new Error(`未找到 Python 解释器：interpreter/python/${version}/python.exe`)
    }
    if (!exeInfo.isFile()) {
      throw new Error(`未找到 Python 解释器：interpreter/python/${version}/python.exe`)
    }
    env = pythonEnv(exe)
    command = [exe, '--version']
  }

  // /k 保持窗口：打印完版本号后仍可以继续在该版本环境里敲命令。
  const child = spawn('cmd.exe', ['/c', 'start', '', 'cmd.exe', '/k', ...command], {
    cwd: dir,
    env,
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  })
  child.on('error', () => { })
  child.unref()

  return { ok: true, kind, version }
}

// 打开工具所在目录：有文件则定位该文件，否则打开其目录；网页工具打开 tools 根。
async function revealToolDir(_event, payload) {
  const script = payload && typeof payload.script === 'string' ? payload.script.trim() : ''
  if (!script) {
    const root = toolsRoot()
    const error = await shell.openPath(root)
    if (error) throw new Error(`无法打开目录：${error}`)
    return { ok: true, dir: root }
  }

  const { targetPath } = resolveScript(script)
  let exists = false
  try {
    const info = await stat(targetPath)
    exists = info.isFile() || info.isDirectory()
  } catch {
    exists = false
  }

  if (exists) {
    shell.showItemInFolder(targetPath)
    return { ok: true, dir: dirname(targetPath) }
  }

  const dir = dirname(targetPath)
  const error = await shell.openPath(dir)
  if (error) throw new Error(`无法打开目录：${error}`)
  return { ok: true, dir }
}

// 选择工具脚本：打开文件对话框，只接受 tools/ 内的文件，返回相对 tools 的路径。
async function pickToolScript(_event, kind) {
  const root = toolsRoot()
  const options = {
    title: kind === 'python' ? '选择 Python 脚本' : '选择工具脚本',
    defaultPath: root,
    properties: ['openFile']
  }

  const focusedWindow = BrowserWindow.getFocusedWindow()
  const result = focusedWindow
    ? await dialog.showOpenDialog(focusedWindow, options)
    : await dialog.showOpenDialog(options)
  if (result.canceled || result.filePaths.length === 0) return null

  const rel = relative(root, result.filePaths[0])
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error('工具目录必须位于 tools 目录内')
  }

  return { script: rel.split(sep).join('/') }
}

// 脚本路径归一：位于 tools 内的绝对路径转成相对路径，其余原样返回。
function toStoredScript(targetPath) {
  const root = toolsRoot()
  const rel = relative(root, targetPath)
  if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return rel.split(sep).join('/')
  return targetPath
}

// 解析脚本路径：相对路径一律相对 tools（容忍误写的 tools/ 前缀），绝对路径原样使用。
function resolveScript(script) {
  const raw = script.trim()
  const absolute = isAbsolute(raw)
  const relativePath = raw.replace(/^\.\//, '').replace(/^tools[\\/]/i, '')
  const root = toolsRoot()
  const targetPath = absolute ? resolve(raw) : resolve(root, relativePath)
  return { absolute, root, targetPath }
}

async function inspectScript(_event, payload) {
  const script = payload && typeof payload.script === 'string' ? payload.script : ''
  if (!script.trim()) throw new Error('工具路径不能为空')
  const raw = script.trim()

  const { absolute, root, targetPath } = resolveScript(raw)
  if (!absolute && targetPath !== root && !targetPath.startsWith(`${root}${sep}`)) {
    throw new Error('相对路径必须位于 tools 目录内')
  }

  let info = null
  try {
    info = await stat(targetPath)
  } catch {
    throw new Error(`脚本不存在：${raw}`)
  }
  if (!info.isFile()) throw new Error(`不是有效的脚本文件：${raw}`)

  return { script: toStoredScript(targetPath) }
}

// Python 运行时的临时 PYTHONPATH：优先 tools 根，保留已有的 PYTHONPATH。
function pythonPathEnv() {
  const root = toolsRoot()
  const existing = process.env.PYTHONPATH
  return existing ? `${root}${delimiter}${existing}` : root
}

// Python 运行时的临时环境：PATH 最前插入所选解释器与其 Scripts 目录（pip 等），PYTHONPATH 指向 tools 根。
function pythonEnv(pythonExe) {
  const pythonDir = dirname(pythonExe)
  const scriptsDir = join(pythonDir, 'Scripts')
  const existingPath = process.env.PATH || ''
  const prefix = existingPath
    ? `${scriptsDir}${delimiter}${pythonDir}${delimiter}${existingPath}`
    : `${scriptsDir}${delimiter}${pythonDir}`
  return {
    ...process.env,
    PATH: prefix,
    PYTHONPATH: pythonPathEnv()
  }
}

// Java 运行时的临时环境：PATH 最前插入 java\bin 目录，并设置 JAVA_HOME。
function javaEnv(javaExe) {
  const javaBin = dirname(javaExe)
  const javaHome = basename(javaBin).toLowerCase() === 'bin' ? dirname(javaBin) : javaBin
  const existingPath = process.env.PATH || ''
  return {
    ...process.env,
    JAVA_HOME: javaHome,
    PATH: existingPath ? `${javaBin}${delimiter}${existingPath}` : javaBin
  }
}

// 解析某版本下的 java.exe：兼容 <版本>/bin/java.exe 与 <版本>/java.exe。
async function resolveJavaExe(version) {
  const root = javaRoot()
  const candidates = [
    join(root, version, 'bin', 'java.exe'),
    join(root, version, 'java.exe')
  ]
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate)
      if (info.isFile()) return candidate
    } catch {
      // 继续尝试下一个位置
    }
  }
  return null
}

// 运行工具：网页交给默认浏览器；命令行交给系统按默认方式打开；Python / Java 用所选解释器执行。
async function runTool(_event, target) {
  if (!target || typeof target !== 'object') throw new Error('工具参数无效')

  if (target.kind === 'web') {
    const raw = typeof target.url === 'string' ? target.url.trim() : ''
    if (!raw) throw new Error('工具未配置网址')
    let parsed = null
    try {
      parsed = new URL(raw)
    } catch {
      throw new Error('网址格式无效')
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('仅支持 http / https 网址')
    }
    await shell.openExternal(parsed.toString())
    await recordRun(target, parsed.toString())
    return { ok: true, url: parsed.toString() }
  }

  if (target.kind === 'python') {
    if (process.platform !== 'win32') throw new Error('仅支持在 Windows 上运行 Python 工具')
    const version = typeof target.python === 'string' ? target.python.trim() : ''
    if (!version) throw new Error('未选择 Python 版本（可在设置中选择全局版本）')
    if (!/^[A-Za-z0-9._-]+$/.test(version)) throw new Error('Python 版本名非法')

    const script = typeof target.script === 'string' ? target.script.trim() : ''
    if (!script) throw new Error('工具未配置脚本')

    const { absolute, root, targetPath } = resolveScript(script)
    if (!absolute && targetPath !== root && !targetPath.startsWith(`${root}${sep}`)) {
      throw new Error('相对路径必须位于 tools 目录内')
    }

    let info = null
    try {
      info = await stat(targetPath)
    } catch {
      throw new Error(`脚本不存在：${script}`)
    }
    if (!info.isFile()) throw new Error(`不是有效的脚本文件：${script}`)

    const pythonExe = join(pythonRoot(), version, 'python.exe')
    let pythonInfo = null
    try {
      pythonInfo = await stat(pythonExe)
    } catch {
      throw new Error(`未找到 Python 解释器：interpreter/python/${version}/python.exe`)
    }
    if (!pythonInfo.isFile()) {
      throw new Error(`未找到 Python 解释器：interpreter/python/${version}/python.exe`)
    }

    const extraArgs = parseArgs(target.args)
    const child = spawn(
      'cmd.exe',
      ['/c', 'start', '', 'cmd.exe', '/k', pythonExe, targetPath, ...extraArgs],
      {
        cwd: dirname(targetPath),
        env: pythonEnv(pythonExe),
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      }
    )
    child.unref()

    await recordRun(target, joinCommand('python.exe', script, String(target.args || '')))
    return { ok: true, script, python: version }
  }

  if (target.kind === 'java') {
    if (process.platform !== 'win32') throw new Error('仅支持在 Windows 上运行 Java 工具')
    const version = typeof target.java === 'string' ? target.java.trim() : ''
    if (!version) throw new Error('未选择 Java 版本（可在设置中选择全局版本）')
    if (!/^[A-Za-z0-9._-]+$/.test(version)) throw new Error('Java 版本名非法')

    const script = typeof target.script === 'string' ? target.script.trim() : ''
    if (!script) throw new Error('工具未配置脚本')

    const { absolute, root, targetPath } = resolveScript(script)
    if (!absolute && targetPath !== root && !targetPath.startsWith(`${root}${sep}`)) {
      throw new Error('相对路径必须位于 tools 目录内')
    }

    let info = null
    try {
      info = await stat(targetPath)
    } catch {
      throw new Error(`脚本不存在：${script}`)
    }
    if (!info.isFile()) throw new Error(`不是有效的脚本文件：${script}`)

    const javaExe = await resolveJavaExe(version)
    if (!javaExe) {
      throw new Error(`未找到 Java 解释器：interpreter/java/${version}/bin/java.exe`)
    }

    const argTokens = parseArgs(target.args)
    if (!argTokens.length && /\.jar$/i.test(targetPath)) argTokens.push('-jar')
    // 模板参数要排在 jar 之后（作为程序自身的参数）。
    const extraTokens = parseArgs(target.extraArgs)

    const child = spawn(
      'cmd.exe',
      ['/c', 'start', '', 'cmd.exe', '/k', javaExe, ...argTokens, targetPath, ...extraTokens],
      {
        cwd: dirname(targetPath),
        env: javaEnv(javaExe),
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      }
    )
    child.unref()

    await recordRun(
      target,
      joinCommand('java.exe', String(target.args || ''), script, String(target.extraArgs || ''))
    )
    return { ok: true, script, java: version }
  }

  if (target.kind === 'shortcut') {
    if (process.platform !== 'win32') throw new Error('仅支持在 Windows 上运行快捷方式')
    const script = typeof target.script === 'string' ? target.script.trim() : ''
    if (!script) throw new Error('快捷方式未配置文件')

    const { absolute, root, targetPath } = resolveScript(script)
    if (!absolute && targetPath !== root && !targetPath.startsWith(`${root}${sep}`)) {
      throw new Error('相对路径必须位于 tools 目录内')
    }

    let info = null
    try {
      info = await stat(targetPath)
    } catch {
      throw new Error(`文件不存在：${script}`)
    }
    if (!info.isFile()) throw new Error(`不是有效的文件：${script}`)
    if (!/\.(exe|bat|cmd)$/i.test(targetPath)) {
      throw new Error('快捷方式仅支持 .exe / .bat / .cmd')
    }

    const argTokens = parseArgs(target.args)
    const child = /\.(bat|cmd)$/i.test(targetPath)
      ? spawn('cmd.exe', ['/c', 'start', '', targetPath, ...argTokens], {
        cwd: dirname(targetPath),
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      })
      : spawn(targetPath, argTokens, {
        cwd: dirname(targetPath),
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      })
    child.on('error', () => { })
    child.unref()

    await recordRun(target, joinCommand(script, String(target.args || '')))
    return { ok: true, script }
  }

  if (process.platform !== 'win32') throw new Error('仅支持在 Windows 上运行命令行工具')
  const script = typeof target.script === 'string' ? target.script.trim() : ''
  if (!script) throw new Error('工具未配置脚本')

  const { absolute, root, targetPath } = resolveScript(script)
  if (!absolute && targetPath !== root && !targetPath.startsWith(`${root}${sep}`)) {
    throw new Error('相对路径必须位于 tools 目录内')
  }

  let info = null
  try {
    info = await stat(targetPath)
  } catch {
    throw new Error(`脚本不存在：${script}`)
  }
  if (!info.isFile()) throw new Error(`不是有效的脚本文件：${script}`)

  // 命令行工具一律开独立的 cmd 窗口并用 /k 保持：执行完不自动退出，方便看输出。
  const argTokens = parseArgs(target.args)
  const child = spawn(
    'cmd.exe',
    ['/c', 'start', '', 'cmd.exe', '/k', targetPath, ...argTokens],
    {
      cwd: dirname(targetPath),
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    }
  )
  child.on('error', () => { })
  child.unref()

  await recordRun(target, joinCommand(script, String(target.args || '')))
  return { ok: true, script }
}

// 独立的运行历史窗口：复用同一份渲染入口，用 ?view=history 切到历史视图。
let historyWindow = null

function createHistoryWindow() {
  if (historyWindow && !historyWindow.isDestroyed()) {
    historyWindow.focus()
    return historyWindow
  }

  historyWindow = new BrowserWindow({
    width: 780,
    height: 640,
    minWidth: 520,
    minHeight: 360,
    show: false,
    autoHideMenuBar: true,
    title: '运行历史',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  historyWindow.on('ready-to-show', () => historyWindow.show())
  historyWindow.on('closed', () => {
    historyWindow = null
  })
  // 不让页面标题覆盖窗口标题（两个窗口共用同一份 HTML）。
  historyWindow.on('page-title-updated', (event) => event.preventDefault())

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    const url = new URL(process.env['ELECTRON_RENDERER_URL'])
    url.searchParams.set('view', 'history')
    historyWindow.loadURL(url.toString())
  } else {
    historyWindow.loadFile(join(__dirname, '../renderer/index.html'), {
      query: { view: 'history' }
    })
  }

  return historyWindow
}

// 有新的执行记录时实时推给历史窗口。
function broadcastHistory(entries) {
  if (historyWindow && !historyWindow.isDestroyed()) {
    historyWindow.webContents.send('history:changed', entries)
  }
}

function createWindow() {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 900,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // 工作区读写：workspace.json 位于 interpreter/data（外显目录，可直接替换）
  ipcMain.handle('workspace:load', () => loadWorkspace())
  ipcMain.handle('workspace:save', saveWorkspace)
  // 运行工具：命令行与 Python（路径规则见 resolveScript）
  ipcMain.handle('tool:run', runTool)
  // 打开工具所在目录
  ipcMain.handle('tool:reveal-dir', revealToolDir)
  // 选择工具脚本：返回相对 tools 的路径
  ipcMain.handle('tool:pick-script', pickToolScript)
  // 校验并归一工具路径：tools 内绝对路径转相对
  ipcMain.handle('tool:inspect-script', inspectScript)
  // 解释器版本列表：interpreter 下的 python / java 目录
  ipcMain.handle('interpreter:list', () => listInterpreters())
  // 用所选版本打开终端并打印版本号（设置窗口用）
  ipcMain.handle('interpreter:open-shell', openInterpreterShell)
  // 运行历史：最近执行的命令（持久化在 interpreter/data/history.json）
  ipcMain.handle('history:list', async () => (await readHistory()).entries)
  // 打开独立的运行历史窗口
  ipcMain.handle('history:open', () => {
    createHistoryWindow()
    return { ok: true }
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
