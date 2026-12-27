; Setup of Kural 2 for Windows 10/11 (x64), built with NSIS by scripts/app/make-win.sh. kural.nsi is the one of 1.x.
; Installs for the current user only: no admin rights needed. The folder, the program and the entries in the registry are
; those of 1.x, because Kural 2 takes its place: 1.x's updater runs this setup too (/S). The data is Kural 2's own.
; The new program is unpacked beside the old one and looked at first; only then the two change places, and the old one goes
; last. A full disk or a power cut in between never leaves him without a Kural.
; Exit codes with /S: 0 done, 2 not Kural's folder, 3 Kural runs, 4 unpacking failed, 5 the folder couldn't be changed.
; makensis -DVERSION=2.0.0-alpha.5 -DSRC=<folder with Kural.exe> -DICON=<icon.ico> -DOUT=<setup.exe> kural-2.nsi

Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "Sections.nsh"
!include "sign.nsh"   ; signed when a code signing certificate is set up (-DSIGN). (makensis reads from this folder)

Name "Kural"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Kural"
InstallDirRegKey HKCU "Software\Kural" "InstallDir"
BrandingText "Kural ${VERSION}"

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Kural.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start Kural"

!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE DirLeave
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kural"

; Setup and the uninstaller delete the whole install folder (RMDir /r), and that folder can be one you typed or one read
; from the registry. So it must be Kural's own: named Kural, not your user folder or a system folder, and either
; missing, empty, or holding Kural (Kural.exe or its uninstaller). Anything else is refused: a folder like C:\, your
; Documents or a project folder is never wiped. DirWhy = why not ("" = fine).
Var DirWhy
!macro KURAL_DIR_CHECK UN
Function ${UN}KuralDirCheck
  Push $0
  Push $1
  Push $2
  StrCpy $DirWhy ""
  StrCpy $0 "$INSTDIR" "" -6
  ${If} $0 != "\Kural"
    StrCpy $DirWhy "the folder must be named Kural, for example $LOCALAPPDATA\Programs\Kural"
  ${ElseIf} "$INSTDIR" == "$PROFILE"
  ${OrIf} "$INSTDIR" == "$DESKTOP"
  ${OrIf} "$INSTDIR" == "$DOCUMENTS"
  ${OrIf} "$INSTDIR" == "$APPDATA"
  ${OrIf} "$INSTDIR" == "$LOCALAPPDATA"
  ${OrIf} "$INSTDIR" == "$WINDIR"
  ${OrIf} "$INSTDIR" == "$TEMP"
    StrCpy $DirWhy "that's a Windows or user folder"
  ${ElseIf} ${FileExists} "$INSTDIR\*.*"
  ${AndIfNot} ${FileExists} "$INSTDIR\Kural.exe"
  ${AndIfNot} ${FileExists} "$INSTDIR\Uninstall Kural.exe"
  ${AndIfNot} ${FileExists} "$INSTDIR.kural-old\Kural.exe"
    ; It exists but holds no Kural (nor half of one, after a power cut): fine only when it's empty.
    FindFirst $1 $0 "$INSTDIR\*.*"
    ${DoWhile} $0 != ""
      ${If} $0 != "."
      ${AndIf} $0 != ".."
        StrCpy $DirWhy "the folder already has other files in it; choose an empty folder"
        ${Break}
      ${EndIf}
      FindNext $1 $0
    ${Loop}
    FindClose $1
  ${EndIf}
  Pop $2
  Pop $1
  Pop $0
FunctionEnd
!macroend
!insertmacro KURAL_DIR_CHECK ""
!insertmacro KURAL_DIR_CHECK "un."

; Kural must be closed: a running Kural.exe can't be replaced or deleted (files would be left half old, half new). A
; running program can't be opened for writing, so that's the test (opening it changes nothing). Retry after closing
; it, or Cancel. Silent (/S, the in-app updater, which waits for Kural to close first): Cancel, exit code 3.
!macro KURAL_CLOSED_CHECK UN
Function ${UN}KuralClosedCheck
  Push $0
  ${If} ${FileExists} "$INSTDIR\Kural.exe"
    again:
    ClearErrors
    FileOpen $0 "$INSTDIR\Kural.exe" a
    ${If} ${Errors}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Kural is running. Close every Kural window, then click Retry." /SD IDCANCEL IDRETRY again
      Pop $0
      SetErrorLevel 3
      Abort "Kural is running."
    ${EndIf}
    FileClose $0
  ${EndIf}
  Pop $0
FunctionEnd
!macroend
!insertmacro KURAL_CLOSED_CHECK ""
!insertmacro KURAL_CLOSED_CHECK "un."

; Rename with patience: up to 10 seconds. Nothing to rename is fine.
!macro KURAL_RENAME FROM TO
  StrCpy $R9 0
  ${DoWhile} ${FileExists} "${FROM}\*.*"
    ClearErrors
    Rename "${FROM}" "${TO}"
    ${IfNot} ${Errors}
      ${Break}
    ${EndIf}
    IntOp $R9 $R9 + 1
    ${If} $R9 > 20
      ${Break}
    ${EndIf}
    Sleep 500
  ${Loop}
!macroend

; Moves everything in $R0 into $R1, one by one. $R2: what couldn't be moved ("" = all of it is over there).
; Windows doesn't rename a folder in which a program runs, but what is in it. 1.3's updater runs this setup from inside Kural's folder.
Function KuralMoveAll
  StrCpy $R2 ""
  CreateDirectory "$R1"
  ${Do}
    ; the first that is there: the one moved before is no longer in the list
    StrCpy $R3 ""
    FindFirst $R4 $R5 "$R0\*.*"
    ${DoWhile} $R5 != ""
      ${If} $R5 != "."
      ${AndIf} $R5 != ".."
        StrCpy $R3 $R5
        ${Break}
      ${EndIf}
      FindNext $R4 $R5
    ${Loop}
    FindClose $R4
    ${If} $R3 == ""
      Return
    ${EndIf}
    StrCpy $R9 0
    ${Do}
      ClearErrors
      Rename "$R0\$R3" "$R1\$R3"
      ${IfNot} ${Errors}
        ${Break}
      ${EndIf}
      IntOp $R9 $R9 + 1
      ${If} $R9 > 20
        StrCpy $R2 $R3
        Return
      ${EndIf}
      Sleep 500
    ${Loop}
  ${Loop}
FunctionEnd

; The folder page: say why and stay on the page.
Function DirLeave
  Call KuralDirCheck
  ${If} $DirWhy != ""
    MessageBox MB_ICONEXCLAMATION|MB_OK "Kural can't be installed in $INSTDIR: $DirWhy."
    Abort
  ${EndIf}
FunctionEnd

Section "Kural (required)" SecMain
  SectionIn RO
  ; An older Kural in this folder is replaced, 1.x too (settings and chats live elsewhere and are kept). Checked again here: a silent
  ; install (/S, the in-app updater) skips the folder page.
  Call KuralDirCheck
  ${If} $DirWhy != ""
    MessageBox MB_ICONSTOP|MB_OK "Kural can't be installed in $INSTDIR: $DirWhy." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  Call KuralClosedCheck
  ; 1. unpack beside it, into a folder with a name nobody else has. What a setup that was cut off left there goes first.
  RMDir /r "$INSTDIR.kural-new"
  ; NSIS itself ends a silent setup when the disk is full, with 2 if nothing else was said before.
  SetErrorLevel 4
  ClearErrors
  SetOutPath "$INSTDIR.kural-new"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR.kural-new\Uninstall Kural.exe"
  ${If} ${Errors}
  ${OrIfNot} ${FileExists} "$INSTDIR.kural-new\Kural.exe"
  ${OrIfNot} ${FileExists} "$INSTDIR.kural-new\Uninstall Kural.exe"
  ${OrIfNot} ${FileExists} "$INSTDIR.kural-new\resources\app\out\main.js"
  ${OrIfNot} ${FileExists} "$INSTDIR.kural-new\resources\app\kural\app\host\main.js"
    SetOutPath "$TEMP"
    RMDir /r "$INSTDIR.kural-new"
    MessageBox MB_ICONSTOP|MB_OK "Kural couldn't be unpacked. Is the disk full? The Kural you have was not touched." /SD IDOK
    SetErrorLevel 4
    Abort
  ${EndIf}
  ; 2. change places. A folder that is some program's current one can't be renamed: ours is let go of first, and a virus
  ; scanner that is still reading gets some seconds. After that, see KuralMoveAll.
  SetOutPath "$TEMP"
  ${If} ${FileExists} "$INSTDIR\*.*"
    RMDir "$INSTDIR"   ; only when it is empty
    ${If} ${FileExists} "$INSTDIR\*.*"
      RMDir /r "$INSTDIR.kural-old"
    ${EndIf}
    !insertmacro KURAL_RENAME "$INSTDIR" "$INSTDIR.kural-old"
  ${EndIf}
  ${If} ${FileExists} "$INSTDIR\*.*"
    ; the folder itself is in use: what is in it changes places, with the same way back
    StrCpy $R0 "$INSTDIR"
    StrCpy $R1 "$INSTDIR.kural-old"
    Call KuralMoveAll
    ${If} $R2 == ""
      StrCpy $R0 "$INSTDIR.kural-new"
      StrCpy $R1 "$INSTDIR"
      Call KuralMoveAll
      ${If} $R2 != ""
        StrCpy $R0 "$INSTDIR"
        StrCpy $R1 "$INSTDIR.kural-new"
        Call KuralMoveAll
        StrCpy $R2 "back"
      ${EndIf}
    ${EndIf}
    ${If} $R2 != ""
      StrCpy $R0 "$INSTDIR.kural-old"
      StrCpy $R1 "$INSTDIR"
      Call KuralMoveAll
      RMDir "$INSTDIR.kural-old"
    ${Else}
      RMDir "$INSTDIR.kural-new"
    ${EndIf}
  ${Else}
    !insertmacro KURAL_RENAME "$INSTDIR.kural-new" "$INSTDIR"
  ${EndIf}
  ${IfNot} ${FileExists} "$INSTDIR\Kural.exe"
  ${OrIf} ${FileExists} "$INSTDIR.kural-new\Kural.exe"
    ${IfNot} ${FileExists} "$INSTDIR\*.*"
    ${AndIf} ${FileExists} "$INSTDIR.kural-old\*.*"
      !insertmacro KURAL_RENAME "$INSTDIR.kural-old" "$INSTDIR"
    ${EndIf}
    RMDir /r "$INSTDIR.kural-new"
    MessageBox MB_ICONSTOP|MB_OK "$INSTDIR couldn't be replaced: another program is using it. The Kural you have is still there. Close the program (or restart Windows) and run this setup again." /SD IDOK
    SetErrorLevel 5
    Abort
  ${EndIf}
  RMDir /r "$INSTDIR.kural-old"

  WriteRegStr HKCU "Software\Kural" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" "DisplayName" "Kural"
  WriteRegStr HKCU "${UNINST}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST}" "Publisher" "Adithya Chinnakkonda"
  WriteRegStr HKCU "${UNINST}" "DisplayIcon" "$INSTDIR\Kural.exe"
  WriteRegStr HKCU "${UNINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" "UninstallString" '"$INSTDIR\Uninstall Kural.exe"'
  WriteRegDWORD HKCU "${UNINST}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST}" "NoRepair" 1

  CreateShortcut "$SMPROGRAMS\Kural.lnk" "$INSTDIR\Kural.exe"
  SetErrorLevel 0
SectionEnd

; Stopped half way (a full disk, Cancel): what was unpacked so far doesn't stay on the disk.
Function .onInstFailed
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR.kural-new"
FunctionEnd

Section "Desktop shortcut" SecDesktop
  CreateShortcut "$DESKTOP\Kural.lnk" "$INSTDIR\Kural.exe"
SectionEnd

Section "Add 'Open with Kural' to the right-click menu" SecContext
  WriteRegStr HKCU "Software\Classes\*\shell\Kural" "" "Open with Kural"
  WriteRegStr HKCU "Software\Classes\*\shell\Kural" "Icon" "$INSTDIR\Kural.exe"
  WriteRegStr HKCU "Software\Classes\*\shell\Kural\command" "" '"$INSTDIR\Kural.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Directory\shell\Kural" "" "Open with Kural"
  WriteRegStr HKCU "Software\Classes\Directory\shell\Kural" "Icon" "$INSTDIR\Kural.exe"
  WriteRegStr HKCU "Software\Classes\Directory\shell\Kural\command" "" '"$INSTDIR\Kural.exe" "%V"'
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Kural" "" "Open with Kural"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Kural" "Icon" "$INSTDIR\Kural.exe"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Kural\command" "" '"$INSTDIR\Kural.exe" "%V"'
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "The program."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "A Kural icon on your desktop."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecContext} "Right-click a file or folder in Explorer to open it in Kural."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "un.Kural (the program)" UnSecMain
  SectionIn RO
  Call un.KuralClosedCheck
  Delete "$SMPROGRAMS\Kural.lnk"
  Delete "$DESKTOP\Kural.lnk"
  DeleteRegKey HKCU "Software\Classes\*\shell\Kural"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\Kural"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\Kural"
  DeleteRegKey HKCU "${UNINST}"
  DeleteRegKey HKCU "Software\Kural"
  ; Only Kural's own folder is deleted as a whole; otherwise just the uninstaller (and the folder, if that left it empty).
  Call un.KuralDirCheck
  ${If} $DirWhy == ""
    RMDir /r "$INSTDIR"
  ${Else}
    Delete "$INSTDIR\Uninstall Kural.exe"
    RMDir "$INSTDIR"
    MessageBox MB_ICONEXCLAMATION|MB_OK "Kural didn't delete $INSTDIR ($DirWhy). Delete Kural's files there yourself." /SD IDOK
  ${EndIf}
SectionEnd

; Off unless you tick it (or /REMOVEDATA). Only Kural 2's own folders: what Kural 1.x kept stays, for who goes back to it.
Section /o "un.Your Kural 2 data (settings, chats)" UnSecData
  RMDir /r "$APPDATA\Kural 2"
  RMDir /r "$PROFILE\.kural-2"
  RMDir /r "$PROFILE\.kural-2-shared"
SectionEnd

Function un.onInit
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/REMOVEDATA" $R1
  ${IfNot} ${Errors}
    !insertmacro SelectSection ${UnSecData}
  ${EndIf}
FunctionEnd

!insertmacro MUI_UNFUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${UnSecMain} "The Kural program, its shortcuts and its right-click menu items."
  !insertmacro MUI_DESCRIPTION_TEXT ${UnSecData} "Also delete everything Kural 2 keeps for you: settings, chats, its SSH key, extensions. Can't be undone. What Kural 1.x kept stays."
!insertmacro MUI_UNFUNCTION_DESCRIPTION_END
