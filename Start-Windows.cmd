@echo off
setlocal
set "APP=%~dp0AttendForge.html"
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
 start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app="file:///%APP:\=/%" --window-size=1440,930
) else (
 start "" "%APP%"
)
