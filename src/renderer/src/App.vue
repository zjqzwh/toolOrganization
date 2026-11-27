<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import DirectoryPanel from './components/DirectoryPanel.vue'
import DirectoryTree from './components/DirectoryTree.vue'
import EntryDialog from './components/EntryDialog.vue'
import RunParamsDialog from './components/RunParamsDialog.vue'
import SettingsDialog from './components/SettingsDialog.vue'
import { useWorkspace } from './stores/workspace'

const {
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
  composeArgs,
  nodeById,
  renameFolder,
  moveNode,
  removeNode,
  reorderNode,
  parentName,
  runTool,
  composeAdhocWebUrl,
  composeAdhocArgs,
  composeWebUrl,
  pickToolScript,
  revealToolDir,
  inspectScript,
  listInterpreters,
  openInterpreterShell,
  openHistoryWindow,
  updateSettings,
  searchTools
} = useWorkspace()

const editingId = ref(null)
const menu = ref(null)
const dialog = ref(null)
// 运行网页工具时的参数弹框：{ tool, templateId }。
const runDialog = ref(null)
const searchQuery = ref('')
const settingsOpen = ref(false)
const settingsNotice = ref('')
const pythonVersions = ref([])
const javaVersions = ref([])

const searchResults = computed(() => {
  const query = searchQuery.value.trim()
  return query ? searchTools(query) : null
})

onMounted(() => {
  load()
  refreshInterpreters()
  window.addEventListener('click', closeMenu)
  window.addEventListener('keydown', handleWindowKeydown)
  window.addEventListener('resize', closeMenu)
})

onBeforeUnmount(() => {
  window.removeEventListener('click', closeMenu)
  window.removeEventListener('keydown', handleWindowKeydown)
  window.removeEventListener('resize', closeMenu)
})

function openFolderDialog(parentId) {
  const parent = parentId ? nodeById(parentId) : currentFolder.value
  if (!parent) return
  dialog.value = {
    kind: 'folder',
    title: '新建文件夹',
    submitLabel: '创建',
    parentId: parent.id,
    targetId: null,
    name: '',
    description: '',
    toolKind: 'command',
    script: '',
    url: '',
    pythonVersion: '',
    javaVersion: '',
    args: '',
    useTemplates: false,
    templates: [],
    defaultTemplateId: ''
  }
}

function openToolDialog() {
  if (!currentFolder.value) return
  refreshInterpreters()
  dialog.value = {
    kind: 'tool',
    title: '新建工具',
    submitLabel: '创建',
    parentId: currentFolder.value.id,
    targetId: null,
    name: '',
    description: '',
    toolKind: 'command',
    script: '',
    url: '',
    pythonVersion: '',
    javaVersion: '',
    args: '',
    useTemplates: false,
    templates: [],
    defaultTemplateId: ''
  }
}

function openToolEditDialog(id) {
  const tool = nodeById(id)
  if (!tool || tool.type !== 'tool') return
  refreshInterpreters()
  dialog.value = {
    kind: 'tool',
    title: '编辑工具',
    submitLabel: '保存',
    parentId: null,
    targetId: id,
    name: tool.name,
    description: tool.description || '',
    toolKind:
      tool.kind === 'web'
        ? 'web'
        : tool.kind === 'python'
          ? 'python'
          : tool.kind === 'java'
            ? 'java'
            : tool.kind === 'shortcut'
              ? 'shortcut'
              : 'command',
    script: tool.script || '',
    url: tool.url || '',
    pythonVersion: tool.python || '',
    javaVersion: tool.java || '',
    args: typeof tool.args === 'string' ? tool.args : tool.kind === 'java' ? '-jar' : '',
    useTemplates: Boolean(tool.useTemplates),
    templates: Array.isArray(tool.templates)
      ? tool.templates.map((item) => ({ ...item, rows: Array.isArray(item.rows) ? item.rows : [] }))
      : [],
    defaultTemplateId: tool.defaultTemplateId || ''
  }
}

function closeDialog() {
  dialog.value = null
}

async function submitDialog({
  name,
  description,
  kind,
  script,
  url,
  pythonVersion,
  javaVersion,
  args,
  useTemplates,
  templates,
  defaultTemplateId
}) {
  const current = dialog.value
  if (!current) return

  let finalScript = script
  if (current.kind === 'tool' && kind !== 'web' && script.trim()) {
    const inspected = await inspectScript(script, kind)
    if (inspected === null) return
    finalScript = inspected
  }

  dialog.value = null
  const payload = {
    name,
    description,
    kind,
    script: finalScript,
    url,
    python: pythonVersion,
    java: javaVersion,
    args,
    useTemplates,
    templates,
    defaultTemplateId
  }
  if (current.kind === 'folder') {
    createFolder(name, current.parentId)
  } else if (current.targetId) {
    updateTool(current.targetId, payload)
  } else {
    createTool({ ...payload, parentId: current.parentId })
  }
}

// 模板弹窗里的「保存 / 设为默认」：编辑已有工具时立即落盘，新建工具等「确定」时一起创建。
function handleSaveTemplates(payload) {
  const current = dialog.value
  if (!current || !current.targetId) return
  updateToolTemplates(current.targetId, payload)
}

async function browseScript() {
  const kind = dialog.value ? dialog.value.toolKind : 'command'
  const picked = await pickToolScript(kind)
  if (!picked || !dialog.value) return
  let nextKind = kind
  if (/\.py$/i.test(picked)) nextKind = 'python'
  else if (/\.jar$/i.test(picked)) nextKind = 'java'
  dialog.value = { ...dialog.value, script: picked, toolKind: nextKind }
}

async function openSettings(notice = '') {
  settingsNotice.value = typeof notice === 'string' ? notice : ''
  await refreshInterpreters()
  settingsOpen.value = true
}

async function refreshInterpreters() {
  const versions = await listInterpreters()
  pythonVersions.value = versions.python
  javaVersions.value = versions.java
}

function closeSettings() {
  settingsOpen.value = false
  settingsNotice.value = ''
}

function saveSettings({ python, java }) {
  settingsOpen.value = false
  settingsNotice.value = ''
  updateSettings({ python, java })
}

// 设置里点「运行」：用当前选中的版本打开终端并打印版本号。
function openVersionShell({ kind, version }) {
  openInterpreterShell(kind, version)
}

// 运行历史：打开独立的窗口（窗口内会实时刷新）。
function openHistory() {
  openHistoryWindow()
}

function handleOpen(id) {
  if (searchQuery.value) searchQuery.value = ''
  select(id)
}

function handleContextMenu({ id, name, kind, root, x, y }) {
  if (id) select(id)
  menu.value = {
    id: id || null,
    name: name || '',
    kind: kind || 'folder',
    root: Boolean(root),
    mode: 'menu',
    x: Math.max(8, Math.min(x, window.innerWidth - 200)),
    y: Math.max(8, Math.min(y, window.innerHeight - 150))
  }
}

function startRename() {
  if (!menu.value) return
  editingId.value = menu.value.id
  menu.value = null
}

function startCreateSubfolder() {
  const id = menu.value?.id
  menu.value = null
  if (id) openFolderDialog(id)
}

function startAddTool() {
  menu.value = null
  openToolDialog()
}

function startEditTool() {
  const id = menu.value?.id
  menu.value = null
  if (id) openToolEditDialog(id)
}

function startRevealToolDir() {
  const id = menu.value?.id
  menu.value = null
  const tool = id ? nodeById(id) : null
  if (!tool) return
  revealToolDir(tool.script || '')
}

function startDelete() {
  if (!menu.value) return
  const node = nodeById(menu.value.id)
  menu.value = {
    ...menu.value,
    mode: 'confirm',
    childCount:
      node && node.type === 'folder' && Array.isArray(node.children) ? node.children.length : 0,
    targetName: parentName(menu.value.id)
  }
}

function cancelDelete() {
  menu.value = null
}

function confirmDelete() {
  if (!menu.value) return
  const id = menu.value.id
  menu.value = null
  editingId.value = null
  removeNode(id)
}

function handleRename({ id, name }) {
  if (name) renameFolder(id, name)
  editingId.value = null
}

function handleRenameCancel() {
  editingId.value = null
}

function handleMove({ id, targetId, position }) {
  moveNode(id, targetId, position)
}

function handleReorder({ id, targetId, position }) {
  reorderNode(id, targetId, position)
}

function handleRun(tool) {
  if (!tool) return
  if (tool.kind === 'python' && !tool.python && !state.settings.python) {
    openSettings('运行 Python 工具前需要先选择全局 Python 版本；之后所有「全局」Python 工具都会使用它')
    return
  }
  if (tool.kind === 'java' && !tool.java && !state.settings.java) {
    openSettings('运行 Java 工具前需要先选择全局 Java 版本；之后所有「全局」Java 工具都会使用它')
    return
  }

  // 开了模板的工具：运行前一律先弹框，可切换模板或选「不使用模板」手填参数。
  if (tool.useTemplates && ['web', 'python', 'java', 'command'].includes(tool.kind)) {
    const sets = Array.isArray(tool.templates) ? tool.templates : []
    runDialog.value = { tool, templateId: resolveDefaultTemplateId(sets, tool.defaultTemplateId) }
    return
  }

  runTool(tool)
}

// Java 的模板参数放在 jar 之后（extraArgs）；Python / 命令行直接并入 args（脚本之后）。
function runWithTemplateArgs(tool, templateId, overrides, skipped) {
  const templateArgs = overrides
    ? composeArgs(tool, templateId, overrides, skipped)
    : composeArgs(tool, templateId)
  if (tool.kind === 'java') {
    runTool({ ...tool, extraArgs: templateArgs })
    return
  }
  runTool({ ...tool, args: mergeArgs(tool.args, templateArgs) })
}

function mergeArgs(base, extra) {
  return [base, extra]
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .join(' ')
}

function confirmRunParams(payload) {
  const current = runDialog.value
  runDialog.value = null
  if (!current) return

  const tool = current.tool
  const templateId = payload && payload.templateId ? payload.templateId : ''
  const custom = payload && Array.isArray(payload.custom) ? payload.custom : []

  // 选了「不使用模板」：用弹框里手填的临时参数。
  if (!templateId) {
    if (tool.kind === 'web') {
      runTool({ ...tool, url: composeAdhocWebUrl(tool, custom) })
      return
    }
    const extra = composeAdhocArgs(custom)
    if (tool.kind === 'java') {
      runTool({ ...tool, extraArgs: extra })
      return
    }
    runTool({ ...tool, args: mergeArgs(tool.args, extra) })
    return
  }

  const entries = payload && Array.isArray(payload.entries) ? payload.entries : []
  const overrides = {}
  const skipped = []
  entries.forEach((entry) => {
    if (!entry) return
    if (entry.enabled === false) {
      skipped.push(entry.index)
      return
    }
    overrides[entry.index] = entry.value
  })

  if (['python', 'java', 'command'].includes(tool.kind)) {
    runWithTemplateArgs(tool, templateId, overrides, skipped)
    return
  }

  const url = composeWebUrl(tool, templateId, overrides, skipped)
  runTool({ ...tool, url })
}

function cancelRunParams() {
  runDialog.value = null
}

function closeMenu() {
  menu.value = null
}

function handleWindowKeydown(event) {
  if (event.key !== 'Escape') return
  if (runDialog.value) {
    runDialog.value = null
    return
  }
  // 工具弹窗自己处理 Esc（要判断是否有未保存的模板修改），这里不代劳。
  if (dialog.value) return
  if (settingsOpen.value) {
    settingsOpen.value = false
    return
  }
  closeMenu()
}
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="app-header__brand">
        <img class="app-header__logo" src="./assets/electron.svg" alt="" />
        <span class="app-header__title">tool</span>
        <span class="app-header__subtitle">工具管理</span>
      </div>

      <div class="app-header__search">
        <input
          v-model="searchQuery"
          class="search-input"
          type="search"
          placeholder="搜索工具（名称 / 说明）"
          @keydown.esc.prevent="searchQuery = ''"
        />
      </div>

      <div class="app-header__right">
        <p
          class="app-header__status"
          :class="{ 'is-saving': state.saving, 'is-error': Boolean(state.error) }"
        >
          {{ statusText }}
        </p>
        <button class="icon-btn" type="button" title="设置" aria-label="设置" @click="openSettings()">
          <svg
            class="icon-btn__svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          >
            <path d="M4 7h6M16 7h4" />
            <path d="M4 12h3M13 12h7" />
            <path d="M4 17h6M16 17h4" />
            <circle cx="13" cy="7" r="2" />
            <circle cx="10" cy="12" r="2" />
            <circle cx="13" cy="17" r="2" />
          </svg>
        </button>
        <button
          class="icon-btn"
          type="button"
          title="运行历史"
          aria-label="运行历史"
          @click="openHistory"
        >
          <svg
            class="icon-btn__svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M3 12a9 9 0 1 0 2.6-6.3" />
            <path d="M3 4v5h5" />
            <path d="M12 8v4l3 2" />
          </svg>
        </button>
      </div>
    </header>

    <div class="app-body">
      <aside class="sidebar">
        <div class="sidebar__header">
          <h2 class="sidebar__title">文件夹</h2>
        </div>

        <div class="sidebar__tree" role="tree">
          <DirectoryTree
            v-if="state.root"
            :node="state.root"
            :depth="0"
            :selected-id="currentFolder ? currentFolder.id : null"
            :editing-id="editingId"
            @select="select"
            @toggle="toggle"
            @context-menu="handleContextMenu"
            @rename="handleRename"
            @rename-cancel="handleRenameCancel"
            @move="handleMove"
          />
          <p v-else class="sidebar__placeholder">加载中…</p>
        </div>

        <footer class="sidebar__footer">
          {{ stats.folders }} 个文件夹 · {{ stats.tools }} 个工具
        </footer>
      </aside>

      <main class="workspace">
        <DirectoryPanel
          :folder="currentFolder"
          :path="currentPath"
          :selected-id="state.selectedId"
          :search-query="searchQuery"
          :search-results="searchResults"
          :global-python="state.settings.python || ''"
          :global-java="state.settings.java || ''"
          @open="handleOpen"
          @navigate="select"
          @run="handleRun"
          @create-tool="openToolDialog"
          @context-menu="handleContextMenu"
          @reorder="handleReorder"
        />
      </main>
    </div>

    <div
      v-if="menu"
      class="context-menu"
      :class="{ 'context-menu--confirm': menu.mode === 'confirm' }"
      :style="{ left: `${menu.x}px`, top: `${menu.y}px` }"
      role="menu"
      @click.stop
    >
      <template v-if="menu.mode === 'confirm'">
        <p class="context-menu__title">删除「{{ menu.name }}」？</p>
        <p class="context-menu__hint">
          <template v-if="menu.kind === 'folder'">
            {{
              menu.childCount
                ? `其中的 ${menu.childCount} 项工具 / 子文件夹将迁移至「${menu.targetName}」`
                : '该文件夹为空，将直接删除'
            }}
          </template>
          <template v-else>该工具将从工作区中移除</template>
        </p>
        <div class="context-menu__actions">
          <button
            class="context-menu__btn context-menu__btn--danger"
            type="button"
            @click="confirmDelete"
          >
            删除
          </button>
          <button class="context-menu__btn" type="button" @click="cancelDelete">取消</button>
        </div>
      </template>
      <template v-else>
        <template v-if="menu.kind === 'folder'">
          <button
            v-if="!menu.root"
            class="context-menu__item"
            type="button"
            role="menuitem"
            @click="startRename"
          >
            重命名
          </button>
          <button
            class="context-menu__item"
            type="button"
            role="menuitem"
            @click="startCreateSubfolder"
          >
            创建子目录
          </button>
        </template>
        <button
          v-if="menu.kind === 'tool'"
          class="context-menu__item"
          type="button"
          role="menuitem"
          @click="startEditTool"
        >
          编辑
        </button>
        <button
          v-if="menu.kind === 'tool'"
          class="context-menu__item"
          type="button"
          role="menuitem"
          @click="startRevealToolDir"
        >
          打开工具所在目录
        </button>
        <button
          v-if="menu.kind === 'area'"
          class="context-menu__item"
          type="button"
          role="menuitem"
          @click="startAddTool"
        >
          添加工具
        </button>
        <button
          v-if="menu.kind !== 'area' && !menu.root"
          class="context-menu__item context-menu__item--danger"
          type="button"
          role="menuitem"
          @click="startDelete"
        >
          删除
        </button>
      </template>
    </div>

    <EntryDialog
      v-if="dialog"
      :title="dialog.title"
      :kind="dialog.kind"
      :initial-name="dialog.name"
      :initial-description="dialog.description"
      :initial-kind="dialog.toolKind"
      :initial-script="dialog.script"
      :initial-url="dialog.url"
      :initial-python-version="dialog.pythonVersion"
      :initial-java-version="dialog.javaVersion"
      :initial-args="dialog.args"
      :initial-use-templates="dialog.useTemplates"
      :initial-templates="dialog.templates"
      :initial-default-template-id="dialog.defaultTemplateId"
      :python-versions="pythonVersions"
      :java-versions="javaVersions"
      :submit-label="dialog.submitLabel"
      @submit="submitDialog"
      @cancel="closeDialog"
      @browse="browseScript"
      @save-templates="handleSaveTemplates"
    />
    <RunParamsDialog
      v-if="runDialog"
      :tool-name="runDialog.tool.name"
      :kind="runDialog.tool.kind"
      :templates="runDialog.tool.templates"
      :initial-template-id="runDialog.templateId"
      @confirm="confirmRunParams"
      @cancel="cancelRunParams"
    />
    <SettingsDialog
      v-if="settingsOpen"
      :python-versions="pythonVersions"
      :java-versions="javaVersions"
      :initial-python="state.settings.python || ''"
      :initial-java="state.settings.java || ''"
      :notice="settingsNotice"
      @submit="saveSettings"
      @cancel="closeSettings"
      @refresh="refreshInterpreters"
      @open-shell="openVersionShell"
    />
  </div>
</template>
