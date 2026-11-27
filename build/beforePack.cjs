// 构建前用 7za 预压缩 tools / interpreter，供安装器按需解压。
//
// 为什么不用 NSIS 的 `File /r`：makensis 有 4 分钟硬超时（builder-util 的 exec），
// 而这两个目录有 2.7GB，NSIS 的 zlib 压缩（单线程）根本跑不完。
// 这里用 electron-builder 自带的 7za（多线程 LZMA）先压好，NSIS 里只把 .7z
// 原样嵌进安装包（不再压缩），安装时用 Nsis7z 插件解压。
//
// 归档布局：
//   tools.7z        -> tools\...
//   interpreter.7z  -> interpreter\python\...、interpreter\java\...、interpreter\data\...
//
// 注意：压缩 1GB + 1.7GB 需要几分钟，属于正常；期间不要按 Ctrl+C，
// 否则 7za 会以 `Break signaled` 退出。

const { execFile } = require('node:child_process')
const { mkdir, rm, stat } = require('node:fs/promises')
const { join } = require('node:path')
const { promisify } = require('node:util')

const execFileAsync = promisify(execFile)
const MAX_BUFFER = 32 * 1024 * 1024
const COMPRESSION_LEVEL = '3'

async function ensureArchive(sevenZip, cwd, archive, entries, extraArgs = []) {
  const startedAt = Date.now()
  console.log(`[payload] 压缩 ${entries.join(' + ')} -> ${archive}`)

  // -mmt 不带参数：新旧版本 7za 都接受（= 自动多线程）
  const args = [
    'a',
    '-t7z',
    `-mx=${COMPRESSION_LEVEL}`,
    '-mmt',
    '-y',
    archive,
    ...entries,
    ...extraArgs
  ]

  try {
    await execFileAsync(sevenZip, args, {
      cwd,
      maxBuffer: MAX_BUFFER,
      windowsHide: true
    })
  } catch (error) {
    const detail = String(error.stderr || error.stdout || error.message || '').trim()
    throw new Error(
      `7za 压缩 ${entries.join(' + ')} 失败：${detail || '无输出'}\n` +
        '若是 “Break signaled”，说明压缩过程中被中断（Ctrl+C 或进程被终止），请重试并等待完成。'
    )
  }

  const info = await stat(archive)
  if (!info.isFile() || info.size === 0) {
    throw new Error(`生成安装载荷失败：${archive}`)
  }

  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(`[payload] 完成 ${archive}（${(info.size / 1024 / 1024).toFixed(1)} MB，${seconds}s）`)
}

module.exports = async function prepareInstallerPayload(context) {
  const projectDir = context.packager.projectDir
  const payloadDir = join(projectDir, 'build', 'payload')

  // 用 electron-builder 自己的 7za，避免额外依赖；它会复用缓存里的二进制。
  const { getPath7za } = require('app-builder-lib/out/toolsets/7zip')
  const sevenZip = await getPath7za()

  await rm(payloadDir, { recursive: true, force: true })
  await mkdir(payloadDir, { recursive: true })

  await ensureArchive(sevenZip, projectDir, join(payloadDir, 'tools.7z'), ['tools'])

  // 整个 interpreter 目录（含 data）都进载荷：
  // - 首次安装、覆盖全部：解压后带上包里的 data 作为默认数据；
  // - 覆盖解释器：先解压包内 data，随后由安装器用用户原有的 data 覆盖回去；
  // - 覆盖工具 / 快速安装：interpreter 整体保留，完全不碰用户的 data。
  // 只排除运行历史与损坏备份，避免把打包机的历史记录发给别人。
  await ensureArchive(sevenZip, projectDir, join(payloadDir, 'interpreter.7z'), ['interpreter'], [
    '-x!interpreter\\data\\history.json',
    '-x!interpreter\\data\\*_bak*',
    '-x!interpreter\\data\\*.bak-*'
  ])
}
