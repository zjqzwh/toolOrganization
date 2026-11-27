<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  entry: { type: Object, required: true },
  selected: { type: Boolean, default: false },
  pathLabel: { type: String, default: '' },
  globalPython: { type: String, default: '' },
  globalJava: { type: String, default: '' }
})

const emit = defineEmits(['open', 'run', 'context-menu', 'drop'])

const dropSide = ref(null)

const typeLabel = computed(() => {
  if (props.entry.kind === 'python') return 'Python'
  if (props.entry.kind === 'java') return 'Java'
  if (props.entry.kind === 'shortcut') return '快捷方式'
  if (props.entry.kind === 'web') return '网页'
  return '命令行'
})

const canRun = computed(() =>
  props.entry.kind === 'web' ? Boolean(props.entry.url) : Boolean(props.entry.script)
)

const runTitle = computed(() => {
  if (!canRun.value) return props.entry.kind === 'web' ? '未配置网址' : '未配置运行脚本'
  if (props.entry.kind === 'web') return '使用默认浏览器打开'
  if (props.entry.kind === 'python') {
    const version = props.entry.python || props.globalPython
    if (!version) return '请先在设置中选择全局 Python 版本'
    return props.entry.python
      ? `使用 Python ${version} 运行`
      : `使用全局 Python ${version} 运行`
  }
  if (props.entry.kind === 'java') {
    const version = props.entry.java || props.globalJava
    if (!version) return '请先在设置中选择全局 Java 版本'
    return props.entry.java
      ? `使用 Java ${version} 运行`
      : `使用全局 Java ${version} 运行`
  }
  if (props.entry.kind === 'shortcut') return '直接运行该程序'
  return '使用 cmd 运行该工具'
})

function handleOpen() {
  emit('open', props.entry.id)
}

function handleRun() {
  if (!canRun.value) return
  emit('run', props.entry)
}

function handleContextMenu(event) {
  emit('context-menu', {
    id: props.entry.id,
    name: props.entry.name,
    kind: 'tool',
    x: event.clientX,
    y: event.clientY
  })
}

function handleDragStart(event) {
  if (!event.dataTransfer) return
  event.dataTransfer.setData('text/plain', props.entry.id)
  event.dataTransfer.effectAllowed = 'move'
}

function handleDragOver(event) {
  if (!event.dataTransfer) return
  if (!Array.from(event.dataTransfer.types).includes('text/plain')) return
  event.dataTransfer.dropEffect = 'move'
  const rect = event.currentTarget.getBoundingClientRect()
  dropSide.value = event.clientY - rect.top < rect.height / 2 ? 'before' : 'after'
}

function handleDragLeave(event) {
  if (event.currentTarget.contains(event.relatedTarget)) return
  dropSide.value = null
}

function handleDrop(event) {
  const side = dropSide.value === 'before' ? 'before' : 'after'
  dropSide.value = null
  const id = event.dataTransfer?.getData('text/plain')
  if (!id || id === props.entry.id) return
  emit('drop', { id, targetId: props.entry.id, position: side })
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (part) => String(part).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  return `${day} ${clock}`
}
</script>

<template>
  <div
    class="tool-row"
    :class="{
      'tool-row--selected': selected,
      'tool-row--drop-before': dropSide === 'before',
      'tool-row--drop-after': dropSide === 'after'
    }"
    :title="entry.name"
    role="button"
    tabindex="0"
    draggable="true"
    @click="handleOpen"
    @contextmenu.prevent.stop="handleContextMenu"
    @keydown.enter.prevent="handleOpen"
    @keydown.space.prevent="handleOpen"
    @dragstart="handleDragStart"
    @dragover.prevent="handleDragOver"
    @dragleave="handleDragLeave"
    @drop.prevent="handleDrop"
  >
    <span class="tool-row__name">
      <span class="tool-row__icon" :class="`tool-row__icon--${entry.kind}`" aria-hidden="true"></span>
      <span class="tool-row__title">
        <span class="tool-row__label">{{ entry.name }}</span>
        <span v-if="pathLabel" class="tool-row__path">{{ pathLabel }}</span>
      </span>
    </span>
    <span class="tool-row__type">{{ typeLabel }}</span>
    <span class="tool-row__desc">{{ entry.description }}</span>
    <span class="tool-row__date">{{ formatDate(entry.updatedAt) }}</span>
    <button
      class="tool-row__run"
      type="button"
      :disabled="!canRun"
      :title="runTitle"
      @click.stop="handleRun"
      @keydown.stop
    >
      运行
    </button>
  </div>
</template>
