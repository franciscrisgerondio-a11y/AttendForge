#define _UNICODE
#include <windows.h>
#include <shellapi.h>
#include <shlwapi.h>
#include <stdio.h>

int WINAPI wWinMain(HINSTANCE h,HINSTANCE prev, PWSTR args,int show){
 wchar_t path[MAX_PATH],url[MAX_PATH*4],params[MAX_PATH*4+40],edge[MAX_PATH];
 DWORD len=GetModuleFileNameW(NULL,path,MAX_PATH),size=MAX_PATH*4;
 if(!len||len>=MAX_PATH||!PathRemoveFileSpecW(path)||!PathAppendW(path,L"AttendForge.html")||!PathFileExistsW(path))goto failure;
 if(SUCCEEDED(UrlCreateFromPathW(path,url,&size,0))){
  const wchar_t *roots[]={L"ProgramFiles(x86)",L"ProgramFiles",L"LOCALAPPDATA"};
  swprintf(params,MAX_PATH*4+40,L"--app=\"%ls\"",url);
  for(int i=0;i<3;i++){
   len=GetEnvironmentVariableW(roots[i],edge,MAX_PATH);
   if(len>0&&len<MAX_PATH&&PathAppendW(edge,L"Microsoft\\Edge\\Application\\msedge.exe")&&PathFileExistsW(edge)
    &&(INT_PTR)ShellExecuteW(NULL,L"open",edge,params,NULL,SW_SHOWNORMAL)>32)return 0;
  }
 }
 if((INT_PTR)ShellExecuteW(NULL,L"open",path,NULL,NULL,SW_SHOWNORMAL)>32)return 0;
 failure:
 MessageBoxW(NULL,L"Open AttendForge.html in an up-to-date browser or reinstall AttendForge.",L"AttendForge",MB_OK|MB_ICONERROR);
 return 1;
}
