<script setup>
import { computed } from 'vue'
import FileItem from './FileItem.vue'

const props = defineProps({
  folder: { type: Object, default: null },
  path: { type: Array, default: () => [] },
  selectedId: { type: String, default: null },
  searchQuery: { type: String, default: '' },
  searchResults: { type: Array, default: null },
  globalPython: { type: String, default: '' },
  globalJava: { type: String, default: '' }
})

const emit = defineEmits(['open', 'run', 'navigate', 'create-tool', 'context-menu', 'reorder'])

const searching = computed(() => props.searchQuery.trim().length > 0)

const items = computed(() => {
  if (searching.value) {
    return (props.searchResults || []).map((result) => ({ tool: result.tool, path: result.path }))
  }
  const folder = props.folder
  if (!folder || !Array.isArray(folder.children)) return []
  return folder.children
    .filter((child) => child.type === 'tool')
    .map((tool) => ({ tool, path: '' }))
})

function handleOpen(id) {
  emit('open', id)
}

function handleRun(tool) {
  emit('run', tool)
}

function handleContextMenu(payload) {
  emit('context-menu', payload)
}

function handleReorder(payload) {
  emit('reorder', payload)
}

function handleNavigate(id) {
  emit('navigate', id)
}

function handleAreaContextMenu(event) {
  if (searching.value) return
  emit('context-menu', { kind: 'area', x: event.clientX, y: event.clientY })
}
</script>

<template>
  <section class="tool-panel">
    <header class="tool-panel__header">
      <template v-if="searching">
        <span class="tool-panel__search-label">搜索「{{ searchQuery }}」</span>
      </template>

      <template v-else>
        <nav class="breadcrumb" aria-label="当前路径">
          <template v-for="(node, index) in path" :key="node.id">
            <span v-if="index > 0" class="breadcrumb__separator" aria-hidden="true">/</span>
            <button
              v-if="index < path.length - 1"
              class="breadcrumb__item"
              type="button"
              @click="handleNavigate(node.id)"
            >
              {{ node.name }}
            </button>
            <span v-else class="breadcrumb__item breadcrumb__item--current">{{ node.name }}</span>
          </template>
        </nav>
        <button
          v-if="folder"
          class="btn btn--primary"
          type="button"
          @click="emit('create-tool')"
        >
          新建工具
        </button>
      </template>
    </header>

    <div class="tool-panel__list" @contextmenu.prevent="handleAreaContextMenu">
      <template v-if="items.length">
        <div class="tool-panel__columns">
          <span>名称</span>
          <span>类型</span>
          <span>说明</span>
          <span>更新时间</span>
          <span></span>
        </div>
        <div class="tool-panel__items">
          <FileItem
            v-for="item in items"
            :key="item.tool.id"
            :entry="item.tool"
            :path-label="item.path"
            :selected="item.tool.id === selectedId"
            :global-python="globalPython"
            :global-java="globalJava"
            @open="handleOpen"
            @run="handleRun"
            @context-menu="handleContextMenu"
            @drop="handleReorder"
          />
        </div>
      </template>

      <div v-else class="tool-panel__empty">
        <p class="tool-panel__empty-title">
          {{ searching ? '没有匹配的工具' : folder ? '此文件夹暂无工具' : '未选择文件夹' }}
        </p>
        <p v-if="!searching && folder" class="tool-panel__empty-hint">
          点击右上角「新建工具」，或右键空白处添加；文件夹右键可「创建子目录」
        </p>
      </div>
    </div>

    <footer class="tool-panel__footer">
      <span>{{ items.length }} 个工具</span>
    </footer>
  </section>
</template>
