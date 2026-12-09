' BARATYPE: start the game without a console window.
Option Explicit
Dim fso, shell, folder, script
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
script = folder & "\launcher.ps1"
If Not fso.FileExists(script) Then
  MsgBox "launcher.ps1 not found next to this file.", 16, "BARATYPE"
  WScript.Quit 1
End If
shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & script & """", 0, False
