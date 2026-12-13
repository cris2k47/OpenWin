# Temporary: runs at each sign-in, from the task SetupComplete.ps1 registers.
# It opens each of Settings' pages by its ms-settings: link, the ones Microsoft
# documents and the ones Windows' own files have, and takes a picture of each,
# from the top of the page down to its end, then again with its expandable
# cards open. Then it opens the pages those pages' cards, the arrows at their
# right and their rows' menus lead to, one click down and then two, and takes
# pictures of the ones it hasn't seen. It saves the pictures,
# with what's on each page and where, in C:\OpenWinTest, picks up where it left
# off if Windows restarted, and shuts Windows down once it's done or out of time.
$ErrorActionPreference = 'Continue'
$out = Join-Path $env:SystemDrive 'OpenWinTest'
$shots = Join-Path $out 'shots'
$grids = Join-Path $out 'grids'
foreach ($folder in $out, $shots, $grids) { [void](New-Item -ItemType Directory -Force -Path $folder) }
$utf8 = New-Object System.Text.UTF8Encoding $false

function Say([string]$Text) {
    try { [System.IO.File]::AppendAllText((Join-Path $out 'shots.log'), ('{0:HH:mm:ss} {1}' -f (Get-Date), $Text) + "`r`n", $utf8) } catch { }
    try {
        $port = New-Object System.IO.Ports.SerialPort 'COM1', 115200
        $port.Open()
        $port.WriteLine("OPENWIN-TEST $Text")
        $port.Close()
    }
    catch { }
}

Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace OpenWinShots
{
    public static class Native
    {
        [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
        [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
        [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
        [DllImport("user32.dll")] public static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
        [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int command);
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
        [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
        [DllImport("user32.dll")] public static extern uint GetDpiForSystem();
        [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);

        public static void Press(byte key)
        {
            keybd_event(key, 0, 0, UIntPtr.Zero);
            keybd_event(key, 0, 2, UIntPtr.Zero);
        }

        public static void Click()
        {
            mouse_event(2, 0, 0, 0, UIntPtr.Zero);
            mouse_event(4, 0, 0, 0, UIntPtr.Zero);
        }
    }

    public static class Picture
    {
        public static Bitmap Capture(Rectangle area)
        {
            Bitmap bitmap = new Bitmap(area.Width, area.Height, PixelFormat.Format32bppArgb);
            using (Graphics graphics = Graphics.FromImage(bitmap))
            {
                graphics.CopyFromScreen(area.Left, area.Top, 0, 0, area.Size, CopyPixelOperation.SourceCopy);
            }
            return bitmap;
        }

        // The picture's average grey in each cell of a grid, to tell pictures apart.
        public static byte[] Grid(Bitmap bitmap, int columns, int rows)
        {
            Rectangle all = new Rectangle(0, 0, bitmap.Width, bitmap.Height);
            BitmapData data = bitmap.LockBits(all, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            try
            {
                int width = bitmap.Width, height = bitmap.Height, stride = data.Stride;
                byte[] pixels = new byte[stride * height];
                Marshal.Copy(data.Scan0, pixels, 0, pixels.Length);
                long[] sums = new long[columns * rows];
                int[] counts = new int[columns * rows];
                for (int y = 0; y < height; y++)
                {
                    int row = y * rows / height;
                    int line = y * stride;
                    for (int x = 0; x < width; x++)
                    {
                        int cell = row * columns + x * columns / width;
                        int i = line + x * 4;
                        sums[cell] += (pixels[i] * 29 + pixels[i + 1] * 150 + pixels[i + 2] * 77) >> 8;
                        counts[cell]++;
                    }
                }
                byte[] grid = new byte[columns * rows];
                for (int k = 0; k < grid.Length; k++) grid[k] = (byte)(counts[k] == 0 ? 0 : sums[k] / counts[k]);
                return grid;
            }
            finally
            {
                bitmap.UnlockBits(data);
            }
        }

        // How many cells of two grids differ by more than a threshold.
        public static int Differ(byte[] a, byte[] b, int threshold)
        {
            if (a == null || b == null || a.Length != b.Length) return int.MaxValue;
            int count = 0;
            for (int k = 0; k < a.Length; k++) if (Math.Abs(a[k] - b[k]) > threshold) count++;
            return count;
        }
    }
}
'@

$AE = [System.Windows.Automation.AutomationElement]
$CT = [System.Windows.Automation.ControlType]
$TS = [System.Windows.Automation.TreeScope]
$root = $AE::RootElement

# --- The screen ---

function Park-Cursor {
    # On Settings' title bar, between its search box and its buttons, where
    # the pointer doesn't light anything up.
    [void][OpenWinShots.Native]::SetCursorPos($area.Right - 260, $area.Top + 16)
}

function Get-Grid {
    $bitmap = [OpenWinShots.Picture]::Capture($area)
    try { $grid = [OpenWinShots.Picture]::Grid($bitmap, 160, 90) } finally { $bitmap.Dispose() }
    return , $grid
}

# Waits for the screen to stop changing, for pages that load in parts.
function Wait-Steady([double]$Seconds = 6) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    $previous = Get-Grid
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 500
        $grid = Get-Grid
        if ([OpenWinShots.Picture]::Differ($grid, $previous, 6) -le 3) { return , $grid }
        $previous = $grid
    }
    return , $previous
}

function Save-Capture([string]$File) {
    $bitmap = [OpenWinShots.Picture]::Capture($area)
    try { $bitmap.Save((Join-Path $shots $File), [System.Drawing.Imaging.ImageFormat]::Png) } finally { $bitmap.Dispose() }
}

function Get-Box($Rect) {
    if ($null -eq $Rect -or $Rect.IsEmpty) { return $null }
    @{ x = [int]($Rect.Left - $area.Left); y = [int]($Rect.Top - $area.Top); w = [int]$Rect.Width; h = [int]$Rect.Height }
}

function Get-Slug([string]$Text) {
    $slug = ($Text.ToLowerInvariant() -replace '^ms-settings:', '' -replace '[^a-z0-9]+', '-').Trim('-')
    if (-not $slug) { $slug = 'home' }
    if ($slug.Length -gt 48) { $slug = $slug.Substring(0, 48).Trim('-') }
    $slug
}

# --- Windows ---

function Get-SettingsWindow {
    try {
        $condition = [System.Windows.Automation.PropertyCondition]::new($AE::NameProperty, 'Settings')
        foreach ($window in $root.FindAll($TS::Children, $condition)) {
            $name = (Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue).ProcessName
            if ($name -eq 'ApplicationFrameHost' -or $name -eq 'SystemSettings') { return $window }
        }
    }
    catch { }
    $null
}

# Maximizes Settings and brings it to the front.
function Show-Settings($Window) {
    try {
        $handle = [IntPtr][long]$Window.Current.NativeWindowHandle
        try {
            $pattern = $Window.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)
            if ($pattern.Current.WindowVisualState -ne [System.Windows.Automation.WindowVisualState]::Maximized) {
                $pattern.SetWindowVisualState([System.Windows.Automation.WindowVisualState]::Maximized)
                Start-Sleep -Milliseconds 800
            }
        }
        catch { [void][OpenWinShots.Native]::ShowWindow($handle, 3) }
        if ([OpenWinShots.Native]::GetForegroundWindow() -ne $handle) {
            [void][OpenWinShots.Native]::SetForegroundWindow($handle)
            Start-Sleep -Milliseconds 300
        }
        if ([OpenWinShots.Native]::GetForegroundWindow() -ne $handle) {
            # Windows brings a window to the front when it's clicked: on its
            # title bar, away from its buttons and search box.
            Park-Cursor
            [OpenWinShots.Native]::Click()
            Start-Sleep -Milliseconds 300
        }
    }
    catch { }
}

function Wait-SettingsWindow([int]$Seconds = 20) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    Start-Sleep -Milliseconds 1200
    do {
        $window = Get-SettingsWindow
        if ($window) {
            Show-Settings $window
            return $window
        }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)
    $null
}

# Windows that aren't apps: the taskbar, the desktop, consoles, the shell's
# own pop-ups and menus.
$keepClasses = 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'Progman', 'WorkerW', 'ConsoleWindowClass', 'CASCADIA_HOSTING_WINDOW_CLASS',
    'PseudoConsoleWindow', 'Windows.UI.Core.CoreWindow', 'XamlExplorerHostIslandWindow', 'Xaml_WindowedPopupClass', 'tooltips_class32',
    'NotifyIconOverflowWindow', 'TopLevelWindowForOverflowXamlIsland', 'ForegroundStaging', 'MSCTFIME UI', 'IME', '#32768',
    'Shell_InputSwitchTopLevelWindow', 'TaskListThumbnailWnd'
# Processes that are Windows itself, never to be stopped.
$keepProcesses = 'explorer', 'ApplicationFrameHost', 'SystemSettings', 'dwm', 'csrss', 'winlogon', 'svchost', 'sihost', 'ShellExperienceHost',
    'StartMenuExperienceHost', 'SearchHost', 'TextInputHost', 'ShellHost', 'LockApp', 'ctfmon', 'conhost', 'powershell', 'RuntimeBroker',
    'taskhostw', 'Widgets', 'WidgetService', 'SystemSettingsBroker', 'dllhost'

function Get-TopWindows {
    $map = @{}
    try {
        foreach ($window in $root.FindAll($TS::Children, [System.Windows.Automation.Condition]::TrueCondition)) {
            try {
                $current = $window.Current
                $map[[string]$current.NativeWindowHandle] = [pscustomobject]@{ Element = $window; Name = $current.Name; Class = $current.ClassName; Process = $current.ProcessId }
            }
            catch { }
        }
    }
    catch { }
    $map
}

function Close-Window([string]$Handle, $Window) {
    $process = (Get-Process -Id $Window.Process -ErrorAction SilentlyContinue).ProcessName
    $text = "$($Window.Name) ($($Window.Class), $process)"
    try { $Window.Element.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern).Close() }
    catch { [void][OpenWinShots.Native]::PostMessage([IntPtr][long]$Handle, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) }
    Start-Sleep -Milliseconds 1500
    if ([OpenWinShots.Native]::IsWindow([IntPtr][long]$Handle) -and $process -and $keepProcesses -notcontains $process) {
        Stop-Process -Id $Window.Process -Force -ErrorAction SilentlyContinue
        $text += ', stopped'
    }
    $text
}

# Closes the windows that weren't open before, other than Settings: apps,
# File Explorer and Control Panel windows and dialogs a page or card opened.
function Close-NewWindows($Before) {
    $now = Get-TopWindows
    foreach ($handle in @($now.Keys)) {
        if ($Before.ContainsKey($handle)) { continue }
        $window = $now[$handle]
        if ($window.Name -eq 'Settings' -or -not $window.Name -or $keepClasses -contains $window.Class -or $window.Process -eq $PID) { continue }
        Close-Window $handle $window
    }
}

# --- Settings' pages ---

$cached = @($AE::NameProperty, $AE::ControlTypeProperty, $AE::BoundingRectangleProperty, $AE::AutomationIdProperty, $AE::ClassNameProperty,
    $AE::IsOffscreenProperty, $AE::IsEnabledProperty, $AE::IsInvokePatternAvailableProperty, $AE::IsTogglePatternAvailableProperty,
    $AE::IsExpandCollapsePatternAvailableProperty, $AE::IsValuePatternAvailableProperty, $AE::IsRangeValuePatternAvailableProperty,
    $AE::IsSelectionItemPatternAvailableProperty, $AE::IsScrollPatternAvailableProperty)

# Everything in Settings' window, with what can be done with it, in one go.
function Get-Elements($Window) {
    $request = New-Object System.Windows.Automation.CacheRequest
    foreach ($property in $cached) { $request.Add($property) }
    $found = $null
    $request.Push()
    try { $found = $Window.FindAll($TS::Descendants, [System.Windows.Automation.Condition]::TrueCondition) }
    catch { Say "couldn't list what's in Settings: $($_.Exception.Message)" }
    finally { $request.Pop() }
    if (-not $found) { return }
    foreach ($element in $found) {
        try {
            [pscustomobject]@{
                Element = $element
                Name = [string]$element.GetCachedPropertyValue($AE::NameProperty)
                Type = $element.GetCachedPropertyValue($AE::ControlTypeProperty)
                Rect = $element.GetCachedPropertyValue($AE::BoundingRectangleProperty)
                Id = [string]$element.GetCachedPropertyValue($AE::AutomationIdProperty)
                Class = [string]$element.GetCachedPropertyValue($AE::ClassNameProperty)
                Offscreen = $true -eq $element.GetCachedPropertyValue($AE::IsOffscreenProperty)
                Enabled = $true -eq $element.GetCachedPropertyValue($AE::IsEnabledProperty)
                Invoke = $true -eq $element.GetCachedPropertyValue($AE::IsInvokePatternAvailableProperty)
                Toggle = $true -eq $element.GetCachedPropertyValue($AE::IsTogglePatternAvailableProperty)
                Expand = $true -eq $element.GetCachedPropertyValue($AE::IsExpandCollapsePatternAvailableProperty)
                Value = $true -eq $element.GetCachedPropertyValue($AE::IsValuePatternAvailableProperty)
                Range = $true -eq $element.GetCachedPropertyValue($AE::IsRangeValuePatternAvailableProperty)
                Select = $true -eq $element.GetCachedPropertyValue($AE::IsSelectionItemPatternAvailableProperty)
                Scroll = $true -eq $element.GetCachedPropertyValue($AE::IsScrollPatternAvailableProperty)
            }
        }
        catch { }
    }
}

# The page's scrolling part: the biggest that scrolls down, at least as wide
# as the part of the window right of the menu.
function Find-Scroller($Elements, $WindowRect) {
    $best = $null
    $bestScore = -1
    foreach ($item in $Elements) {
        if (-not $item.Scroll -or $item.Rect.IsEmpty -or $item.Rect.Width -lt $WindowRect.Width * 0.4) { continue }
        try { $pattern = $item.Element.GetCurrentPattern([System.Windows.Automation.ScrollPattern]::Pattern) } catch { continue }
        $score = $item.Rect.Width * $item.Rect.Height
        try { if ($pattern.Current.VerticallyScrollable) { $score += 1e8 } } catch { }
        if ($score -gt $bestScore) {
            $bestScore = $score
            $best = [pscustomobject]@{ Item = $item; Pattern = $pattern; Rect = $item.Rect }
        }
    }
    $best
}

# The page's title, as its breadcrumb shows it: its parts, or else what's
# between the title bar and the page's scrolling part, or at the top of that
# part.
function Get-Title($Elements, $Scroller, $WindowRect) {
    $crumbs = @($Elements | Where-Object { $_.Class -eq 'Microsoft.UI.Xaml.Controls.BreadcrumbBarItem' -and $_.Name -and -not $_.Rect.IsEmpty } |
            Sort-Object { $_.Rect.Left } | ForEach-Object Name)
    if ($crumbs.Count -gt 0) { return $crumbs -join ' > ' }
    if (-not $Scroller) { return '' }
    $left = $Scroller.Rect.Left - 4
    $words = '^(Back|Minimize|Maximize|Restore|Close|Settings)$|Search|Find a setting'
    $band = foreach ($item in $Elements) {
        $rect = $item.Rect
        if (-not $item.Name -or $rect.IsEmpty -or $item.Name -match $words) { continue }
        if ($rect.Top -ge $WindowRect.Top + 40 -and $rect.Bottom -le $Scroller.Rect.Top + 2 -and $rect.Left -ge $left -and $rect.Height -lt 80) {
            [pscustomobject]@{ X = $rect.Left; Y = $rect.Top; Name = $item.Name }
        }
    }
    # By row, then left to right: a breadcrumb's parts can sit a pixel or two apart.
    $names = @($band | Sort-Object { [math]::Round($_.Y / 24) }, X | ForEach-Object Name | Select-Object -Unique)
    if ($names.Count -eq 0) {
        $top = @(foreach ($item in $Elements) {
                $rect = $item.Rect
                if (-not $item.Name -or $rect.IsEmpty -or $item.Name -match $words) { continue }
                if ($rect.Top -ge $Scroller.Rect.Top -and $rect.Top -lt $Scroller.Rect.Top + 90 -and $rect.Left -ge $left -and $rect.Height -lt 60) {
                    [pscustomobject]@{ X = $rect.Left; Y = $rect.Top; Name = $item.Name }
                }
            })
        if ($top.Count -gt 0) {
            # The top row only, not the first card under it.
            $first = ($top | Measure-Object -Property Y -Minimum).Minimum
            $names = @($top | Where-Object { $_.Y -le $first + 12 } | Sort-Object X | ForEach-Object Name | Select-Object -Unique -First 4)
        }
    }
    $names -join ' > '
}

# Opens the page's expandable cards: the ones as wide as the page, and the
# ones Settings opens with the arrow at their right, its Show more settings
# buttons (ExpanderToggleButton), in the page, above or below what's in view.
function Open-Expanders($Elements, $Scroller) {
    $opened = 0
    $skip = @($CT::ComboBox, $CT::MenuItem, $CT::SplitButton, $CT::TreeItem, $CT::Menu, $CT::MenuBar)
    foreach ($item in $Elements) {
        if (-not $item.Expand -or -not $item.Enabled -or $item.Rect.IsEmpty -or $skip -contains $item.Type) { continue }
        if ($Scroller) {
            $box = $Scroller.Rect
            $rect = $item.Rect
            if ($item.Class -eq 'ExpanderToggleButton') {
                if ($rect.Left -lt $box.Left - 4 -or $rect.Right -gt $box.Right + 4 -or $rect.Top -lt $box.Top - 4) { continue }
            }
            elseif ($rect.Width -lt $box.Width * 0.6 -or $rect.Left -lt $box.Left - 4) { continue }
        }
        try {
            $pattern = $item.Element.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
            if ($pattern.Current.ExpandCollapseState -eq [System.Windows.Automation.ExpandCollapseState]::Collapsed) {
                $pattern.Expand()
                $opened++
                Start-Sleep -Milliseconds 150
            }
        }
        catch { }
        if ($opened -ge 40) { break }
    }
    $opened
}

# What leads to other pages: cards as wide as the page, the arrows at the
# right of cards, which Settings makes their buttons, and tiles, clicked
# rather than switched, expanded, typed in or picked, and not named for
# something they do; and the More options buttons on rows, whose menus can
# have the row's options, such as an app's Advanced options.
$danger = '(?i)\b(restart|reset|remove|delete|uninstall|sign ?out|sign ?in|get help|give feedback|shut ?down|disconnect|turn off|disable|clear|install|update now|download|repair|reinstall|get started|buy|upgrade|activate|product key|pair|add|join|leave|stop|pause|format|erase|go back|roll ?back|sync now|check for updates|retry|run|launch|rename|copy|browse|create|set up|connect|record|test|calibrate|identify|detect|apply|save|reboot|end task|terminate|close|narrator home)\b'
$menuButtons = 'AppOptionsButton', 'OptionsFlyoutButton'
function Get-Candidates($Elements, $Scroller) {
    if (-not $Scroller) { return }
    $box = $Scroller.Rect
    $inside = @(foreach ($item in $Elements) {
            $rect = $item.Rect
            if ($rect.IsEmpty -or $rect.Left -lt $box.Left - 4 -or $rect.Right -gt $box.Right + 4 -or $rect.Top -lt $box.Top - 4 -or $rect.Bottom -gt $box.Bottom + 4) { continue }
            $item
        })
    $rows = @($inside | Where-Object { $_.Name -and ($_.Type -eq $CT::Group -or $_.Type -eq $CT::ListItem) -and $_.Rect.Width -ge 300 })
    foreach ($item in @($inside | Sort-Object { $_.Rect.Top }, { $_.Rect.Left })) {
        if (-not $item.Invoke -or -not $item.Enabled -or -not $item.Name) { continue }
        if ($item.Toggle -or $item.Expand -or $item.Value -or $item.Range -or $item.Select) { continue }
        if ($item.Type -eq $CT::Hyperlink -or $item.Type -eq $CT::MenuItem -or $item.Type -eq $CT::SplitButton) { continue }
        $rect = $item.Rect
        # The card or row it's on: the smallest named one around it.
        $row = $null
        foreach ($other in $rows) {
            $r = $other.Rect
            if ($r.Left -le $rect.Left + 1 -and $r.Right -ge $rect.Right - 1 -and $r.Top -le $rect.Top + 1 -and $r.Bottom -ge $rect.Bottom - 1 -and
                (-not $row -or $r.Width * $r.Height -lt $row.Rect.Width * $row.Rect.Height)) { $row = $other }
        }
        if ($menuButtons -contains $item.Id) {
            if ($row -and $row.Name -notmatch $danger) { New-Step $item.Name $row.Name $true $item.Id }
            continue
        }
        $wide = $rect.Width -ge $box.Width * 0.6 -and $rect.Height -ge 40
        $arrow = $item.Id -eq 'EntityItemButton' -and $item.Class -eq 'Button'
        $tile = $rect.Width -ge 150 -and $rect.Height -ge 100
        if (-not ($wide -or $arrow -or $tile) -or $item.Name -match $danger) { continue }
        # Cards alike, such as each app's on Default apps, by their kind.
        $family = ''
        if ($row -and $row.Id -match '^(SystemSettings_[^_]+_[^_]+)') { $family = $Matches[1] }
        elseif ($tile -and -not $wide) { $family = 'tile' }
        New-Step $item.Name '' $false $family
    }
}

# A click to make: the element's name, and for a menu, the row its button is
# on, so that each row's More options button can be told apart. at is how far
# down the page it was, and open whether it showed only with the page's
# expandable cards open.
function New-Step([string]$Name, [string]$Row, [bool]$Menu, [string]$Family) {
    [pscustomobject]@{ name = $Name; row = $Row; menu = $Menu; family = $Family; at = 0; open = $false }
}

function Get-StepLabel($Step) {
    $text = [string]$Step.name
    if ($Step.row) { $text = [string]$Step.row }
    ($text -split ',')[0].Trim()
}

function Get-StepKey($Step) { "$($Step.row)|$($Step.name)" }

# Adds what leads elsewhere on the page as it is now to what Save-Page found,
# as long lists have only the rows in view.
$script:found = $null
function Add-Found($Window, $Scroller, [double]$Percent, [bool]$Open) {
    if ($null -eq $script:found -or -not $Window -or -not $Scroller) { return }
    foreach ($step in @(Get-Candidates @(Get-Elements $Window) $Scroller)) {
        $key = Get-StepKey $step
        if ($script:found.Contains($key)) { continue }
        $step.at = [math]::Round($Percent, 3)
        $step.open = $Open
        $script:found.Add($key, $step)
    }
}

function Save-Elements([string]$Name, $Elements) {
    try {
        $list = foreach ($item in $Elements) {
            if ($item.Rect.IsEmpty) { continue }
            if (-not $item.Name -and -not ($item.Invoke -or $item.Toggle -or $item.Expand -or $item.Value -or $item.Range -or $item.Select -or $item.Scroll)) { continue }
            $flags = @()
            foreach ($flag in 'Invoke', 'Toggle', 'Expand', 'Value', 'Range', 'Select', 'Scroll') { if ($item.$flag) { $flags += $flag } }
            if (-not $item.Enabled) { $flags += 'Disabled' }
            if ($item.Offscreen) { $flags += 'Offscreen' }
            $type = ''
            if ($item.Type) { $type = $item.Type.ProgrammaticName -replace '^ControlType\.', '' }
            $text = $item.Name
            if ($text.Length -gt 160) { $text = $text.Substring(0, 160) }
            [ordered]@{ t = $type; n = $text; id = $item.Id; c = $item.Class; b = (Get-Box $item.Rect); f = ($flags -join ',') }
        }
        [System.IO.File]::WriteAllText((Join-Path $shots "$Name.json"), (ConvertTo-Json -InputObject @($list) -Compress -Depth 4), $utf8)
    }
    catch { Say "couldn't save what's on $($Name): $($_.Exception.Message)" }
}

# Pictures of the page from its top down to its end, each just under a
# screenful further down, so they overlap a little, with how far down each is.
function Save-Scrolled([string]$Name, [string]$Tag, $Pattern, $Window, $Scroller) {
    $scrollable = $false
    if ($Pattern) { try { $scrollable = $Pattern.Current.VerticallyScrollable } catch { } }
    if ($scrollable) {
        try { $Pattern.SetScrollPercent(-1, 0) } catch { }
        Start-Sleep -Milliseconds 400
    }
    $index = 0
    $last = -1
    while ($true) {
        $index++
        Beat
        Park-Cursor
        [void](Wait-Steady 4)
        $percent = 100
        $view = 100
        if ($scrollable) {
            try {
                $percent = $Pattern.Current.VerticalScrollPercent
                $view = $Pattern.Current.VerticalViewSize
            }
            catch { $scrollable = $false }
            # It didn't move: the end.
            if ($index -gt 1 -and $percent -le $last + 0.01) { break }
        }
        $file = '{0}-{1}{2}.png' -f $Name, $Tag, $index
        Save-Capture $file
        $at = 0
        if ($scrollable) { $at = $percent }
        Add-Found $Window $Scroller $at ($Tag -eq 'x')
        $shot = [ordered]@{ file = $file }
        if ($scrollable) {
            $shot.percent = [math]::Round($percent, 3)
            $shot.view = [math]::Round($view, 3)
        }
        $shot
        if (-not $scrollable -or $percent -ge 99.9 -or $view -ge 100 -or $view -le 0 -or $index -ge 16) { break }
        $last = $percent
        $remaining = 100.0 - $percent
        $screenful = 100.0 * $view / (100.0 - $view)
        $steps = [math]::Max([double]1, [math]::Ceiling($remaining / ($screenful * 0.98)))
        try { $Pattern.SetScrollPercent(-1, [math]::Min([double]100, $percent + $remaining / $steps)) } catch { break }
        Start-Sleep -Milliseconds 300
    }
}

$seen = New-Object System.Collections.Generic.List[object]
$titles = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
$gridsList = Join-Path $out 'grids.txt'

function Add-Seen([string]$Name, [byte[]]$Grid, [string]$Title, [bool]$Keep = $true) {
    $seen.Add([pscustomobject]@{ Name = $Name; Grid = $Grid; Title = $Title })
    if ($Title) { [void]$titles.Add(($Title -split ' > ')[-1].Trim()) }
    if ($Keep) {
        [System.IO.File]::WriteAllBytes((Join-Path $grids "$Name.bin"), $Grid)
        [System.IO.File]::AppendAllText($gridsList, "$Name`t$Title`r`n", $utf8)
    }
}

# A page already taken: the same title, if both have one, and the same picture
# but for a few spots, such as a spinning circle or a blinking cursor.
function Find-Duplicate([byte[]]$Grid, [string]$Title) {
    foreach ($entry in $seen) {
        if ($Title -and $entry.Title -and $Title -ne $entry.Title) { continue }
        if ([OpenWinShots.Picture]::Differ($Grid, $entry.Grid, 12) -le 8) { return $entry.Name }
    }
    $null
}

# Takes the page Settings shows: its pictures, from the top down, then again
# with its expandable cards open, what's on it, and the cards that lead on.
function Save-Page([string]$Name, [hashtable]$Record) {
    $window = Get-SettingsWindow
    if (-not $window) {
        $Record.error = "Settings isn't open"
        return $Record
    }
    Show-Settings $window
    $windowRect = $window.Current.BoundingRectangle
    $Record.window = Get-Box $windowRect
    $elements = @(Get-Elements $window)
    $scroller = Find-Scroller $elements $windowRect
    $pattern = $null
    if ($scroller) {
        $pattern = $scroller.Pattern
        try { if ($pattern.Current.VerticallyScrollable -and $pattern.Current.VerticalScrollPercent -gt 0) { $pattern.SetScrollPercent(-1, 0) } } catch { }
        $Record.scroller = Get-Box $scroller.Rect
    }
    Park-Cursor
    $grid = Wait-Steady 4
    $title = Get-Title $elements $scroller $windowRect
    $Record.title = $title
    $same = Find-Duplicate $grid $title
    if ($same) {
        $Record.duplicateOf = $same
        return $Record
    }
    Add-Seen $Name $grid $title
    $script:found = New-Object System.Collections.Specialized.OrderedDictionary
    try {
        $Record.files = @(Save-Scrolled $Name '' $pattern $window $scroller)
        Save-Elements $Name $elements
        $opened = Open-Expanders $elements $scroller
        if ($opened -gt 0) {
            $Record.expanded = $opened
            Start-Sleep -Milliseconds 800
            $elements = @(Get-Elements $window)
            $scroller = Find-Scroller $elements $windowRect
            $pattern = $null
            if ($scroller) {
                $pattern = $scroller.Pattern
                $Record.expandedScroller = Get-Box $scroller.Rect
            }
            $Record.expandedFiles = @(Save-Scrolled $Name 'x' $pattern $window $scroller)
            Save-Elements "$Name-x" $elements
        }
        $Record.candidates = @($script:found.Values)
    }
    finally { $script:found = $null }
    $Record
}

function Find-Named($Within, [string]$Name, [bool]$Invokable) {
    $condition = [System.Windows.Automation.PropertyCondition]::new($AE::NameProperty, $Name)
    if ($Invokable) {
        $condition = [System.Windows.Automation.AndCondition]::new([System.Windows.Automation.Condition[]]@($condition,
                [System.Windows.Automation.PropertyCondition]::new($AE::IsInvokePatternAvailableProperty, $true)))
    }
    try { $Within.FindFirst($TS::Descendants, $condition) } catch { $null }
}

# One whose name starts with the label, for names with a size or a state in
# them that can change, such as "Temporary files, 1.2 GB".
function Find-Labeled($Within, [string]$Label, [bool]$Invokable) {
    if (-not $Label) { return $null }
    $condition = [System.Windows.Automation.Condition]::TrueCondition
    if ($Invokable) { $condition = [System.Windows.Automation.PropertyCondition]::new($AE::IsInvokePatternAvailableProperty, $true) }
    try { $all = $Within.FindAll($TS::Descendants, $condition) } catch { return $null }
    foreach ($element in $all) {
        try { $name = $element.Current.Name } catch { continue }
        if ($name -and ($name -eq $Label -or $name.StartsWith("$Label,"))) { return $element }
    }
    $null
}

# What to click for a step on the page, scrolled to where it was, or down the
# page bit by bit, with the page's expandable cards open if it was in one.
function Find-Step($Window, $Step) {
    $label = Get-StepLabel $Step
    $scroller = $null
    if ($Step.open) {
        $elements = @(Get-Elements $Window)
        $scroller = Find-Scroller $elements $Window.Current.BoundingRectangle
        [void](Open-Expanders $elements $scroller)
        Start-Sleep -Milliseconds 800
        $scroller = $null
    }
    foreach ($percent in @(-1) + @([double]$Step.at, 25, 50, 75, 100 | Select-Object -Unique)) {
        if ($percent -ge 0) {
            if (-not $scroller) {
                $scroller = Find-Scroller @(Get-Elements $Window) $Window.Current.BoundingRectangle
                if (-not $scroller) { return $null }
                try { if (-not $scroller.Pattern.Current.VerticallyScrollable) { return $null } } catch { return $null }
            }
            try { $scroller.Pattern.SetScrollPercent(-1, $percent) } catch { return $null }
            Start-Sleep -Milliseconds 400
        }
        $element = $null
        if ($Step.row) {
            $row = Find-Named $Window ([string]$Step.row) $false
            if (-not $row) { $row = Find-Labeled $Window $label $false }
            if ($row) { $element = Find-Named $row ([string]$Step.name) $true }
        }
        else {
            $element = Find-Named $Window ([string]$Step.name) $true
            if (-not $element) { $element = Find-Labeled $Window $label $true }
        }
        if ($element) { return $element }
    }
    $null
}

# The row's options in the menu its More options button opened, in Settings'
# own windows, which hold its menus too.
$wantedItems = '(?i)^(advanced options|language options|options|properties|details|view details|more details)$'
function Find-MenuItem($Seen) {
    $condition = [System.Windows.Automation.AndCondition]::new([System.Windows.Automation.Condition[]]@(
            [System.Windows.Automation.PropertyCondition]::new($AE::ControlTypeProperty, $CT::MenuItem),
            [System.Windows.Automation.PropertyCondition]::new($AE::IsEnabledProperty, $true)))
    $ids = @(Get-Process -Name SystemSettings, ApplicationFrameHost -ErrorAction SilentlyContinue | ForEach-Object Id)
    try { $tops = $root.FindAll($TS::Children, [System.Windows.Automation.Condition]::TrueCondition) } catch { return $null }
    foreach ($top in $tops) {
        try { if ($ids -notcontains $top.Current.ProcessId) { continue } } catch { continue }
        try { $items = $top.FindAll($TS::Descendants, $condition) } catch { continue }
        foreach ($item in $items) {
            try { $name = $item.Current.Name } catch { continue }
            if ($name -match $wantedItems) { return $item }
            if ($name -and -not $Seen.Contains($name)) { $Seen.Add($name) }
        }
    }
    $null
}

function Invoke-Step($Window, $Step) {
    $element = Find-Step $Window $Step
    if (-not $element) { throw "couldn't find $(Get-StepLabel $Step)" }
    $element.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
    if (-not $Step.menu) { return }
    Start-Sleep -Milliseconds 900
    $seen = New-Object System.Collections.Generic.List[string]
    $item = Find-MenuItem $seen
    if (-not $item) {
        [OpenWinShots.Native]::Press(0x1B)
        throw "its menu has no options: $($seen -join ', ')"
    }
    $item.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
}

# --- Links ---

# ms-settings: links in Settings' own files, the shell's and Windows' apps',
# as text in UTF-16 or in ASCII.
function Find-SettingsLinks {
    $found = [System.Collections.Generic.HashSet[string]]::new()
    $latin1 = [System.Text.Encoding]::GetEncoding(28591)
    $narrow = [regex]::new('ms-settings:([a-zA-Z0-9-]+)')
    $wide = [regex]::new('m\x00s\x00-\x00s\x00e\x00t\x00t\x00i\x00n\x00g\x00s\x00:\x00((?:[a-zA-Z0-9-]\x00)+)')
    $wideMark = $latin1.GetString([System.Text.Encoding]::Unicode.GetBytes('ms-settings:'))
    $files = New-Object System.Collections.Generic.List[System.IO.FileInfo]
    foreach ($source in @(@{ Path = "$env:SystemRoot\ImmersiveControlPanel"; Deep = $true }, @{ Path = "$env:SystemRoot\SystemApps"; Deep = $true },
            @{ Path = "$env:SystemRoot\System32"; Deep = $false })) {
        foreach ($file in Get-ChildItem -LiteralPath $source.Path -File -Recurse:$source.Deep -ErrorAction SilentlyContinue) {
            if ($file.Extension -in '.dll', '.exe', '.winmd', '.xml', '.json', '.js', '.xbf' -and $file.Length -gt 64 -and $file.Length -lt 48MB) { $files.Add($file) }
        }
    }
    $watch = [System.Diagnostics.Stopwatch]::StartNew()
    $scanned = 0
    foreach ($file in $files) {
        if ($watch.Elapsed.TotalMinutes -gt 12) {
            Say "stopped looking for links after $scanned of $($files.Count) files"
            break
        }
        try { $text = $latin1.GetString([System.IO.File]::ReadAllBytes($file.FullName)) } catch { continue }
        $scanned++
        if ($text.IndexOf('ms-settings:', [StringComparison]::Ordinal) -ge 0) {
            foreach ($match in $narrow.Matches($text)) { [void]$found.Add('ms-settings:' + $match.Groups[1].Value.ToLowerInvariant().TrimEnd('-')) }
        }
        if ($text.IndexOf($wideMark, [StringComparison]::Ordinal) -ge 0) {
            foreach ($match in $wide.Matches($text)) { [void]$found.Add('ms-settings:' + $match.Groups[1].Value.Replace([string][char]0, '').ToLowerInvariant().TrimEnd('-')) }
        }
    }
    Say "looked for links in $scanned files in $([int]$watch.Elapsed.TotalSeconds) seconds, found $($found.Count)"
    $found
}

function Write-Record([hashtable]$Record) {
    [System.IO.File]::AppendAllText($indexPath, (ConvertTo-Json -InputObject $Record -Compress -Depth 6) + "`r`n", $utf8)
    $records.Add([pscustomobject]$Record)
}

function Get-Result($Record) {
    if ($Record.error) { return "error: $($Record.error)" }
    if ($Record.duplicateOf) { return "same as $($Record.duplicateOf)" }
    if ($Record.result) { return $Record.result }
    $count = @($Record.files | Where-Object { $_ }).Count + @($Record.expandedFiles | Where-Object { $_ }).Count
    "$count pictures, $($Record.title)"
}

function Mark-Attempt([string]$Key) {
    [void]$attempted.Add($Key)
    [System.IO.File]::AppendAllText($attemptsPath, $Key + "`r`n", $utf8)
}

$beat = [hashtable]::Synchronized(@{ Time = [DateTime]::Now })
function Beat { $beat.Time = [DateTime]::Now }

# --- Start ---

$donePath = Join-Path $out 'done.txt'
if (Test-Path -LiteralPath $donePath) {
    Say 'collected'
    Stop-Computer -Force
    exit
}
$startedPath = Join-Path $out 'started.txt'
$resumed = Test-Path -LiteralPath $startedPath
if ($resumed) { $started = New-Object DateTime ([long](Get-Content -LiteralPath $startedPath -Raw).Trim()) }
else {
    $started = Get-Date
    Set-Content -LiteralPath $startedPath -Value $started.Ticks
}
# Time for pictures, from the first sign-in, which leaves the workflow time
# to save them.
$deadline = $started.AddMinutes(235)
Say "signed in as $env:USERNAME$(if ($resumed) { ', picking up where it left off' })"
# Long enough for the first sign-in to finish and the desktop to settle.
Start-Sleep -Seconds 90

[void][OpenWinShots.Native]::SetProcessDPIAware()
# Keeps Windows from turning the screen off or sleeping while it works.
[void][OpenWinShots.Native]::SetThreadExecutionState([uint32]2147483651)
$screen = [System.Windows.Forms.Screen]::PrimaryScreen
$area = $screen.WorkingArea
Say ('screen {0}x{1}, work area {2}x{3}, {4} dpi' -f $screen.Bounds.Width, $screen.Bounds.Height, $area.Width, $area.Height, [OpenWinShots.Native]::GetDpiForSystem())

$attemptsPath = Join-Path $out 'attempts.txt'
$attempted = [System.Collections.Generic.HashSet[string]]::new()
if (Test-Path -LiteralPath $attemptsPath) { foreach ($line in [System.IO.File]::ReadAllLines($attemptsPath)) { [void]$attempted.Add($line) } }
$indexPath = Join-Path $out 'index.jsonl'
$records = New-Object System.Collections.Generic.List[object]
if (Test-Path -LiteralPath $indexPath) { foreach ($line in [System.IO.File]::ReadAllLines($indexPath)) { if ($line) { $records.Add(($line | ConvertFrom-Json)) } } }
if (Test-Path -LiteralPath $gridsList) {
    foreach ($line in [System.IO.File]::ReadAllLines($gridsList)) {
        $parts = $line -split "`t", 2
        $file = Join-Path $grids "$($parts[0]).bin"
        $title = ''
        if ($parts.Count -gt 1) { $title = $parts[1] }
        if (Test-Path -LiteralPath $file) { Add-Seen $parts[0] ([System.IO.File]::ReadAllBytes($file)) $title $false }
    }
}
$number = 0
foreach ($record in $records) { if ($record.n -gt $number) { $number = [int]$record.n } }

# Windows open at the first sign-in, such as a browser's welcome page.
Get-Process -Name msedge -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
$windows = Get-TopWindows
foreach ($handle in @($windows.Keys)) {
    $window = $windows[$handle]
    if (-not $window.Name -or $window.Name -eq 'Settings' -or $keepClasses -contains $window.Class -or $window.Process -eq $PID) { continue }
    Say "closed at the start: $(Close-Window $handle $window)"
}

$linksPath = Join-Path $out 'links.txt'
if (Test-Path -LiteralPath $linksPath) { $links = @([System.IO.File]::ReadAllLines($linksPath) | Where-Object { $_ }) }
else {
    # Links that start something rather than show a page: enrolling a face, a
    # fingerprint, a PIN or a security key, provisioning, checking for updates,
    # adding a phone, joining the Windows Insider Program, repairing a token.
    $skip = 'launch|-action|provisioning|enroll|repairtoken|seekerondemand|addphone|optin|resetpc|systemreset|restartnow|shutdown|signout|logoff'
    $documented = @([System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'documented.txt')) | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ })
    $discovered = @(Find-SettingsLinks | Sort-Object)
    [System.IO.File]::WriteAllLines((Join-Path $out 'links-found.txt'), [string[]]$discovered, $utf8)
    $all = New-Object System.Collections.Generic.List[string]
    foreach ($link in @('ms-settings:', 'ms-settings:home') + $documented + $discovered) {
        if ($link -match $skip -or $all.Contains($link)) { continue }
        $all.Add($link)
    }
    $links = $all.ToArray()
    [System.IO.File]::WriteAllLines($linksPath, [string[]]$links, $utf8)
}
Say "$($links.Count) links to open"

# Closes Settings if it stops answering, so the script doesn't wait forever.
$watchdog = [powershell]::Create()
[void]$watchdog.AddScript({
        param($Beat, $Log)
        while ($true) {
            Start-Sleep -Seconds 20
            if (([DateTime]::Now - $Beat.Time).TotalSeconds -gt 240) {
                Add-Content -LiteralPath $Log -Value ('{0:HH:mm:ss} nothing happened for 4 minutes, so closing Settings' -f (Get-Date))
                Get-Process -Name SystemSettings -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
                $Beat.Time = [DateTime]::Now
            }
        }
    }).AddArgument($beat).AddArgument((Join-Path $out 'watchdog.log'))
Beat
[void]$watchdog.BeginInvoke()

Start-Process 'ms-settings:'
[void](Wait-SettingsWindow 30)
Start-Sleep -Seconds 5
$baseline = Get-TopWindows

# --- Every link ---

$index = 0
foreach ($uri in $links) {
    $index++
    if ((Get-Date) -gt $deadline) {
        Say 'out of time for links'
        break
    }
    $key = "uri $uri"
    if ($attempted.Contains($key)) { continue }
    Mark-Attempt $key
    Beat
    $number++
    $name = 'p{0:000}-{1}' -f $number, (Get-Slug $uri)
    $began = Get-Date
    $record = @{ n = $number; kind = 'uri'; uri = $uri; name = $name }
    try {
        Start-Process $uri
        $window = Wait-SettingsWindow 20
        $closed = @(Close-NewWindows $baseline)
        if ($closed.Count -gt 0) { $record.closed = $closed }
        if ($window) { $record = Save-Page $name $record }
        else { $record.error = "Settings didn't open" }
    }
    catch { $record.error = $_.Exception.Message }
    $record.seconds = [int]((Get-Date) - $began).TotalSeconds
    Write-Record $record
    Say ('link {0}/{1} {2}: {3}' -f $index, $links.Count, $uri, (Get-Result $record))
}

# --- Clicks down ---

# What the pages lead to, one click down from the pages taken from links,
# then two: each page's first card, then each page's second, and so on, so
# every page gets some if time runs out. Cards named for a page already taken
# are left alone, and of cards alike, such as each app's on Default apps, only
# the first few are opened.
function Get-Steps($Record) {
    $counts = @{}
    foreach ($step in @($Record.candidates | Where-Object { $_ -and $_.name })) {
        $family = [string]$step.family
        $cap = 6
        if (-not $family) { $cap = 1000 }
        elseif ($family -eq 'tile' -or $step.menu) { $cap = 4 }
        if (-not $counts.ContainsKey($family)) { $counts[$family] = 0 }
        if ($counts[$family] -ge $cap) { continue }
        $counts[$family]++
        $step
    }
}

for ($depth = 1; $depth -le 2; $depth++) {
    if ((Get-Date) -gt $deadline) { break }
    $queues = @(foreach ($source in @($records | Where-Object { $_.files -and -not $_.duplicateOf -and @($_.path | Where-Object { $_ }).Count -eq $depth - 1 })) {
            $steps = @(Get-Steps $source)
            if ($steps.Count -gt 0) { [pscustomobject]@{ Source = $source; Steps = $steps } }
        })
    Say "$($queues.Count) pages have cards to open, $depth click$(if ($depth -gt 1) { 's' }) down, $(($queues | ForEach-Object { $_.Steps.Count } | Measure-Object -Sum).Sum) cards"
    $more = $true
    for ($rank = 0; $more -and (Get-Date) -le $deadline; $rank++) {
        $more = $false
        foreach ($queue in $queues) {
            if ((Get-Date) -gt $deadline) { break }
            if ($rank -ge $queue.Steps.Count) { continue }
            $more = $true
            $source = $queue.Source
            $step = $queue.Steps[$rank]
            $label = Get-StepLabel $step
            $path = @(@($source.path | Where-Object { $_ }) + $step)
            $uri = [string]$source.uri
            $trail = @($path | ForEach-Object { Get-StepLabel $_ }) -join ' > '
            $key = "card $uri | $(@($path | ForEach-Object { Get-StepKey $_ }) -join ' | ')"
            if ($attempted.Contains($key) -or ($label -and $titles.Contains($label))) { continue }
            Mark-Attempt $key
            Beat
            $began = Get-Date
            $record = @{ kind = 'card'; uri = $uri; path = $path; parent = $source.name; parentTitle = $source.title; via = $trail }
            $closedAll = New-Object System.Collections.Generic.List[string]
            try {
                # Closes a dialog the last card may have left open.
                [OpenWinShots.Native]::Press(0x1B)
                Start-Process $uri
                $window = Wait-SettingsWindow 20
                if (-not $window) { throw "Settings didn't open" }
                $before = Wait-Steady 4
                for ($i = 0; $i -lt $path.Count; $i++) {
                    Invoke-Step $window $path[$i]
                    Start-Sleep -Milliseconds 1500
                    foreach ($closed in @(Close-NewWindows $baseline)) { if ($closed) { $closedAll.Add([string]$closed) } }
                    $window = Wait-SettingsWindow 10
                    if (-not $window) { throw 'Settings closed' }
                    if ($i -lt $path.Count - 1) { $before = Wait-Steady 4 }
                }
                if ($closedAll.Count -gt 0) { $record.closed = @($closedAll) }
                $after = Wait-Steady 5
                if ([OpenWinShots.Picture]::Differ($after, $before, 12) -le 8) { $record.result = 'nothing changed' }
                else {
                    $number++
                    $name = 'c{0:000}-{1}--{2}' -f $number, (Get-Slug $uri), (@($path | ForEach-Object { Get-Slug (Get-StepLabel $_) }) -join '--')
                    if ($name.Length -gt 120) { $name = $name.Substring(0, 120).Trim('-') }
                    $record.n = $number
                    $record.name = $name
                    $record = Save-Page $name $record
                }
                [OpenWinShots.Native]::Press(0x1B)
            }
            catch {
                if ($closedAll.Count -gt 0) { $record.closed = @($closedAll) }
                $record.error = $_.Exception.Message
            }
            $record.seconds = [int]((Get-Date) - $began).TotalSeconds
            Write-Record $record
            Say ('card {0} > {1}: {2}' -f $uri, $trail, (Get-Result $record))
        }
    }
}

$taken = @($records | Where-Object { $_.files }).Count
Say "took $taken pages in $([int]((Get-Date) - $started).TotalMinutes) minutes"
Set-Content -LiteralPath $donePath -Value (Get-Date).ToString('s')
Say 'collected'
Start-Sleep -Seconds 5
Stop-Computer -Force
