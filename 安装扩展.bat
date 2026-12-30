@echo off
chcp 65001 >nul
title 7连翻算牌器 · 安装到日常 Chrome
echo.
echo   ============================================
echo     7连翻 BGA 实时算牌器 · 一次性安装（约 30 秒）
echo   ============================================
echo.
echo   正在打开 Chrome 扩展管理页…
echo.
echo   请按下面 3 步操作（只需一次，之后日常浏览器自动生效）：
echo.
echo     1. 打开右上角「开发者模式」开关
echo     2. 点左上角「加载已解压的扩展程序」
echo     3. 选中本文件夹里的 extension 目录，点「选择文件夹」
echo.
echo   装好后：用日常 Chrome 打开任意 BGA《7连翻 / Flip 7》牌桌，
echo   右上角自动出现「🍃 7连翻算牌器」浮窗，无需专用窗口、无需登录两次。
echo.
echo   --------------------------------------------
echo   注意：extension 文件夹不要删除或移动，Chrome 会一直读取它。
echo   --------------------------------------------
echo.
start "" "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" "chrome://extensions/"
pause
