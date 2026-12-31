@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\install-windows.ps1"
if errorlevel 1 (
  echo.
  echo Cai dat khong thanh cong. Hay doc thong bao loi o tren.
  pause
  exit /b 1
)
echo.
echo Da cai dat xong.
echo Chi con mot shortcut Codex tren Desktop.
echo Bam Codex de mo thang giao dien chinh. Man hinh cho va loi chao dang tat mac dinh.
pause
