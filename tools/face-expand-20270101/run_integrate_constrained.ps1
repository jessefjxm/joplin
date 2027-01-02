# Apply the completed face scan into live plugin-data while keeping CPU polite.
$ErrorActionPreference = 'Stop'
$base = 'D:\工作综合区\joplin-migration\work\face-expand'
$env:PYTHONIOENCODING = 'utf-8'
$out = Join-Path $base 'integrate_apply.out'
$err = Join-Path $base 'integrate_apply.err'
$py = Start-Process -FilePath 'D:\Program\JianxiaAI-CreativePack-v2.2\python\python.exe' `
    -ArgumentList 'integrate.py','--apply','--min-photos','3','--max-new','36' `
    -WorkingDirectory $base -RedirectStandardOutput $out -RedirectStandardError $err `
    -PassThru -WindowStyle Hidden
Start-Sleep -Milliseconds 500
$py.ProcessorAffinity = [IntPtr]0xFF   # up to 8 logical cores
$py.PriorityClass = 'BelowNormal'
Write-Output ("integrate pid={0} affinity=0x{1:X} priority={2}" -f $py.Id, [int64]$py.ProcessorAffinity, $py.PriorityClass)
$py.WaitForExit()
Write-Output ("integrate exit code={0}" -f $py.ExitCode)
