' Starts the Remote Session Hub tray app without a console window
Set fso = CreateObject("Scripting.FileSystemObject")
tray = fso.BuildPath(fso.GetParentFolderName(WScript.ScriptFullName), "tray.ps1")
CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & tray & """", 0, False
