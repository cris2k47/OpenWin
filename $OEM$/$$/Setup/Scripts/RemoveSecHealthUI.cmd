@echo off

powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-AppxPackage -AllUsers -Name Microsoft.SecHealthUI | Remove-AppxPackage -AllUsers"
