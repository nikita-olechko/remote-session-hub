# Types a message into the console a process is attached to, as a bracketed paste followed by Enter.
param([Parameter(Mandatory)][uint32]$TargetPid, [Parameter(Mandatory)][string]$MessageFile)

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class ConsoleTyper {
  [DllImport("kernel32.dll")] static extern bool FreeConsole();
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern IntPtr CreateFile(string name, uint access, uint share, IntPtr security, uint creation, uint flags, IntPtr template);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [StructLayout(LayoutKind.Explicit, CharSet = CharSet.Unicode)]
  struct InputRecord {
    [FieldOffset(0)] public ushort EventType;
    [FieldOffset(4)] public int KeyDown;
    [FieldOffset(8)] public ushort RepeatCount;
    [FieldOffset(10)] public ushort VirtualKeyCode;
    [FieldOffset(12)] public ushort VirtualScanCode;
    [FieldOffset(14)] public char UnicodeChar;
    [FieldOffset(16)] public uint ControlKeyState;
  }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
  static extern bool WriteConsoleInput(IntPtr input, InputRecord[] records, uint length, out uint written);

  static void Key(List<InputRecord> records, char c, ushort vk) {
    var down = new InputRecord { EventType = 1, KeyDown = 1, RepeatCount = 1, VirtualKeyCode = vk, UnicodeChar = c };
    var up = down;
    up.KeyDown = 0;
    records.Add(down);
    records.Add(up);
  }

  public static bool Type(uint pid, string text) {
    var records = new List<InputRecord>();
    foreach (char c in "\u001b[200~" + text.Replace("\r\n", "\n").Replace('\n', '\r') + "\u001b[201~") Key(records, c, 0);
    FreeConsole();
    if (!AttachConsole(pid)) return false;
    IntPtr input = CreateFile("CONIN$", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
    uint written;
    bool ok = WriteConsoleInput(input, records.ToArray(), (uint)records.Count, out written);
    System.Threading.Thread.Sleep(300);
    var enter = new List<InputRecord>();
    Key(enter, '\r', 13);
    ok = ok && WriteConsoleInput(input, enter.ToArray(), (uint)enter.Count, out written);
    CloseHandle(input);
    FreeConsole();
    return ok;
  }
}
"@

$text = [System.IO.File]::ReadAllText($MessageFile, [System.Text.Encoding]::UTF8)
if (-not [ConsoleTyper]::Type($TargetPid, $text)) { exit 1 }
