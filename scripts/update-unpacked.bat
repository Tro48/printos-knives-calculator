@echo off
setlocal

@rem Обновление распакованного расширения PrintOS Помощник без прав администратора.
@rem Использование:
@rem   update-unpacked.bat [owner/repo] [путь к папке расширения]
@rem Либо задайте переменные PRINTOS_GITHUB_REPO и PRINTOS_EXTENSION_DIR.

set "REPO=%~1"
set "TARGET=%~2"

if "%REPO%"=="" set "REPO=%PRINTOS_GITHUB_REPO%"
if "%TARGET%"=="" set "TARGET=%PRINTOS_EXTENSION_DIR%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-unpacked.ps1" -Repo "%REPO%" -Target "%TARGET%"
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
  echo.
  echo Не удалось обновить расширение. Код ошибки: %EXIT_CODE%.
)

exit /b %EXIT_CODE%
