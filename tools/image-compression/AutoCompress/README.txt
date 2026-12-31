Joplin automatic image compression watcher
========================================

Installed 2026-12-20.

Files:
- watcher.py       : incremental compressor and daemon
- recycle_files.ps1: sends superseded originals to the Windows Recycle Bin
- state.json       : per-resource baseline/processed signatures
- watcher.log      : activity log
- watcher.lock     : single-instance lock
- recycle-list.txt : temporary list used by the recycler

Scheduled task:
  Joplin Auto Compress Images
  - starts at user logon
  - also has a daily 08:00 trigger
  - the daemon itself only works from 08:00 to 24:00
  - runs hidden through pythonw.exe
  - it requires Joplin to be running and the Web Clipper data API
    (http://127.0.0.1:41184) to be enabled. Clipper autostart is kept on.

What it does:
- Every 10 minutes, and shortly after Joplin reports "Sync: finished" in
  JoplinProfile\log.txt, checks for new/changed image resources.
- Only resources not present in state.json (or whose blob_updated_time/size
  changed) are considered. The initial state contains all 35,594 image
  resources that existed when this was installed, so the migration is not
  reprocessed.
- Same policy as the one-off migration:
  JPEG/PNG -> lossy WebP q85 (2026-12-31 用户要求「所有图片都用 q85」后，
  PNG 由无损 WebP 改为有损 q85，JPEG 不再按源质量跳过); no resizing;
  skip animated/MPO/GIF, unsupported formats and results that save less than 5%.
- Updates the same resource ID through the Joplin API, so note links do not
  change. Joplin then syncs the compressed version.
- Superseded original files are moved to the Windows Recycle Bin when the
  Recycle Bin is below the safety guard of approximately 82 GB. If the
  Recycle Bin is full, they are left in place and the watcher logs that it
  skipped housekeeping; empty the Recycle Bin to let the next pass clean them.
  Nothing is permanently deleted by this automation.

Coverage and limitations:
- Works for images arriving from this PC, other PCs and phones once they have
  synced down into this PC's Joplin profile. Phone/other-PC originals will be
  uploaded once first, then replaced by the compressed version after this PC
  processes them.
- Requires this PC to be on and Joplin to be running (08:00-24:00). If the PC
  is off, processing is deferred until the next active scan.
- E2EE sync means compression must happen on a Joplin client, not on the
  WebDAV server.

Manual control:
  Start:   Start-ScheduledTask -TaskName 'Joplin Auto Compress Images'
  Stop:    Stop-ScheduledTask  -TaskName 'Joplin Auto Compress Images'
  Disable: Disable-ScheduledTask -TaskName 'Joplin Auto Compress Images'
  Enable:  Enable-ScheduledTask  -TaskName 'Joplin Auto Compress Images'
  One scan: use the python.exe runtime with watcher.py --once

Security: the Web Clipper server listens only on 127.0.0.1 and requires the
Joplin API token from JoplinProfile\settings.json.
