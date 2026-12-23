@echo off
setlocal
chcp 65001 >nul
title 桃園即時通 (lah-messenger) 正式建置

pushd "%~dp0"

echo ==================================================
echo   開始建置 桃園即時通 (lah-messenger)
echo   工作目錄：%CD%
echo ==================================================
echo.

where yarn >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    call yarn tauri:build
) else (
    echo [提示] 找不到 yarn，改以 npm run tauri:build 執行...
    call npm run tauri:build
)

set "BUILD_EXIT=%ERRORLEVEL%"

echo.
if %BUILD_EXIT% NEQ 0 (
    echo ==================================================
    echo   [失敗] 建置過程發生錯誤，結束碼：%BUILD_EXIT%
    echo ==================================================
) else (
    echo ==================================================
    echo   [完成] 建置成功！安裝檔已複製至 dist\ 目錄。
    echo ==================================================
)

popd
echo.
pause
exit /b %BUILD_EXIT%
