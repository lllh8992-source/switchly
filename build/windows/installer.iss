; Inno Setup script: builds Switchly-Setup.exe (a normal Windows setup wizard).
#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif

[Setup]
AppId={{6B1F2D84-5C3A-4E0B-9B7A-5A17C41A0001}
AppName=Switchly
AppVersion={#AppVersion}
AppPublisher=Switchly
DefaultDirName={autopf}\Switchly
DefaultGroupName=Switchly
UninstallDisplayIcon={app}\Switchly.exe
SetupIconFile=icon.ico
OutputDir=..\..\dist-installer
OutputBaseFilename=Switchly-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesInstallIn64BitMode=x64compatible
ArchitecturesAllowed=x64compatible
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
LicenseFile=..\..\LICENSE
DisableProgramGroupPage=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "french"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\..\Switchly.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Switchly"; Filename: "{app}\Switchly.exe"
Name: "{autodesktop}\Switchly"; Filename: "{app}\Switchly.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Switchly.exe"; Description: "{cm:LaunchProgram,Switchly}"; Flags: nowait postinstall skipifsilent
