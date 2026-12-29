# Notification-area app that keeps remote-session-hub running and lets it be closed from the taskbar.
param([string]$Node = '')

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
. (Join-Path $PSScriptRoot 'shortcut.ps1')

$mutex = New-Object System.Threading.Mutex($false, 'Local\remote-session-hub-tray')
if (-not $mutex.WaitOne(0)) { exit 0 }

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..\..')
$main = Join-Path $repoRoot 'src\main.js'
$dataDir = Join-Path $HOME '.remote-session-hub'
$configFile = Join-Path $dataDir 'config.json'
$startupLink = Join-Path ([Environment]::GetFolderPath('Startup')) 'Remote Session Hub.lnk'
if (-not $Node) { $Node = (Get-Command node -ErrorAction SilentlyContinue).Source }
if (-not $Node) { $Node = Join-Path $env:ProgramFiles 'nodejs\node.exe' }

$EXIT_ALREADY_RUNNING = 3
$script:child = $null
$script:quitting = $false
$script:restartAt = [DateTime]::MinValue
$script:failures = 0

function New-TrayIcon {
  $bitmap = New-Object System.Drawing.Bitmap 32, 32
  $g = [System.Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode = 'AntiAlias'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(217, 119, 87))), 1, 1, 30, 30)
  $font = New-Object System.Drawing.Font('Segoe UI', 15, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $format = New-Object System.Drawing.StringFormat
  $format.Alignment = 'Center'; $format.LineAlignment = 'Center'
  $g.DrawString('C', $font, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF 0, 1, 32, 32), $format)
  $g.Dispose()
  [System.Drawing.Icon]::FromHandle($bitmap.GetHicon())
}

function Get-SiteUrl {
  try {
    $config = Get-Content $configFile -Raw | ConvertFrom-Json
    if ($config.tunnel.enabled -and $config.tunnel.hostname) { return "https://$($config.tunnel.hostname)" }
    if ($config.agent.hubUrl) { return $config.agent.hubUrl }
  } catch {}
  'http://127.0.0.1:7878'
}

function Start-Connector {
  $info = New-Object System.Diagnostics.ProcessStartInfo
  $info.FileName = $Node
  $info.Arguments = "`"$main`""
  $info.WorkingDirectory = "$repoRoot"
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  $script:child = [System.Diagnostics.Process]::Start($info)
}

function Stop-Connector {
  if ($script:child -and -not $script:child.HasExited) {
    & taskkill.exe /PID $script:child.Id /T /F | Out-Null
  }
}

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = New-TrayIcon
$tray.Text = 'Remote Session Hub'
$menu = New-Object System.Windows.Forms.ContextMenuStrip

$open = $menu.Items.Add('Open ' + ((Get-SiteUrl) -replace '^https?://', ''))
$open.Font = New-Object System.Drawing.Font($open.Font, [System.Drawing.FontStyle]::Bold)
$open.add_Click({ Start-Process (Get-SiteUrl) })
$menu.Items.Add('Open logs').add_Click({ Start-Process (Join-Path $dataDir 'logs') }) | Out-Null
$menu.Items.Add('Restart connector').add_Click({ Stop-Connector; $script:failures = 0; $script:restartAt = [DateTime]::MinValue }) | Out-Null
$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator)) | Out-Null

$startup = New-Object System.Windows.Forms.ToolStripMenuItem 'Open on startup'
$startup.CheckOnClick = $true
$startup.Checked = Test-Path $startupLink
$startup.add_CheckedChanged({
  if ($startup.Checked) { New-ConnectorShortcut $startupLink } else { Remove-Item $startupLink -ErrorAction SilentlyContinue }
})
$menu.Items.Add($startup) | Out-Null
$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator)) | Out-Null
$menu.Items.Add('Quit').add_Click({
  $script:quitting = $true
  Stop-Connector
  $tray.Visible = $false
  [System.Windows.Forms.Application]::Exit()
}) | Out-Null

$tray.ContextMenuStrip = $menu
$tray.add_MouseClick({ if ($_.Button -eq 'Left') { Start-Process (Get-SiteUrl) } })
$tray.Visible = $true

# Restarts the connector after unexpected exits, backing off up to a minute.
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 2000
$timer.add_Tick({
  if ($script:quitting) { return }
  if ($script:child -and -not $script:child.HasExited) { $script:failures = 0; return }
  if ($script:child -and $script:child.ExitCode -eq $EXIT_ALREADY_RUNNING) {
    $tray.ShowBalloonTip(5000, 'Remote Session Hub', 'The connector is already running outside this app.', 'Warning')
    $script:child = $null
    $script:restartAt = (Get-Date).AddSeconds(30)
    return
  }
  if ($script:child) {
    $script:failures++
    $script:restartAt = (Get-Date).AddSeconds([Math]::Min(60, 5 * $script:failures))
    $script:child = $null
  }
  if ((Get-Date) -ge $script:restartAt) { Start-Connector }
})
$timer.Start()

Start-Connector
[System.Windows.Forms.Application]::Run()
$tray.Dispose()
$mutex.ReleaseMutex()
