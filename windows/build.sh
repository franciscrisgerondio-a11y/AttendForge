#!/bin/sh
set -eu
cd "$(dirname "$0")"
x86_64-w64-mingw32-windres --preprocessor=x86_64-w64-mingw32-gcc-posix --preprocessor-arg=-E --preprocessor-arg=-xc icon.rc -O coff -o icon.res
x86_64-w64-mingw32-gcc-posix -municode -mwindows -Os -s -o AttendForge.exe launcher.c icon.res -lshell32 -lshlwapi
makensis -V2 AttendForge.nsi

