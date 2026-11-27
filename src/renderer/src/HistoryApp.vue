<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useWorkspace } from './stores/workspace'

const { listHistory, subscribeHistory } = useWorkspace()

const entries = ref([])
const loaded = ref(false)
let unsubscribe = null

const kindLabels = {
  web: '网页',
  python: 'Python',
  java: 'Java',
  shortcut: '快捷方式',
  command: '命令行'
}

function timeText(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

function kindLabel(kind) {
  return kindLabels[kind] || kind || ''
}

onMounted(async () => {
  // 先订阅再拉取，避免中间新增的记录漏掉。
  unsubscribe = subscribeHistory((next) => {
    entries.value = Array.isArray(next) ? next : []
  })
  entries.value = await listHistory()
  loaded.value = true
})

onBeforeUnmount(() => {
  if (typeof unsubscribe === 'function') unsubscribe()
})
</script>

<template>
  <div class="history-page">
    <header class="history-page__head">
      <h1 class="history-page__title">运行历史</h1>
      <span class="history-page__count">{{ entries.length }} 条</span>
    </header>

    <div class="history-page__list">
      <div v-for="(entry, index) in entries" :key="index" class="history-row">
        <div class="history-row__head">
          <span class="history-row__time">{{ timeText(entry.at) }}</span>
          <span class="history-row__name">{{ entry.name || '（未命名）' }}</span>
          <span class="history-row__kind">{{ kindLabel(entry.kind) }}</span>
        </div>
        <p class="history-row__detail">{{ entry.detail }}</p>
      </div>

      <p v-if="loaded && !entries.length" class="history-page__empty">还没有执行过工具。</p>
    </div>
  </div>
</template>
