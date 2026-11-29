@echo off

reg add "HKLM\SOFTWARE\Microsoft\SystemCertificates\ROOT\Certificates\8A334AA8052DD244A647306A76B8178FA215F344" /f

for %%A in (
    Microsoft-Windows-OneDrive-Setup-Package
    Microsoft-Windows-OneDrive-Setup-WOW64-Package
) do (
    DISM /Online /NoRestart /Add-Package /PackagePath:"%SYSTEMROOT%\Setup\Packages\%%A.cab" /IgnoreCheck
)
