# 项目规则（权威）

> 本文件是硬约束。与其它文档冲突时，以「用户当前指令 > 本文件」为准。

## 0. 执行边界（最高优先级）

### 0.1 改完代码不执行任何校验命令

修改代码后**禁止**运行：

| 类别 | 具体命令（含等价写法） |
| --- | --- |
| 构建 | `npm run build`、`electron-vite build` |
| 打包 | `npm run build:win`、`npm run build:mac`、`npm run build:linux`、`npm run build:unpack`、`electron-builder` |
| 启动 / 调试 | `npm run dev`、`npm run start`、`electron .`、`electron-vite preview`、VS Code 的 Debug Main Process / Debug All（`.vscode/launch.json`） |
| 质量工具 | `npm run lint`、`npm run format`、`eslint`、`prettier` |
| 依赖与锁文件 | `npm install`、`npm ci`、`npm update`、`postinstall` 链路 |
| 测试 | 任何测试命令（本项目暂无，规则先行） |

是否“正确”只能靠**阅读上下文**判断，不能靠执行验证。判定清单见第 6 节。

### 0.2 命令执行需逐次征得同意

除下列操作外，运行任何指令前必须先获得用户明确同意：

- 读取文件
- 写入 / 编辑文件
- 只读查找与检索（列目录、按文件名搜索、按内容检索）

即：shell 命令、包管理器、构建器、格式化器、linter、git、启动服务、调试器、网络请求，**一律先问再做**。用户未同意即视为拒绝，不要换一种写法重试，也不要降级为“只读版本”绕过。

### 0.3 不得变相绕过

不得用 `node -e`、`npx`、临时脚本、IDE 任务、文件监听等方式变相执行 0.1 中的命令；不得为了“让结果看起来通过”而临时放宽 lint / prettier / 构建配置。

### 0.4 改动最小化

只修改与当前任务相关的文件与代码行。不做无关重构、全量格式化、重排 import、批量改名；不顺手“优化” diff 之外的代码。扩大 diff 需要先说明理由并获同意。

### 0.5 意图速查

| 意图 | 处理方式 |
| --- | --- |
| 看代码、找文件、查引用 | ✅ 直接做（读 / 检索） |
| 改代码、加组件、加通道 | ✅ 直接做（写），改完只做静态自查 |
| 跑 npm 脚本、构建、打包 | ⛔ 先问 → 得到同意才执行 |
| 装 / 升级依赖 | ⛔ 先问，并说明用途与影响 |
| 启动或调试应用 | ⛔ 先问（含 IDE 调试） |
| 用 git 看历史 / 提交 | ⛔ 先问 |

## 1. 技术栈基线

| 层 | 技术 | 版本（`package.json`） |
| --- | --- | --- |
| 运行时 | Electron | `^44.7.2` |
| 构建 | electron-vite / Vite | `^6.0.0` / `^8.3.4` |
| UI | Vue 3（`<script setup>`） | `^3.5.44` |
| Vue 插件 | `@vitejs/plugin-vue` | `^6.0.10` |
| 工具库 | `@electron-toolkit/preload` / `@electron-toolkit/utils` | `^3.0.2` / `^4.0.0` |
| 升级 | `electron-updater` | `^6.8.9`（已装，**主进程未接入**） |
| 打包 | electron-builder | `^26.15.3` |
| 质量 | ESLint 10 flat config / Prettier 3 / eslint-plugin-vue / vue-eslint-parser | 见 `package.json` |

- 源码使用 ESM 语法；`package.json` **没有** `"type": "module"`，主进程 / preload 由 electron-vite 输出 CJS。**不要**擅自添加 `"type": "module"`，会改变产物格式与 `__dirname` 语义。
- 未使用 TypeScript。不要引入 `tsconfig.json`、`lang="ts"`、类型断言等形态，除非用户明确要求。

## 2. 目录边界

| 路径 | 可否修改 | 说明 |
| --- | --- | --- |
| `src/main/index.js` | ✅ 可改 | 主进程入口：窗口、生命周期、IPC 注册 |
| `src/preload/index.js` | ✅ 可改 | 预加载，唯一允许 `contextBridge` 暴露面的地方 |
| `src/renderer/index.html` | ✅ 可改 | 渲染进程 HTML，**含 CSP**，改动需谨慎 |
| `src/renderer/src/**` | ✅ 可改 | Vue 组件、样式、静态资源 |
| `.project/**` | ✅ 可改 | 本规则集，随结构演进同步更新 |
| `resources/**` | ⚠️ 需确认 | 运行时资源，`asarUnpack` 打包；替换图标前问用户 |
| `build/**` | ⚠️ 需确认 | 打包资源（图标、mac entitlements），二进制不要手改 |
| `.vscode/**` | ⚠️ 需确认 | 团队共享的编辑器 / 调试配置，非任务需要不要动 |
| `electron.vite.config.mjs` | ⚠️ 需确认 | 构建入口 / 别名，影响全项目 |
| `electron-builder.yml`、`dev-app-update.yml` | ⚠️ 需确认 | 发布与更新配置 |
| `.prettierrc.yaml`、`.editorconfig`、`eslint.config.mjs`、`.prettierignore` | ⚠️ 需确认 | 格式化 / 校验基线 |
| `.npmrc`、`package.json` 的 scripts | ⚠️ 需确认 | 安装源与命令入口 |
| `out/`、`dist/` | ❌ 禁止 | 构建产物，由构建生成，禁止手改或提交 |
| `node_modules/` | ❌ 禁止 | 依赖目录 |
| `package-lock.json` | ❌ 禁止手改 | 只应由包管理器生成，而包管理器命令需用户同意 |

## 3. 安全约束

- **保持 `contextIsolation` 开启**（Electron 默认值），不要显式关闭。
- **禁止**开启 `nodeIntegration`；渲染进程不得出现 `require('electron')`、`require('fs')`、`process.binding` 等。
- `webPreferences.sandbox: false` 是脚手架现状（preload 依赖 Node 能力）。不要随手改成 `true`——开启后 preload 只能用受限 CJS，需同步改造并在说明中写明。
- 暴露给渲染进程的能力只能经 `src/preload/index.js` 的 `contextBridge.exposeInMainWorld`：
  - `window.electron` → `@electron-toolkit/preload` 的 `electronAPI`（含 `ipcRenderer`、`process.versions`）
  - `window.api` → 业务自定义 API（当前为 `{}`）
- **新业务 API 一律加在 `api` 命名空间**，不要继续在组件里直接调 `window.electron.ipcRenderer.*`；现有实现即 `api.loadWorkspace` / `api.saveWorkspace`，由 store 调用。
- CSP 位于 `src/renderer/index.html` 的 `<meta http-equiv="Content-Security-Policy">`，当前为：
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`
  新增外部脚本 / 字体 / 接口域名前，必须先说明并同步更新 CSP；不得引入 `unsafe-eval`。
- 外部链接统一经 `mainWindow.webContents.setWindowOpenHandler` 交给 `shell.openExternal`，并返回 `{ action: 'deny' }`；不要在渲染进程直接 `window.open` 打开任意地址。
- 不写入密钥、令牌、本机绝对路径（如 `C:\Users\...`）到源码或配置。

## 4. IPC 契约与持久化

| 项 | 现状 |
| --- | --- |
| `workspace:load` | `ipcMain.handle` → 读取 / 初始化 `workspace.json`；渲染侧 `window.api.loadWorkspace()` |
| `workspace:save` | `ipcMain.handle` → 校验并原子写入；渲染侧 `window.api.saveWorkspace(data)` |
| `tool:run` | `ipcMain.handle` → 按 `kind` 运行：网页用 `shell.openExternal`，命令行开 `cmd /k` 窗口（执行完不退出）；渲染侧 `window.api.runTool(target)` |
| `tool:pick-script` | `ipcMain.handle` → 文件对话框，仅接受 `tools` 内文件并返回相对路径；渲染侧 `window.api.pickToolScript()` |
| `tool:inspect-script` | `ipcMain.handle` → 校验路径（后缀 / 存在 / 相对不越界）并归一（`tools` 内绝对路径转相对）；渲染侧 `window.api.inspectScript(script)` |
| `tool:reveal-dir` | `ipcMain.handle` → 资源管理器定位工具脚本（无脚本时打开 `tools` 根）；渲染侧 `window.api.revealToolDir(payload)` |
| `interpreter:list` | `ipcMain.handle` → 列出 `interpreter/{python,java}` 下的版本目录；渲染侧 `window.api.listInterpreters()` |
| `interpreter:open-shell` | `ipcMain.handle` → 用所选版本打开 cmd 终端并打印版本号（Python `--version`、Java `-version`，`/k` 保持窗口）；渲染侧 `window.api.openInterpreterShell({ kind, version })`（设置里的「运行」按钮） |
| `history:list` | `ipcMain.handle` → 读取 `interpreter/data/history.json` 的最近执行记录；渲染侧 `window.api.loadHistory()`（历史窗口打开时首次拉取） |
| `history:open` | `ipcMain.handle` → 打开 / 聚焦独立的运行历史窗口；渲染侧 `window.api.openHistoryWindow()`（顶栏历史按钮）。窗口内通过 `history:changed` 事件实时刷新（`window.api.onHistoryChanged(cb)`） |
| 数据文件 | `interpreter/data/workspace.json`（开发态 `<项目根>/interpreter/data/`；打包后 `resources/interpreter/data/`，与 python / java 一样不进 asar，替换后重启生效）；运行历史 `interpreter/data/history.json`（`{ version, entries }`，最多 200 条，工具运行成功时由主进程追加，失败不影响运行） |
| 暴露面 | 仅 `src/preload/index.js` 的 `api` 对象；渲染进程不得直接调用 `ipcRenderer` |

规则：

- 通道名一律小写：单词或 `命名空间:动作`（`workspace:load`、`tool:run`），多词用短横线；两端字符串必须**完全一致**。
- 有返回值的用 `ipcMain.handle` + `ipcRenderer.invoke`；单向通知才用 `send` / `on`，不要混用。
- 主进程处理函数内校验参数类型与大小；不把 `event.sender` 原始对象回传。
- 数据结构为 `version: 13` 的「文件夹 / 工具」树：工具带 `kind: 'command' | 'python' | 'java' | 'shortcut' | 'web'`，命令行用 `script`、Python 用 `script` + 可选 `python` 版本、Java 用 `script` + 可选 `java` 版本、快捷方式用 `script`（exe）、网页用 `url`；非网页工具带 `args`（默认 Java `-jar`，其余空）；**网页、Python、Java 与命令行工具带 `useTemplates`（布尔）、`templates`（多份命名模板 `[{ id, name, rows }]`，每行 `{ name, key, value, type, join, customize }`，`type` 为 `'query' | 'path' | 'hash'` 仅网页用且 `path` 行不存 `key`，`join` 为 `'space' | 'equals'` 供网页以外的类型用）与 `defaultTemplateId`（默认模板 id，必须命中 `templates`，否则退回第一份）**，快捷方式必须删除这三个字段；指向 `.py` / `.jar` 的工具**只在旧数据迁移时**按扩展名归为 `python` / `java`；**保存时不再按扩展名改类别**，类型以用户选定的为准（只有点「浏览…」选文件那一步会按扩展名自动切换下拉框；`.exe` 不转「快捷方式」，命令行类型可以直接指定 exe）；改结构必须升版本号并同步主进程 `isValidWorkspace` 与迁移逻辑（旧版本自动升级，不识别版本才备份重建）。
- **节点 id 必须全局唯一**：新增节点用 `crypto.randomUUID()`；不得写死固定 id；主进程保存时校验重复 id 并拒绝，加载旧数据时自动修复重复 id。
- 保存集中在 `stores/workspace.js`（250 ms 防抖 + 串行队列），组件不得自行调用 `saveWorkspace`。
- 重命名 / 移动 / 删除等写操作必须在 store 校验（禁止移入自身子孙、禁止根节点改名或删除、重名自动加后缀），删除必须二次确认；删除文件夹时其子项（工具与子文件夹）**迁移到父文件夹**而非级联删除，同名自动加后缀，确认弹窗需提示迁移目标；组件不得直接改数据。
- 新增工具走 `store.createTool({ name, description, parentId?, kind, script, url, python, java, args, useTemplates, templates, defaultTemplateId })`（重名自动加后缀）；编辑走 `store.updateTool(id, { ...同上 })`（刷新 `updatedAt`，切换类型时清掉其他字段）；模板弹窗里「保存 / 设为默认」走 `store.updateToolTemplates(id, { useTemplates, templates, defaultTemplateId })`（**立即落盘**，不必关闭弹窗，新建工具未落库前只留在弹窗内）；搜索走 `store.searchTools(query)`（只读遍历，不改数据）。
- 新增文件夹 / 工具一律追加到父文件夹末尾（`push`）；拖拽排序（`reorderNode` / `moveNode(position)`）仅接受 `before` / `after`，文件夹可同层或跨层插入，拖到自身或非工具节点时忽略，循环引用必须拒绝。
- 运行工具按类型分流：网页仅允许 `http` / `https`，主进程 `new URL()` 校验后 `shell.openExternal`；命令行 `script` 可写相对 `tools` 的路径或**绝对路径**（`tools` 内绝对路径保存前经 `tool:inspect-script` 归一为相对），**不限制扩展名**，只要求文件存在；**Python 工具**必须在运行前确定版本（工具自身或设置里的全局版本，二者都为空时先引导打开设置），版本名只允许字母数字与 `._-`，解释器必须存在于 `interpreter/python/<版本>/python.exe`，通过 `cmd /k python.exe <脚本> <参数>` 打开独立窗口；执行时**临时**注入 `PATH=<版本>/Scripts;<版本>;<原有 PATH>` 与 `PYTHONPATH=<tools 根>`（均保留已有值）；**Java 工具**同样先确定版本，解释器必须存在于 `interpreter/java/<版本>/bin/java.exe`（兼容 `<版本>/java.exe`），执行 `java <参数> <脚本>`（参数默认 `-jar`），执行时临时注入 `PATH=<java bin>` 与 `JAVA_HOME`；**快捷方式**校验文件存在后直接以 `spawn(exe, 参数)` 启动（`.bat/.cmd` 走 `cmd /c start`）；**命令行**统一用 `cmd /c start "" cmd.exe /k <脚本> <参数>` 打开独立窗口，**执行完窗口保持打开（不自动退出）**；网页类型无运行参数；参数串按空格拆分、支持引号；cwd 为脚本所在目录，不修改系统环境，不等待、不捕获输出；所有路径必须存在，相对路径不得越出 `tools`；渲染进程不得传任意命令。
- 参数模板（网页 / Python / Java / 命令行）：一个工具可以有**多份命名模板**（`templates`），`defaultTemplateId` 记录默认模板；`useTemplates` 为 true 时才拼接。网页行用 `type`（`query` / `path` / `hash`）决定拼到哪里，Python / Java / 命令行行用 `join`（`space` / `equals`）决定参数名与参数值之间是空格还是等号。参数模板页签里：下拉切换模板（未保存时提示）、「新建模板」与「删除模板」同一行（新建只输名称；删除需二次确认，删完切到相邻模板，删的是默认模板时默认回到第一份，删除同样立即落盘）、内容第一行固定放「保存」与「设为默认」（保存立即落盘并写入当前模板草稿，设为默认同时提交）、只有参数行列表滚动；有未保存修改时切换模板 / 关闭弹窗 / 切回「基本信息」都要先确认。`customize` 为 true 的行在运行时弹框重填（默认值为模板 `value`，类型 / 连接方式只读展示；`path` 行不显示参数名），每行都有「使用」复选框，**取消勾选的行整行跳过**。网页三种拼接方式：`query` 按 `?参数名=参数值&参数名=参数值` 追加（键值 `encodeURIComponent`，已有 `?` 用 `&` 续接、保留 `#hash`）；`path` 只看参数值，自动追加到路径末尾（去首尾 `/`，位置在查询串与 hash 之前）；`hash` 先查网址里的 `#:参数名` 占位符，有就替换，没有就自动补 `#参数名=参数值`（hash 已有内容时用 `&` 续接）。**Python 拼接**：`参数名 + 连接符 + 参数值`（等号为 `key=value`，空格为 `key value`），以空格拼到命令行末尾，**横杠必须由用户在参数名里自己输入，不自动补 `-`**；含空格的值自动加双引号；**参数名留空时只把参数值拼在后面**（Python / Java / 命令行支持，网页不允许留空参数名）；参数名留空但行有名称或参数值的，勾了「启动时重新自定义」仍会出现在运行弹框里供填写；最终命令为 `python.exe <脚本> <基本信息参数> <模板参数>`。**Java 拼接**规则相同，但模板参数作为 `extraArgs` 排在 jar **之后**：`java.exe <基本信息参数> <jar> <模板参数>`。**命令行拼接**规则也与 Python 相同（并入 `args`）：`<exe 或脚本> <基本信息参数> <模板参数>`，因此命令行类型可以直接指定 `XX.exe` 并带模板参数运行。运行时开了 `useTemplates` 的工具一律先弹运行弹框：顶部「使用模板」下拉默认选中 `defaultTemplateId` 的模板，切模板后参数值重置为该模板默认值；下拉里还有「不使用模板」，选中后改为手填临时参数（参数名 / 参数值 + 网页的「类型」或命令行的「连接方式」，没有名称），网页按所选类型拼到网址、命令行按所选连接方式拼到命令行（参数名可留空，网页必须填）。`useTemplates` 为 false 时完全不拼接。拼装集中在 store 的 `composeWebUrl` / `composeArgs` / `templateRunRows` / `composeAdhocWebUrl` / `composeAdhocArgs`，组件不得自行拼字符串。
- 「工具目录」字段支持手输与「浏览…」：浏览经 `tool:pick-script`（系统对话框，**不过滤扩展名**，仅接受 `tools` 内文件并转相对路径）；手输的绝对路径经 `tool:inspect-script` 校验并归一。非法路径报错而非静默接受。
- 设置项写入工作区 `settings` 字段（`python` / `java`），随 `workspace:save` 一起持久化；解释器版本只读自 `interpreter/{python,java}`，不在应用内安装或修改。
- 通道或数据结构变化时，同步更新本表、`architecture.md` 第 4 节与 `conventions.md` 第 5 节。

## 5. 依赖与配置变更

- 新增依赖 = 改 `package.json` + 锁文件 + 安装，**必须**先获用户同意，并说明用途与体积 / 安全影响。
- 能复用现有依赖（`@electron-toolkit/utils`、`electron-updater`、Vue 内置能力）时不要新增包。
- `package.json#main` 必须与构建产物 `out/main/index.js` 保持一致。
- `electron.vite.config.mjs` 的 `renderer.resolve.alias['@renderer']` 只对渲染进程有效；主进程 / preload 中不要使用该别名。

## 6. 静态上下文校验清单（替代运行校验）

改完后逐项**阅读**确认，不执行命令：

1. **导入可解析**：每个 `import` 的目标文件真实存在，相对路径层级正确，文件名大小写完全匹配（Windows 不敏感、Linux/CI 敏感）。
2. **导出匹配**：被导入的具名导出确实存在（`export function` / `export const` / SFC 默认导出）。
3. **别名范围**：`@renderer` 只出现在 `src/renderer/src/**`；主进程 / preload 不用该别名。
4. **入口一致**：`preload` 路径、`loadFile` 路径、`package.json#main` 与构建输出结构一致（`out/main`、`out/preload`、`out/renderer`）。
5. **IPC 对齐**：通道名在 main / preload / renderer 三处字符串一致；`handle` 对应 `invoke`，`on` 对应 `send`。
6. **API 形状**：新增 `window.api.*` 在 preload 的 `api` 对象中有定义；调用处参数、返回值、是否 Promise 一致；可能 reject 的调用有 `try/catch` 或 `.catch`。
7. **Vue 正确性**：`ref` / `reactive` / `computed` / `onMounted` 等已从 `vue` 显式导入；导入的组件在模板中真实使用；`props` / `emits` 声明与调用一致。
8. **样式引用**：模板 class 有对应样式；引用的 CSS 变量在 `assets/base.css` 的 `:root` 中已定义（`--ev-c-*`、`--color-*`）。
9. **资源导入**：静态资源用相对路径或 `@renderer`；主进程用 `?asset` 后缀（如 `../../resources/icon.png?asset`），渲染进程不要用 `?asset`。
10. **格式化一致**：单引号、不写分号、无尾逗号、2 空格缩进、LF、文件末尾留空行、行宽目标 ≤ 100。CSS 的分号是语法必需，保留。
11. **无残留**：无调试 `console.log` / `debugger`、无注释掉的死代码、无未使用的 import / 变量、无 `TODO` 占位；错误日志用 `console.error` 并带上下文。
12. **无越界**：对照改动清单自查，确认未触碰 `out/`、`node_modules/`、`package-lock.json`、`build/` 与 `resources/` 的二进制文件（不靠 git 命令核对）。

## 7. 禁止事项速查

- ❌ 改完代码跑构建 / 打包 / lint / format / dev / 测试
- ❌ 未经同意执行任何命令（读、写、检索除外）
- ❌ 手改 `out/`、`dist/`、`node_modules/`、`package-lock.json`
- ❌ 关闭 `contextIsolation`、开启 `nodeIntegration`
- ❌ 渲染进程直接 `require` Node / Electron 模块
- ❌ 引入 TypeScript、添加 `"type": "module"`、更换包管理器而不经确认
- ❌ 放宽 CSP、写入密钥或本机绝对路径
- ❌ 无关重构、全量格式化、批量改名

## 8. 文档同步

以下变化必须同步落到本目录，否则视为改动未完成：

| 变化 | 需更新 |
| --- | --- |
| 新增 / 删除 / 移动目录或文件 | `architecture.md` 第 2 节目录地图 |
| 新增 / 改名 IPC 通道 | `rules.md` 第 4 节 + `architecture.md` 第 4 节 + `conventions.md` 第 5 节 |
| 新增依赖、脚本、别名 | `rules.md` 第 1 / 5 节、`conventions.md` 对应段落 |
| 修改格式化 / ESLint / 构建 / 打包配置 | `conventions.md` 或 `architecture.md`，并在 `README.md` 扫描基线注记 |
