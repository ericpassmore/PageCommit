Unicode true
!include "MUI2.nsh"
!ifndef VERSION
!define VERSION "0.1.0"
!endif
!ifndef APPDIR
!define APPDIR "..\release\win-unpacked"
!endif
!ifndef OUTPUT
!define OUTPUT "..\release\PageCommit-${VERSION}-windows-x64-setup.exe"
!endif
Name "PageCommit"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\PageCommit"
InstallDirRegKey HKCU "Software\PageCommit" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "PageCommit"
VIAddVersionKey "FileDescription" "PageCommit Windows installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "PageCommit contributors"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section "PageCommit" SEC_MAIN
  SetOutPath "$INSTDIR"
  File /r "${APPDIR}\*"
  WriteRegStr HKCU "Software\PageCommit" "InstallDir" "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PageCommit" "DisplayName" "PageCommit"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PageCommit" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PageCommit" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PageCommit" "DisplayIcon" "$INSTDIR\PageCommit.exe"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PageCommit" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PageCommit" "NoRepair" 1
  CreateDirectory "$SMPROGRAMS\PageCommit"
  CreateShortcut "$SMPROGRAMS\PageCommit\PageCommit.lnk" "$INSTDIR\PageCommit.exe"
  CreateShortcut "$DESKTOP\PageCommit.lnk" "$INSTDIR\PageCommit.exe"
SectionEnd
Section "Uninstall"
  Delete "$DESKTOP\PageCommit.lnk"
  Delete "$SMPROGRAMS\PageCommit\PageCommit.lnk"
  RMDir "$SMPROGRAMS\PageCommit"
  DeleteRegKey HKCU "Software\PageCommit"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PageCommit"
  SetOutPath "$TEMP"
  !include "${MANIFEST}"
SectionEnd
