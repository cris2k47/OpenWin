The icons on the Taskbar page's taskbar, from Windows 11 26H2's install.wim
(build 26300):
- Start, Search (as an icon) and Task view, for dark and light mode: the
  animated icons the taskbar draws them with, from Taskbar.View.dll, as they
  rest between animations, drawn as SVG.
- File Explorer's, Task Manager's, Control Panel's, Command Prompt's and
  Windows PowerShell's: their programs' own, at 24 pixels, and at 48 for
  screens with more pixels (@2x). Command Prompt's has none at 24, so it's
  its 32 made smaller, as Windows does.
- Settings': the logo its app gives the taskbar (targetsize-24 and 48,
  unplated).

The other apps' are on the Apps page too, in app-icons. Search's icon in the
search box, the system tray's icons and the overflow button's are Segoe
Fluent Icons' (SegoeIcons.ttf), in index.html: the ones Taskbar.View.dll and
SystemTray.dll show.

The icons are Microsoft's.
