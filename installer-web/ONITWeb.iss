; Sussex PMS Web installer - bundles Node 22, the production Next.js build and the full migrated payroll.db (real data).
; Build:  npm run build (in webui, with output: standalone), stage the files, then
;         ISCC /DSRC=<staging folder> installer-web\ONITWeb.iss
#ifndef SRC
  #define SRC "..\webui\_stage"
#endif
#define RelVer "1.5.0"
[Setup]
AppId={{A3D7B1C2-8E4F-4B6A-9C05-4F4E49545745}
AppName=Sussex PMS Web
AppVersion={#RelVer}
AppPublisher=Sussex Group
DefaultDirName=C:\ONIT-Web
DefaultGroupName=Sussex PMS Web
PrivilegesRequired=admin
OutputDir=output
OutputBaseFilename=Sussex-PMS-Web-Setup-{#RelVer}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
InfoBeforeFile=privacy.txt

[Dirs]
Name: "{app}"; Permissions: users-modify
Name: "{app}\data"; Permissions: users-modify

[Files]
Source: "{#SRC}\app\*"; DestDir: "{app}\app"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "{#SRC}\node.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SRC}\Start-ONIT-Web.cmd"; DestDir: "{app}"; Flags: ignoreversion
; Real data: only installed if absent, never removed on uninstall
Source: "{#SRC}\data\payroll.db"; DestDir: "{app}\data"; Flags: onlyifdoesntexist uninsneveruninstall

[Icons]
Name: "{group}\Sussex PMS Web"; Filename: "{app}\Start-ONIT-Web.cmd"; WorkingDir: "{app}"; Flags: runminimized
Name: "{commondesktop}\Sussex PMS Web"; Filename: "{app}\Start-ONIT-Web.cmd"; WorkingDir: "{app}"; Flags: runminimized

[Run]
Filename: "{app}\Start-ONIT-Web.cmd"; Description: "Start Sussex PMS Web now"; Flags: postinstall nowait skipifsilent shellexec runminimized
