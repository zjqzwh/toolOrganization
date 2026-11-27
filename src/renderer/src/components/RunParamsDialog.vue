<script setup>
import { computed, ref } from 'vue'
import {
  TEMPLATE_JOIN_OPTIONS as joinOptions,
  TEMPLATE_TYPE_OPTIONS as typeOptions,
  templateRunRows
} from '../stores/workspace'

const props = defineProps({
  toolName: { type: String, default: '' },
  kind: { type: String, default: 'web' },
  templates: { type: Array, default: () => [] },
  initialTemplateId: { type: String, default: '' }
})

const emit = defineEmits(['confirm', 'cancel'])

// 类型 / 连接方式只做展示，运行时不需要再选。
const typeLabels = { query: '查询', path: '路径', hash: '哈希' }
const joinLabels = { space: '空格', equals: '等号' }

function kindLabel(row) {
  if (props.kind !== 'web') return joinLabels[row.join] || '空格'
  return typeLabels[row.type] || '查询'
}

function findTemplate(id) {
  return props.templates.find((item) => item.id === id) || null
}

// 空字符串表示「不使用模板」，改为手填临时参数。
const templateId = ref(
  findTemplate(props.initialTemplateId) ? props.initialTemplateId : props.templates[0]?.id || ''
)

// 切模板后重置为该模板的默认值：每个参数默认使用。
const rows = computed(() =>
  templateId.value ? templateRunRows(findTemplate(templateId.value), props.kind !== 'web') : []
)
const values = ref([])
const enabled = ref([])

// 不使用模板时的临时参数：参数名、参数值，外加类型 / 连接方式。
const customRows = ref([{ key: '', value: '', type: 'query', join: 'space' }])

function resetValues() {
  values.value = rows.value.map((row) => (typeof row.value === 'string' ? row.value : ''))
  enabled.value = rows.value.map(() => true)
}

resetValues()

function switchTemplate(nextId) {
  if (nextId === templateId.value) return
  templateId.value = nextId
  resetValues()
}

function addCustomRow() {
  customRows.value.push({ key: '', value: '', type: 'query', join: 'space' })
}

function removeCustomRow(index) {
  customRows.value.splice(index, 1)
}

function confirm() {
  if (!templateId.value) {
    emit('confirm', {
      templateId: '',
      entries: [],
      custom: customRows.value.map((row) => ({
        key: row.key,
        value: row.value,
        type: row.type,
        join: row.join
      }))
    })
    return
  }

  const entries = rows.value.map((row, position) => ({
    index: row.index,
    value: values.value[position] ?? '',
    enabled: enabled.value[position] !== false
  }))
  emit('confirm', { templateId: templateId.value, entries, custom: [] })
}
</script>

<template>
  <div class="dialog-mask">
    <div class="dialog" role="dialog" aria-modal="true">
      <h3 class="dialog__title">运行参数</h3>
      <p class="dialog__hint">{{ toolName }}</p>

      <label class="dialog__field">
        <span class="dialog__label">使用模板</span>
        <select
          :value="templateId"
          class="text-input dialog__select"
          @change="switchTemplate($event.target.value)"
        >
          <option value="">不使用模板</option>
          <option v-for="item in templates" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </label>

      <template v-if="templateId">
        <div v-for="(row, position) in rows" :key="row.index" class="param-row">
          <div class="param-row__head">
            <span class="param-row__name">{{ row.name }}</span>
            <span v-if="row.key" class="param-row__key">{{ row.key }}</span>
            <span class="param-row__type">{{ kindLabel(row) }}</span>
            <label class="dialog__check param-row__use">
              <input v-model="enabled[position]" type="checkbox" />
              <span>使用</span>
            </label>
          </div>
          <input
            v-model="values[position]"
            class="text-input"
            type="text"
            maxlength="300"
            placeholder="参数值"
            :disabled="!enabled[position]"
            @keydown.enter.prevent="confirm"
          />
        </div>

        <p v-if="!rows.length" class="dialog__hint">当前模板没有需要填写的参数。</p>
      </template>

      <template v-else>
        <div v-for="(row, index) in customRows" :key="index" class="custom-row">
          <input
            v-model="row.key"
            class="text-input"
            type="text"
            maxlength="120"
            placeholder="参数名"
          />
          <input
            v-model="row.value"
            class="text-input"
            type="text"
            maxlength="300"
            placeholder="参数值"
            @keydown.enter.prevent="confirm"
          />
          <div class="custom-row__foot">
            <select
              v-if="kind === 'web'"
              v-model="row.type"
              class="text-input dialog__select custom-row__select"
            >
              <option v-for="item in typeOptions" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>
            <select v-else v-model="row.join" class="text-input dialog__select custom-row__select">
              <option v-for="item in joinOptions" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>
            <button class="btn" type="button" @click="removeCustomRow(index)">删除</button>
          </div>
        </div>

        <button class="btn dialog__add" type="button" @click="addCustomRow">添加参数</button>
      </template>

      <footer class="dialog__actions">
        <button class="btn" type="button" @click="emit('cancel')">取消</button>
        <button class="btn btn--primary" type="button" @click="confirm">运行</button>
      </footer>
    </div>
  </div>
</template>
