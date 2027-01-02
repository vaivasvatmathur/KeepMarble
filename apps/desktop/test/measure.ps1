# Processor time and memory of the app and all WebView2 processes it started, at rest.
param([int]$Id, [int]$Seconds = 30)
function Get-Family { $all = Get-CimInstance Win32_Process; $ids = @($Id); do { $n = $ids.Count; $ids = @($ids + ($all | Where-Object { $ids -contains $_.ParentProcessId }).ProcessId | Where-Object { $_ } | Select-Object -Unique) } while ($ids.Count -ne $n); Get-Process -Id $ids -ErrorAction SilentlyContinue }
$before = (Get-Family | Measure-Object -Property CPU -Sum).Sum
Start-Sleep $Seconds
$family = Get-Family
$cpu = (($family | Measure-Object -Property CPU -Sum).Sum - $before) / $Seconds / [Environment]::ProcessorCount * 100
# Private memory: pages that several processes share are not counted several times.
$private = (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $family.Id -contains $_.IDProcess } | Measure-Object -Property WorkingSetPrivate -Sum).Sum / 1MB
"{0:N2}|{1:N0}|{2:N0}|{3}" -f $cpu, $private, (($family | Measure-Object -Property WorkingSet64 -Sum).Sum / 1MB), $family.Count
