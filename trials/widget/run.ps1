# Runs the widget trial, closes the main window and checks that the widget stays.
$dist = Join-Path $PSScriptRoot "dist"
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Win {
  delegate bool Cb(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cb c, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public static List<string> List(uint pid) { var r = new List<string>(); EnumWindows((h,l)=>{ uint p; GetWindowThreadProcessId(h, out p); var s=new StringBuilder(200); GetWindowText(h,s,200); if(p==pid && IsWindowVisible(h) && s.Length>0) r.Add(s+" style=0x"+GetWindowLong(h,-16).ToString("X")+" ex=0x"+GetWindowLong(h,-20).ToString("X")); return true; }, IntPtr.Zero); return r; }
  public static void Close(uint pid, string title) { EnumWindows((h,l)=>{ uint p; GetWindowThreadProcessId(h, out p); var s=new StringBuilder(200); GetWindowText(h,s,200); if(p==pid && s.ToString()==title) PostMessage(h,0x10,IntPtr.Zero,IntPtr.Zero); return true; }, IntPtr.Zero); }
}
"@
try { $p = Start-Process (Join-Path $dist "widget-trial.exe") -PassThru -RedirectStandardOutput (Join-Path $dist "out.log") -ErrorAction Stop }
catch { "BLOCKED: $($_.Exception.Message)"; exit 2 }
Start-Sleep 9
"before closing main:"; [Win]::List($p.Id)
[Win]::Close($p.Id, "Keepmarble trial main")
Start-Sleep 7
"after closing main:"; [Win]::List($p.Id)
"still running: $(-not $p.HasExited)"
Get-Content (Join-Path $dist "out.log")
if (-not $p.HasExited) { Stop-Process -Id $p.Id }
