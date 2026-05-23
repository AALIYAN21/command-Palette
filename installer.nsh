!macro customInstall
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "CommandPalette" "$INSTDIR\Command Palette.exe"
!macroend

!macro customUninstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "CommandPalette"
!macroend