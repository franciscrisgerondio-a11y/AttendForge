Unicode true
Target amd64-unicode
Name "AttendForge"
OutFile "..\AttendForge-Setup-0.7.1.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\AttendForge"
SetCompressor /SOLID lzma
Icon "..\src-tauri\icons\icon.ico"
UninstallIcon "..\src-tauri\icons\icon.ico"
VIProductVersion "0.7.1.0"
VIAddVersionKey /LANG=1033 "ProductName" "AttendForge"
VIAddVersionKey /LANG=1033 "FileDescription" "AttendForge offline builder setup"
VIAddVersionKey /LANG=1033 "FileVersion" "0.7.1"
VIAddVersionKey /LANG=1033 "LegalCopyright" "AttendForge"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\AttendForge"
Section
 SetShellVarContext current
 SetOutPath "$INSTDIR"
 File "..\AttendForge.html"
 File "..\THIRD-PARTY.txt"
 File "AttendForge.exe"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortCut "$SMPROGRAMS\AttendForge.lnk" "$INSTDIR\AttendForge.exe"
 WriteRegStr HKCU "${APPKEY}" "DisplayName" "AttendForge"
 WriteRegStr HKCU "${APPKEY}" "DisplayVersion" "0.7.1"
 WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "$INSTDIR\AttendForge.exe"
 WriteRegStr HKCU "${APPKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegDWORD HKCU "${APPKEY}" "NoModify" 1
 WriteRegDWORD HKCU "${APPKEY}" "NoRepair" 1
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 Delete "$SMPROGRAMS\AttendForge.lnk"
 DeleteRegKey HKCU "${APPKEY}"
 Delete "$INSTDIR\AttendForge.html"
 Delete "$INSTDIR\THIRD-PARTY.txt"
 Delete "$INSTDIR\AttendForge.exe"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
