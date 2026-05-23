; Halcyon - Windows Action Center
; Auto-start registry entries

!macro customInstall
  ; Write to registry so Halcyon starts with Windows
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Halcyon" "$INSTDIR\Halcyon.exe"
  ; Write app metadata
  WriteRegStr HKCU "Software\Halcyon" "InstallPath" "$INSTDIR"
  WriteRegStr HKCU "Software\Halcyon" "Version" "1.0.0"
!macroend

!macro customUninstall
  ; Remove auto-start on uninstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Halcyon"
  DeleteRegKey HKCU "Software\Halcyon"
!macroend
