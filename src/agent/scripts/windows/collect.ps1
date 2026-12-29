# Prints this machine's scheduled tasks, startup items, script processes and TCP endpoints as JSON.
param([string]$Roots = '')

$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$INTERPRETERS = @('python.exe', 'pythonw.exe', 'node.exe', 'powershell.exe', 'pwsh.exe', 'wscript.exe', 'cscript.exe', 'bun.exe', 'deno.exe', 'java.exe', 'javaw.exe')
$rootList = @($Roots -split '\|' | Where-Object { $_ } | ForEach-Object { $_.TrimEnd('\').ToLower() + '\' })

function Iso($date) {
  if (-not $date -or $date.Year -lt 2000) { return $null }
  return $date.ToUniversalTime().ToString('o')
}

function Trigger($t) {
  $kind = $t.CimClass.CimClassName -replace '^MSFT_Task', '' -replace 'Trigger$', ''
  [ordered]@{
    kind = $kind
    enabled = $t.Enabled
    start = $t.StartBoundary
    daysInterval = $t.DaysInterval
    weeksInterval = $t.WeeksInterval
    daysOfWeek = $t.DaysOfWeek
    repeat = $t.Repetition.Interval
    repeatFor = $t.Repetition.Duration
    delay = $t.Delay
  }
}

$tasks = Get-ScheduledTask | Where-Object { $_.TaskPath -notlike '\Microsoft\*' } | ForEach-Object {
  $info = $_ | Get-ScheduledTaskInfo
  [ordered]@{
    path = $_.TaskPath
    name = $_.TaskName
    state = [string]$_.State
    author = $_.Author
    description = $_.Description
    actions = @($_.Actions | ForEach-Object {
      if ($_.Execute) { [ordered]@{ execute = $_.Execute; arguments = $_.Arguments; workingDir = $_.WorkingDirectory } }
      else { [ordered]@{ execute = $null; com = $_.ClassId } }
    })
    triggers = @($_.Triggers | ForEach-Object { Trigger $_ })
    lastRun = Iso $info.LastRunTime
    lastResult = $info.LastTaskResult
    nextRun = Iso $info.NextRunTime
    missedRuns = $info.NumberOfMissedRuns
  }
}

function Approved($key, $name) {
  $value = (Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\$key").$name
  if (-not $value) { return $true }
  return ($value[0] % 2) -eq 0
}

$shell = New-Object -ComObject WScript.Shell
$startup = @()
foreach ($scope in @(@{ dir = [Environment]::GetFolderPath('Startup'); where = 'user' }, @{ dir = [Environment]::GetFolderPath('CommonStartup'); where = 'all users' })) {
  Get-ChildItem $scope.dir -File | Where-Object { $_.Name -ne 'desktop.ini' } | ForEach-Object {
    $item = [ordered]@{ source = 'Startup folder'; scope = $scope.where; name = $_.BaseName; file = $_.FullName; enabled = (Approved 'StartupFolder' $_.Name); modified = (Iso $_.LastWriteTime) }
    if ($_.Extension -eq '.lnk') {
      $link = $shell.CreateShortcut($_.FullName)
      $item.execute = $link.TargetPath; $item.arguments = $link.Arguments; $item.workingDir = $link.WorkingDirectory
    } else {
      $item.execute = $_.FullName
    }
    $startup += $item
  }
}
foreach ($hive in @(@{ key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; where = 'user'; approved = 'Run' }, @{ key = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run'; where = 'all users'; approved = 'Run' })) {
  (Get-ItemProperty $hive.key).PSObject.Properties | Where-Object { $_.Name -notlike 'PS*' } | ForEach-Object {
    $startup += [ordered]@{ source = 'Run key'; scope = $hive.where; name = $_.Name; command = [string]$_.Value; enabled = (Approved $hive.approved $_.Name) }
  }
}

$all = Get-CimInstance Win32_Process
$tree = @($all | ForEach-Object { [ordered]@{ pid = $_.ProcessId; ppid = $_.ParentProcessId; name = $_.Name } })
$processes = @($all | Where-Object {
  $exe = ([string]$_.ExecutablePath).ToLower()
  ($INTERPRETERS -contains $_.Name.ToLower()) -or ($rootList | Where-Object { $exe.StartsWith($_) })
} | ForEach-Object {
  [ordered]@{
    pid = $_.ProcessId; ppid = $_.ParentProcessId; name = $_.Name; exe = $_.ExecutablePath
    commandLine = $_.CommandLine; started = (Iso $_.CreationDate); memoryMb = [math]::Round($_.PrivatePageCount / 1MB)
  }
})

$tcp = @(Get-NetTCPConnection -State Listen, Established | ForEach-Object {
  [ordered]@{ pid = $_.OwningProcess; state = [string]$_.State; localAddress = $_.LocalAddress; localPort = $_.LocalPort; remoteAddress = $_.RemoteAddress; remotePort = $_.RemotePort }
})

[ordered]@{ tasks = @($tasks); startup = $startup; processes = $processes; tree = $tree; tcp = $tcp } | ConvertTo-Json -Depth 6 -Compress
