# Sends Ctrl+C to the console that a process is attached to, so it can shut down cleanly.
param([Parameter(Mandatory)][uint32]$TargetPid)

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class ConsoleSignal {
  [DllImport("kernel32.dll")] static extern bool FreeConsole();
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll")] static extern bool SetConsoleCtrlHandler(IntPtr handler, bool add);
  [DllImport("kernel32.dll")] static extern bool GenerateConsoleCtrlEvent(uint ctrlEvent, uint group);
  public static bool CtrlC(uint pid) {
    FreeConsole();
    if (!AttachConsole(pid)) return false;
    SetConsoleCtrlHandler(IntPtr.Zero, true);
    bool sent = GenerateConsoleCtrlEvent(0, 0);
    System.Threading.Thread.Sleep(500);
    FreeConsole();
    return sent;
  }
}
"@

if (-not [ConsoleSignal]::CtrlC($TargetPid)) { exit 1 }
