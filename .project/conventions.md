# 代码规范

> 一切以现有配置为准：`.prettierrc.yaml`、`.editorconfig`、`eslint.config.mjs`。本文把配置翻译成可执行的写法。

## 1. 格式化（Prettier）

配置见 `.prettierrc.yaml`：

| 选项 | 值 | 写法要求 |
| --- | --- | --- |
| `singleQuote` | `true` | 字符串用单引号：`'root'` |
| `semi` | `false` | 语句末尾**不写分号** |
| `printWidth` | `100` | 目标行宽 ≤ 100（软上限） |
| `trailingComma` | `none` | 对象 / 数组 / 参数末尾**不加尾逗号** |

```js
// ✅
import { app, shell, BrowserWindow, ipcMain } from 'electron'
const api = {}

// ❌
import { app, shell, BrowserWindow, ipcMain } from "electron";
const api = {
  foo: 1,
};
```

补充：

- 缩进 2 空格；UTF-8；LF 换行；文件末尾保留一个空行；行尾不留空白（`.editorconfig`）。
- CSS 的分号是语法必需，**保留**；`trailingComma: none` 不作用于 CSS。
- `.prettierignore` 忽略：`out`、`dist`、`pnpm-lock.yaml`、`LICENSE.md`、`tsconfig*.json`。
- 不手工对齐或重排已有代码块；保存时交给编辑器 / Prettier，而运行 Prettier 命令需用户同意。

## 2. 静态检查（ESLint）

`eslint.config.mjs` 为 flat config，组合顺序（后者覆盖前者）：

1. `ignores`：`**/node_modules`、`**/dist`、`**/out`
2. `@electron-toolkit/eslint-config`（JS 基础规则）
3. `eslint-plugin-vue` 的 `flat/recommended`（Vue 规则集）
4. `**/*.vue`：`vue-eslint-parser`，启用 JSX 解析、`extraFileExtensions: ['.vue']`
5. `**/*.{js,jsx,vue}`：关闭 `vue/require-default-prop`、`vue/multi-word-component-names`
6. `@electron-toolkit/eslint-config-prettier`（关闭与 Prettier 冲突的格式规则）

要点：

- 组件文件名可以是单词（如 `App.vue`），因为 `vue/multi-word-component-names` 已关闭。
- 可选 prop 不必写 `default`；但**声明了的 prop 仍需在调用处传递**。
- 缩进 / 引号 / 分号冲突以 Prettier 为准，不要为过 lint 而写成与 Prettier 相反的风格。

## 3. 命名

| 对象 | 约定 | 示例 |
| --- | --- | --- |
| Vue 组件文件 | PascalCase | `DirectoryPanel.vue`、`FileItem.vue` |
| 组件标签 / 导入名 | PascalCase | `<DirectoryTree />`、`import DirectoryTree from './components/DirectoryTree.vue'` |
| JS 变量 / 函数 | camelCase | `handleCreate`、`createWindow` |
| 模块级常量 | UPPER_SNAKE_CASE | `const MAX_RETRY = 3` |
| IPC 通道 | 小写；单词或 `命名空间:动作` | `'workspace:load'`、`'workspace:save'` |
| 静态资源 | kebab-case | `command.svg`、`python.svg` |
| CSS class | kebab-case | `.tree-row`、`.tool-row` |
| CSS 变量 | `--` 前缀 + kebab-case | `--ev-c-text-1`、`--color-background` |
| 预加载暴露的方法 | camelCase 动词开头 | `runTool`、`openFile` |

## 4. Vue 写法

- **只用** `<script setup>`（Composition API），不引入 Options API；当前未安装 Pinia / Vue Router，不要擅自引入。
- SFC 结构顺序与现有文件一致：`<script setup>` 在前，`<template>` 在后；需要样式时 `<style>` 放最后。
- 不写 `lang="ts"`、不写 `defineComponent`。
- 状态与生命周期显式从 `vue` 导入：

```vue
<script setup>
import { computed, onMounted, ref } from 'vue'

const entries = ref([])
const total = computed(() => entries.value.length)
onMounted(() => {})
</script>
```

- 组件导入用相对路径（同级 / 子级）或 `@renderer/...`；不要在 renderer 内使用 `../main` 这类跨进程相对路径。
- 列表条目用独立组件渲染（当前 `FileItem.vue` 渲染工具行，类名前缀 `tool-row`），父组件不要内联条目结构；搜索结果复用同一组件，通过 `pathLabel` 显示文件夹路径。
- 交互事件（右键菜单 / 拖拽）由子组件 emit，App 统一处理；业务校验放 store（`renameFolder` / `moveNode`），组件不直接改数据。
- 新建 / 编辑统一用 `EntryDialog.vue` 弹窗：`App` 持有 `dialog` 状态与提交逻辑，提交后调 store 落库；弹窗分「基本信息 / 参数模板」两个页签（`activeTab`，切换时若有未保存模板修改要先确认），参数模板对网页、Python、Java 与命令行均可用（快捷方式除外）：顶部下拉切换模板 + 「新建模板」「删除模板」（同一行；新建弹内嵌小框只输名称，删除二次确认、删完切相邻模板并立即落盘），勾选框「启动时使用模板参数」，内容首行固定「保存 / 设为默认」，只有参数行列表滚动（名称 → 类型 / 连接方式 → 参数名 → 参数值 → 启动时重新自定义；网页的路径参数不显示参数名，其余类型的「连接方式」为空格 / 等号）；草稿保存在 `draftRows`，`保存` 写回并 `emit('saveTemplates')` 立即落盘，`设为默认` 同时提交；`dirty`（草稿与已保存内容不一致）时切换模板 / 关闭弹窗 / 切回基本信息都要确认，`Esc` 由弹窗自己监听（`stopImmediatePropagation`，App 不再代关）；「基本信息」顺序为 名称 → 类型（下拉框，数组 `toolKinds`）→ Python / Java 版本与运行参数（紧跟类型，网页无运行参数）→ 说明 → 工具目录（可「浏览…」）或网址；后续加字段 / 类型只需在弹窗内扩展输入并同步 store 与运行分派。
- 开了参数模板的工具（网页 / Python / Java / 命令行）运行前一律弹 `RunParamsDialog.vue`：顶部「使用模板」下拉列出各模板并带一项「不使用模板」，选模板时切换后参数值重置为该模板默认值、收集参数值（名称、参数名、类型 / 连接方式标签、输入框，每行带「使用」复选框，未勾选的行整行跳过且输入框禁用）；选「不使用模板」时改为手填临时参数（参数名 / 参数值 + 类型（网页）或连接方式（命令行），可增删行，无名称）。确认后回调 `App.confirmRunParams(payload)`（`payload = { templateId, entries, custom }`，`templateId === ''` 表示不使用模板）再调 `runTool`；弹框状态放 `App` 的 `runDialog`，`Escape` 与「取消」都只关闭弹框、不运行。参数类型 / 连接方式在模板里配置，运行时不提供选择。
- 工具「运行」按钮只在缺少 `script` / `url` 时禁用；命令行 `script` 可写相对 `tools` 的路径或绝对路径（`tools` 内绝对路径保存前会归一为相对），路径解析与安全校验放主进程；运行交给主进程：命令行工具走 `cmd /k` 打开的独立窗口（执行完不自动退出），脚本内用 `%~dp0` 定位自身目录。
- 批处理脚本不要与系统命令同名调用：`tools/` 下的 `ping.bat` 里必须写 `ping.exe 127.0.0.1`，直接写 `ping` 会被 cmd 解析为当前目录的 `ping.bat` 自身，造成自递归刷屏。
- 渲染进程只能访问 `window.electron`、`window.api`；使用前确认 preload 已暴露对应字段。
- 共享状态放 `stores/workspace.js`（组合式单例）：组件通过 props 取数、通过 emit 上报操作，不在组件内直接读写持久化。
- 不在模板里写复杂表达式或副作用；事件处理函数抽到 `<script setup>` 中。
- 需组件级样式时用 `<style scoped>`；全局样式继续放 `src/renderer/src/assets/`。

## 5. 新增 IPC / 业务 API 的标准写法

现有 `workspace:load` / `workspace:save` 已按此范式落地：preload 暴露为 `window.api.loadWorkspace` / `saveWorkspace`，由 `stores/workspace.js` 统一调用。**新增能力沿用同一范式**，组件内不要出现 `ipcRenderer`。

主进程（`src/main/index.js`）：

```js
ipcMain.handle('tool:run', async (_event, payload) => {
  // 校验 payload，非法时抛出 Error（渲染进程的 invoke 会 reject）
  return { ok: true, result: payload }
})
```

preload（`src/preload/index.js`，在现有文件上补 `ipcRenderer` 导入，并把方法并入 `api` 对象）：

```js
import { contextBridge, ipcRenderer } from 'electron'

const api = {
  runTool: (payload) => ipcRenderer.invoke('tool:run', payload)
}
```

渲染进程（组件的 `<script setup>` 中）：

```js
import { ref } from 'vue'

const result = ref(null)

async function run() {
  result.value = await window.api.runTool(payload).catch((error) => {
    console.error('runTool failed', error)
    return null
  })
}
```

不要在 `<script setup>` 顶层直接 `await`（会把组件变成异步组件，需要 Suspense）；包进 `async` 函数，或在 `onMounted` 中调用。

约束：

- 通道名三处（main / preload / renderer）必须逐字符一致。
- 单向通知用 `send` / `on`，需要返回值用 `invoke` / `handle`，不要混用。
- 主进程处理函数内校验参数类型、路径、越权访问；错误以抛出异常的方式让 `invoke` reject。
- 新增通道后，同步更新 `rules.md` 第 4 节与 `architecture.md` 第 4 节。

## 6. CSS 写法

- 全局变量定义在 `assets/base.css` 的 `:root`，沿用 `--ev-c-*`（基础色板，含 `--ev-button-alt-*`）与 `--color-*`（语义色）两套命名。
- 新样式优先复用已有变量，不硬编码与色板重复的颜色值（现有 `#202127` 属脚手架遗留，不要扩散）。
- `assets/main.css` 通过 `@import './base.css'` 引入基础层；新全局样式追加到 `main.css`，不要另起散落文件。
- 运行时是 Electron 内置 Chromium，可用 CSS 嵌套（现有 `&:last-child`）、`backdrop-filter` 等现代特性；不要引入需要构建插件的语法（如 `@tailwind`）。
- 组件私有样式放 SFC 的 `<style scoped>`，避免污染全局。

## 7. 注释与调试

- 注释用英文，与现有源码保持同一风格；只解释「为什么」，不复述代码做了什么。
- 不提交调试用 `console.log` / `debugger`；错误日志用 `console.error` 并带上下文。
- 不留注释掉的死代码、未使用的 import / 变量、无主的 `TODO`。
- 需要看运行结果时，交由用户启动（`npm run dev` 或 VS Code 调试），不要自行执行。
