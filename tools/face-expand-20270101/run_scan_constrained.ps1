# Resume the extended face scan with a hard CPU budget:
# 6 logical cores (0x3F) and BelowNormal priority, per user request 2027-01-02.
$ErrorActionPreference = 'Stop'
$base = 'D:\工作综合区\joplin-migration\work\face-expand'
$env:PYTHONIOENCODING = 'utf-8'
$env:OMP_NUM_THREADS = '6'
$env:OPENBLAS_NUM_THREADS = '6'
$out = Join-Path $base 'scan_resume.out'
$err = Join-Path $base 'scan_resume.err'
$py = Start-Process -FilePath 'D:\Program\JianxiaAI-CreativePack-v2.2\python\python.exe' `
    -ArgumentList 'face_scan_ext.py' -WorkingDirectory $base `
    -RedirectStandardOutput $out -RedirectStandardError $err `
    -PassThru -WindowStyle Hidden
Start-Sleep -Milliseconds 500
$py.ProcessorAffinity = [IntPtr]0x3F   # 6 logical cores
$py.PriorityClass = 'BelowNormal'
Write-Output ("scan pid={0} affinity=0x{1:X} priority={2}" -f $py.Id, [int64]$py.ProcessorAffinity, $py.PriorityClass)
$py.WaitForExit()
Write-Output ("scan exit code={0}" -f $py.ExitCode)
