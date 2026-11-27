# 架构与目录地图

> 描述**现状**，不是目标架构。改动结构后请同步更新本文件。

## 1. 进程模型

```
main（Node.js）  src/main/index.js
  ├─ app.whenReady → createWindow()
  ├─ BrowserWindow(1100×720, show:false → ready-to-show 后显示, autoHideMenuBar)
  ├─ ipcMain.handle('workspace:load' | 'workspace:save') → workspace.json 读写
  ├─ ipcMain.handle('history:list' | 'history:open') → history.json 读取 / 打开历史窗口
  ├─ createHistoryWindow() → 第二个 BrowserWindow（780×640，同一入口 ?view=history）
  └─ webContents.setWindowOpenHandler → shell.openExternal + deny

preload  src/preload/index.js
  ├─ contextBridge.exposeInMainWorld('electron', electronAPI)
  └─ contextBridge.exposeInMainWorld('api', { loadWorkspace, saveWorkspace, runTool, ... })

renderer  src/renderer/**
  ├─ main.js：`?view=history` → HistoryApp.vue，否则 App.vue
  ├─ App.vue → DirectoryTree / DirectoryPanel → FileItem
  └─ stores/workspace.js 经 window.api 读写工作区与历史
```

- `contextIsolation` 默认开启，`sandbox: false`（见 `src/main/index.js` 的 `webPreferences`）。
- 渲染进程**不直接**接触 Node / Electron 模块，只经 preload 暴露的两个全局对象。
- 加载策略：开发态 `is.dev && process.env['ELECTRON_RENDERER_URL']` 走 dev server（HMR）；生产态 `loadFile(join(__dirname, '../renderer/index.html'))`。
- 窗口 1100×720（最小 900×560），`show: false`，`ready-to-show` 后再显示。
- 仅 Linux 注入窗口图标（`process.platform === 'linux'` 时 `icon`）。

## 2. 目录地图

```
tool/
├─ .project/                    项目规则（本目录，不参与运行）
├─ .vscode/
│  ├─ extensions.json           推荐插件：dbaeumer.vscode-eslint
│  ├─ launch.json               调试配置（见第 7 节）
│  └─ settings.json             各语言默认格式化器 = Prettier
├─ build/                       electron-builder 资源
│  ├─ icon.icns / icon.ico / icon.png
│  └─ entitlements.mac.plist    macOS 签名权限（allow-jit / unsigned-executable-memory / dyld-env）
├─ resources/                   运行时资源：icon.png（asarUnpack，主进程用 ?asset 引入）
├─ tools/                       可执行工具脚本与第三方工具（开发态在项目根；打包后外显到 resources/tools）
├─ interpreter/                 解释器与数据目录（打包后外显到 resources/interpreter）
│  ├─ python/                   Python 版本（如 python-3.14.10/，含 python.exe）
│  ├─ java/                     Java 版本（如 Java_11_win/，含 bin/java.exe）
│  └─ data/                     工作区数据（workspace.json）与运行历史（history.json）
├─ out/                         构建产物（勿手改）
│  ├─ main/index.js
│  └─ preload/index.js          ⚠️ 旧模板产物，未包含本次界面（勿据此判断当前行为）
├─ src/
│  ├─ main/index.js             主进程：窗口、生命周期、workspace.json 读写 IPC
│  ├─ preload/index.js          预加载：contextBridge 暴露 window.electron / window.api
│  └─ renderer/
│     ├─ index.html             渲染进程 HTML 入口（含 CSP meta）
│     └─ src/
│        ├─ main.js             Vue 挂载：`?view=history` 挂 HistoryApp，否则挂 App
│        ├─ App.vue             外壳：顶栏（搜索 / 状态 / 设置 / 运行历史）+ 左文件夹栏 + 右工具列表
│        ├─ HistoryApp.vue      独立的运行历史窗口视图（时间、工具名、类型、命令行，实时刷新）
│        ├─ components/
│        │  ├─ DirectoryTree.vue    递归文件夹树（只渲染文件夹，展开 / 选中）
│        │  ├─ DirectoryPanel.vue   右侧：面包屑 / 新建工具 / 工具列表（名称·类型·说明·更新时间·运行）/ 右下角计数
│        │  ├─ FileItem.vue         工具条目（类型 SVG 图标、名称、说明、更新时间、运行按钮）
│        │  ├─ EntryDialog.vue      新建 / 编辑弹窗（「基本信息 / 参数模板」两个页签；名称、类型、说明、路径 / 网址；参数模板可增删行）
│        │  ├─ RunParamsDialog.vue  运行网页工具时的参数弹框（可切换模板；名称、参数名、类型标签、参数值输入框、「使用」复选框）
│        │  └─ SettingsDialog.vue   设置弹窗（Python / Java 版本，来自 interpreter；右侧「运行」开终端并打印版本号）
│        ├─ stores/
│        │  └─ workspace.js     工作区状态、查找、新建文件夹、防抖保存
│        └─ assets/             main.css（布局与组件样式）、base.css（变量 / 重置）
│                               类型图标：command.svg / python.svg / java.svg / shortcut.svg / web.svg（同风格单色，CSS mask 着色）
│                               electron.svg（顶栏 logo）
├─ electron.vite.config.mjs     main / preload / renderer 三段构建 + @renderer 别名
├─ electron-builder.yml         打包配置
├─ dev-app-update.yml           自动更新配置（当前未被主进程使用）
├─ package.json                 脚本、依赖、main 入口
├─ package-lock.json            npm 锁文件（勿手改）
├─ eslint.config.mjs            ESLint flat config
├─ .prettierrc.yaml / .prettierignore
├─ .editorconfig                编辑器基础约定
├─ .npmrc                       Electron / builder 国内镜像
├─ .gitignore                   node_modules / dist / out / .eslintcache / *.log*
└─ README.md                    项目说明（功能、运行方式、数据位置、打包与已知限制）
```

## 3. 构建管线

```
src/main/index.js ─────────┐
src/preload/index.js ──────┼─ electron-vite build ──►  out/main/index.js
src/renderer/index.html ───┘                            out/preload/index.js
                                                        out/renderer/index.html + assets
```

- `main`、`preload` 由 Vite（Rollup）构建为 CJS；`renderer` 按普通 Web 应用构建（入口 `src/renderer/index.html`）。
- `package.json#main = "./out/main/index.js"`：生产运行时由此启动。
- `?asset` 后缀（如 `import icon from '../../resources/icon.png?asset'`）由 electron-vite 复制资源并返回运行时路径；只用于主进程 / preload。
- 开发态（`npm run dev`）中 main、preload 监听重建，renderer 走 Vite dev server + HMR。
- 产物全部落在 `out/`，禁止手改；`out/` 已被 `.gitignore` 忽略。

## 4. IPC 与数据持久化

| 通道 | 类型 | 实现位置 |
| --- | --- | --- |
| `workspace:load` | `invoke` → 返回工作区对象 | `src/main/index.js` 的 `loadWorkspace()` |
| `workspace:save` | `invoke` → 写入后返回 `{ ok, savedAt }` | `src/main/index.js` 的 `saveWorkspace()` |
| `tool:run` | `invoke` → 按 `kind` 运行（网页开浏览器 / 命令行开 cmd），返回 `{ ok }` | `src/main/index.js` 的 `runTool()` |
| `tool:pick-script` | `invoke` → 打开文件对话框，返回 `{ script }`（相对 `tools`） | `src/main/index.js` 的 `pickToolScript()` |
| `tool:reveal-dir` | `invoke` → 在资源管理器中定位工具的脚本文件（无脚本时打开 `tools` 根） | `src/main/index.js` 的 `revealToolDir()` |
| `tool:inspect-script` | `invoke` → 校验路径并归一，返回 `{ script }`（`tools` 内绝对路径转相对） | `src/main/index.js` 的 `inspectScript()` |
| `interpreter:list` | `invoke` → 返回 `{ root, python, java }`（`interpreter/{python,java}` 下的版本目录） | `src/main/index.js` 的 `listInterpreters()` |
| `history:list` | `invoke` → 返回 `history.json` 里的执行记录数组 | `src/main/index.js` 的 `readHistory()` |
| `history:open` | `invoke` → 打开 / 聚焦独立的运行历史窗口（同一入口 `?view=history`） | `src/main/index.js` 的 `createHistoryWindow()` |
| `interpreter:open-shell` | `invoke` → 按 `{ kind, version }` 打开终端并打印版本号 | `src/main/index.js` 的 `openInterpreterShell()` |

渲染链路：

```
stores/workspace.js
  └─ api.loadWorkspace() / api.saveWorkspace(data)          // window.api
       └─ preload: ipcRenderer.invoke('workspace:load' | 'workspace:save')
            └─ main: ipcMain.handle → 读写 workspace.json
```

- 数据文件：`interpreter/data/workspace.json`（开发态 `<项目根>/interpreter/data/workspace.json`，打包后 `resources/interpreter/data/workspace.json`），与解释器一起外显、不进 asar，替换后重启即生效；旧版 `%APPDATA%\tool\workspace.json` 只在新位置没有数据时被迁移一次（只读旧文件，不删除）。
- 运行历史：同目录的 `interpreter/data/history.json`，格式 `{ version: 1, entries: [{ at, name, kind, detail }] }`（最新在前，最多 200 条）；主进程在各 `runTool` 分支成功后 `appendHistory()` 追加（写失败静默忽略，不影响运行），写完立即 `webContents.send('history:changed', entries)` 推给历史窗口；历史窗口是独立的 `BrowserWindow`（780×640，`?view=history` 挂 `HistoryApp`），打开时用 `history:list` 拉一次、之后靠 `history:changed` 实时刷新。
- 数据结构（`version: 13`）：`{ version, selectedId, root, settings }`；`root` 为文件夹节点，子节点内嵌在 `children`；文件夹 `{ id, name, type: 'folder', expanded, children }`，工具 `{ id, name, type: 'tool', kind: 'command' | 'python' | 'java' | 'shortcut' | 'web', description, args?, updatedAt, script?, python?, java?, url?, useTemplates?, templates?, defaultTemplateId? }`；`templates` 为多份命名模板 `[{ id, name, rows }]`，每行 `{ name, key, value, type: 'query' | 'path' | 'hash', join: 'space' | 'equals', customize }`（`type` 仅网页用、`path` 行不存 `key`；`join` 供 Python / Java / 命令行用）；`defaultTemplateId` 必须命中 `templates`，否则退回第一份；`useTemplates` / `templates` / `defaultTemplateId` 存在于网页、Python、Java 与命令行工具，快捷方式没有。
- `args` 为运行参数（非网页类型）；默认值：Java `-jar`，其余空字符串；参数串支持双引号 / 单引号包裹，运行时按空格拆分。
- `kind` 归一：**只在旧数据迁移时**把指向 `.py` 的工具归为 `python`、`.jar` 归为 `java`（`normalizePythonScripts` / `normalizeJavaArchives`），避免历史数据走系统关联用错解释器；**保存时不再按扩展名改类别**，类型完全以用户选定为准。扩展名自动切换只发生在弹窗里点「浏览…」选文件那一步（`App.browseScript`），`.exe` 不再转「快捷方式」，命令行类型可以直接指定 exe（仍可手动选「快捷方式」以获得直接 `spawn` 的启动方式）。
- **节点 id 全局唯一**：新建时用 `crypto.randomUUID()`；加载旧数据时 `ensureUniqueIds()` 给重复 id 重新分配；保存时 `hasDuplicateIds()` 直接拒绝，避免「选中一个却高亮两个」。
- 命令行工具用 `script`；**Python 工具**用 `script` + `python`（`interpreter/python/<版本>` 的目录名）；**Java 工具**用 `script` + `java`（`interpreter/java/<版本>` 的目录名）；**快捷方式**用 `script` 指向 `.exe`（也可选其他可执行文件），直接启动不经解释器；网页工具用 `url`；字段按类型互斥，切换类型时 store 会清掉其他字段。
- `script` **不限制扩展名**：可写相对 `tools` 的路径或绝对路径，只要求文件真实存在；保存时经 `tool:inspect-script` 校验并归一（`tools` 内绝对路径 → 相对）。
- Python 运行链路：点击运行先检查版本——工具自身 `python` 为空且设置里也没有全局版本时，不发起运行，直接打开设置弹窗并提示先选全局版本；版本就绪后 `runTool` 取 `tool.python || settings.python`，主进程校验版本名（仅字母数字 `._-`）→ `interpreter/python/<版本>/python.exe` 必须存在 → 在独立 cmd 窗口执行 `python.exe <脚本> <参数>`（`start "" cmd /k ...`，不等待、不捕获）。运行前为**该次进程临时**注入 `PATH=<版本>/Scripts;<版本>;<原有 PATH>` 与 `PYTHONPATH=<tools 根>`（已有值保留在后），cwd 设为脚本所在目录，不修改系统环境——因此窗口里的 `python` / `pip` 指向所选版本，脚本内 `import` 也能引到 `tools` 下的共享模块。工具行 tooltip 会显示将使用「全局 Python x.y」还是「Python x.y」。
- Java 运行链路：同样先校验版本（`tool.java || settings.java`，都空则打开设置），主进程校验版本名 → `interpreter/java/<版本>/bin/java.exe`（兼容 `<版本>/java.exe`）必须存在、脚本必须存在；执行 `java.exe <参数> <脚本>`，参数默认 `-jar`（即 `java -jar app.jar`）；运行时临时注入 `PATH=<java bin>` 与 `JAVA_HOME`，cwd 为脚本所在目录；不等待、不捕获。
- 快捷方式运行链路：校验文件存在且是文件后，直接 `spawn(<exe>, <参数>)`（`detached` + `stdio: ignore` + `unref`，cwd 为程序所在目录）；`.bat/.cmd` 则 `cmd /c start` 并追加参数；不经 cmd / 解释器，也不等待进程。
- 命令行工具执行：一律用 `cmd /c start "" cmd.exe /k <脚本> <参数>` 打开独立窗口，**执行完窗口保持打开**（不会自动退出），方便查看输出；网页类型无运行参数。
- 运行链路：`FileItem` 运行按钮 → `App.handleRun` → `stores/workspace.js#runTool` → `window.api.runTool(target)` → 主进程 `tool:run`；`target` 为 `{ kind: 'web', url }`、`{ kind: 'python', script, python }`、`{ kind: 'java', script, java }` 或 `{ kind: 'command', script }`。
- 网页参数模板链路：网页工具 `useTemplates` 为 true 时，`App.handleRun` 一律打开 `RunParamsDialog`（初始选中 `defaultTemplateId`）；弹框顶部「使用模板」下拉除各模板外还有「不使用模板」，选中后手填临时参数（参数名 / 参数值 / 类型），确认时 `templateId === ''` → `composeAdhocWebUrl(tool, custom)`（内部把临时行包成一份临时模板再走 `composeWebUrl`，因此 `query` / `path` / `hash` 规则完全一致）；选模板则走 `composeWebUrl`。模板行三种 `type`：`query` 追加 `?k=v&k=v`（`encodeURIComponent`，已有 `?` 用 `&`、保留 `#hash`）；`path` 只看参数值、追加到路径末尾（查询串与 hash 之前，不需要参数名）；`hash` 优先替换 `#:key` 占位符，没有占位符则自动补 `#k=v`（hash 已有内容时用 `&` 续接）；`useTemplates` 为 false 时走原网址，不拼接。
- Python / Java / 命令行参数模板链路：`useTemplates` 为 true 时同样先弹 `RunParamsDialog`（标签显示连接方式）；选「不使用模板」时用手填临时参数（参数名 / 参数值 / 连接方式），`composeAdhocArgs(custom)` 同样包成临时模板走 `composeArgs`（空格 / 等号、参数名留空只拼值）；选模板时 `composeArgs(tool, templateId, overrides, skipped)` 把每行拼成 `参数名 + (空格 | 等号) + 参数值`（**横杠由用户在参数名里自己写，程序不补 `-`**，含空格的值加双引号，**参数名留空时只拼参数值**）。Python 用 `mergeArgs(tool.args, 模板片段)` 并入 `args`，主进程 `python.exe <脚本> <参数>`；Java 通过 `extraArgs` 传给主进程，命令为 `java.exe <基本信息参数> <jar> <模板参数>`；命令行同样并入 `args`（主进程统一走 `cmd /c start "" cmd.exe /k ...`，窗口不自动退出）。
- 模板编辑链路：`EntryDialog`「参数模板」页签里，下拉框切换模板（`switchTemplate`，未保存先确认），「新建模板」弹内嵌小框只输名称、「删除模板」与它同一行（二次确认，删完切到相邻模板、默认模板被删时回到第一份，删除立即 `emit('saveTemplates')` 落盘），内容首行的「保存」把当前草稿写回模板并 `emit('saveTemplates')` → `App.handleSaveTemplates` → `updateToolTemplates` **立即落盘**（新建工具尚未落库，只留在弹窗内）；「设为默认」提交草稿并更新 `defaultTemplateId`。`dirty` 为草稿与已保存内容不一致，切换模板 / 关闭弹窗 / 切回「基本信息」都会先弹「未保存的修改」确认；`Esc` 由弹窗自己监听并 `stopImmediatePropagation`，App 不再代为关闭。页签对网页、Python、Java 与命令行可用：网页行显示「类型」，其余显示「连接方式」。
- 网页工具：主进程 `new URL()` 校验后 `shell.openExternal(url)`，用默认浏览器打开；仅接受 `http:` / `https:`。
- 「浏览…」交给系统文件对话框，默认定位 `tools`，**不过滤扩展名**；选中后必须位于 `tools` 内，返回相对路径。
- 路径校验：保存前 `tool:inspect-script` 检查文件是否存在、相对路径不越界，并返回归一后的 `script`（`tools` 内绝对路径 → 相对路径）；校验失败弹窗保持打开、顶栏报错。
- 执行校验：绝对路径按原路径使用，相对路径解析到 `tools` 根；必须存在且是文件（不再限制后缀）。
- 执行方式：命令行工具统一 `spawn('cmd.exe', ['/c', 'start', '', 'cmd.exe', '/k', 脚本, ...参数])`，在独立控制台窗口运行且窗口常驻；不等待、不捕获输出。
- 脚本目录解析：开发态 `<项目根>/tools`；打包后 `process.resourcesPath/tools`（由安装器从 `build/payload/tools` 解压到 `resources/tools`，不在 asar 内）。
- 解释器目录解析：开发态 `<项目根>/interpreter`，打包后 `process.resourcesPath/interpreter`（同样由安装器按安装方式解压，不在 asar 内）。
- 工作目录由系统决定（通常是应用进程目录），脚本内定位自身目录请用 `%~dp0`（如 `cd /d "%~dp0"`）。
- 脚本命名注意：`tools/ping.bat` 与系统命令 `ping` 同名，脚本内必须写 `ping.exe 127.0.0.1`；写裸 `ping` 会被 cmd 解析为当前目录的 `ping.bat` 自身并自递归。
- 数据迁移：v2 ~ v12 自动升级到 v13（`script` 归一、工具补 `kind`、补 `args` 默认值、`.py` → Python、`.jar` → Java、修复重复 id、网页 / Python 工具补 `useTemplates` / `defaultTemplateId` / 参数行 `join`，v11 的「参数行数组」包成一份「默认模板」）；无法识别版本按损坏处理（改名 `workspace.json_bak` 后重建空工作区）。
- 首次启动写入空工作区（`createEmptyWorkspace()`，只有根节点「我的工具」，不含任何演示工具）；文件损坏、结构非法或版本无法识别时重命名为 `workspace.json_bak`（若已存在则追加 `-<时间戳>`）后重建空工作区。
- 写入用「临时文件 + rename」原子替换，并限制 5 MB。
- 渲染侧保存为 250 ms 防抖 + 串行队列；状态显示在顶栏（保存中 / 已保存 / 失败）。
- 组件不直接调用 `ipcRenderer`：数据操作集中在 store，组件只接收 props 并 emit 事件。
- 交互约束（store 内校验）：重命名仅限文件夹且不能改根节点；移动禁止拖入自身或自身子孙、禁止拖回当前父级；重名自动追加 ` (2)` 后缀；移动后目标文件夹自动展开并选中被移动节点。
- 删除：文件夹删除**不级联**——其中的工具与子文件夹迁移到父文件夹（同名自动加后缀，父级自动展开），确认弹窗显示「其中的 N 项工具 / 子文件夹将迁移至「父文件夹名」」；根节点不可删除；删除后若当前选中项消失则回退到父文件夹。
- 新建顺序：新建的文件夹与工具一律**追加到所在文件夹的末尾**（`push`），不再插到最前。
- 拖拽排序：右侧工具行可互相拖动，左侧文件夹行也支持拖拽排序。悬停在行的**上 / 下 25%** 显示插入线（同层或跨层插到目标前/后），悬停在**中间**则表示拖入该文件夹；`store.moveNode` 校验循环引用并保存。工具排序（同目录）走 `store.reorderNode`。
- 设置：顶栏「就绪」右侧的齿轮按钮打开 `SettingsDialog`，可设置 Python / Java 版本（选项来自 `interpreter:list`，即 `interpreter/{python,java}/<版本>/`，`刷新列表` 重新扫描）；结果写入工作区 `settings.python` / `settings.java` 并随 `workspace:save` 持久化。每个版本下拉右侧的「运行」按钮（未选版本时禁用）经 `interpreter:open-shell` 用所选版本打开 cmd 窗口并打印版本号（Python `python.exe --version`、Java `java.exe -version`，窗口用 `/k` 保持），环境与运行工具时一致（Python 注入 `PATH` / `PYTHONPATH`，Java 注入 `PATH` / `JAVA_HOME`）。
- 新建 / 编辑统一走 `EntryDialog` 弹窗，弹窗顶部为「基本信息 / 参数模板」两个页签（参数模板的完整交互见下文「模板编辑链路」，对网页 / Python / Java / 命令行开放）；「基本信息」里的字段顺序：名称、类型（**下拉框**：命令行 / Python / Java / 快捷方式 / 网页，选项集中在 `toolKinds`）→ **Python / Java 版本下拉（全局或具体版本）与运行参数（紧跟在类型下方，网页类型不显示运行参数）** → 说明 → 工具目录（可「浏览…」）或网址：
  - 命令行：工具目录为相对 `tools` 的脚本路径，可手输；点「浏览…」经 `tool:pick-script` 打开文件对话框，只接受 `tools` 内文件并返回相对路径；
  - 网页：填具体网址（如 `https://www.baidu.com`），提交时 store 自动补全 `https://` 前缀；
  - 右侧面板「新建工具」→ 建在当前文件夹；
  - 工具区空白处右键「添加工具」→ 建在当前文件夹；
  - 文件夹右键「创建子目录」→ 建在该文件夹；根节点右键仅保留「创建子目录」（不可改名 / 删除）；
  - 工具右键「编辑」→ 修改名称 / 类型 / 说明 / 路径并刷新 `updatedAt`；
  - 工具右键「打开工具所在目录」→ `tool:reveal-dir` 在资源管理器中定位脚本（网页或无脚本工具打开 `tools` 根）。
- 所有工具行都有「运行」按钮（未配置 `script` 时禁用）；工具数量显示在右侧面板**右下角**。
- 删除：右键文件夹 / 工具 → 删除（二次确认），复用 `removeNode`（文件夹子项迁移到父级，工具直接移除）。
- 全局搜索：顶部搜索框经 `App` 的 computed 调 `store.searchTools(query)` 遍历整棵树，按名称 / 说明匹配，结果带文件夹路径；结果行可直接运行或右键删除；点击结果会清空搜索并定位到该工具所在文件夹。

## 5. 打包与发布

`electron-builder.yml` 要点：

- `appId: com.electron.app`、`productName: tool`、`executableName: tool`
- `files` 排除：`.vscode/*`、`src/*`、`electron.vite.config.*`、`eslint.config.mjs`、`.prettierignore`、`.prettierrc.yaml`、`dev-app-update.yml`、`README.md`、`.env*`、`.npmrc`、`pnpm-lock.yaml`、`tools/**`、`interpreter/**` 等
- `beforePack: build/beforePack.cjs`：用 electron-builder 自带的 7za（`-mx=3 -mmt`）把 `tools/`、整个 `interpreter/`（**含 `data`**）各压成 `build/payload/*.7z`，每步都有 `[payload]` 日志；**不再使用 `File /r`**——makensis 有 4 分钟超时，2.7GB 目录用 NSIS 的 zlib 压缩会超时，预压缩后 NSIS 只原样内嵌。压缩要几分钟，中断会让 7za 报 `Break signaled`
- 安装器按安装方式解压：`tools`、`interpreter` **不在 app 主载荷里**，`.7z` 由 `File /oname=` 内嵌（关闭 NSIS 压缩），`customInstall` 里只在目录缺失（首次安装 / 本次选择覆盖）时才用 `Nsis7z::Extract` 解压到 `$PLUGINSDIR` 再展开到 `resources`——快速安装/更新不会写入这两个目录，只把旧内容挪出去再挪回来；新装由应用创建空 data
- `afterPack: build/afterPack.cjs`：用 `resedit` 把打包出的 `tool.exe` 的 RT_VERSION 语言块与 Translation 表重写为 zh-CN（2052 / Unicode 1200），保留原有字符串；electron-builder 本身没有改版本资源语言的选项（`util/resEdit.js` 固定沿用 electron.exe 的 en-US 1033）
- `nsis.oneClick: false`：需要「选择安装方式」页，改用辅助安装器（含安装范围 / 目录 / 我们的自定义页）
- `nsis.installerLanguages: [zh_CN]` + `language: '2052'`：安装器界面只编译简体中文（NSIS 的 `SimpChinese`），同时把 setup.exe 版本资源的语言设为 2052；默认多语言安装器会按系统语言显示，这里固定为中文
- `nsis.include: build/installer.nsh`：在「选择安装目录」之后插入**安装方式单选页**（`customPageAfterChangeDir` + `nsDialogs`），四种模式写进 `$installChoice`：`framework`（快速安装/更新框架包，保留 tools + interpreter + data）、`interpreter`（覆盖解释器：替换 python/java，保留 tools 与 data）、`tools`（覆盖工具，保留 interpreter + data）、`all`（覆盖全部：tools、interpreter 与 data 全部用包内内容覆盖）。用户点「下一步」时（页面 leave，早于卸载旧版本）按模式把要保留的目录改名挪到安装目录同级 `<安装目录>-preserve`；`customInstall` 先还原备份，再对**仍然缺失**的目录用 `File /oname=` + `Nsis7z::Extract` 从 `build/payload/*.7z` 解压（首次安装 / 本次选择覆盖）。因为 `interpreter.7z` 里带 `data`，**首次安装和「覆盖全部」会把包内的 workspace.json / history.json 铺好**，其余模式只还原用户自己的 data。静默安装（`/S`）无页面，由 `customInit` 按 `framework` 备份。若上次安装中断，下次 `customInit` 会先把 `-preserve` 里的内容还原。**安装器先备份、后提示关闭正在运行的应用**，所以要先退出应用再安装（目录被占用时改名会失败并走新版内容）。卸载仍按默认行为删除安装目录
- `asarUnpack: resources/**`
- Windows：NSIS，产物名 `${name}-${version}-setup.${ext}`，创建桌面快捷方式
- macOS：dmg，`entitlementsInherit: build/entitlements.mac.plist`，`notarize: false`，附相机 / 麦克风 / 文档 / 下载目录用途说明
- Linux：AppImage + snap + deb，`category: Utility`
- `npmRebuild: false`
- `publish.provider: generic`，`url: https://example.com/auto-updates`（占位）
- `electronDownload.mirror: https://npmmirror.com/mirrors/electron/`（配合 `.npmrc`）

`dev-app-update.yml`：同 provider / url，`updaterCacheDirName: tool-updater`。

## 6. 已知偏差与观察（记录，不擅自修）

| # | 现状 | 影响 |
| --- | --- | --- |
| 1 | `appId: com.electron.app` 与主进程 `setAppUserModelId('com.electron')` 不一致 | Windows 通知 / 任务栏归组可能异常 |
| 2 | `electron-updater` 在 `dependencies` 中，但 `src/main` 未引用 | 自动更新实际未生效，`dev-app-update.yml` 空转 |
| 3 | `out/` 可能是**混合产物**（2026-12-02 观察：`out/main`、`out/preload` 为新构建，`out/renderer` 与 `dist/win-unpacked` 仍是旧构建） | 直接用 `out/main` 启动会「新主进程 + 旧界面」，模板等新字段可能被旧渲染层写丢；必须重新构建后再运行 |
| 4 | `.project/` 未在 `electron-builder.yml#files` 排除 | 规则文档会进入安装包 |
| 5 | `README.md` 已按项目实际内容重写（功能 / 数据位置 / 打包说明） | 与代码改动需保持同步，改功能时别忘了它 |
| 6 | 无测试、无 CI、无 `tsconfig.json` | 无法自动回归，只能静态核对 |
| 7 | `sandbox: false` | 降低预加载隔离强度，当前为脚手架默认选择 |
| 8 | `webPreferences` 未显式设置 `contextIsolation` | 依赖 Electron 默认值 `true`；改动需谨慎 |
| 9 | `resources/tools` 位于安装目录；装到 `Program Files` 时普通用户对其只读 | 需要在外部直接改脚本时，把安装目录换到用户可写位置，或改为复制到 `userData/tools` |
| 10 | 工作区数据位于 `resources/interpreter/data/workspace.json`（已从 `userData` 外移）；装到 `Program Files` 时普通用户对该目录只读 | 安装版保存会失败（顶栏报错）；需要可写安装位置，或改回带 fallback 的 `userData` |
| 11 | 更新安装靠 `build/installer.nsh` 备份/还原 `tools`、`interpreter`；备份是同一卷上的改名 | 若目录被占用或跨卷导致改名失败，会退回使用新版随包内容（`DetailPrint` 有提示），用户改动仍可能丢失 |

修以上任一项都视为**配置级改动**，需先说明并获得用户同意。

## 7. 调试配置（`.vscode/launch.json`）

| 配置名 | 类型 | 关键参数 |
| --- | --- | --- |
| Debug Main Process | `node` launch | `runtimeExecutable`: `node_modules/.bin/electron-vite`（Windows 用 `.cmd`），`runtimeArgs`: `["--sourcemap"]`，`env.REMOTE_DEBUGGING_PORT=9222` |
| Debug Renderer Process | `chrome` attach | `port: 9222`，`webRoot: ${workspaceFolder}/src/renderer`，`timeout: 60000` |
| Debug All | compound | 同时启动以上两个 |

- 启动调试 = 启动应用，属于第 0.1 节的“启动 / 调试”，需用户同意后执行。
- 端口 9222 被占用会导致 attach 失败；这是环境问题，不能通过改代码“修复”。
