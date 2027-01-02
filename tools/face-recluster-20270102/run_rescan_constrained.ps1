# Resume/group-candidate face rescan with CPU budget: 6 logical cores (0x3F) + BelowNormal.
$ErrorActionPreference = 'Stop'
$base = 'D:\工作综合区\joplin-migration\work\face-recluster-20270102'
$env:PYTHONIOENCODING = 'utf-8'
$env:OMP_NUM_THREADS = '6'
$env:OPENBLAS_NUM_THREADS = '6'
$out = Join-Path $base 'rescan.out'
$err = Join-Path $base 'rescan.err'
$py = Start-Process -FilePath 'D:\Program\JianxiaAI-CreativePack-v2.2\python\python.exe' `
    -ArgumentList 'rescan_group_candidates.py' -WorkingDirectory $base `
    -RedirectStandardOutput $out -RedirectStandardError $err `
    -PassThru -WindowStyle Hidden
Start-Sleep -Milliseconds 500
$py.ProcessorAffinity = [IntPtr]0x3F   # 6 logical cores, same budget as earlier scan
$py.PriorityClass = 'BelowNormal'
Write-Output ("rescan pid={0} affinity=0x{1:X} priority={2}" -f $py.Id, [int64]$py.ProcessorAffinity, $py.PriorityClass)
$py.WaitForExit()
Write-Output ("rescan exit code={0}" -f $py.ExitCode)
