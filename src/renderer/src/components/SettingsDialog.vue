<script setup>
import { ref } from 'vue'

const props = defineProps({
  pythonVersions: { type: Array, default: () => [] },
  javaVersions: { type: Array, default: () => [] },
  initialPython: { type: String, default: '' },
  initialJava: { type: String, default: '' },
  notice: { type: String, default: '' }
})

const emit = defineEmits(['submit', 'cancel', 'refresh', 'open-shell'])

const python = ref(props.initialPython)
const java = ref(props.initialJava)
</script>

<template>
  <div class="dialog-mask" @click.self="emit('cancel')">
    <div class="dialog" role="dialog" aria-modal="true">
      <h3 class="dialog__title">设置</h3>

      <p v-if="notice" class="dialog__notice">{{ notice }}</p>

      <div class="dialog__field">
        <span class="dialog__label">Python 版本</span>
        <div class="dialog__row">
          <select v-model="python" class="text-input dialog__select">
            <option value="">（未选择）</option>
            <option v-for="version in pythonVersions" :key="version" :value="version">
              {{ version }}
            </option>
          </select>
          <button
            class="btn"
            type="button"
            :disabled="!python"
            @click="emit('open-shell', { kind: 'python', version: python })"
          >
            运行
          </button>
        </div>
        <p class="dialog__hint">来源 interpreter/python；选择「全局」的 Python 工具都用它</p>
      </div>

      <div class="dialog__field">
        <span class="dialog__label">Java 版本</span>
        <div class="dialog__row">
          <select v-model="java" class="text-input dialog__select">
            <option value="">（未选择）</option>
            <option v-for="version in javaVersions" :key="version" :value="version">
              {{ version }}
            </option>
          </select>
          <button
            class="btn"
            type="button"
            :disabled="!java"
            @click="emit('open-shell', { kind: 'java', version: java })"
          >
            运行
          </button>
        </div>
        <p class="dialog__hint">来源 interpreter/java；选择「全局」的 Java 工具都用它</p>
      </div>

      <footer class="dialog__actions">
        <button class="btn" type="button" @click="emit('refresh')">刷新列表</button>
        <button class="btn" type="button" @click="emit('cancel')">取消</button>
        <button
          class="btn btn--primary"
          type="button"
          @click="emit('submit', { python, java })"
        >
          保存
        </button>
      </footer>
    </div>
  </div>
</template>
