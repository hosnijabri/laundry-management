@echo off
rem Nightly database backup, run by Windows Task Scheduler. Appends to backups\backup.log.
cd /d "%~dp0.."
if not exist backups mkdir backups
call npm run db:backup >> backups\backup.log 2>&1
