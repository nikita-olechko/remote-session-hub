# Creates a .lnk that starts the tray app through launch.vbs.
function New-ConnectorShortcut([string]$path) {
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
  $link.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'
  $link.Arguments = "`"$(Join-Path $PSScriptRoot 'launch.vbs')`""
  $link.WorkingDirectory = "$(Resolve-Path (Join-Path $PSScriptRoot '..\..\..'))"
  $link.Description = 'Remote Session Hub'
  $link.Save()
}
