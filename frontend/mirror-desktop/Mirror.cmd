@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  py -3 -c "import sys, tkinter; assert sys.version_info >= (3,11)" || goto needpython
  py -3 -m venv .venv || goto failed
)
.venv\Scripts\python.exe -c "import xlwings, win32gui, psutil" 2>nul
if errorlevel 1 .venv\Scripts\python.exe -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
.venv\Scripts\python.exe mirror.py
if errorlevel 1 goto failed
exit /b 0
:needpython
echo Install Python 3.13 with the Python launcher and Tk from python.org.
:failed
echo Mirror could not start. Check your network and Excel installation.
pause
exit /b 1
