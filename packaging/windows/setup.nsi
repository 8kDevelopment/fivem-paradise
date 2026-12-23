Unicode true
!include MUI2.nsh
Name "FiveM Paradise"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\FiveM Paradise"
InstallDirRegKey HKCU "Software\FiveM Paradise" "Dir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\FiveM Paradise.exe"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE English
VIProductVersion ${VERSION}.0.0
VIAddVersionKey ProductName "FiveM Paradise"
VIAddVersionKey FileDescription "FiveM Paradise Setup"
VIAddVersionKey FileVersion ${VERSION}
VIAddVersionKey LegalCopyright ""
!define U "Software\Microsoft\Windows\CurrentVersion\Uninstall\FiveM Paradise"
Section
  ; an old copy that is still open would block the update
  IfFileExists "$INSTDIR\FiveM Paradise.exe" 0 fresh
    retry:
    ClearErrors
    FileOpen $0 "$INSTDIR\FiveM Paradise.exe" a
    IfErrors 0 closed
      MessageBox MB_RETRYCANCEL "Please close FiveM Paradise, then press Retry." /SD IDCANCEL IDRETRY retry
      Abort
    closed:
    FileClose $0
    RMDir /r "$INSTDIR\resources\app"
  fresh:
  SetOutPath $INSTDIR
  File /r "${STAGE}/*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\FiveM Paradise.lnk" "$INSTDIR\FiveM Paradise.exe"
  CreateShortcut "$DESKTOP\FiveM Paradise.lnk" "$INSTDIR\FiveM Paradise.exe"
  WriteRegStr HKCU "Software\FiveM Paradise" Dir $INSTDIR
  WriteRegStr HKCU "${U}" DisplayName "FiveM Paradise"
  WriteRegStr HKCU "${U}" DisplayVersion ${VERSION}
  WriteRegStr HKCU "${U}" DisplayIcon "$INSTDIR\FiveM Paradise.exe"
  WriteRegStr HKCU "${U}" UninstallString '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${U}" NoModify 1
  WriteRegDWORD HKCU "${U}" NoRepair 1
SectionEnd
Section Uninstall
  !include "${LIST}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\FiveM Paradise.lnk"
  Delete "$DESKTOP\FiveM Paradise.lnk"
  DeleteRegKey HKCU "${U}"
  DeleteRegKey HKCU "Software\FiveM Paradise"
  MessageBox MB_YESNO "Also delete the downloaded AI models and settings?" /SD IDNO IDNO +2
  RMDir /r "$APPDATA\fivem-paradise"
SectionEnd
