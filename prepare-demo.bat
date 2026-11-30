@echo off
call "%~dp0run-project.bat" --prepare-demo %*
exit /b %errorlevel%
