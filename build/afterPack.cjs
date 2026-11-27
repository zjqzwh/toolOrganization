// 把 app.exe 的版本资源语言改成简体中文（LANGID 2052 / Unicode 1200）。
//
// 背景：electron-builder 写 Windows 版本资源时（app-builder-lib 的 util/resEdit.js）
// 沿用 electron.exe 里已有的语言块（en-US 1033），没有选项可以改，
// 结果 exe「属性 → 详细信息」里的「语言」显示为「英语(美国)」。
//
// 这里在 afterPack 阶段直接把 RT_VERSION 里的 StringFileInfo / VarFileInfo
// 重写成 zh-CN：保留原有字符串（文件说明、产品名、版权、FileVersion…），
// 只替换语言块和 Translation 表。
//
// 说明：resedit 是 electron-builder 的传递依赖（已存在于 node_modules），
// 所以这里直接 require；若以后 npm 提升策略变化导致解析不到，
// 需要把 resedit 加进 devDependencies。

const { readFile, writeFile } = require('node:fs/promises')
const { join } = require('node:path')
const { NtExecutable, NtExecutableResource, Resource } = require('resedit')

const ZH_CN_LANG = 0x0804
const UNICODE_CODEPAGE = 1200

module.exports = async function setSimplifiedChineseVersionLanguage(context) {
  if (context.electronPlatformName !== 'win32') return

  const exePath = join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`)

  const executable = NtExecutable.from(await readFile(exePath))
  const resources = NtExecutableResource.from(executable)
  const [versionInfo] = Resource.VersionInfo.fromEntries(resources.entries)
  if (!versionInfo) return

  // 先把现有各语言块里的字符串收集起来（含 FileVersion / ProductVersion）。
  const values = {}
  const languages = versionInfo.getAllLanguagesForStringValues()
  for (const language of languages) {
    Object.assign(values, versionInfo.getStringValues(language))
  }

  // 删掉原语言块，只保留简体中文块，并同步 Translation 表与资源语言。
  for (const language of languages) {
    versionInfo.removeAllStringValues(language, true)
  }
  versionInfo.setStringValues({ lang: ZH_CN_LANG, codepage: UNICODE_CODEPAGE }, values, true)
  versionInfo.replaceAvailableLanguages([{ lang: ZH_CN_LANG, codepage: UNICODE_CODEPAGE }])
  versionInfo.lang = ZH_CN_LANG

  versionInfo.outputToResourceEntries(resources.entries)
  resources.outputResource(executable)
  await writeFile(exePath, Buffer.from(executable.generate()))
}
