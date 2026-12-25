# ATOMS Mirror for Windows. Chrome starts this file for the ATOMS Mirror extension and stops it with
# the session. Every two seconds it writes which application is in front, as one of the codes below.
# Any other application is reported as "other". No titles, keys, screenshots or network access.
param([switch]$Check)
$ErrorActionPreference = 'Stop'
$known = @{
  excel = 'excel'; winword = 'word'; powerpnt = 'powerpoint'; outlook = 'outlook'; olk = 'outlook'
  zalo = 'zalo'; 'ms-teams' = 'teams'; teams = 'teams'; slack = 'slack'; telegram = 'telegram'
  notion = 'notion'; code = 'code'; explorer = 'files'; acrord32 = 'pdf'; acrobat = 'pdf'
  notepad = 'notes'; chrome = 'browser'; msedge = 'browser'; firefox = 'browser'
}
Add-Type -Namespace Mirror -Name Front -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr window, out uint process);
'@
$out = [Console]::OpenStandardOutput()
function Send($message) {
  $bytes = [Text.Encoding]::ASCII.GetBytes((ConvertTo-Json $message -Compress))
  # Chrome expects a four-byte length before each message.
  $out.Write([BitConverter]::GetBytes([int]$bytes.Length), 0, 4)
  $out.Write($bytes, 0, $bytes.Length)
  $out.Flush()
}
function Front {
  [uint32]$id = 0
  [void][Mirror.Front]::GetWindowThreadProcessId([Mirror.Front]::GetForegroundWindow(), [ref]$id)
  $process = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($process -and $known.ContainsKey($process.ProcessName)) { $known[$process.ProcessName] } else { 'other' }
}
if ($Check) { [void](Front); 'ready'; exit }
Send @{ version = '1.0.0'; os = 'windows' }
while ($true) {
  Send @{ app = (Front) }
  Start-Sleep -Seconds 2
}
