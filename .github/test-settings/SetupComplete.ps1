# Temporary: runs from SetupComplete.cmd once Windows Setup and OOBE are done,
# before anyone signs in, and has Shots.ps1 run at each sign-in, as the person
# signing in, with administrator rights, so it can pick up where it left off
# if Windows restarts.
$ErrorActionPreference = 'Continue'
$out = Join-Path $env:SystemDrive 'OpenWinTest'
[void](New-Item -ItemType Directory -Force -Path $out)

function Say([string]$Text) {
    Add-Content -LiteralPath (Join-Path $out 'setupcomplete.log') -Value ('{0:HH:mm:ss} {1}' -f (Get-Date), $Text)
    try {
        $port = New-Object System.IO.Ports.SerialPort 'COM1', 115200
        $port.Open()
        $port.WriteLine("OPENWIN-TEST $Text")
        $port.Close()
    }
    catch { }
}

$version = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
Say "Windows is set up: $($version.ProductName), $($version.DisplayVersion), build $($version.CurrentBuild).$($version.UBR)"

try {
    $powershell = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $script = "$env:SystemRoot\Setup\Test\Shots.ps1"
    # conhost --headless runs it without a console window, which Windows
    # Terminal, Windows' default terminal, would show even when told to hide.
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" -Argument "--headless `"$powershell`" -NoProfile -ExecutionPolicy Bypass -File `"$script`""
    $trigger = New-ScheduledTaskTrigger -AtLogOn
    $principal = New-ScheduledTaskPrincipal -GroupId 'S-1-5-32-545' -RunLevel Highest
    $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Hours 8) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
    [void](Register-ScheduledTask -TaskName 'OpenWinTestShots' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force)
    Say 'pictures ready'
}
catch { Say "couldn't set up the pictures: $($_.Exception.Message)" }
Say 'setup complete'
