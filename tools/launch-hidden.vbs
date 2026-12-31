Option Explicit

Dim shell, fso, toolsDir, projectRoot, powerShellExe, launchScript, command
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

toolsDir = fso.GetParentFolderName(WScript.ScriptFullName)
projectRoot = fso.GetParentFolderName(toolsDir)
launchScript = fso.BuildPath(toolsDir, "launch.ps1")
powerShellExe = shell.ExpandEnvironmentStrings("%WINDIR%") & "\System32\WindowsPowerShell\v1.0\powershell.exe"

command = Chr(34) & powerShellExe & Chr(34) & _
  " -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File " & _
  Chr(34) & launchScript & Chr(34)
shell.CurrentDirectory = projectRoot
shell.Run command, 0, False
