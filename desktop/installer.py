"""Create a per-user Windows installer from a native or cross-packaged Electron build.

Requires NSIS 3. Uninstall only removes the files shipped by this build and
leaves the learner's profile and backups untouched.
"""

from pathlib import Path
import json
import os
import shutil
import subprocess
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
APP = "MLS Fieldbook"
REL = ROOT / "release"
ARCH = "x64"


def generate(folder, output):
    version = json.loads((HERE / "package.json").read_text())["version"]
    files = sorted(folder.rglob("*"))
    if (
        not (folder / f"{APP}.exe").is_file()
        or not (folder / "resources/app.asar").is_file()
    ):
        raise SystemExit("Build the Windows app before packaging.")
    # Generate an explicit uninstall list without wildcard or recursive removal.
    if any(
        p.is_symlink() or any(c in str(p.relative_to(folder)) for c in '$"\n\r*?')
        for p in files
    ):
        raise ValueError("Unexpected Windows app filename")
    commands = []
    for p in reversed(files):
        rel = str(p.relative_to(folder)).replace("/", "\\")
        cmd = "RMDir" if p.is_dir() else "Delete"
        commands.append(f'  {cmd} "$INSTDIR\\{rel}"')
    uninstall = "\n".join(commands)
    return rf'''
Unicode true
RequestExecutionLevel user
Name "{APP}"
OutFile "{output}"
Icon "{HERE / "Fieldbook.ico"}"
UninstallIcon "{HERE / "Fieldbook.ico"}"
InstallDir "$LOCALAPPDATA\Programs\{APP}"
SetCompressor /SOLID lzma
VIProductVersion "{version}.0"
VIAddVersionKey "FileDescription" "{APP} setup"
VIAddVersionKey "FileVersion" "{version}"
VIAddVersionKey "ProductName" "{APP}"
VIAddVersionKey "LegalCopyright" "MLS Fieldbook contributors"
!include "MUI2.nsh"
!include "x64.nsh"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install {APP}"
!define MUI_WELCOMEPAGE_TEXT "Study offline on this PC. No account or developer tools are required.$\r$\n$\r$\nClose any running copy of {APP} before continuing. Study progress is stored separately from the application files."
!define MUI_FINISHPAGE_RUN "$INSTDIR\{APP}.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Function .onInit
  ${{IfNot}} ${{RunningX64}}
    MessageBox MB_OK "This build requires 64-bit Windows."
    Abort
  ${{EndIf}}
FunctionEnd
Section
  SetShellVarContext current
  SetRegView 64
  SetOutPath "$INSTDIR"
  File /r "{folder}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\{APP}.lnk" "$INSTDIR\{APP}.exe"
  CreateShortcut "$DESKTOP\{APP}.lnk" "$INSTDIR\{APP}.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MLSFieldbook" "DisplayName" "{APP}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MLSFieldbook" "DisplayVersion" "{version}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MLSFieldbook" "DisplayIcon" "$INSTDIR\{APP}.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MLSFieldbook" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  Delete "$SMPROGRAMS\{APP}.lnk"
  Delete "$DESKTOP\{APP}.lnk"
{uninstall}
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MLSFieldbook"
SectionEnd
'''


if __name__ == "__main__":
    compiler = os.environ.get("MAKENSIS") or shutil.which("makensis")
    if not compiler:
        raise SystemExit("Set MAKENSIS to the NSIS compiler executable.")
    target = REL / f"MLS-Fieldbook-Windows-{ARCH}-Setup.exe"
    with TemporaryDirectory() as tmp:
        script = Path(tmp) / "fieldbook.nsi"
        script.write_text(
            generate(REL / f"{APP}-win32-{ARCH}", target), encoding="utf-8-sig"
        )
        subprocess.run([compiler, str(script)], check=True)
    print(target)
