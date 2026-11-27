; 安装器自定义：可选安装方式 + 更新时保留 resources\tools 与 resources\interpreter。
;
; 背景：
;   electron-builder 的 NSIS 在更新/卸载时会把整个 $INSTDIR 删掉
;   （templates/nsis/uninstaller.nsh 的 `RMDir /r $INSTDIR`），
;   extraResources 里的 tools/、interpreter/ 以及 data 都会被覆盖或删除。
;
; 安装方式（在"选择安装目录"之后的自定义页面里单选）：
;   framework   快速安装 / 更新框架包：保留 tools、interpreter（含 data）
;   interpreter 全新安装（覆盖解释器）：替换 interpreter 的 python/java，保留 tools 与用户 data
;   tools       全新安装（覆盖工具）：替换 tools，保留 interpreter（含 data）
;   all         全新安装（覆盖全部）：tools、interpreter 与 data 全部用安装包内容覆盖
;
; 实现方式：
;   安装方式选择页（customPageAfterChangeDir）：用户点「下一步」时（页面 leave）
;   按 $installChoice 把要保留的目录改名挪到 $INSTDIR 的同级备份目录，早于
;   「卸载旧版本」执行；解压完新文件后 customInstall 再挪回原位。
;   未保留的目录会被旧卸载器正常删除，由新版随包内容替换。
;   静默安装（/S）没有页面，由 customInit 按默认 framework 备份。
;
; 载荷（build/payload/*.7z）里 interpreter.7z 自带 interpreter\data，
; 所以「覆盖全部」和首次安装会写入包内的 workspace.json / history.json；
; 其余模式只还原用户的 data，不写包内数据。
;
; 注意：
;   1. 备份目录与 $INSTDIR 同级，保证同卷，Rename 是瞬时移动。
;   2. 若安装中断，数据留在 <安装目录>-preserve；下次 customInit 会先还原。
;   3. 安装器在备份之后才提示关闭正在运行的应用，所以**先退出应用再安装**，
;      否则目录被占用时改名会失败（DetailPrint 有提示，本次会使用新版内容）。
;   4. 静默安装（/S）不显示页面，$installChoice 为空时按 framework 处理，即保留用户数据。

!include LogicLib.nsh
!include nsDialogs.nsh

!define PERSIST_DIR "$INSTDIR\..\${APP_FILENAME}-preserve"

; 这些变量只在安装器里用（页面 + customInit/customInstall）；
; 卸载器那次编译用不到，声明了会触发 warning 6001，而 electron-builder 用 -WX 把它当错误。
!ifndef BUILD_UNINSTALLER
  Var installChoice
  Var radioFramework
  Var radioInterpreter
  Var radioTools
  Var radioAll
!endif

; 把目录挪到备份位置（失败只提示，不中断安装）。
!macro keepMoveOut NAME SRC
  ${If} ${FileExists} "${SRC}\*.*"
    RMDir /r "${PERSIST_DIR}\${NAME}"
    CreateDirectory "${PERSIST_DIR}"
    ClearErrors
    Rename "${SRC}" "${PERSIST_DIR}\${NAME}"
    ${If} ${Errors}
      DetailPrint "keep: 无法备份 ${NAME}（可能被占用或跨卷），本次会使用新版内容"
    ${EndIf}
  ${EndIf}
!macroend

; 把备份挪回安装目录，覆盖新版随包内容。
!macro keepMoveIn NAME DST
  ${If} ${FileExists} "${PERSIST_DIR}\${NAME}\*.*"
    RMDir /r "${DST}"
    ClearErrors
    Rename "${PERSIST_DIR}\${NAME}" "${DST}"
    ${If} ${Errors}
      DetailPrint "keep: 恢复 ${NAME} 失败，备份仍在 ${PERSIST_DIR}"
    ${EndIf}
  ${EndIf}
!macroend

; 上次安装中断时，把备份还原回原位（仅当目标位置已经不存在）。
!macro keepRestoreOrphan NAME DST
  ${If} ${FileExists} "${PERSIST_DIR}\${NAME}\*.*"
    ${IfNot} ${FileExists} "${DST}\*.*"
      ClearErrors
      Rename "${PERSIST_DIR}\${NAME}" "${DST}"
    ${EndIf}
  ${EndIf}
!macroend

; 按 $installChoice 把要保留的目录挪到备份位置（在用户确认安装方式后执行）。
!macro backupForMode
  ${If} $installChoice == "all"
    RMDir /r "${PERSIST_DIR}"
  ${ElseIf} $installChoice == "interpreter"
    !insertmacro keepMoveOut tools $INSTDIR\resources\tools
    !insertmacro keepMoveOut data $INSTDIR\resources\interpreter\data
  ${ElseIf} $installChoice == "tools"
    !insertmacro keepMoveOut interpreter $INSTDIR\resources\interpreter
  ${Else}
    !insertmacro keepMoveOut tools $INSTDIR\resources\tools
    !insertmacro keepMoveOut interpreter $INSTDIR\resources\interpreter
  ${EndIf}
!macroend

; 安装方式选择页：插在"选择安装目录"之后、开始复制文件之前。
!macro customPageAfterChangeDir
  Function installModePageCreate
    !insertmacro MUI_HEADER_TEXT "选择安装方式" "选中的内容会保留，未选中的会被新版随包内容覆盖。"
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}

    ${NSD_CreateRadioButton} 10u 10u 280u 12u "快速安装 / 更新框架包（保留工具、解释器与数据）"
    Pop $radioFramework
    ${NSD_CreateRadioButton} 10u 30u 280u 12u "全新安装：覆盖解释器（保留工具与数据）"
    Pop $radioInterpreter
    ${NSD_CreateRadioButton} 10u 50u 280u 12u "全新安装：覆盖工具（保留解释器与数据）"
    Pop $radioTools
    ${NSD_CreateRadioButton} 10u 70u 280u 12u "全新安装：覆盖全部（工具、解释器与 data 都用安装包内容覆盖）"
    Pop $radioAll

    ${If} $installChoice == "all"
      ${NSD_SetState} $radioAll ${BST_CHECKED}
    ${ElseIf} $installChoice == "interpreter"
      ${NSD_SetState} $radioInterpreter ${BST_CHECKED}
    ${ElseIf} $installChoice == "tools"
      ${NSD_SetState} $radioTools ${BST_CHECKED}
    ${Else}
      ${NSD_SetState} $radioFramework ${BST_CHECKED}
    ${EndIf}

    nsDialogs::Show
  FunctionEnd

  Function installModePageLeave
    ${NSD_GetState} $radioFramework $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $installChoice "framework"
      Goto leaveDone
    ${EndIf}
    ${NSD_GetState} $radioInterpreter $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $installChoice "interpreter"
      Goto leaveDone
    ${EndIf}
    ${NSD_GetState} $radioTools $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $installChoice "tools"
      Goto leaveDone
    ${EndIf}
    StrCpy $installChoice "all"

    leaveDone:
    ; 用户确认后再备份，避免 .onInit 阶段还不知道选择。
    !insertmacro backupForMode
  FunctionEnd

  Page custom installModePageCreate installModePageLeave
!macroend

!macro customInit
  ${If} $installChoice == ""
    StrCpy $installChoice "framework"
  ${EndIf}

  ; 上次安装中断的兜底（先建好父目录，Rename 才能成功）。
  CreateDirectory "$INSTDIR\resources"
  CreateDirectory "$INSTDIR\resources\interpreter"
  !insertmacro keepRestoreOrphan tools $INSTDIR\resources\tools
  !insertmacro keepRestoreOrphan interpreter $INSTDIR\resources\interpreter
  !insertmacro keepRestoreOrphan data $INSTDIR\resources\interpreter\data

  ; 静默安装不显示页面，这里直接按默认（framework）备份；有界面时由页面 leave 负责。
  IfSilent silentInit
  Goto initDone
  silentInit:
    !insertmacro backupForMode
  initDone:
!macroend

; 从安装载荷解压 tools / interpreter（只在需要覆盖或首次安装时调用）。
; 载荷是 build/beforePack.cjs 预压好的 .7z，用 File 内嵌进安装包（已压缩，故关闭 NSIS 压缩），
; 运行时先落到 $PLUGINSDIR，再用 Nsis7z 解压到 resources；
; 快速安装/更新不会执行这里的任何一条，所以不写磁盘。
!macro extractPayload NAME
  InitPluginsDir
  CreateDirectory "$PLUGINSDIR\payload"
  SetOutPath "$PLUGINSDIR\payload"
  !ifdef COMPRESS
    SetCompress off
  !endif
  File /oname=${NAME}.7z "${BUILD_RESOURCES_DIR}\payload\${NAME}.7z"
  !ifdef COMPRESS
    SetCompress "${COMPRESS}"
  !endif
  SetOutPath "$INSTDIR\resources"
  Nsis7z::Extract "$PLUGINSDIR\payload\${NAME}.7z"
!macroend

!macro customInstall
  ; 1) 先把保留的旧内容放回原位（快速安装/更新时这一步就是全部工作，不会写新内容）。
  ${If} $installChoice == "interpreter"
    !insertmacro keepMoveIn tools $INSTDIR\resources\tools
  ${ElseIf} $installChoice == "tools"
    !insertmacro keepMoveIn interpreter $INSTDIR\resources\interpreter
  ${ElseIf} $installChoice == "framework"
    !insertmacro keepMoveIn tools $INSTDIR\resources\tools
    !insertmacro keepMoveIn interpreter $INSTDIR\resources\interpreter
  ${EndIf}

  ; 2) 仍然不存在的目录才从载荷解压：首次安装，或本次选择要覆盖它。
  ${IfNot} ${FileExists} "$INSTDIR\resources\tools\*.*"
    !insertmacro extractPayload tools
  ${EndIf}
  ${IfNot} ${FileExists} "$INSTDIR\resources\interpreter\*.*"
    !insertmacro extractPayload interpreter
  ${EndIf}
  SetOutPath "$INSTDIR"

  ; 3) 覆盖解释器时，把用户原来的 data 放回新解释器目录（载荷里自带的是包内默认数据）。
  ${If} $installChoice == "interpreter"
    !insertmacro keepMoveIn data $INSTDIR\resources\interpreter\data
  ${EndIf}

  ; 4) 清理备份目录。
  ${If} ${FileExists} "${PERSIST_DIR}"
    RMDir /r "${PERSIST_DIR}"
  ${EndIf}
!macroend
