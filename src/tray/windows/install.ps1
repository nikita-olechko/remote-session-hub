# Adds Start menu and Startup shortcuts for the Remote Session Hub tray app.
param([switch]$NoStartup)

. (Join-Path $PSScriptRoot 'shortcut.ps1')

$links = @(Join-Path ([Environment]::GetFolderPath('Programs')) 'Remote Session Hub.lnk')
if (-not $NoStartup) { $links += Join-Path ([Environment]::GetFolderPath('Startup')) 'Remote Session Hub.lnk' }
foreach ($link in $links) {
  New-ConnectorShortcut $link
  Write-Output $link
}
