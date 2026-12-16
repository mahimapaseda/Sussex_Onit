; Sussex PMS installer - bundles the app, all support controls and the full master Readypay.mdb (real data).
#define AppVer "1.00.0265"
#define RelVer "1.5.0"
[Setup]
AppId={{6F1C2B7A-5D0E-4C1B-9E3A-5355535845585F4F}
AppName=Sussex PMS
AppVersion={#AppVer} (package {#RelVer})
AppPublisher=Sussex Group / Onit Technologies
DefaultDirName=C:\ONIT1
DisableDirPage=no
DefaultGroupName=Sussex PMS
PrivilegesRequired=admin
OutputDir=output
OutputBaseFilename=Sussex-PMS-Setup-{#RelVer}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\ONITPMS.exe
InfoBeforeFile=privacy.txt
DiskSpanning=no

[Dirs]
Name: "{app}"; Permissions: users-modify

[Files]
Source: "..\ONIT1\*"; DestDir: "{app}"; Excludes: "Readypay.mdb,Readypay.mdb.bak,*.ldb,*.laccdb"; Flags: recursesubdirs createallsubdirs ignoreversion
; Real data: installed only if no database exists yet, and never removed on uninstall
Source: "..\DB\Readypay.mdb"; DestDir: "{app}"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "Launch-ONIT.cmd"; DestDir: "{app}"; Flags: ignoreversion
Source: "Register-Controls.cmd"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Sussex PMS"; Filename: "{app}\Launch-ONIT.cmd"; IconFilename: "{app}\ONITPMS.exe"; WorkingDir: "{app}"; Flags: runminimized
Name: "{commondesktop}\Sussex PMS"; Filename: "{app}\Launch-ONIT.cmd"; IconFilename: "{app}\ONITPMS.exe"; WorkingDir: "{app}"; Flags: runminimized
Name: "{group}\Sussex PMS folder (database, backups)"; Filename: "{app}"

[Run]
Filename: "{cmd}"; Parameters: "/c ""{app}\Register-Controls.cmd"""; StatusMsg: "Registering 32-bit controls..."; Flags: runhidden waituntilterminated
Filename: "{app}\Launch-ONIT.cmd"; Description: "Start Sussex PMS now"; Flags: postinstall nowait skipifsilent shellexec runminimized
