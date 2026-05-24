; Halcyon — Windows Action Center
; Writes autostart registry entry at install time.
; This fires BEFORE the app ever launches, so autostart works
; on first boot after install without needing to run the app first.

!macro customInstall
  ; Write startup entry — $INSTDIR\Halcyon.exe is the installed exe path
  WriteRegStr HKCU \
    "Software\Microsoft\Windows\CurrentVersion\Run" \
    "Halcyon" \
    "$INSTDIR\Halcyon.exe"

  ; Store install metadata
  WriteRegStr HKCU "Software\Halcyon" "InstallPath" "$INSTDIR"
  WriteRegStr HKCU "Software\Halcyon" "Version"     "1.0.0"
!macroend

!macro customUninstall
  ; Remove from startup
  DeleteRegValue HKCU \
    "Software\Microsoft\Windows\CurrentVersion\Run" \
    "Halcyon"

  ; Remove app metadata
  DeleteRegKey HKCU "Software\Halcyon"
!macroend
