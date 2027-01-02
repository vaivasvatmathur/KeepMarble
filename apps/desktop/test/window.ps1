# Lists the app's windows, or closes one. The journey uses it on Windows, where a browser tool cannot see frames.
param([int]$Id, [string]$Close)
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Win {
  delegate bool Cb(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cb c, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] struct Box { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Box b);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Box b);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public static List<string> Each(uint pid, string close) { var r = new List<string>(); EnumWindows((h,l)=>{ uint p; GetWindowThreadProcessId(h, out p); var s=new StringBuilder(200); GetWindowText(h,s,200); if(p==pid && IsWindowVisible(h) && s.Length>0) { Box a, c; GetWindowRect(h, out a); GetClientRect(h, out c); r.Add(s+"|"+((a.R-a.L)-(c.R-c.L))+"|"+((a.B-a.T)-(c.B-c.T))); if(s.ToString()==close) PostMessage(h,0x10,IntPtr.Zero,IntPtr.Zero); } return true; }, IntPtr.Zero); return r; }
}
"@
[Win]::Each($Id, $Close)
