<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { TEMPLATE_JOIN_OPTIONS, TEMPLATE_TYPE_OPTIONS } from '../stores/workspace'

const props = defineProps({
  title: { type: String, default: '新建' },
  kind: { type: String, default: 'folder' },
  initialName: { type: String, default: '' },
  initialDescription: { type: String, default: '' },
  initialKind: { type: String, default: 'command' },
  initialScript: { type: String, default: '' },
  initialUrl: { type: String, default: '' },
  initialPythonVersion: { type: String, default: '' },
  initialJavaVersion: { type: String, default: '' },
  initialArgs: { type: String, default: '' },
  initialUseTemplates: { type: Boolean, default: false },
  initialTemplates: { type: Array, default: () => [] },
  initialDefaultTemplateId: { type: String, default: '' },
  pythonVersions: { type: Array, default: () => [] },
  javaVersions: { type: Array, default: () => [] },
  submitLabel: { type: String, default: '确定' }
})

const emit = defineEmits(['submit', 'cancel', 'browse', 'saveTemplates'])

const name = ref(props.initialName)
const description = ref(props.initialDescription)
const mode = ref(props.initialKind)
const script = ref(props.initialScript)
const url = ref(props.initialUrl)
const pythonVersion = ref(props.initialPythonVersion)
const javaVersion = ref(props.initialJavaVersion)
const args = ref(props.initialArgs)
const nameRef = ref(null)
const urlRef = ref(null)
// 「参数模板」页签：网页 / Python / Java / 命令行可用，快捷方式没有。
const activeTab = ref('basic')
const useTemplates = ref(Boolean(props.initialUseTemplates))

function cloneRows(rows) {
  if (!Array.isArray(rows)) return []
  return rows.map((row) => ({
    name: row.name || '',
    key: row.key || '',
    value: row.value || '',
    type: row.type || 'query',
    join: row.join || 'space',
    customize: Boolean(row.customize)
  }))
}

function cloneTemplates(list) {
  if (!Array.isArray(list)) return []
  return list.map((item) => ({
    id: item.id,
    name: item.name || '',
    rows: cloneRows(item.rows)
  }))
}

function makeUid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

// 一个工具可以有多份命名模板，弹窗里编辑的是「当前模板」的草稿（draftRows）。
const templateSets = ref(cloneTemplates(props.initialTemplates))
const defaultTemplateId = ref(
  props.initialDefaultTemplateId || (templateSets.value[0] ? templateSets.value[0].id : '')
)
const currentTemplateId = ref(templateSets.value[0] ? templateSets.value[0].id : '')
const draftRows = ref(cloneRows(templateSets.value[0] ? templateSets.value[0].rows : []))

const currentTemplate = computed(
  () => templateSets.value.find((item) => item.id === currentTemplateId.value) || null
)

const isDefaultTemplate = computed(
  () => Boolean(currentTemplate.value) && currentTemplate.value.id === defaultTemplateId.value
)

// 草稿与已保存的模板内容不一致即为「未保存」。
const dirty = computed(() => {
  const base = currentTemplate.value
  if (!base) return draftRows.value.length > 0
  return JSON.stringify(draftRows.value) !== JSON.stringify(base.rows)
})

// 二次确认弹层：未保存修改、删除模板共用。
const confirmDialog = ref(null)
const showNewTemplate = ref(false)
const newTemplateName = ref('')

// 后续新增工具类型：加到这里，并在运行分派里补对应分支。
const toolKinds = [
  { value: 'command', label: '命令行' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'shortcut', label: '快捷方式' },
  { value: 'web', label: '网页' }
]

const kindDefaultArgs = {
  command: '',
  python: '',
  java: '-jar',
  shortcut: '',
  web: ''
}

watch(mode, (next, prev) => {
  const previousDefault = kindDefaultArgs[prev] ?? ''
  if (!args.value.trim() || args.value.trim() === previousDefault) {
    args.value = kindDefaultArgs[next] ?? ''
  }
  if (
    next !== 'web' &&
    next !== 'python' &&
    next !== 'java' &&
    next !== 'command' &&
    activeTab.value === 'template'
  ) {
    activeTab.value = 'basic'
  }
})

watch(
  () => props.initialKind,
  (value) => {
    mode.value = value
  }
)

watch(
  () => props.initialScript,
  (value) => {
    script.value = value
  }
)

watch(
  () => props.initialUrl,
  (value) => {
    url.value = value
  }
)

watch(
  () => props.initialPythonVersion,
  (value) => {
    pythonVersion.value = value
  }
)

watch(
  () => props.initialJavaVersion,
  (value) => {
    javaVersion.value = value
  }
)

watch(
  () => props.initialArgs,
  (value) => {
    args.value = value
  }
)

watch(
  () => props.initialUseTemplates,
  (value) => {
    useTemplates.value = Boolean(value)
  }
)

watch(
  () => props.initialTemplates,
  (value) => {
    templateSets.value = cloneTemplates(value)
    const first = templateSets.value[0] || null
    currentTemplateId.value = first ? first.id : ''
    draftRows.value = first ? cloneRows(first.rows) : []
    const validDefault = templateSets.value.some((item) => item.id === defaultTemplateId.value)
    if (!validDefault) defaultTemplateId.value = first ? first.id : ''
  }
)

watch(
  () => props.initialDefaultTemplateId,
  (value) => {
    if (typeof value === 'string') defaultTemplateId.value = value
  }
)

function templatePayload() {
  return {
    useTemplates: useTemplates.value,
    templates: templateSets.value.map((item) => ({
      id: item.id,
      name: item.name,
      rows: cloneRows(item.rows)
    })),
    defaultTemplateId: defaultTemplateId.value
  }
}

// 「保存」只提交当前模板的草稿，并立即通知 App 落盘。
function saveTemplate() {
  commitDraft()
  emit('saveTemplates', templatePayload())
}

function commitDraft() {
  const target = currentTemplate.value
  if (target) target.rows = cloneRows(draftRows.value)
}

function setDefaultTemplate() {
  if (!currentTemplate.value) return
  commitDraft()
  defaultTemplateId.value = currentTemplate.value.id
  emit('saveTemplates', templatePayload())
}

function uniqueTemplateName(base) {
  const taken = new Set(templateSets.value.map((item) => item.name))
  if (!taken.has(base)) return base
  let index = 2
  while (taken.has(`${base} ${index}`)) index += 1
  return `${base} ${index}`
}

function openNewTemplate() {
  newTemplateName.value = ''
  showNewTemplate.value = true
}

function cancelNewTemplate() {
  showNewTemplate.value = false
  newTemplateName.value = ''
}

function confirmNewTemplate() {
  const value = newTemplateName.value.trim()
  showNewTemplate.value = false
  if (!value) return
  requestAction(() => {
    const template = {
      id: `template-${makeUid()}`,
      name: uniqueTemplateName(value),
      rows: []
    }
    templateSets.value.push(template)
    currentTemplateId.value = template.id
    draftRows.value = []
  })
  newTemplateName.value = ''
}

function requestConfirm({ title, message, confirmLabel, action }) {
  confirmDialog.value = { title, message, confirmLabel, action }
}

// 有未保存修改时先确认，确认后再执行动作。
function requestAction(action) {
  if (!dirty.value) {
    action()
    return
  }
  requestConfirm({
    title: '未保存的修改',
    message: '当前模板有未保存的修改，继续操作将放弃这些修改。',
    confirmLabel: '放弃修改',
    action
  })
}

function cancelConfirm() {
  confirmDialog.value = null
}

function confirmConfirm() {
  const action = confirmDialog.value ? confirmDialog.value.action : null
  confirmDialog.value = null
  if (action) action()
}

function switchTemplate(nextId) {
  if (!nextId || nextId === currentTemplateId.value) return
  requestAction(() => {
    const target = templateSets.value.find((item) => item.id === nextId)
    if (!target) return
    currentTemplateId.value = nextId
    draftRows.value = cloneRows(target.rows)
  })
}

function switchTab(nextTab) {
  if (nextTab === activeTab.value) return
  if (nextTab === 'basic') {
    requestAction(() => {
      activeTab.value = nextTab
    })
    return
  }
  activeTab.value = nextTab
}

// 删除模板：连带其中的参数，删完自动切到相邻模板。
function deleteTemplate() {
  const target = currentTemplate.value
  if (!target) return
  requestConfirm({
    title: '删除模板',
    message: `确定删除模板「${target.name}」？其中的参数会一并删除。`,
    confirmLabel: '删除',
    action: () => removeCurrentTemplate(target.id)
  })
}

function removeCurrentTemplate(id) {
  const index = templateSets.value.findIndex((item) => item.id === id)
  if (index === -1) return

  templateSets.value.splice(index, 1)
  const next = templateSets.value[index] || templateSets.value[index - 1] || null
  currentTemplateId.value = next ? next.id : ''
  draftRows.value = next ? cloneRows(next.rows) : []
  if (defaultTemplateId.value === id) {
    defaultTemplateId.value = templateSets.value[0] ? templateSets.value[0].id : ''
  }
  emit('saveTemplates', templatePayload())
}

function requestClose() {
  requestAction(() => emit('cancel'))
}

function addTemplateRow() {
  draftRows.value.push({
    name: '',
    key: '',
    value: '',
    type: 'query',
    join: 'space',
    customize: false
  })
}

function removeTemplateRow(index) {
  draftRows.value.splice(index, 1)
}

function handleEscape(event) {
  if (event.key !== 'Escape') return
  // 弹窗自己决定 Esc 的行为（可能要处理未保存提示），不再交给 App。
  event.stopImmediatePropagation()
  if (showNewTemplate.value) {
    cancelNewTemplate()
    return
  }
  if (confirmDialog.value) {
    confirmDialog.value = null
    return
  }
  requestClose()
}

onMounted(() => {
  window.addEventListener('keydown', handleEscape)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleEscape)
})

onMounted(async () => {
  await nextTick()
  nameRef.value?.focus()
  nameRef.value?.select()
})

async function submit() {
  const value = name.value.trim()
  if (!value) {
    // 名称在「基本信息」页签里，输入为空时先切回去再聚焦。
    activeTab.value = 'basic'
    await nextTick()
    nameRef.value?.focus()
    return
  }
  if (props.kind === 'tool' && mode.value === 'web' && !url.value.trim()) {
    activeTab.value = 'basic'
    await nextTick()
    urlRef.value?.focus()
    return
  }
  commitDraft()
  emit('submit', {
    name: value,
    description: description.value.trim(),
    kind: mode.value,
    script: script.value.trim(),
    url: url.value.trim(),
    pythonVersion: pythonVersion.value.trim(),
    javaVersion: javaVersion.value.trim(),
    args: args.value.trim(),
    // 确定时把当前草稿一并提交，避免漏掉刚编辑的模板内容。
    ...templatePayload()
  })
}
</script>

<template>
  <div class="dialog-mask">
    <div class="dialog" role="dialog" aria-modal="true">
      <h3 class="dialog__title">{{ title }}</h3>

      <template v-if="kind === 'tool'">
        <div class="dialog__tabs">
          <button
            class="dialog__tab"
            :class="{ 'dialog__tab--active': activeTab === 'basic' }"
            type="button"
            @click="switchTab('basic')"
          >
            基本信息
          </button>
          <button
            class="dialog__tab"
            :class="{ 'dialog__tab--active': activeTab === 'template' }"
            type="button"
            :disabled="
              mode !== 'web' && mode !== 'python' && mode !== 'java' && mode !== 'command'
            "
            @click="switchTab('template')"
          >
            参数模板
          </button>
        </div>

        <template v-if="activeTab === 'basic'">
          <label class="dialog__field">
            <span class="dialog__label">名称</span>
            <input
              ref="nameRef"
              v-model="name"
              class="text-input"
              type="text"
              maxlength="64"
              placeholder="请输入名称"
              @keydown.enter.prevent="submit"
            />
          </label>

          <label class="dialog__field">
            <span class="dialog__label">类型</span>
            <select v-model="mode" class="text-input dialog__select">
              <option v-for="item in toolKinds" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>
          </label>

          <label v-if="mode === 'python'" class="dialog__field">
            <span class="dialog__label">Python 版本</span>
            <select v-model="pythonVersion" class="text-input dialog__select">
              <option value="">全局（跟随设置）</option>
              <option v-for="version in pythonVersions" :key="version" :value="version">
                {{ version }}
              </option>
            </select>
          </label>

          <label v-if="mode === 'java'" class="dialog__field">
            <span class="dialog__label">Java 版本</span>
            <select v-model="javaVersion" class="text-input dialog__select">
              <option value="">全局（跟随设置）</option>
              <option v-for="version in javaVersions" :key="version" :value="version">
                {{ version }}
              </option>
            </select>
          </label>

          <label v-if="mode !== 'web'" class="dialog__field">
            <span class="dialog__label">运行参数</span>
            <input
              v-model="args"
              class="text-input"
              type="text"
              maxlength="300"
              placeholder="可选，例如 -jar 或 --foo bar"
              @keydown.enter.prevent="submit"
            />
          </label>

          <label class="dialog__field">
            <span class="dialog__label">说明</span>
            <input
              v-model="description"
              class="text-input"
              type="text"
              maxlength="120"
              placeholder="说明（可选）"
              @keydown.enter.prevent="submit"
            />
          </label>

          <div v-if="mode !== 'web'" class="dialog__field">
            <span class="dialog__label">工具目录</span>
            <div class="dialog__row">
              <input
                v-model="script"
                class="text-input"
                type="text"
                maxlength="200"
                :placeholder="
                  mode === 'python' ? '相对 tools 的脚本或绝对路径' : '相对 tools 或绝对路径'
                "
                @keydown.enter.prevent="submit"
              />
              <button class="btn" type="button" @click="emit('browse')">浏览…</button>
            </div>
          </div>

          <label v-if="mode === 'web'" class="dialog__field">
            <span class="dialog__label">网址</span>
            <input
              ref="urlRef"
              v-model="url"
              class="text-input"
              type="text"
              maxlength="300"
              placeholder="例如 https://www.baidu.com"
              @keydown.enter.prevent="submit"
            />
          </label>
        </template>

        <div v-else class="dialog__templates">
          <div class="template-bar">
            <select
              :value="currentTemplateId"
              class="text-input dialog__select"
              @change="switchTemplate($event.target.value)"
            >
              <option v-for="item in templateSets" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </select>
            <button class="btn" type="button" @click="openNewTemplate">新建模板</button>
            <button
              class="btn"
              type="button"
              :disabled="!currentTemplate"
              @click="deleteTemplate"
            >
              删除模板
            </button>
          </div>

          <label class="dialog__check dialog__check--row">
            <input v-model="useTemplates" type="checkbox" />
            <span>启动时使用模板参数</span>
          </label>

          <div class="template-toolbar">
            <button class="btn" type="button" :disabled="!currentTemplate" @click="saveTemplate">
              保存
            </button>
            <button
              class="btn"
              type="button"
              :disabled="!currentTemplate || isDefaultTemplate"
              @click="setDefaultTemplate"
            >
              设为默认
            </button>
            <span v-if="isDefaultTemplate" class="template-badge">默认</span>
            <span v-if="dirty" class="template-dirty">未保存</span>
          </div>

          <div class="template-list">
            <div v-for="(row, index) in draftRows" :key="index" class="template-row">
              <input
                v-model="row.name"
                class="text-input"
                type="text"
                maxlength="64"
                placeholder="名称"
              />
              <select v-if="mode === 'web'" v-model="row.type" class="text-input dialog__select">
                <option v-for="item in TEMPLATE_TYPE_OPTIONS" :key="item.value" :value="item.value">
                  {{ item.label }}
                </option>
              </select>
              <select v-else v-model="row.join" class="text-input dialog__select">
                <option v-for="item in TEMPLATE_JOIN_OPTIONS" :key="item.value" :value="item.value">
                  {{ item.label }}
                </option>
              </select>
              <input
                v-if="mode !== 'web' || row.type !== 'path'"
                v-model="row.key"
                class="text-input"
                type="text"
                maxlength="64"
                placeholder="参数名"
              />
              <input
                v-model="row.value"
                class="text-input"
                :class="{ 'template-row__wide': mode === 'web' && row.type === 'path' }"
                type="text"
                maxlength="200"
                placeholder="参数值"
              />
              <div class="template-row__foot">
                <label class="dialog__check">
                  <input v-model="row.customize" type="checkbox" />
                  <span>启动时重新自定义</span>
                </label>
                <button class="btn" type="button" @click="removeTemplateRow(index)">删除</button>
              </div>
            </div>

            <p v-if="!draftRows.length" class="dialog__hint">
              还没有参数，点下方「添加参数」新增一行。
            </p>
          </div>

          <button
            class="btn dialog__add"
            type="button"
            :disabled="!currentTemplate"
            @click="addTemplateRow"
          >
            添加参数
          </button>
        </div>
      </template>

      <label v-else class="dialog__field">
        <span class="dialog__label">名称</span>
        <input
          ref="nameRef"
          v-model="name"
          class="text-input"
          type="text"
          maxlength="64"
          placeholder="请输入名称"
          @keydown.enter.prevent="submit"
        />
      </label>

      <footer class="dialog__actions">
        <button class="btn" type="button" @click="requestClose">取消</button>
        <button class="btn btn--primary" type="button" @click="submit">{{ submitLabel }}</button>
      </footer>
    </div>

    <div v-if="confirmDialog" class="dialog-mask dialog-mask--inner">
      <div class="dialog dialog--inner" role="dialog" aria-modal="true">
        <h3 class="dialog__title">{{ confirmDialog.title }}</h3>
        <p class="dialog__hint">{{ confirmDialog.message }}</p>
        <footer class="dialog__actions">
          <button class="btn" type="button" @click="cancelConfirm">取消</button>
          <button class="btn btn--primary" type="button" @click="confirmConfirm">
            {{ confirmDialog.confirmLabel }}
          </button>
        </footer>
      </div>
    </div>

    <div v-if="showNewTemplate" class="dialog-mask dialog-mask--inner">
      <div class="dialog dialog--inner" role="dialog" aria-modal="true">
        <h3 class="dialog__title">新建模板</h3>
        <label class="dialog__field">
          <span class="dialog__label">模板名称</span>
          <input
            v-model="newTemplateName"
            class="text-input"
            type="text"
            maxlength="40"
            placeholder="例如 查询参数"
            @keydown.enter.prevent="confirmNewTemplate"
          />
        </label>
        <footer class="dialog__actions">
          <button class="btn" type="button" @click="cancelNewTemplate">取消</button>
          <button class="btn btn--primary" type="button" @click="confirmNewTemplate">创建</button>
        </footer>
      </div>
    </div>
  </div>
</template>
