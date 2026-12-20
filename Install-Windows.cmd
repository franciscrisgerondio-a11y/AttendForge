@echo off
setlocal
set "TARGET=%LOCALAPPDATA%\AttendForge"
if not exist "%TARGET%" mkdir "%TARGET%" || exit /b 1
copy /Y "%~dp0AttendForge.html" "%TARGET%\AttendForge.html" >nul || exit /b 1
copy /Y "%~dp0Start-Windows.cmd" "%TARGET%\Start-Windows.cmd" >nul || exit /b 1
copy /Y "%~dp0src-tauri\icons\icon.ico" "%TARGET%\AttendForge.ico" >nul
powershell.exe -NoProfile -Command "$w=New-Object -ComObject WScript.Shell; $link=$w.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) 'AttendForge.lnk')); $link.TargetPath=(Join-Path $env:TARGET 'Start-Windows.cmd'); $link.IconLocation=(Join-Path $env:TARGET 'AttendForge.ico'); $link.WorkingDirectory=$env:TARGET; $link.WindowStyle=7; $link.Save()"
if errorlevel 1 (
 echo Start menu shortcut unavailable. Open Start-Windows.cmd inside the AttendForge folder.
 pause
)
start "" "%TARGET%\Start-Windows.cmd"
