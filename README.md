# tool

工具管理桌面应用：把常用的脚本、程序、网页收进一个可分类、可搜索的列表，点一下就能运行。

基于 Electron 44 + Vue 3 + electron-vite，纯 JavaScript（无 TypeScript）。运行时面向 Windows。

---

## 功能

- **文件夹 + 工具**：左侧递归文件夹树，右侧当前文件夹的工具列表；支持新建、重命名、删除、拖拽排序、右键菜单、全局搜索。
- **五类工具**：命令行、Python、Java、快捷方式、网页，各自有对应的图标与运行方式。
- **参数模板**：网页 / Python / Java / 命令行工具可配置多份命名模板，运行时选择模板、逐项勾选是否使用，临时参数也可以直接手填。
- **运行历史**：独立窗口实时显示最近执行过的命令（时间、工具名、类型、命令行），保存在数据目录。
- **解释器设置**：选择全局 Python / Java 版本，或直接用所选版本开一个终端并打印版本号。

## 工具类型与运行方式

| 类型 | 运行方式 | 参数模板 |
| --- | --- | --- |
| 命令行 | `cmd /c start "" cmd.exe /k <脚本> <参数>`，窗口执行完不退出 | 支持（连接方式：空格 / 等号） |
| Python | 用 `interpreter/python/<版本>/python.exe` 打开独立窗口执行脚本 | 支持（同上） |
| Java | 用 `interpreter/java/<版本>/bin/java.exe` 执行 `<参数> <jar>`，模板参数排在 jar 之后 | 支持（同上） |
| 快捷方式 | 直接 `spawn` 指定程序（`.exe` / `.bat` / `.cmd`） | 不支持 |
| 网页 | 主进程校验后交给默认浏览器打开，可拼接查询串 / 路径 / hash 参数 | 支持（类型：查询 / 路径 / 哈希） |

补充说明：

- 命令行、Python、Java、快捷方式**仅支持 Windows**；
- 模板里的「横杠」需要自己写进参数名（程序不会自动补 `-`）；参数名留空时只拼参数值；
- 工具指向 `.py` / `.jar` 时，只在**旧数据迁移**时自动归类；保存时以你选的类型为准。

## 快速开始

```bash
npm install
npm run dev        # 开发（HMR）
npm run build      # 只构建到 out/
npm run build:win  # 构建并打 Windows 安装包
npm run start      # 预览构建产物
```

`tools/`（工具脚本）和 `interpreter/`（Python / Java 解释器）**不在仓库里**，需要自己放入项目根目录：

```
tools/                       # 工具脚本，可含子目录
interpreter/python/<版本>/   # 含 python.exe
interpreter/java/<版本>/     # 含 bin/java.exe
interpreter/data/            # 工作区数据，首次启动自动创建
```

## 数据位置

| 运行方式 | 数据文件 |
| --- | --- |
| 开发 / 未打包 | `<项目根>/interpreter/data/workspace.json` |
| 安装版 | `<安装目录>/resources/interpreter/data/workspace.json` |

- `workspace.json` 保存文件夹树、工具配置与设置，`version: 13`；`history.json` 保存运行历史（最多 200 条）。
- 旧版 `%APPDATA%\tool\workspace.json` 只在新位置没有数据时被读取一次做迁移。
- JSON 解析或结构非法时，会改名为 `workspace.json_bak`（已存在则追加时间戳）后重建空工作区。
- 数据目录与解释器同级，安装后可直接替换其中的 json，重启生效。

## 打包（Windows）

- `beforePack` 用 7za 把 `tools/`、`interpreter/`（含 data）预压成 `build/payload/*.7z`，**不进入 app 主载荷**；
- `installer.nsh` 在安装向导里插入「选择安装方式」页：

| 方式 | tools | interpreter | data |
| --- | --- | --- | --- |
| 快速安装 / 更新框架包 | 保留 | 保留 | 保留用户数据 |
| 全新安装：覆盖解释器 | 保留 | 用包内覆盖 | 保留用户数据 |
| 全新安装：覆盖工具 | 用包内覆盖 | 保留 | 保留用户数据 |
| 全新安装：覆盖全部 | 用包内覆盖 | 用包内覆盖 | 用包内覆盖 |

- 安装器界面固定简体中文（NSIS `SimpChinese`），`tool.exe` 与 `setup.exe` 的版本资源语言都是 2052；
- 安装包体积主要是 `tools` + `interpreter` 的压缩包，构建时预压缩需要几分钟。

## 已知限制

- 无自动化测试、无 CI，正确性依赖静态核对；
- `sandbox: false`、`contextIsolation` 依赖 Electron 默认值；
- 装到 `Program Files` 时普通用户对 `resources/interpreter/data` 只读，保存工作区会失败，建议按用户安装；
- `electron-updater` 已安装但主进程未接入，自动更新实际未生效。

## 开发约定

改动前后的硬性规则、目录边界、IPC 契约与静态校验清单见 [`.project/rules.md`](.project/rules.md)，架构与代码规范分别在 [`.project/architecture.md`](.project/architecture.md)、[`.project/conventions.md`](.project/conventions.md)。

其中最重要的一条：**改完代码不执行构建 / 打包 / lint / format，也不启动应用**，正确性靠阅读代码判断；执行任何命令前先取得同意。
