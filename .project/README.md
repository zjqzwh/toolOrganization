# .project — 项目规则索引

本目录是 `tool` 项目的规则中心，供人或 AI 在**改动代码前后**查阅。所有条目来自对当前仓库的实际扫描，不是通用模板。

## 扫描基线

- **扫描时间**：2026-11-27 13:26（Asia/Shanghai）
- **扫描方式**：只读（目录列举、按名/按内容检索、逐文件读取），未执行任何命令
- **扫描范围**：仓库源码文件（不含 `node_modules/`、`interpreter/` 等第三方内容）
- **构建产物现状**：`out/` 仅有 `main/index.js`、`preload/index.js`，**缺 `renderer/`**（旧模板产物，未含本次界面）
- **最近变更**：2026-11-27 工具管理界面（左文件夹树 / 右工具列表带**类型 SVG 图标** / 右侧「新建工具」弹窗，字段顺序 名称→类型→版本·参数→说明→路径 / 文件夹右键重命名·创建子目录·删除 / 工具区右键添加工具 / 工具右键编辑·打开工具所在目录·删除 / 删除文件夹时子项迁移至父级（弹窗提示目标） / 工具与文件夹均可拖拽排序、新建项追加到末尾 / 右下角工具计数 / 全局搜索 / 所有工具显示运行按钮）；工具分**命令行 / Python / Java / 快捷方式 / 网页**，非网页类型支持**运行参数**（Java 默认 `-jar`）：Python 运行 `python 脚本 参数`、Java 运行 `java 参数 脚本`、快捷方式 `exe 参数`；Python / Java 可选全局或 `interpreter/{python,java}/<版本>`，运行前必须确定版本；运行时临时把所选解释器加入 `PATH`（Python 另设 `PYTHONPATH=tools` 根，Java 另设 `JAVA_HOME`）；`.py` / `.jar` / `.exe` 工具自动归为对应类型；调试用 `tools/hello.py`；顶栏「就绪」右侧**设置**（全局 Python / Java 版本）；浏览不限扩展名；修复重复 id 双选中（v6）；新增 `tools/ping.bat`、`tools/hello.py`，删除 `Versions.vue` 与 `wavy-lines.svg`
- **工具运行**：所有工具行都显示「运行」按钮（缺少 `script` / `url` 时禁用）；「浏览…」不限扩展名，命令行路径可写相对 `tools` 或绝对路径（`tools` 内绝对自动转相对）；**Python 工具**用所选 `python.exe` 打开独立窗口，运行时临时把该版本的 `Scripts` 与解释器目录加到 `PATH` 最前（`pip` 可直接用）、并设置 `PYTHONPATH=tools` 根；**Java 工具**用所选 `java.exe` 打开独立窗口，执行 `java 参数 脚本`（参数默认 `-jar`），运行时临时设置 `PATH=<java bin>` 与 `JAVA_HOME`；**快捷方式**直接启动所选 `.exe`（可带参数，不经 shell / 解释器）；两者版本取工具自身或全局设置（都未设置时点运行会先打开设置引导配置）；`.py` / `.jar` 工具在旧数据迁移时会自动归为对应类型；网页工具用默认浏览器打开
- **打包外显**：`electron-builder.yml` 用 `extraResources` 把 `tools/` 复制到安装目录 `resources/tools`，并从 asar 排除（`!tools/**`），安装后可外部查看/编辑
- **exe 语言改为简体中文（2026-12-01）**：新增 `build/afterPack.cjs` 并在 `electron-builder.yml` 配 `afterPack`，用 `resedit` 把 `tool.exe` 的版本资源语言块与 Translation 表从 en-US(1033) 改写为 zh-CN(2052)，字符串内容不变；electron-builder 无对应配置项
- **安装器中文界面（2026-12-01）**：`nsis.installerLanguages: [zh_CN]` + `nsis.language: '2052'`，安装向导按钮与文案固定为简体中文（只编译 NSIS 的 `SimpChinese`），`setup.exe` 版本资源的语言也随之变成 2052
- **按需解压 tools / interpreter（2026-12-01）**：`build/beforePack.cjs` 用 electron-builder 自带的 7za 把 `tools/`、整个 `interpreter/`（含 `data`）压成 `build/payload/*.7z`（`files` 用 `!build/**` 排除，不进 app 主载荷）；`installer.nsh` 用 `File /oname=` 内嵌这些已压缩包、在需要时才 `Nsis7z::Extract` 解压。快速安装/更新时只把旧目录挪出去再挪回来，**不会写入新内容**；之所以不用 `File /r`，是因为 makensis 有 4 分钟超时、2.7GB 目录用 NSIS 压缩会超时。`npm run build:unpack`/`out` 目录下不会有这两个目录（开发态仍用项目根）
- **安装方式可选 + 更新保留目录（2026-12-01）**：`electron-builder.yml` 改为 `oneClick: false`，`build/installer.nsh` 用 `customPageAfterChangeDir` 插入安装方式单选页：`快速安装/更新框架包`（保留 tools + interpreter + data）、`覆盖解释器`（保留 tools + data）、`覆盖工具`（保留 interpreter + data）、`覆盖全部`（tools、interpreter 与 data 全部用包内内容覆盖）。用户在页面上点「下一步」时按选择把要保留的目录改名到同级 `<安装目录>-preserve`，解压后 `customInstall` 再挪回；静默安装无页面时按「保留全部」处理。`interpreter.7z` 里包含 `data`，所以**首次安装和「覆盖全部」会用包内的 workspace.json / history.json 覆盖**，其余模式保留用户自己的 data
- **运行历史（2026-12-01）**：顶栏设置右侧新增历史图标，点击打开**独立的窗口**（`BrowserWindow`，780×640，同一入口 `?view=history` 挂 `HistoryApp`），列出最近执行过的命令（时间 / 工具名 / 类型 / 命令行）并**实时刷新**（主进程每次追加后推送 `history:changed`）；持久化在 `interpreter/data/history.json`（`{ version: 1, entries }`，最新在前、最多 200 条，运行成功后追加，写失败不影响运行）；IPC 为 `history:list` / `history:open`
- **运行时可「不使用模板」手填参数（2026-12-01）**：`RunParamsDialog` 顶部「使用模板」下拉新增「不使用模板」，选中后改为手填临时参数（参数名 / 参数值 + 网页的「类型」或命令行的「连接方式」，可增删行，无名称），网页按所选类型拼到网址、命令行按所选连接方式拼接（参数名可留空）；开了模板的工具运行前一律先弹该框
- **参数名可留空（2026-12-01）**：Python / Java / 命令行的参数模板允许「参数名」留空，此时只把「参数值」拼在后面（含空格的仍加双引号）；网页的查询 / 哈希参数仍必须有参数名
- **设置里可用所选版本开终端（2026-12-01）**：`SettingsDialog` 每个版本下拉右侧的「运行」按钮，用当前选中的版本打开 cmd 窗口并打印版本号（Python `python.exe --version`、Java `java.exe -version`，`/k` 保持窗口，环境变量与运行工具时一致）；新 IPC `interpreter:open-shell`，未选版本时禁用
- **类别不再按扩展名自动纠正（2026-12-01）**：`.py` / `.jar` 的自动归类只发生在旧数据迁移时；弹窗里点「浏览…」选文件会按扩展名切换下拉框，但**保存时以用户选定的类型为准**，`.exe` 也不再转「快捷方式」
- **命令行支持 exe 与参数模板（2026-12-01，`version: 13`）**：`.exe` 不再自动转成「快捷方式」，命令行类型可直接指定 `XX.exe`；参数模板对命令行同样开启（连接方式 空格 / 等号），命令为 `<exe 或脚本> <基本信息参数> <模板参数>`；「快捷方式」类型仍保留（直接 `spawn` 启动、无模板）
- **Java 参数模板（2026-12-01，`version: 13`）**：参数模板对 Java 工具同样开启，参数行与 Python 一致（名称 / 参数名 / 连接方式 / 参数值 / 启动时重新自定义）；命令为 `java.exe <基本信息参数> <jar> <模板参数>`，模板参数以 `extraArgs` 排在 jar 之后，避免被当成 JVM 选项
- **Python 参数模板（2026-12-01，`version: 13`）**：参数模板页签对 Python 工具同样可用（不再置灰），参数行字段为 名称 / 参数名 / 连接方式（空格 `key value` / 等号 `key=value`）/ 参数值 / 启动时重新自定义；运行命令为 `python.exe <脚本> <基本信息运行参数> <模板参数>`，**横杠需用户自己在参数名里输入**，程序不自动补 `-`；多模板、设为默认、未保存提示、运行时切换等行为与网页一致
- **网页参数模板（2026-12-01，`version: 12`，历史条目）**：`EntryDialog` 的「参数模板」页签（仅网页类型可用）支持**多份命名模板**：顶部下拉切换 + 「新建模板」「删除模板」（同一行，新建只输名称、删除二次确认并切到相邻模板）、勾选框「启动时使用模板参数」、内容首行固定「保存 / 设为默认」（保存立即落盘）、只有参数行列表滚动；参数行顺序 名称 → 类型 → 参数名 → 参数值 → 启动时重新自定义（路径参数无参数名），类型分查询（`?k=v`）、路径（值追加到路径末尾）、hash（有 `#:参数名` 占位符就替换，没有自动补 `#k=v`）；未保存修改时切换模板 / 关闭弹窗 / 切回基本信息都会提示；运行时默认使用 `defaultTemplateId` 的模板，弹框里可切换（切换后重置为该模板默认值），勾了「启动时重新自定义」的行可重填并逐行勾选「使用」；`useTemplates` 为 false 时不拼接；`v11 → v12` 迁移把旧的单组参数行包成「默认模板」
- **数据外移（2026-12-01）**：工作区 json 从 `%APPDATA%\tool\workspace.json` 迁到 `interpreter/data/workspace.json`，与 python / java 同层外显、不进 asar，替换后重启生效；首次在新位置启动时自动从旧位置迁移一次（只读旧文件）；启动校验 json，解析或结构非法则改名 `workspace.json_bak`（已存在则追加 `-<时间戳>`）后重建空工作区；**已移除演示数据与 `ping` / `百度` / `hello` 三个示例工具注入逻辑**（原 `PING_SCRIPT` / `HELLO_SCRIPT` / `BAIDU_URL` 常量与 `ensureNetworkTool` / `ensureHelloTool` / `makeId` 一并删除），首次启动只创建空根节点
- **说明**：本次扫描时 `.project/` 不存在，已按当前代码重建

## 文档

| 文件 | 作用 | 何时阅读 |
| --- | --- | --- |
| [rules.md](./rules.md) | **权威规则**：执行边界、目录边界、安全约束、IPC 契约、静态校验清单 | 任何改动前后必读 |
| [architecture.md](./architecture.md) | 进程模型、目录地图、构建管线、IPC 与持久化、调试配置、已知偏差 | 新增模块 / 通道 / 页面时 |
| [conventions.md](./conventions.md) | 格式化、命名、Vue / CSS / IPC 写法范式 | 落笔写代码时 |

## 规则优先级

1. 用户在当前对话中的明确指令
2. [rules.md](./rules.md)
3. [architecture.md](./architecture.md)、[conventions.md](./conventions.md)
4. 仓库现有配置： `.prettierrc.yaml`、`.editorconfig`、`eslint.config.mjs`、`electron.vite.config.mjs`
5. 脚手架默认约定

冲突时取高优先级，并在改动说明中指出冲突点，不要自行二选一。

## 项目快照

- **名称**：`tool` — Electron + Vue 3 桌面应用，`electron-vite` 脚手架，尚未改造业务
- **语言**：纯 JavaScript，无 TypeScript、无 `tsconfig.json`
- **包管理**：npm（存在 `package-lock.json`；`pnpm-lock.yaml` 仅出现在忽略规则中）
- **三进程**：`main` / `preload` / `renderer`，由 `electron.vite.config.mjs` 分别构建
- **生产入口**：`out/main/index.js`（`package.json#main`）
- **业务代码现状**：工具管理界面 —— 左侧递归文件夹树、右侧当前文件夹的工具列表；数据经 `interpreter/data/workspace.json`（`version: 10`）持久化，首次启动为空工作区（无演示工具）
- **组件结构**：`DirectoryTree`（文件夹树）/ `DirectoryPanel`（工具列表）/ `FileItem`（工具条目）/ `EntryDialog`（新建·编辑弹窗）/ `SettingsDialog`（设置：Python / Java 版本）+ `stores/workspace.js`
- **测试**：无测试框架、无测试脚本、无 CI

## 如何重新扫描（只读）

不执行命令即可完成一次全量核对：

1. `glob "src/**/*"`、`glob "*"`（按修改时间排序）拿到文件清单
2. `read` 逐个读取配置与源码，确认与本文档一致
3. `grep` 校验关键字（如 IPC 通道名、`window.api` 暴露面、CSP 字段）三端是否对齐
4. 有出入则更新 `architecture.md` / `conventions.md`；规则本身变化才动 `rules.md`

## 维护

- 新增目录、入口、IPC 通道、依赖或脚本时，同步更新对应文档。
- 规则文档不参与运行逻辑。注意 `.project/` 目前**未**在 `electron-builder.yml#files` 中排除，默认会随安装包发布；如需排除，需用户确认后再加 `'!**/.project/*'`。
