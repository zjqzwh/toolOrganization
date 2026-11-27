<script setup>
import { computed, nextTick, ref, watch } from 'vue'

const props = defineProps({
  node: { type: Object, required: true },
  depth: { type: Number, default: 0 },
  selectedId: { type: String, default: null },
  editingId: { type: String, default: null }
})

const emit = defineEmits(['select', 'toggle', 'context-menu', 'rename', 'rename-cancel', 'move'])

const folders = computed(() => props.node.children.filter((child) => child.type === 'folder'))

const draft = ref('')
const inputRef = ref(null)
const dropZone = ref(null)
let settled = false

const isRoot = computed(() => props.depth === 0)
const isEditing = computed(() => props.node.id === props.editingId)

watch(
  () => props.editingId,
  async (id) => {
    if (id !== props.node.id) return
    settled = false
    draft.value = props.node.name
    await nextTick()
    inputRef.value?.focus()
    inputRef.value?.select()
  }
)

function indent(depth) {
  return { paddingLeft: `${8 + depth * 14}px` }
}

function handleSelect() {
  emit('select', props.node.id)
}

function handleToggle() {
  emit('toggle', props.node.id)
}

function handleContextMenu(event) {
  emit('context-menu', {
    id: props.node.id,
    name: props.node.name,
    kind: 'folder',
    root: isRoot.value,
    x: event.clientX,
    y: event.clientY
  })
}

function commitRename() {
  if (settled) return
  settled = true
  emit('rename', { id: props.node.id, name: draft.value.trim() })
}

function cancelRename() {
  if (settled) return
  settled = true
  emit('rename-cancel', props.node.id)
}

function handleDragStart(event) {
  if (!event.dataTransfer) return
  event.dataTransfer.setData('text/plain', props.node.id)
  event.dataTransfer.effectAllowed = 'move'
}

function handleDragOver(event) {
  if (!event.dataTransfer) return
  if (!Array.from(event.dataTransfer.types).includes('text/plain')) return
  event.dataTransfer.dropEffect = 'move'

  if (isRoot.value) {
    dropZone.value = 'inside'
    return
  }

  const rect = event.currentTarget.getBoundingClientRect()
  const offset = (event.clientY - rect.top) / rect.height
  if (offset < 0.25) dropZone.value = 'before'
  else if (offset > 0.75) dropZone.value = 'after'
  else dropZone.value = 'inside'
}

function handleDragLeave(event) {
  if (event.currentTarget.contains(event.relatedTarget)) return
  dropZone.value = null
}

function handleDrop(event) {
  const zone = dropZone.value || 'inside'
  dropZone.value = null
  const id = event.dataTransfer?.getData('text/plain')
  if (id) emit('move', { id, targetId: props.node.id, position: zone === 'inside' ? null : zone })
}
</script>

<template>
  <div
    class="tree-row"
    :class="{
      'tree-row--selected': node.id === selectedId,
      'tree-row--drop': dropZone === 'inside',
      'tree-row--drop-before': dropZone === 'before',
      'tree-row--drop-after': dropZone === 'after'
    }"
    :style="indent(depth)"
    role="treeitem"
    :aria-expanded="node.expanded"
    :aria-selected="node.id === selectedId"
    :draggable="!isRoot && !isEditing"
    tabindex="0"
    @click="handleSelect"
    @contextmenu.prevent="handleContextMenu"
    @keydown.enter.prevent="handleSelect"
    @keydown.space.prevent="handleSelect"
    @dragstart="handleDragStart"
    @dragover.prevent="handleDragOver"
    @dragleave="handleDragLeave"
    @drop.prevent="handleDrop"
  >
    <button
      v-if="folders.length"
      class="tree-toggle"
      type="button"
      :aria-label="node.expanded ? '收起' : '展开'"
      @click.stop="handleToggle"
    >
      <svg
        class="tree-toggle__icon"
        :class="{ 'tree-toggle__icon--open': node.expanded }"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
    <span v-else class="tree-toggle tree-toggle--empty" aria-hidden="true"></span>

    <svg class="tree-row__icon tree-row__icon--folder" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.4c.6 0 1.2.2 1.6.6L12 6h6.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11z"
      />
    </svg>

    <input
      v-if="isEditing"
      ref="inputRef"
      v-model="draft"
      class="tree-input"
      type="text"
      maxlength="64"
      @click.stop
      @keydown.stop
      @keydown.enter.prevent="commitRename"
      @keydown.esc.prevent="cancelRename"
      @blur="commitRename"
    />
    <span v-else class="tree-row__label">{{ node.name }}</span>
  </div>

  <div v-if="node.expanded && folders.length" class="tree-children" role="group">
    <DirectoryTree
      v-for="child in folders"
      :key="child.id"
      :node="child"
      :depth="depth + 1"
      :selected-id="selectedId"
      :editing-id="editingId"
      @select="emit('select', $event)"
      @toggle="emit('toggle', $event)"
      @context-menu="emit('context-menu', $event)"
      @rename="emit('rename', $event)"
      @rename-cancel="emit('rename-cancel', $event)"
      @move="emit('move', $event)"
    />
  </div>
</template>
