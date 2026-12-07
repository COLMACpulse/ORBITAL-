@echo off
rem ORBITAL Motion Studio for Windows. Double-click to open the window.
cd /d "%~dp0\..\.."
py tools\motion\studio.py
if errorlevel 1 pause
