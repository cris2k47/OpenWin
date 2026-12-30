// What OpenWin lets you choose, and the files it writes from your choices:
// autounattend.xml, the scripts that remove the apps and packages you choose,
// OpenWin.reg, and the default apps and the Start menu's and taskbar's pins.
// The rest of the download comes from the repository's $OEM$ folder, which
// build/build.mjs bundles into oem.json, and from the installers.
//
// Windows Setup reads autounattend.xml from the root of the USB drive, or of a
// virtual machine's second CD/DVD drive, and copies the $OEM$ folder next to
// it into Windows: $OEM$\$$ to C:\Windows and $OEM$\$1 to C:\. As Windows
// starts for the first time, in the specialize pass, the answer file runs the
// scripts and installers without a window. Then Windows shows its own setup
// screens (OOBE), without the ones for a Microsoft account and for privacy.
//
// This runs in the browser, and in Node for build/build.mjs and the tests.

// The themes that come with Windows, by their file in
// C:\Windows\Resources\Themes, with their light or dark mode; their
// background: a picture, by its name, a slideshow, with a new picture every 30
// minutes, by how many pictures it has, or Windows spotlight, which downloads
// a new one each day; and their accent color, by its name and value, and the
// ones Windows makes from it for its apps, as Settings has them: for icons,
// for what's filled with it, such as buttons and the theme chosen, and for
// links. Preset links refer to the themes, like the browsers, apps and
// settings, by their place in this list, so new ones go at its end: Settings
// lists them in this order, but with Windows spotlight third.
export const THEMES = [
    { file: 'aero.theme', name: 'Windows (light)', dark: false, background: 'Light Bloom', color: 'Blue', accent: '#0078D4', icon: '#0078D4', fill: '#0067C0', link: '#003E92' },
    { file: 'dark.theme', name: 'Windows (dark)', dark: true, background: 'Dark Bloom', color: 'Blue', accent: '#0078D4', icon: '#0078D4', fill: '#4CC2FF', link: '#99EBFF' },
    { file: 'themeA.theme', name: 'Glow', dark: true, pictures: 4, color: 'Dark purple', accent: '#680081', icon: '#A94DC1', fill: '#DB9EE5', link: '#F0C0F4' },
    { file: 'themeB.theme', name: 'Captured Motion', dark: true, pictures: 4, color: 'Red', accent: '#D0000C', icon: '#E2241A', fill: '#F38064', link: '#FAA683' },
    { file: 'themeC.theme', name: 'Sunrise', dark: false, pictures: 4, color: 'Teal', accent: '#459BAC', icon: '#258292', fill: '#1D6978', link: '#134958' },
    { file: 'themeD.theme', name: 'Flow', dark: false, pictures: 4, color: 'Blue-gray', accent: '#506773', icon: '#617884', fill: '#4C5F6B', link: '#313F4C' },
    { file: 'spotlight.theme', name: 'Windows spotlight', dark: false, spotlight: true, color: 'Blue', accent: '#0078D4', icon: '#0078D4', fill: '#0067C0', link: '#003E92' },
];
export const DEFAULT_THEME = 'dark.theme';
// Windows' own accent color, Windows (light)'s, (dark)'s and spotlight's.
export const DEFAULT_ACCENT = '#0078D4';

// How a theme looks in the website's window, as Settings takes its mode and
// accent colors: its mode, style.css's colors for its accent, with buttons
// that point or press darkened or faded, as Windows' are, and the color for
// the browser's bar around the page. app.js sets them as you choose it, and
// start.js before the page first shows, for a preset link's.
export function themeLook(theme) {
    return {
        mode: theme.dark ? 'dark' : 'light',
        colors: { '--accent': theme.fill, '--accent-2': `${theme.fill}E6`, '--accent-3': `${theme.fill}CC`, '--accent-icon': theme.icon, '--link': theme.link, '--link-2': theme.fill },
        bar: theme.dark ? '#202020' : '#f3f3f3',
    };
}

// A theme you add from the Microsoft Store, which site/themepack.js reads:
// its choice is CUSTOM and its ID in the Store, such as 9N6KKQNW55HK, which
// is STORE_ID's, as the page keeps it by in your browser. Your download puts
// it in Windows for everyone, with Windows' own (see createSetup).
export const CUSTOM = 'custom:';
export const STORE_ID = /^9[0-9A-Z]{11}$/;

// The browsers, of which you choose the ones to install, if any, with one of
// them as your default browser: to start with, the first, alone. Each one's
// installer runs with command, and worker.js streams it: Brave's and
// Chrome's from the links their makers keep for the latest version
// (installer), and LibreWolf's, whose name has its version, from its latest
// release, which worker.js finds it in (release), as it does the file
// archivers', and the download names it file. RemoveEdge.cmd uninstalls Edge
// unless you choose it, so without any, Windows has none. The default
// browser's app is pinned to the Start menu and the taskbar (app), as are the
// others you pin, and if it isn't Edge, its file types for web pages and PDFs
// become the default apps for them (html and pdf), as Windows already opens
// them in Edge. Brave's and Edge's settings for every new user are in $OEM$,
// in the default user's profile (settings). Each has a setting of its own for
// hardware acceleration, in the file that starts everyone with it off if you
// disable it (acceleration, see withoutAcceleration).
export const BROWSERS = [
    {
        name: 'Brave',
        title: 'Brave',
        description: 'Open source, and blocks ads and trackers. Starts without Brave\'s VPN, Leo AI, Wallet and Rewards buttons.',
        // Offline, and installs for every user when it runs as SYSTEM: the
        // one in Brave's latest release on GitHub.
        installer: 'https://github.com/brave/brave-browser/releases/latest/download/BraveBrowserStandaloneSetup.exe',
        command: (file) => `"%SYSTEMROOT%\\Setup\\Files\\${file}" /silent /install`,
        app: 'Brave',
        html: 'BraveHTML',
        pdf: 'BravePDF',
        settings: '$OEM$/$1/Users/Default/AppData/Local/BraveSoftware/',
        acceleration: '$OEM$/$1/Users/Default/AppData/Local/BraveSoftware/Brave-Browser/User Data/Local State',
    },
    {
        name: 'Chrome',
        title: 'Google Chrome',
        description: 'Google\'s browser, with all its default settings.',
        // Offline, and installs for every user: Google's installer for
        // organizations, which Google always has the latest Chrome at.
        installer: 'https://dl.google.com/dl/chrome/install/googlechromestandaloneenterprise64.msi',
        command: (file) => `msiexec /i "%SYSTEMROOT%\\Setup\\Files\\${file}" /qn /norestart`,
        app: 'Chrome',
        html: 'ChromeHTML',
        pdf: 'ChromePDF',
        acceleration: '$OEM$/$1/Users/Default/AppData/Local/Google/Chrome/User Data/Local State',
    },
    {
        name: 'Edge',
        title: 'Microsoft Edge',
        description: 'Comes with Windows, and stays installed if you choose it, without its welcome screens or Copilot button.',
        app: 'MSEdge',
        settings: '$OEM$/$1/Users/Default/AppData/Local/Microsoft/Edge/',
        acceleration: '$OEM$/$1/Users/Default/AppData/Local/Microsoft/Edge/User Data/Local State',
    },
    {
        name: 'LibreWolf',
        title: 'LibreWolf',
        description: 'A version of Firefox focused on privacy, with uBlock Origin. Updates when you open LibreWolf WinUpdater, which comes with it.',
        // Installs for every user, with LibreWolf WinUpdater, which it adds
        // where LibreWolf isn't installed yet: the one for x64 PCs in
        // LibreWolf's latest release.
        release: 'https://librewolf.dev/librewolf/bsys6/releases/latest',
        file: 'librewolf-windows-x86_64-setup.exe',
        command: (file) => `"%SYSTEMROOT%\\Setup\\Files\\${file}" /S`,
        // The AppUserModelID of LibreWolf's windows, which, as Firefox does,
        // it makes from the folder it's installed in,
        // C:\Program Files\LibreWolf. The shortcut its installer adds to the
        // Start menu doesn't have it, so Windows can't pin LibreWolf by it
        // until LibreWolf adds one that does, to the user's Start menu, the
        // first time it starts. Every new user starts with that one instead,
        // which LibreWolf then replaces with its own, and everyone's desktop
        // has one too, which the installer adds only when asked (shortcut).
        app: '83C1C0F3FA8524B1',
        html: 'LibreWolfHTM',
        pdf: 'LibreWolfHTM',
        shortcut: {
            target: 'C:\\Program Files\\LibreWolf\\librewolf.exe',
            paths: [
                '$OEM$/$1/Users/Default/AppData/Roaming/Microsoft/Windows/Start Menu/Programs/LibreWolf.lnk',
                '$OEM$/$1/Users/Public/Desktop/LibreWolf.lnk',
            ],
        },
        acceleration: '$OEM$/$1/Program Files/LibreWolf/browser/defaults/preferences/openwin.js',
    },
];

// The file archivers, of which you choose one to install for everyone, if
// any, and whether it opens the archives and disk images in ARCHIVE_TYPES, or
// Windows Explorer, which comes with Windows: to start with, the first,
// opening them.
// Each one's installer has its version in its name, such as 7z2606-x64.exe,
// so no link always has the latest one: worker.js finds it in its latest
// release on GitHub (release), and the download names it file, whatever its
// version, and installs it with command. As a default app, it's application,
// and fileType is its file type for an extension.
export const ARCHIVERS = [
    {
        name: 'NanaZip',
        release: 'https://github.com/M2Team/NanaZip/releases/latest',
        file: 'NanaZip.msixbundle',
        // Its license from Microsoft Store, from the same release, which
        // Windows would otherwise have to get online for NanaZip to open.
        license: 'NanaZip.xml',
        // /Region:all, as Windows' own apps have: without a region, Windows
        // installs only the ones pinned to Start, and skips the others.
        command: 'conhost --headless DISM /Online /Add-ProvisionedAppxPackage /PackagePath:"%SYSTEMROOT%\\Setup\\Files\\NanaZip.msixbundle" /LicensePath:"%SYSTEMROOT%\\Setup\\Files\\NanaZip.xml" /Region:all',
        application: 'NanaZip',
        // One for every extension, which its package adds, and Windows names:
        // a hash of its package's family name, its program's name and what
        // its manifest calls its file types, so it's the same on every PC for
        // as long as NanaZip keeps those: 40174MouriNaruto.NanaZip_gnj4mf6z9tkrc,
        // NanaZip.Modern.FileManager.exe and fileassociations.
        fileType: () => 'AppX6a16cakne8sw1am354gskv4cqb6cygff',
        // The types it opens besides ARCHIVE_TYPES that Windows Explorer opens
        // too. Windows makes it the default app for the rest by itself.
        more: ['nupkg'],
    },
    {
        name: '7-Zip',
        release: 'https://github.com/ip7z/7zip/releases/latest',
        file: '7z-x64.exe',
        command: '"%SYSTEMROOT%\\Setup\\Files\\7z-x64.exe" /S',
        application: '7-Zip File Manager',
        // One for each extension, with its icon from 7z.dll, which opens it
        // in 7-Zip File Manager: the ones 7-Zip's own Tools > Options > System
        // sets, which OpenWin.reg adds (registry), as its installer doesn't.
        fileType: (extension) => `7-Zip.${extension}`,
        registry: (extension, icon) => ({
            [`HKEY_LOCAL_MACHINE\\SOFTWARE\\Classes\\.${extension}`]: { '': `7-Zip.${extension}` },
            [`HKEY_LOCAL_MACHINE\\SOFTWARE\\Classes\\7-Zip.${extension}`]: { '': `${extension} Archive` },
            [`HKEY_LOCAL_MACHINE\\SOFTWARE\\Classes\\7-Zip.${extension}\\DefaultIcon`]: { '': `C:\\Program Files\\7-Zip\\7z.dll,${icon}` },
            [`HKEY_LOCAL_MACHINE\\SOFTWARE\\Classes\\7-Zip.${extension}\\shell`]: { '': '' },
            [`HKEY_LOCAL_MACHINE\\SOFTWARE\\Classes\\7-Zip.${extension}\\shell\\open`]: { '': '' },
            [`HKEY_LOCAL_MACHINE\\SOFTWARE\\Classes\\7-Zip.${extension}\\shell\\open\\command`]: { '': '"C:\\Program Files\\7-Zip\\7zFM.exe" "%1"' },
        }),
    },
];

// Windows Explorer as the default app, with Windows' own file types for the
// ones NanaZip opens too.
const EXPLORER = {
    name: 'Windows Explorer',
    application: 'File Explorer',
    types: ['7z', 'bz2', 'cab', 'cpio', 'gz', 'iso', 'nupkg', 'rar', 'tar', 'tbz2', 'tgz', 'txz', 'tzst', 'vhd', 'vhdx', 'xar', 'xz', 'zip', 'zst'],
    fileType: (extension) => ({ cab: 'CABFolder', iso: 'Windows.IsoFile', vhd: 'Windows.VhdFile', vhdx: 'Windows.VhdFile', zip: 'CompressedFolder' })[extension] ?? 'ArchiveFolder',
};

// The file archiver chosen, if any.
export function chosenArchiver(choices) {
    return ARCHIVERS.find((archiver) => archiver.name === choices.archiver);
}

// The app the download makes the default one for archives and disk images: the
// file archiver chosen, if you have it open them, or Windows Explorer, but
// only with NanaZip, as Windows then has none for the types both open. With
// 7-Zip or no file archiver, Windows has Windows Explorer for them already.
export function archiveApp(choices) {
    if (choices.archives) return chosenArchiver(choices);
    return choices.archiver === 'NanaZip' ? EXPLORER : undefined;
}

// The apps Windows 11 comes with, by the names Windows shows for them and the
// names of their packages, which RemoveApps.cmd removes for everyone. The
// recommended ones start checked. Not every edition of Windows has all of
// them, and RemoveApps.cmd skips the ones it doesn't find. Windows doesn't let
// anyone remove some, such as Windows Security and App Installer, so they
// aren't here.
//
// Microsoft Edge isn't here either, as it goes with your choice of browsers:
// RemoveEdge.cmd uninstalls it unless you choose it. OneDrive isn't an app of
// this kind, but comes with Windows' own packages, in SYSTEM_PACKAGES.
//
// Windows Update reinstalls Dev Home, Cross Device Experience Host and
// Outlook for Windows once Windows is set up, from an entry of their own
// (update), even after they're removed, so OpenWin.reg deletes the entry of
// each one you remove.
//
// Removing Microsoft Bing Search or Copilot also sets registry values, in
// OpenWin.reg, by key, as the settings do (registry), with what they do
// (about), which the website shows with the app: Bing Search's turns off web
// results in Search, and Copilot's keep Edge Update from installing it again.
//
// Each has its icon, as Settings shows it, in the website's images/app-icons
// folder, by its package's name: the one for dark mode, and for light mode
// one of its own (light), or for a white one, the same on a square of the
// app's color (plate), as Windows has them.
//
// Preset links refer to the apps by their place in this list, so new ones go
// at its end, as Copilot did when it came back, and ones Windows no longer
// has stay, which RemoveApps.cmd skips. One that moves to SYSTEM_PACKAGES, as
// OneDrive and Copilot did, takes a new version of the links.
export const APPS = [
    { id: 'Microsoft.AV1VideoExtension', name: 'AV1 Video Extension', plate: '#0078D7' },
    { id: 'Microsoft.AVCEncoderVideoExtension', name: 'AVC Encoder Video Extension', plate: '#0078D7' },
    { id: 'MicrosoftWindows.CrossDevice', name: 'Cross Device Experience Host', recommended: true, update: 'CrossDeviceUpdate' },
    { id: 'Microsoft.Windows.DevHome', name: 'Dev Home', recommended: true, update: 'DevHomeUpdate' },
    { id: 'Microsoft.WindowsFeedbackHub', name: 'Feedback Hub', recommended: true },
    { id: 'Microsoft.XboxGamingOverlay', name: 'Game Bar' },
    { id: 'Microsoft.XboxSpeechToTextOverlay', name: 'Game Speech Window' },
    { id: 'Microsoft.GetHelp', name: 'Get Help', recommended: true },
    { id: 'Microsoft.HEIFImageExtension', name: 'HEIF Image Extensions', plate: '#0078D7' },
    { id: 'Microsoft.HEVCVideoExtension', name: 'HEVC Video Extensions from Device Manufacturer', plate: '#0078D7' },
    { id: 'Microsoft.MicrosoftOfficeHub', name: 'Microsoft 365 Copilot', recommended: true },
    {
        id: 'Microsoft.BingSearch',
        name: 'Microsoft Bing Search',
        recommended: true,
        // The policy Turn off display of recent search entries in the File
        // Explorer search box, which also turns off web results in Search.
        about: 'Removing it also turns off web results in Search, with a policy in OpenWin.reg.',
        registry: { 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\Explorer': { DisableSearchBoxSuggestions: 1 } },
    },
    { id: 'Clipchamp.Clipchamp', name: 'Microsoft Clipchamp', recommended: true },
    { id: 'MicrosoftCorporationII.MicrosoftFamily', name: 'Microsoft Family', recommended: true },
    { id: 'Microsoft.BingNews', name: 'Microsoft News', recommended: true },
    { id: 'Microsoft.Windows.Photos', name: 'Microsoft Photos' },
    { id: 'Microsoft.MicrosoftStickyNotes', name: 'Microsoft Sticky Notes', recommended: true, light: true },
    { id: 'Microsoft.WindowsStore', name: 'Microsoft Store', light: true },
    { id: 'MSTeams', name: 'Microsoft Teams', recommended: true },
    { id: 'Microsoft.Todos', name: 'Microsoft To Do', recommended: true },
    { id: 'Microsoft.MPEG2VideoExtension', name: 'MPEG-2 Video Extension', plate: '#0078D7' },
    { id: 'Microsoft.BingWeather', name: 'MSN Weather', recommended: true },
    { id: 'Microsoft.OutlookForWindows', name: 'Outlook for Windows', recommended: true, update: 'OutlookUpdate' },
    { id: 'Microsoft.Paint', name: 'Paint' },
    { id: 'Microsoft.YourPhone', name: 'Phone Link', recommended: true },
    { id: 'Microsoft.PowerAutomateDesktop', name: 'Power Automate', recommended: true },
    { id: 'MicrosoftCorporationII.QuickAssist', name: 'Quick Assist', recommended: true },
    { id: 'Microsoft.RawImageExtension', name: 'Raw Image Extension', plate: '#0078D7' },
    { id: 'Microsoft.ScreenSketch', name: 'Snipping Tool' },
    { id: 'Microsoft.MicrosoftSolitaireCollection', name: 'Solitaire & Casual Games', recommended: true },
    { id: 'Microsoft.StorePurchaseApp', name: 'Store Experience Host', light: true },
    { id: 'Microsoft.VP9VideoExtensions', name: 'VP9 Video Extensions', plate: '#0078D7' },
    { id: 'Microsoft.WebMediaExtensions', name: 'Web Media Extensions', plate: '#0078D7' },
    { id: 'Microsoft.WebpImageExtension', name: 'Webp Image Extensions', plate: '#0078D7' },
    { id: 'Microsoft.ApplicationCompatibilityEnhancements', name: 'Windows Application Compatibility Enhancements' },
    { id: 'Microsoft.WindowsCalculator', name: 'Windows Calculator' },
    { id: 'Microsoft.WindowsCamera', name: 'Windows Camera', recommended: true },
    { id: 'Microsoft.WindowsAlarms', name: 'Windows Clock', recommended: true },
    { id: 'Microsoft.ZuneMusic', name: 'Windows Media Player' },
    { id: 'Microsoft.WindowsNotepad', name: 'Windows Notepad' },
    { id: 'Microsoft.WindowsSoundRecorder', name: 'Windows Sound Recorder', recommended: true },
    { id: 'Microsoft.WindowsTerminal', name: 'Windows Terminal' },
    { id: 'MicrosoftWindows.Client.WebExperience', name: 'Windows Web Experience Pack', recommended: true },
    { id: 'Microsoft.GamingApp', name: 'Xbox' },
    { id: 'Microsoft.XboxIdentityProvider', name: 'Xbox Identity Provider' },
    { id: 'Microsoft.Xbox.TCUI', name: 'Xbox TCUI', plate: '#464646' },
    {
        id: 'Microsoft.Copilot',
        name: 'Copilot',
        recommended: true,
        // Edge Update, which keeps WebView2 up to date, installs Copilot again
        // on Home editions, unless both of these values say that it was
        // installed before and uninstalled since. The second is the time it
        // was uninstalled, which has to be later than when Microsoft 365
        // Copilot was installed, so it's the latest one there is.
        about: 'Removing it also keeps Edge Update from installing it again, with two values in OpenWin.reg.',
        registry: { 'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate': { CopilotUnifyCheck: 1, IsCopilotStableUninstalled: 0xffffffff } },
    },
];

// The parts of Windows that come with its own system packages rather than as
// apps, by the names Windows shows for them and the names of their packages,
// which can come in groups, each with the heading the website shows it under.
// RemovePkgs.cmd replaces the packages of the ones you choose with empty
// ones rather than removing them, so that Windows Update keeps working: it
// installs OpenWin's package for each, which has them (PACKAGES). Some also
// change the registry, in OpenWin.reg, by key, as the settings do
// (registry). Each has its icon from Windows in the website's
// images/package-icons folder, by its id. The recommended ones start checked.
// Preset links refer to them by their place in this list, so new ones go at
// its end, and taking one out takes a new version of the links.
export const SYSTEM_PACKAGES = [
    {
        id: 'OneDrive',
        name: 'Microsoft OneDrive',
        recommended: true,
        packages: ['Microsoft-Windows-OneDrive-Setup-Package', 'Microsoft-Windows-OneDrive-Setup-WOW64-Package'],
    },
    // Every package of Defender's that nothing else needs: its antivirus, in
    // Package03, which an update could number differently, the definitions
    // Windows comes with, Defender for Endpoint, which is only for PCs that a
    // company manages, and Defender's Group Policy template. Three of them
    // install no files: they only bring in the others. Two kinds stay:
    // Application Guard's, which Windows dropped in 24H2, as nearly all their
    // files are Windows Sandbox's too, and those with much of the rest of
    // Windows, which have Defender's 32-bit parts, Windows Security's icon by
    // the clock and the policies' definitions. The icon is taken out of the
    // startup apps, as its Run value, which starts it for everyone, is deleted.
    {
        id: 'Defender',
        name: 'Microsoft Defender',
        packages: [
            {
                heading: 'Its antivirus',
                packages: ['Microsoft-Windows-Client-Desktop-Required-Package03'],
            },
            {
                heading: 'The definitions Windows comes with',
                packages: ['Windows-Defender-AM-Default-Definitions-Package', 'Windows-Defender-AM-Default-Definitions-OptionalWrapper-Package'],
            },
            {
                heading: 'Defender for Endpoint',
                packages: [
                    'Microsoft-Windows-SenseClient-Package',
                    'Microsoft-Windows-SenseClient-Task-Package',
                    'Microsoft-Windows-SenseClient-FoD-Package',
                    'Microsoft-Windows-SenseClient-FoD-Package-Wrapper',
                ],
            },
            {
                heading: 'Its Group Policy template',
                packages: ['Windows-Defender-Group-Policy-Package'],
            },
        ],
        registry: { 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run': { SecurityHealth: null } },
    },
    // Recall's optional feature, which starts off, and its app, which waits in
    // WinSxS until the feature is turned on. Neither has anything else.
    {
        id: 'Recall',
        name: 'Recall',
        recommended: true,
        packages: ['UserExperience-Recall-Package', 'UserExperience-AIX-Package'],
    },
];

// OpenWin's packages, which RemovePkgs.cmd can install and build/build.mjs
// builds: one for each of SYSTEM_PACKAGES, named after it, with an empty
// package for each of its packages, out of their groups.
export const packageName = (item) => `OpenWin-${item.id}`;
export const packagesOf = (item) => item.packages.flatMap((each) => each.packages ?? each);
export const PACKAGES = Object.fromEntries(SYSTEM_PACKAGES.map((item) => [packageName(item), packagesOf(item)]));

// The settings everyone starts with, by the names Windows gives them. Each
// says which way its toggle starts (on), which way Windows has it (windows),
// and the registry values that turn it the other way from Windows (registry),
// by key: a number for a DWORD, text for a string, and an empty name for the
// key's default value. OpenWin.reg has the values of the settings whose
// toggles end up the other way from Windows, each under its title: those in
// HKEY_LOCAL_MACHINE for the whole PC, and those in HKEY_USERS\Default, the
// default user's registry, for every new user. The one on another page than
// Options (page) is the browsers', which have it in files of their own instead
// of the registry (acceleration, in BROWSERS). Preset links refer to them by
// their place in this list, so new ones go at its end, with one taken out
// (LINK_PREFERENCES).
export const PREFERENCES = [
    {
        id: 'FileExtensions',
        title: 'Show file name extensions',
        description: 'Such as .txt or .exe, in File Explorer.',
        on: true,
        windows: false,
        registry: { 'HKEY_USERS\\Default\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced': { HideFileExt: 0 } },
    },
    {
        id: 'HiddenFiles',
        title: 'Show hidden files',
        description: 'Hidden files and folders, in File Explorer.',
        on: true,
        windows: false,
        registry: { 'HKEY_USERS\\Default\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced': { Hidden: 1 } },
    },
    {
        id: 'ThisPC',
        title: 'Open File Explorer to This PC',
        description: 'With your drives, instead of Home.',
        on: true,
        windows: false,
        registry: { 'HKEY_USERS\\Default\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced': { LaunchTo: 1 } },
    },
    {
        id: 'ClassicMenu',
        title: 'Use the classic right-click menu',
        description: 'As in Windows 10, without Show more options.',
        on: true,
        windows: false,
        // For everyone: an empty InprocServer32 for the shorter menu's CLSID
        // has File Explorer show the full one.
        registry: { 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32': { '': '' } },
    },
    {
        id: 'MouseAcceleration',
        title: 'Disable mouse acceleration',
        description: 'Enhance pointer precision off: the pointer goes as far as the mouse.',
        on: true,
        windows: false,
        registry: { 'HKEY_USERS\\Default\\Control Panel\\Mouse': { MouseSpeed: '0', MouseThreshold1: '0', MouseThreshold2: '0' } },
    },
    {
        id: 'DriverInstalls',
        title: 'Disable automatic driver installs',
        description: 'Windows Update installs no drivers for your devices, except on Home editions.',
        on: false,
        windows: false,
        // The policy Do not include drivers with Windows Updates has Windows
        // Update offer no drivers (ExcludeWUDriversInQualityUpdate), except on
        // Home editions, which ignore it. Device installation settings set to
        // No has Windows not look for drivers on Windows Update when you
        // connect a device (SearchOrderConfig), nor download its maker's apps
        // and icons (PreventDeviceMetadataFromNetwork).
        registry: {
            'HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate': { ExcludeWUDriversInQualityUpdate: 1 },
            'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\DriverSearching': { SearchOrderConfig: 0 },
            'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Device Metadata': { PreventDeviceMetadataFromNetwork: 1 },
        },
    },
    {
        id: 'CloudContent',
        title: 'Disable cloud optimized content',
        description: 'Windows doesn\'t set Spotlight as your background or pin Outlook and the apps it promotes.',
        on: true,
        windows: false,
        // The policy Turn off cloud optimized content.
        registry: { 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\CloudContent': { DisableCloudOptimizedContent: 1 } },
    },
    {
        id: 'MRT',
        title: 'Disable the Malicious Software Removal Tool',
        description: 'Windows Update doesn\'t install it and run it each month to scan your PC.',
        on: false,
        windows: false,
        // MRT.exe isn't part of Windows: Windows Update installs it, as
        // KB890830, and runs it once a month with each new version. Its policy
        // DontOfferThroughWUAU keeps Windows Update from offering it at all.
        registry: { 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\MRT': { DontOfferThroughWUAU: 1 } },
    },
    {
        id: 'ManualUpdates',
        title: 'Install updates manually',
        description: 'Windows Update downloads and installs updates only when you choose to, in Settings, except on Home editions.',
        on: false,
        windows: false,
        // The policy Configure Automatic Updates, set to Disabled
        // (NoAutoUpdate): the updates on Windows Update are downloaded and
        // installed only when you get them in Settings. Microsoft supports it
        // on Pro, Enterprise and Education editions, and Home editions
        // ignore it.
        registry: { 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU': { NoAutoUpdate: 1 } },
    },
    {
        id: 'HardwareAcceleration',
        title: 'Disable hardware acceleration',
        description: 'Browsers show pages and play videos without the graphics card. You can turn it back on in each browser\'s settings.',
        on: false,
        windows: false,
        page: 'browser',
    },
];

// The taskbar, as Settings has it under Personalization, Taskbar, Taskbar
// behaviors: where it is, how its icons line up and how big it is. Each is a
// value in the user's registry, by the key under
// HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion that has it,
// and each of its options by its name in Settings and the value Settings
// writes for it, in the order Settings lists them, as Windows' Settings and
// taskbar read and write them. Each starts with Windows' own (windows), which
// isn't in OpenWin.reg: the others are, in the default user's registry,
// HKEY_USERS\Default, for every new user. Preset links refer to them by their
// place in LINK_TASKBAR, which has them in this order, and to their options
// by their place in their lists, so new ones go at their end.
export const TASKBAR = [
    {
        id: 'Position',
        title: 'Taskbar position',
        description: 'Choose where the taskbar is positioned on your screen',
        key: 'Explorer\\Advanced',
        name: 'TaskbarLocation',
        options: [['Bottom', 3], ['Top', 1], ['Left', 0], ['Right', 2]],
        windows: 3,
        // Windows has the taskbar elsewhere than at the bottom only once it
        // turns on the feature for it, which it's turning on for a few PCs at
        // a time. Until then, the taskbar stays at the bottom, and the value
        // waits.
    },
    {
        id: 'Alignment',
        title: 'Taskbar icon alignment',
        description: 'Choose how your icons are positioned on the taskbar',
        key: 'Explorer\\Advanced',
        name: 'TaskbarAl',
        // Left is Top for a taskbar on the left or right, as Settings calls
        // it then.
        options: [['Left', 0], ['Center', 1]],
        vertical: ['Top', 'Center'],
        windows: 1,
    },
    {
        id: 'Size',
        title: 'Taskbar size',
        key: 'Explorer\\Advanced',
        name: 'TaskbarSize',
        options: [['Default', 0], ['Small', 1]],
        windows: 0,
    },
];

// The apps you can pin to the taskbar and the Start menu, by the names
// Windows shows for them, as the Start menu does. OpenWin pins the ones you
// choose to each for every new user, in place of Windows' own, in the order
// you choose, with File Explorer and your browser on the taskbar to start
// with (DEFAULT_PINS), and on the Start menu, the ones in DEFAULT_START. Each
// is one of Windows' apps (app, its AppUserModelID), a desktop app Windows
// knows by its ID (desktop), or a shortcut the Start menu has (link), as
// LayoutModification.xml and LayoutModification.json name them; or a browser
// (browser): Browser is your default browser, whichever it is, if you choose
// any, and each of the others you choose has a pin of its own.
//
// The ones that are apps on the Apps page have their IDs there (id), and
// their pictures: you can't pin one you remove, as Windows doesn't pin an
// app it doesn't have, nor a browser you don't choose. The others have
// theirs in the website's images/taskbar folder (icon), and the browsers have
// their own.
// Preset links refer to them by their place in this list, so new ones go at
// its end.
export const PINS = [
    { id: 'Explorer', name: 'File Explorer', desktop: 'Microsoft.Windows.Explorer', icon: 'explorer' },
    { id: 'Browser', browser: true },
    { id: 'Settings', name: 'Settings', app: 'windows.immersivecontrolpanel_cw5n1h2txyewy!microsoft.windows.immersivecontrolpanel', icon: 'settings' },
    { id: 'Microsoft.WindowsStore', name: 'Microsoft Store', app: 'Microsoft.WindowsStore_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.WindowsTerminal', name: 'Terminal', app: 'Microsoft.WindowsTerminal_8wekyb3d8bbwe!App' },
    { id: 'TaskManager', name: 'Task Manager', link: '%ALLUSERSPROFILE%\\Microsoft\\Windows\\Start Menu\\Programs\\System Tools\\Task Manager.lnk', icon: 'taskmanager' },
    { id: 'ControlPanel', name: 'Control Panel', link: '%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\System Tools\\Control Panel.lnk', icon: 'controlpanel' },
    { id: 'CommandPrompt', name: 'Command Prompt', link: '%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\System Tools\\Command Prompt.lnk', icon: 'commandprompt' },
    { id: 'PowerShell', name: 'Windows PowerShell', link: '%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Windows PowerShell\\Windows PowerShell.lnk', icon: 'powershell' },
    { id: 'Microsoft.WindowsNotepad', name: 'Notepad', app: 'Microsoft.WindowsNotepad_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.Paint', name: 'Paint', app: 'Microsoft.Paint_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.ScreenSketch', name: 'Snipping Tool', app: 'Microsoft.ScreenSketch_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.WindowsCalculator', name: 'Calculator', app: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.Windows.Photos', name: 'Photos', app: 'Microsoft.Windows.Photos_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.ZuneMusic', name: 'Media Player', app: 'Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic' },
    { id: 'Microsoft.WindowsCamera', name: 'Camera', app: 'Microsoft.WindowsCamera_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.WindowsAlarms', name: 'Clock', app: 'Microsoft.WindowsAlarms_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.WindowsSoundRecorder', name: 'Sound Recorder', app: 'Microsoft.WindowsSoundRecorder_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.MicrosoftStickyNotes', name: 'Sticky Notes', app: 'Microsoft.MicrosoftStickyNotes_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.OutlookForWindows', name: 'Outlook', app: 'Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows' },
    { id: 'MSTeams', name: 'Microsoft Teams', app: 'MSTeams_8wekyb3d8bbwe!MSTeams' },
    { id: 'Microsoft.Todos', name: 'Microsoft To Do', app: 'Microsoft.Todos_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.GamingApp', name: 'Xbox', app: 'Microsoft.GamingApp_8wekyb3d8bbwe!Microsoft.Xbox.App' },
    { id: 'Clipchamp.Clipchamp', name: 'Microsoft Clipchamp', app: 'Clipchamp.Clipchamp_yxz26nhyzhsrt!App' },
    { id: 'Microsoft.YourPhone', name: 'Phone Link', app: 'Microsoft.YourPhone_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.BingWeather', name: 'Weather', app: 'Microsoft.BingWeather_8wekyb3d8bbwe!App' },
    { id: 'Microsoft.BingNews', name: 'News', app: 'Microsoft.BingNews_8wekyb3d8bbwe!AppexNews' },
    { id: 'Brave', browser: 'Brave' },
    { id: 'Chrome', browser: 'Chrome' },
    { id: 'Edge', browser: 'Edge' },
    { id: 'LibreWolf', browser: 'LibreWolf' },
];
export const DEFAULT_PINS = ['Explorer', 'Browser'];
export const DEFAULT_START = [
    'Browser', 'Microsoft.WindowsStore', 'Settings', 'Microsoft.Windows.Photos', 'Microsoft.Paint',
    'Microsoft.WindowsCalculator', 'Microsoft.WindowsNotepad', 'Microsoft.ScreenSketch', 'Explorer',
];

// The taskbar's pins for choices, by their IDs in PINS, in their order:
// without ones PINS doesn't have, the apps it removes, the browsers it
// doesn't install, Browser too without any, and ones it has twice, with the
// default browser's own pin as Browser. And the Start menu's, the same way.
export function pinned(choices, ids = choices.pins ?? DEFAULT_PINS) {
    const removed = new Set(choices.apps);
    const browsers = chosenBrowsers(choices).map((browser) => browser.name);
    return [...new Set(ids.map((id) => PINS.find((pin) => pin.id === id))
        .filter((pin) => pin && !removed.has(pin.id) && (!pin.browser || browsers.includes(pin.browser === true ? choices.browser : pin.browser)))
        .map((pin) => (pin.browser && pin.browser === choices.browser ? 'Browser' : pin.id)))];
}
export const startPinned = (choices) => pinned(choices, choices.start ?? DEFAULT_START);

// The browsers chosen, in their order in BROWSERS: the default one, and the
// others in choices.browsers.
export function chosenBrowsers(choices) {
    return BROWSERS.filter((browser) => browser.name === choices.browser || choices.browsers?.includes(browser.name));
}

// The browser a pin is: Browser's is the default one.
export function pinBrowser(pin, choices) {
    return BROWSERS.find((browser) => browser.name === (pin.browser === true ? choices.browser : pin.browser));
}

// The archives and disk images the file archivers open, with the number of
// 7-Zip's icon for each in 7z.dll.
const ARCHIVE_TYPES = [
    ['7z', 0], ['zip', 1], ['rar', 3], ['001', 9], ['cab', 7], ['iso', 8], ['xz', 23], ['txz', 23],
    ['lzma', 16], ['tar', 13], ['cpio', 12], ['bz2', 2], ['bzip2', 2], ['tbz2', 2], ['tbz', 2],
    ['gz', 14], ['gzip', 14], ['tgz', 14], ['tpz', 14], ['zst', 26], ['tzst', 26], ['z', 5], ['taz', 5],
    ['lzh', 6], ['lha', 6], ['rpm', 10], ['deb', 11], ['arj', 4], ['vhd', 20], ['vhdx', 20], ['wim', 15],
    ['swm', 15], ['esd', 15], ['fat', 21], ['ntfs', 22], ['dmg', 17], ['hfs', 18], ['xar', 19],
    ['squashfs', 24], ['apfs', 25],
];

// The choices OpenWin starts with.
export function defaultChoices() {
    return {
        theme: DEFAULT_THEME,
        // The default browser, or null without any, and every browser
        // chosen, in their order in BROWSERS, with the default one.
        browser: BROWSERS[0].name,
        browsers: [BROWSERS[0].name],
        apps: APPS.filter((app) => app.recommended).map((app) => app.id),
        packages: SYSTEM_PACKAGES.filter((item) => item.recommended).map((item) => item.id),
        preferences: Object.fromEntries(PREFERENCES.map((setting) => [setting.id, setting.on])),
        // The taskbar's settings, by the values Settings writes for them.
        taskbar: Object.fromEntries(TASKBAR.map((setting) => [setting.id, setting.windows])),
        // The taskbar's pins, by their IDs in PINS, in their order, and the
        // Start menu's.
        pins: [...DEFAULT_PINS],
        start: [...DEFAULT_START],
        // The file archiver installed, or null without any, and whether it
        // opens archives and disk images, or Windows Explorer, which does
        // without one.
        archiver: ARCHIVERS[0].name,
        archives: true,
    };
}

// Preset links: a link to the website that opens it with choices already
// made, to share them or keep them, such as https://openwin.dev/?p= and a
// code of 18 letters and digits, however many choices differ from the ones
// the website starts with, about 3 more with the taskbar's settings, 1 more
// with its pins and about 1 more for each of them, the same for the Start
// menu's, about 12 more for each theme from the Microsoft Store, and 1 more
// with more than one browser or none.
//
// The code has every choice, one bit for each that's on or off: the theme and
// default browser by their place in THEMES and BROWSERS, then each setting by
// its place in LINK_PREFERENCES, each app by its place in APPS, each system
// package by its place in SYSTEM_PACKAGES, each of the taskbar's settings by
// its place in LINK_TASKBAR, with its option's place in its options, the apps
// pinned to the taskbar and to the Start menu, in their order, by their places
// in PINS, each browser by its place in BROWSERS, and the file archiver by its
// place in ARCHIVERS. It says how many settings, apps, system packages, taskbar
// settings and browsers it has, so that a link made before the website added
// more gives those the website's own choices. So that links keep meaning what
// they did, those lists only ever grow at their end.
//
// A theme you added isn't in THEMES: links give it as ADDED_THEME. Links
// have the ones from the Microsoft Store by their ID in the Store, for the
// page to add them from the Store where a link opens, and say which of them,
// if any, everyone starts with.
//
// In bits: the format's version (4), the theme (4), the default browser (3,
// or NO_BROWSER without any), how many settings (6) and each setting (1 if
// on), how many apps (7) and each app (1 if removed), how many system
// packages (6) and each one (1 if removed). Then each of these after a 1, or
// only a 0 if the link doesn't need it: the themes from the Microsoft Store,
// if any, how many (4), each one's ID (6 for each of its 12 letters and
// digits, 0 to 9 then A to Z) and which of them everyone starts with (4: its
// place from 1, or 0 if none of them); the taskbar's settings, unless they're
// as Windows has them, how many (4) and each one's option (3); the apps pinned
// to the taskbar, unless they're the website's own but for the ones removed,
// how many (6) and each one's place in PINS (6); the ones pinned to the Start
// menu, in the same way; and the browsers, unless there's only the default
// one, how many (4) and each one (1 if chosen). Last, the file archiver (3, or
// NO_ARCHIVER without any) and the default app for archives (1 if it's the file
// archiver, 0 if Windows Explorer), in bytes, written in base64url.
//
// Links of version 10 and older are from when 7-Zip was the only file
// archiver. They have each part from a version on, without a bit before it:
// the themes from 5, the taskbar's settings from 6, its pins from 7, the Start
// menu's from 8 and the browsers from 9. Links of version 10 end with whether
// 7-Zip is installed (1) and is the default app for archives (1), which it
// always was before.
// Links of version 3, from before Content Delivery Manager and Copilot were
// taken out, have them among the system packages, the 2nd and 4th of them.
// Links of version 2, from before Copilot was a system package, have it among
// the apps, the 3rd of them. Links of version 1, from before system packages
// had a page of their own, have no system packages, and OneDrive among the
// apps too, the 17th of them. The website still reads them all, without the
// choices it no longer has, and with their Copilot as its app, which came back
// as the last of the apps.
const VERSION = 11;
const ADDED_THEME = 15;
const NO_BROWSER = 7;
const NO_ARCHIVER = 7;
const STORE_THEMES = 15;
const V3_PACKAGES = ['OneDrive', 'ContentDeliveryManager', 'Defender', 'Microsoft.Copilot'];
// Links of versions 1 and 2 have Copilot's app 3rd, rather than last.
const OLD_APPS = APPS.map((app) => app.id).filter((id) => id !== 'Microsoft.Copilot');
const V2_APPS = [...OLD_APPS.slice(0, 2), 'Microsoft.Copilot', ...OLD_APPS.slice(2)];
const V1_APPS = [...V2_APPS.slice(0, 16), 'OneDrive', ...V2_APPS.slice(16)];
// The taskbar's settings as links have them, by their places here: Search
// and Task view, which were choices until the website took them out, then the
// ones in TASKBAR, which new ones join at its end. Links give those two as
// Windows has them, by the places of Search box and On in the options they
// had, and the website no longer reads them.
const TASKBAR_TAKEN_OUT = { Search: 3, TaskView: 1 };
const LINK_TASKBAR = [...Object.keys(TASKBAR_TAKEN_OUT), ...TASKBAR.map((setting) => setting.id)];
// The settings as links have them, by their places here: the ones in
// PREFERENCES, which new ones join at its end, with Disable web results in
// Search 6th, which was a setting until it went with removing Microsoft Bing
// Search. Links give it as Windows has it, web results on, which is 1, as its
// toggle was Web results in Search when links began, and the website no
// longer reads it.
const SETTINGS_TAKEN_OUT = { WebSearch: 1 };
const LINK_PREFERENCES = [...PREFERENCES.slice(0, 5).map((setting) => setting.id), 'WebSearch', ...PREFERENCES.slice(5).map((setting) => setting.id)];
if (THEMES.length > ADDED_THEME || BROWSERS.length > NO_BROWSER || LINK_PREFERENCES.length > 63 || APPS.length > 127 || SYSTEM_PACKAGES.length > 63 ||
    LINK_TASKBAR.length > 15 || TASKBAR.some((setting) => setting.options.length > 8) || PINS.length > 63 || ARCHIVERS.length > NO_ARCHIVER) {
    throw new Error('Preset links have no room for this many choices: give them a new version.');
}

// The link's query, without its ?, for choices and the IDs of the themes from
// the Microsoft Store your download has: empty for the choices the website
// starts with, and none.
export function presetQuery(choices, store = []) {
    const start = defaultChoices();
    const ids = [...new Set(store)].filter((id) => STORE_ID.test(id)).slice(0, STORE_THEMES);
    // A taskbar setting's option, by its place in its options, or Windows'
    // own for one it doesn't have.
    const option = (setting) => Math.max(0, setting.options.findIndex(([, value]) => value === (choices.taskbar?.[setting.id] ?? setting.windows)));
    const taskbar = TASKBAR.some((setting) => setting.options[option(setting)][1] !== setting.windows);
    // The pins, if they aren't the website's own without the apps removed,
    // which a link without them has.
    const differ = (a, b) => a.length !== b.length || a.some((id, i) => id !== b[i]);
    const pins = pinned(choices);
    const pinsDiffer = differ(pins, pinned(choices, DEFAULT_PINS));
    const starts = startPinned(choices);
    const startDiffers = differ(starts, pinned(choices, DEFAULT_START));
    // The browsers, unless there's only the default one.
    const browsers = chosenBrowsers(choices);
    const listed = browsers.length !== 1;
    const same = !ids.length && !taskbar && !pinsDiffer && !startDiffers && !listed && choices.theme === start.theme && choices.browser === start.browser &&
        choices.archiver === start.archiver && choices.archives === start.archives &&
        PREFERENCES.every((setting) => choices.preferences[setting.id] === start.preferences[setting.id]) &&
        APPS.every((app) => choices.apps.includes(app.id) === start.apps.includes(app.id)) &&
        SYSTEM_PACKAGES.every((item) => choices.packages.includes(item.id) === start.packages.includes(item.id));
    if (same) return '';
    const bits = [];
    const put = (value, width) => {
        for (let i = width - 1; i >= 0; i--) bits.push((value >> i) & 1);
    };
    // Whether the link has a part, which goes after this if so.
    const has = (part) => {
        put(part ? 1 : 0, 1);
        return part;
    };
    put(VERSION, 4);
    put(choices.theme.startsWith(CUSTOM) ? ADDED_THEME : THEMES.findIndex((theme) => theme.file === choices.theme), 4);
    put(choices.browser ? BROWSERS.findIndex((browser) => browser.name === choices.browser) : NO_BROWSER, 3);
    put(LINK_PREFERENCES.length, 6);
    for (const id of LINK_PREFERENCES) put(id in SETTINGS_TAKEN_OUT ? SETTINGS_TAKEN_OUT[id] : choices.preferences[id] ? 1 : 0, 1);
    put(APPS.length, 7);
    for (const app of APPS) put(choices.apps.includes(app.id) ? 1 : 0, 1);
    put(SYSTEM_PACKAGES.length, 6);
    for (const item of SYSTEM_PACKAGES) put(choices.packages.includes(item.id) ? 1 : 0, 1);
    if (has(ids.length > 0)) {
        put(ids.length, 4);
        for (const id of ids) for (const character of id) put(parseInt(character, 36), 6);
        put(choices.theme.startsWith(CUSTOM) ? ids.indexOf(choices.theme.slice(CUSTOM.length)) + 1 : 0, 4);
    }
    if (has(taskbar)) {
        put(LINK_TASKBAR.length, 4);
        for (const id of LINK_TASKBAR) put(id in TASKBAR_TAKEN_OUT ? TASKBAR_TAKEN_OUT[id] : option(TASKBAR.find((setting) => setting.id === id)), 3);
    }
    for (const [list, differs] of [[pins, pinsDiffer], [starts, startDiffers]]) {
        if (!has(differs)) continue;
        put(list.length, 6);
        for (const id of list) put(PINS.findIndex((pin) => pin.id === id), 6);
    }
    if (has(listed)) {
        put(BROWSERS.length, 4);
        for (const browser of BROWSERS) put(browsers.includes(browser) ? 1 : 0, 1);
    }
    put(choices.archiver ? ARCHIVERS.findIndex((archiver) => archiver.name === choices.archiver) : NO_ARCHIVER, 3);
    put(choices.archives ? 1 : 0, 1);
    const bytes = new Uint8Array(Math.ceil(bits.length / 8));
    bits.forEach((bit, i) => {
        if (bit) bytes[i >> 3] |= 0x80 >> (i & 7);
    });
    const code = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    return `p=${code}`;
}

// The choices a link's query, with or without its ?, makes, whether it had
// any, and the IDs of the themes from the Microsoft Store it has: the
// website's own and none if it has no code, or one it can't read.
export function presetChoices(search) {
    const code = new URLSearchParams(search).get('p');
    const choices = defaultChoices();
    if (!code) return { choices, preset: false, store: [] };
    try {
        const binary = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
        let position = 0;
        const get = (width) => {
            let value = 0;
            for (let i = 0; i < width; i++, position++) {
                if (position >= binary.length * 8) throw new Error('The code ends too soon.');
                value = (value << 1) | ((binary.charCodeAt(position >> 3) >> (7 - (position & 7))) & 1);
            }
            return value;
        };
        const version = get(4);
        if (version < 1 || version > VERSION) throw new Error('The code is of another version.');
        // Whether the link has a part: the bit before it says so, or, before
        // version 11, the link's version, from the one that added it on.
        const has = (added) => (version > 10 ? get(1) === 1 : version >= added);
        const themeIndex = get(4);
        const theme = THEMES[themeIndex];
        const browser = BROWSERS[get(3)];
        const preferences = { ...choices.preferences };
        const settings = get(6);
        for (let i = 0; i < settings; i++) {
            const bit = get(1) === 1;
            const setting = PREFERENCES.find((each) => each.id === LINK_PREFERENCES[i]);
            if (setting) preferences[setting.id] = bit;
        }
        // The apps and system packages to remove, by their IDs, which differ.
        const removed = new Set([...choices.apps, ...choices.packages]);
        const read = (ids, width) => {
            const count = get(width);
            for (let i = 0; i < count; i++) {
                const remove = get(1) === 1;
                if (ids[i]) remove ? removed.add(ids[i]) : removed.delete(ids[i]);
            }
        };
        read(version === 1 ? V1_APPS : version === 2 ? V2_APPS : APPS.map((app) => app.id), 7);
        if (version > 1) read(version < 4 ? V3_PACKAGES : SYSTEM_PACKAGES.map((item) => item.id), 6);
        const store = [];
        let starting = 0;
        if (has(5)) {
            const count = get(4);
            for (let i = 0; i < count; i++) {
                let id = '';
                for (let j = 0; j < 12; j++) {
                    const value = get(6);
                    if (value > 35) throw new Error('That isn\'t a letter or digit.');
                    id += value.toString(36).toUpperCase();
                }
                if (!STORE_ID.test(id)) throw new Error('That isn\'t an ID in the Microsoft Store.');
                store.push(id);
            }
            if (count) starting = get(4);
            if (starting > count) throw new Error('The code has no such theme.');
        }
        // The taskbar's settings: one or an option the website doesn't have
        // anymore keeps Windows' own.
        const taskbar = { ...choices.taskbar };
        if (has(6)) {
            const count = get(4);
            for (let i = 0; i < count; i++) {
                const index = get(3);
                const setting = TASKBAR.find((each) => each.id === LINK_TASKBAR[i]);
                const option = setting?.options[index];
                if (option) taskbar[setting.id] = option[1];
            }
        }
        // The taskbar's pins and the Start menu's, without ones the website
        // doesn't have anymore.
        const readPins = () => {
            const count = get(6);
            const list = [];
            for (let i = 0; i < count; i++) {
                const pin = PINS[get(6)];
                if (pin) list.push(pin.id);
            }
            return list;
        };
        const pins = has(7) ? readPins() : choices.pins;
        const start = has(8) ? readPins() : choices.start;
        // The browsers chosen, if any, without ones the website doesn't have
        // anymore: a link without them has only the default one.
        let browsers = null;
        if (has(9)) {
            browsers = [];
            const count = get(4);
            for (let i = 0; i < count; i++) {
                if (get(1) === 1 && BROWSERS[i]) browsers.push(BROWSERS[i].name);
            }
        }
        // The file archiver, if any, and whether it opens archives.
        if (version > 10) {
            const index = get(3);
            choices.archiver = index === NO_ARCHIVER ? null : (ARCHIVERS[index] ?? ARCHIVERS[0]).name;
        } else {
            choices.archiver = version < 10 || get(1) === 1 ? '7-Zip' : null;
        }
        choices.archives = version < 10 || get(1) === 1;
        if (theme) choices.theme = theme.file;
        else if (themeIndex === ADDED_THEME) choices.theme = CUSTOM + (starting ? store[starting - 1] : '');
        // The default browser: the link's, if it's one of its browsers, or
        // the first of them, or none without any.
        if (browsers) {
            choices.browser = browsers.includes(browser?.name) ? browser.name : browsers[0] ?? null;
            choices.browsers = browsers;
        } else {
            if (browser) choices.browser = browser.name;
            choices.browsers = [choices.browser];
        }
        choices.preferences = preferences;
        choices.taskbar = taskbar;
        choices.apps = APPS.filter((app) => removed.has(app.id)).map((app) => app.id);
        choices.packages = SYSTEM_PACKAGES.filter((item) => removed.has(item.id)).map((item) => item.id);
        choices.pins = pinned({ ...choices, pins });
        choices.start = startPinned({ ...choices, start });
        return { choices, preset: true, store: [...new Set(store)] };
    } catch {
        return { choices: defaultChoices(), preset: false, store: [] };
    }
}

// What the download has for your choices: the files written here and the
// ones from oem.json, by their path in the download, and the files to
// download: the installers, the latest from their links, through worker.js,
// and the packages, from this site, each checked against its size and
// SHA-256 before it's added.
//
// added has the themes you added, as site/themepack.js reads them, each with
// its ID in the Microsoft Store (id). A theme you added that isn't there
// anymore starts everyone with Windows' own.
export function createSetup(choices, oem, added = []) {
    const placed = placeThemes(added);
    const theme = placed.find((item) => CUSTOM + item.id === choices.theme) ??
        THEMES.find((item) => item.file === (choices.theme.startsWith(CUSTOM) ? DEFAULT_THEME : choices.theme));
    // The default browser, if you choose any.
    const browser = BROWSERS.find((item) => item.name === choices.browser);
    if (!theme || (choices.browser && !browser)) throw new Error('Unknown theme or browser.');
    const browsers = chosenBrowsers(choices);
    const chosen = new Set(choices.apps);
    const apps = APPS.filter((app) => chosen.has(app.id));
    const systemPackages = SYSTEM_PACKAGES.filter((item) => choices.packages.includes(item.id));
    const removals = apps.map((app) => app.id);
    const packages = systemPackages.map(packageName);
    const preferences = PREFERENCES.filter((setting) => setting.registry && (choices.preferences[setting.id] ?? setting.on) !== setting.windows);
    // The taskbar's settings that aren't as Windows has them, with the
    // options chosen.
    const taskbar = TASKBAR.map((setting) => ({ setting, option: setting.options.find(([, value]) => value === choices.taskbar?.[setting.id]) }))
        .filter(({ setting, option }) => option && option[1] !== setting.windows);

    const files = new Map();
    // The repository's $OEM$ folder, without the settings of the browsers
    // not chosen.
    const others = BROWSERS.filter((item) => !browsers.includes(item) && item.settings);
    for (const [path, data] of Object.entries(oem.files)) {
        if (!others.some((item) => path.startsWith(item.settings))) files.set(path, base64(data));
    }
    // The default apps, which name the default browser and the file archiver,
    // if it opens archives, and the Start menu's and taskbar's pins, which
    // name the browsers pinned by their apps.
    const shell = '$OEM$/$1/Users/Default/AppData/Local/Microsoft/Windows/Shell/';
    const associations = defaultApps(browser, archiveApp(choices));
    if (associations) files.set('$OEM$/$$/System32/OEMDefaultAssociations.xml', associations);
    const pinList = (ids) => ids.map((id) => PINS.find((pin) => pin.id === id))
        .map((pin) => (pin.browser ? { ...pin, desktop: pinBrowser(pin, choices).app } : pin));
    files.set(`${shell}LayoutModification.json`, startPins(pinList(startPinned(choices))));
    files.set(`${shell}LayoutModification.xml`, taskbarPins(pinList(pinned(choices))));
    // A browser's shortcuts: in the Start menu, which Windows needs to pin it
    // by its app, for every new user, and on everyone's desktop.
    for (const item of browsers) {
        for (const path of item.shortcut?.paths ?? []) files.set(path, shortcut(item.shortcut.target, item.app));
    }
    // Hardware acceleration, off in each browser if you disable it.
    if (choices.preferences.HardwareAcceleration) {
        for (const { acceleration } of browsers) files.set(acceleration, withoutAcceleration(acceleration, files.get(acceleration)));
    }
    // The themes you added, for everyone: each one's .theme file in
    // C:\Windows\Resources\Themes, with Windows' own, which Settings lists
    // them from, and its pictures in a folder of its own in
    // C:\Windows\Web\Wallpaper, as Windows' own themes have theirs.
    for (const item of placed) {
        files.set(`$OEM$/$$/Resources/Themes/${item.file}`, item.text);
        for (const picture of item.pictures) files.set(`$OEM$/$$/Web/Wallpaper/${item.folder}/${picture.name}`, picture.data);
    }

    // The files to download: the installers, in $OEM$\$$\Setup\Files, which
    // worker.js streams from the official link each comes from (link): the
    // file archiver's, if you choose one, with its license if it has one, and
    // each browser's but Edge's, with the website's copy of it, if it has one,
    // for when its link refuses; and the packages.
    const streamed = (name, file, link, address = name.toLowerCase()) => ({ name, path: `$OEM$/$$/Setup/Files/${file}`, file, url: `installer/${address}`, link, copy: oem.copies?.[file] });
    const archiver = chosenArchiver(choices);
    const installers = browsers.filter((item) => item.command).map((item) => ({
        browser: item,
        download: streamed(item.name, item.file ?? item.installer.slice(item.installer.lastIndexOf('/') + 1), item.installer ?? item.release),
    }));
    const downloads = [
        ...(archiver ? [streamed(archiver.name, archiver.file, archiver.release)] : []),
        ...(archiver?.license ? [streamed(`${archiver.name}'s license`, archiver.license, archiver.release, `${archiver.name.toLowerCase()}-license`)] : []),
        ...installers.map(({ download }) => download),
    ];
    for (const name of packages) {
        const built = oem.packages[name];
        downloads.push({ name, path: `$OEM$/$$/Setup/Packages/${name}.cab`, file: `${name}.cab`, url: built.file, size: built.size, sha256: built.sha256 });
    }

    const scripts = '$OEM$/$$/Setup/Scripts/';
    const commands = [];
    if (removals.length) {
        files.set(`${scripts}RemoveApps.cmd`, removeApps(removals));
        commands.push('conhost --headless "%SYSTEMROOT%\\Setup\\Scripts\\RemoveApps.cmd"');
    }
    if (browsers.some((item) => item.name === 'Edge')) files.delete(`${scripts}RemoveEdge.cmd`);
    else commands.push('conhost --headless "%SYSTEMROOT%\\Setup\\Scripts\\RemoveEdge.cmd"');
    if (packages.length) {
        files.set(`${scripts}RemovePkgs.cmd`, removePackages(packages));
        commands.push('conhost --headless "%SYSTEMROOT%\\Setup\\Scripts\\RemovePkgs.cmd"');
    }
    if (archiver) commands.push(archiver.command);
    for (const { browser: item, download } of installers) commands.push(item.command(download.file));
    // OpenWin.reg sets what every new user starts with in the default user's
    // registry, which reg.exe loads as HKEY_USERS\Default.
    // A theme you added by its folder's name, as OpenWin.reg keeps to the
    // letters reg.exe reads in any language.
    files.set('$OEM$/$$/Setup/Files/OpenWin.reg', registry({ name: theme.folder ?? theme.name, file: theme.file }, [...apps, ...systemPackages], preferences, taskbar, archiveApp(choices)));
    commands.push(
        'reg load "HKU\\Default" "%SYSTEMDRIVE%\\Users\\Default\\NTUSER.DAT"',
        'reg import "%SYSTEMROOT%\\Setup\\Files\\OpenWin.reg"',
        'reg unload "HKU\\Default"',
    );
    files.set('autounattend.xml', answerFile(commands));

    return {
        files: [...files].map(([path, data]) => ({ path, data: typeof data === 'string' ? new TextEncoder().encode(data) : data })),
        downloads,
        // Where each theme you added goes: its .theme file and its folder.
        themes: placed.map(({ id, file, folder }) => ({ id, file, folder })),
    };
}

// Windows' own themes' files in C:\Windows\Resources\Themes, and the folders
// with their pictures in C:\Windows\Web\Wallpaper, whose names a theme you
// added can't take, or its files would replace theirs.
const WINDOWS_THEME_NAMES = ['aero', 'dark', 'spotlight', 'themeA', 'themeB', 'themeC', 'themeD', 'Windows', 'Extended'];

// The themes you added, with names for their files and folders, and their
// .theme files. The names are their own, in letters Windows takes in any
// language, which the download, OpenWin.reg and the zip file keep as they
// are: without accents, and without the letters of other alphabets. Settings
// shows each theme's own name, from its .theme file.
function placeThemes(added) {
    const used = new Set(WINDOWS_THEME_NAMES.map((name) => name.toLowerCase()));
    return added.map((theme) => {
        const name = String(theme.name).replace(/[\x00-\x1f\x7f]/g, '').trim() || 'Custom theme';
        const folder = unique(fileName(name, 'Custom theme'), used);
        const names = new Set();
        const pictures = theme.pictures.map((picture, i) => {
            const dot = picture.name.lastIndexOf('.');
            const extension = dot > 0 ? picture.name.slice(dot).toLowerCase() : '.jpg';
            return { name: unique(fileName(dot > 0 ? picture.name.slice(0, dot) : picture.name, `Picture ${i + 1}`), names, extension), data: picture.data };
        });
        const item = { id: theme.id, name, folder, file: `${folder}.theme`, pictures };
        item.text = themeFile(theme, item);
        return item;
    });
}

function fileName(text, fallback) {
    const name = text.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/[<>:"/\\|?*%]/g, '')
        .replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '');
    return name && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? name : fallback;
}

// A name not used yet, with (2), (3) and so on after it if it is.
function unique(name, used, extension = '') {
    let candidate = name;
    for (let n = 2; used.has(`${candidate}${extension}`.toLowerCase()); n++) candidate = `${name} (${n})`;
    used.add(`${candidate}${extension}`.toLowerCase());
    return `${candidate}${extension}`;
}

// A theme you added, as Windows' own .theme files are: its name, background,
// mode and accent color, with Windows' own icons, mouse pointers and sounds,
// and no screen saver. Windows reads a .theme file as text in its own code
// page, or as UTF-16 if it starts with UTF-16's byte order mark, which it
// does for a name in any other letters.
function themeFile(theme, item) {
    const path = (picture) => `%SystemRoot%\\Web\\Wallpaper\\${item.folder}\\${picture.name}`;
    const number = (value, fallback) => (Number.isInteger(value) && value >= 0 ? value : fallback);
    const lines = [
        ...comment(`${item.name}, a theme from the Microsoft Store, which OpenWin's download puts in Windows for everyone, with its pictures in C:\\Windows\\Web\\Wallpaper\\${item.folder}.`).split('\n'),
        '',
        '[Theme]',
        `DisplayName=${item.name}`,
        'SetLogonBackground=0',
        '',
        '[CLSID\\{20D04FE0-3AEA-1069-A2D8-08002B30309D}\\DefaultIcon]',
        'DefaultValue=%SystemRoot%\\System32\\imageres.dll,-109',
        '',
        '[CLSID\\{59031A47-3F72-44A7-89C5-5595FE6B30EE}\\DefaultIcon]',
        'DefaultValue=%SystemRoot%\\System32\\imageres.dll,-123',
        '',
        '[CLSID\\{F02C1A0D-BE21-4350-88B0-7367FC96EF3C}\\DefaultIcon]',
        'DefaultValue=%SystemRoot%\\System32\\imageres.dll,-25',
        '',
        '[CLSID\\{645FF040-5081-101B-9F08-00AA002F954E}\\DefaultIcon]',
        'Full=%SystemRoot%\\System32\\imageres.dll,-54',
        'Empty=%SystemRoot%\\System32\\imageres.dll,-55',
        '',
        '[Control Panel\\Cursors]',
        ...Object.entries({
            AppStarting: 'aero_working.ani', Arrow: 'aero_arrow.cur', Crosshair: '', Hand: 'aero_link.cur', Help: 'aero_helpsel.cur', IBeam: '',
            No: 'aero_unavail.cur', NWPen: 'aero_pen.cur', SizeAll: 'aero_move.cur', SizeNESW: 'aero_nesw.cur', SizeNS: 'aero_ns.cur',
            SizeNWSE: 'aero_nwse.cur', SizeWE: 'aero_ew.cur', UpArrow: 'aero_up.cur', Wait: 'aero_busy.ani',
        }).map(([key, file]) => `${key}=${file && `%SystemRoot%\\cursors\\${file}`}`),
        'DefaultValue=Windows Default',
        'DefaultValue.MUI=@main.cpl,-1020',
        '',
        '[Control Panel\\Desktop]',
        `Wallpaper=${path(item.pictures[0])}`,
        `TileWallpaper=${theme.tile ? 1 : 0}`,
        `WallpaperStyle=${number(theme.style, 10)}`,
        'Pattern=',
        '',
        '[VisualStyles]',
        'Path=%ResourceDir%\\Themes\\Aero\\Aero.msstyles',
        'ColorStyle=NormalColor',
        'Size=NormalSize',
        `AutoColorization=${theme.automatic ? 1 : 0}`,
        `ColorizationColor=0X${/^[0-9A-F]{8}$/.test(theme.colorization) ? theme.colorization : 'C40078D4'}`,
        `SystemMode=${theme.systemMode === 'Dark' ? 'Dark' : 'Light'}`,
        `AppMode=${theme.appMode === 'Dark' ? 'Dark' : 'Light'}`,
        '',
        '[boot]',
        'SCRNSAVE.EXE=',
        '',
        '[MasterThemeSelector]',
        'MTSM=RJSPBS',
        '',
        '[Sounds]',
        'SchemeName=@%SystemRoot%\\System32\\mmres.dll,-800',
    ];
    if (item.pictures.length > 1) {
        lines.push(
            '',
            '[Slideshow]',
            `Interval=${number(theme.interval, 1800000)}`,
            `Shuffle=${theme.shuffle ? 1 : 0}`,
            `ImagesRootPath=%SystemRoot%\\Web\\Wallpaper\\${item.folder}`,
            ...item.pictures.map((picture, i) => `Item${i}Path=${path(picture)}`),
        );
    }
    const text = `${lines.join('\r\n')}\r\n`;
    if (/^[\x00-\x7f]*$/.test(text)) return text;
    const bytes = new Uint8Array(2 + text.length * 2);
    bytes.set([0xff, 0xfe]);
    for (let i = 0; i < text.length; i++) {
        bytes[2 + i * 2] = text.charCodeAt(i) & 0xff;
        bytes[3 + i * 2] = text.charCodeAt(i) >> 8;
    }
    return bytes;
}

// A browser's file that starts everyone with hardware acceleration off, as the
// browser's own settings turn it off, so each user can turn it back on there.
// Brave, Chrome and Edge have it in Local State, their settings for the whole
// browser, which has OpenWin's other settings for Brave and Edge too (data).
// LibreWolf looks at it only once, as it starts, which an extension can have it
// do before it reads each user's own settings file (librewolf.overrides.cfg),
// so it's in the defaults LibreWolf reads first, in the folder it's installed
// in, where LibreWolf's updates leave it.
function withoutAcceleration(path, data) {
    if (path.endsWith('.js')) {
        return [
            '// Hardware acceleration off for everyone, as chosen on OpenWin\'s website. To',
            '// turn it back on, check Use hardware acceleration when available in',
            '// LibreWolf\'s settings, which show it only without their recommended',
            '// performance settings.',
            'pref("layers.acceleration.disabled", true);',
            'pref("browser.preferences.defaultPerformanceSettings.enabled", false);',
            '',
        ].join('\n');
    }
    const settings = data ? JSON.parse(new TextDecoder().decode(data)) : {};
    return `${JSON.stringify({ ...settings, hardware_acceleration_mode: { enabled: false } }, null, 3)}\n`;
}

// Removes the apps for everyone with DISM, by the full names of their
// packages, which the registry lists, such as
// Microsoft.BingNews_4.11.6001.0_neutral_~_8wekyb3d8bbwe.
function removeApps(ids) {
    return [
        '@echo off',
        '',
        'for %%A in (',
        ...[...ids].sort(byName).map((id) => `    ${id}`),
        ') do (',
        '    for /f "tokens=9 delims=\\" %%B in (\'reg query "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Appx\\AppxAllUserStore\\Applications" ^| find /I "%%A_"\') do (',
        '        DISM /Online /NoRestart /Remove-ProvisionedAppxPackage /PackageName:%%B',
        '    )',
        ')',
        '',
    ].join('\n');
}

// Installs OpenWin's packages, whose empty packages take the place of
// Windows' own. Windows accepts their signature once the test root key is in
// the registry, even empty.
function removePackages(names) {
    return [
        '@echo off',
        '',
        'reg add "HKLM\\SOFTWARE\\Microsoft\\SystemCertificates\\ROOT\\Certificates\\8A334AA8052DD244A647306A76B8178FA215F344" /f',
        '',
        'for %%A in (',
        ...names.map((name) => `    ${name}`),
        ') do (',
        '    DISM /Online /NoRestart /Add-Package /PackagePath:"%SYSTEMROOT%\\Setup\\Packages\\%%A.cab" /IgnoreCheck',
        ')',
        '',
    ].join('\n');
}

// The default apps every new user starts with, which Windows reads from
// System32: the default browser for web pages and PDFs, unless it's Edge,
// which Windows has for them already, or there's none, and the one for
// archives and disk images (archiveApp). Without either, there are none, and
// the download leaves Windows' own.
function defaultApps(browser, archiver) {
    const association = (identifier, progId, name) => `  <Association Identifier="${identifier}" ProgId="${progId}" ApplicationName="${name}" />`;
    const associations = [
        ...(browser?.html ? [
            ...['.htm', '.html', 'http', 'https'].map((identifier) => association(identifier, browser.html, browser.title)),
            association('.pdf', browser.pdf, browser.title),
        ] : []),
        ...(archiver ? (archiver.types ?? [...ARCHIVE_TYPES.map(([extension]) => extension), ...(archiver.more ?? [])])
            .map((extension) => association(`.${extension}`, archiver.fileType(extension), archiver.application)) : []),
    ];
    if (!associations.length) return null;
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<DefaultAssociations>',
        ...associations,
        '</DefaultAssociations>',
        '',
    ].join('\n');
}

// The apps pinned to the Start menu for every new user, in place of Windows'
// own, in the order you choose, which OpenWin.reg's policy
// ConfigureStartPinsJSON points to: each one of Windows' apps by its
// AppUserModelID (packagedAppId), a shortcut by its path (desktopAppLink),
// or a desktop app by its ID (desktopAppId), as the browsers are.
function startPins(pins) {
    const pin = (item) => item.app ? ['packagedAppId', item.app] : item.link ? ['desktopAppLink', item.link] : ['desktopAppId', item.desktop];
    const lines = pins.map((item, index) => {
        const [key, value] = pin(item);
        return `    { "${key}": ${JSON.stringify(value)} }${index < pins.length - 1 ? ',' : ''}`;
    });
    return [
        '{',
        '  "applyOnce": true,',
        ...(lines.length ? ['  "pinnedList": [', ...lines, '  ]'] : ['  "pinnedList": []']),
        '}',
        '',
    ].join('\n');
}

// The apps pinned to the taskbar for every new user, in place of Windows'
// own: the ones in pins, in their order, each with PinGeneration 1, so that
// Windows pins it once, and a user who unpins it doesn't get it back. With
// none, #leaveempty leaves the taskbar without any, as Windows has it for
// that.
function taskbarPins(pins) {
    const pin = (item) => item.app ? `<taskbar:UWA AppUserModelID="${item.app}" PinGeneration="1"/>` :
        item.link ? `<taskbar:DesktopApp DesktopApplicationLinkPath="${item.link}" PinGeneration="1"/>` :
        `<taskbar:DesktopApp DesktopApplicationID="${item.desktop}" PinGeneration="1"/>`;
    return [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<LayoutModificationTemplate',
        '    xmlns="http://schemas.microsoft.com/Start/2014/LayoutModification"',
        '    xmlns:defaultlayout="http://schemas.microsoft.com/Start/2014/FullDefaultLayout"',
        '    xmlns:start="http://schemas.microsoft.com/Start/2014/StartLayout"',
        '    xmlns:taskbar="http://schemas.microsoft.com/Start/2014/TaskbarLayout"',
        '    Version="1">',
        '  <CustomTaskbarLayoutCollection PinListPlacement="Replace">',
        '    <defaultlayout:TaskbarLayout>',
        '      <taskbar:TaskbarPinList>',
        ...(pins.length ? pins.map((item) => `        ${pin(item)}`) : ['        <taskbar:DesktopApp DesktopApplicationLinkPath="#leaveempty"/>']),
        '      </taskbar:TaskbarPinList>',
        '    </defaultlayout:TaskbarLayout>',
        '  </CustomTaskbarLayoutCollection>',
        '</LayoutModificationTemplate>',
        '',
    ].join('\n');
}

// A shortcut (.lnk) to a program, with the AppUserModelID Windows pins it by
// and groups its windows by on the taskbar, as Microsoft's [MS-SHLLINK]
// lays one out: its header; the folder the program starts in, and its icon,
// the program's first; the program's path in an
// EnvironmentVariableDataBlock, which Windows takes it from when the
// shortcut is used (PreferEnvironmentPath), rather than from the shell's
// items for it, which only a PC with the program on it can make; and the ID
// in a PropertyStoreDataBlock, as the string System.AppUserModel.ID, as
// [MS-PROPSTORE] and [MS-OLEPS] write it.
function shortcut(target, appId) {
    if (!/^[ -~]{1,259}$/.test(target) || !/^[ -~]{1,128}$/.test(appId)) throw new Error('Unknown shortcut.');
    const bytes = [];
    const u16 = (value) => bytes.push(value & 0xff, (value >>> 8) & 0xff);
    const u32 = (value) => {
        u16(value & 0xffff);
        u16(value >>> 16);
    };
    // A GUID's first three parts are little-endian, and the rest as written.
    const guid = (text) => {
        const hex = text.replaceAll('-', '');
        u32(parseInt(hex.slice(0, 8), 16));
        u16(parseInt(hex.slice(8, 12), 16));
        u16(parseInt(hex.slice(12, 16), 16));
        for (let at = 16; at < 32; at += 2) bytes.push(parseInt(hex.slice(at, at + 2), 16));
    };
    const utf16 = (text) => [...text].forEach((character) => u16(character.charCodeAt(0)));
    const zeros = (count) => bytes.push(...new Array(count).fill(0));

    // HasWorkingDir, HasIconLocation, IsUnicode, HasExpString and
    // PreferEnvironmentPath, without a list of shell items
    // (HasLinkTargetIDList) or the target's volume (HasLinkInfo).
    const flags = 0x10 | 0x40 | 0x80 | 0x200 | 0x2000000;
    u32(0x4c);
    guid('00021401-0000-0000-C000-000000000046');
    u32(flags);
    // No attributes, times or size for the target, the program's first icon,
    // a normal window, no hotkey, and the reserved fields.
    zeros(4 + 3 * 8 + 4);
    u32(0);
    u32(1);
    zeros(2 + 2 + 4 + 4);

    // Its strings, each its length in characters and those, in UTF-16.
    const folder = target.slice(0, target.lastIndexOf('\\'));
    for (const text of [folder, target]) {
        u16(text.length);
        utf16(text);
    }

    // The path, in 260 characters of the PC's code page and 260 of UTF-16,
    // each ending in a null.
    u32(0x314);
    u32(0xa0000001);
    [...target].forEach((character) => bytes.push(character.charCodeAt(0)));
    zeros(260 - target.length);
    utf16(target);
    zeros(2 * (260 - target.length));

    // The ID: a storage of properties named by number in
    // PKEY_AppUserModel_ID's format, with its property 5, a VT_LPWSTR: its
    // length in characters with the null, and those, padded to 4 bytes. A
    // value and a storage of size 0 end each list.
    const characters = 2 * (appId.length + 1);
    const value = 4 + 4 + 1 + 4 + 4 + Math.ceil(characters / 4) * 4;
    const storage = 4 + 4 + 16 + value + 4;
    u32(4 + 4 + storage + 4);
    u32(0xa0000009);
    u32(storage);
    u32(0x53505331);
    guid('9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3');
    u32(value);
    u32(5);
    bytes.push(0);
    u16(0x1f);
    u16(0);
    u32(appId.length + 1);
    utf16(appId);
    zeros(Math.ceil(characters / 4) * 4 - 2 * appId.length);
    u32(0);
    u32(0);
    // The end of the blocks.
    u32(0);
    return new Uint8Array(bytes);
}

function answerFile(commands) {
    const component = (name) => `        <component name="${name}" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS" xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`;
    const run = (paths) => [
        '            <RunSynchronous>',
        ...paths.flatMap((path, index) => [
            '                <RunSynchronousCommand wcm:action="add">',
            `                    <Order>${index + 1}</Order>`,
            `                    <Path>${path.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</Path>`,
            '                </RunSynchronousCommand>',
        ]),
        '            </RunSynchronous>',
    ];
    return [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<unattend xmlns="urn:schemas-microsoft-com:unattend">',
        // OOBE goes straight to a local account, and skips its privacy page,
        // with its optional settings off.
        '    <settings pass="oobeSystem">',
        component('Microsoft-Windows-Shell-Setup'),
        '            <OOBE>',
        '                <HideOnlineAccountScreens>true</HideOnlineAccountScreens>',
        '                <ProtectYourPC>3</ProtectYourPC>',
        '            </OOBE>',
        '            <WindowsFeatures>',
        '                <ShowWindowsMediaPlayer>false</ShowWindowsMediaPlayer>',
        '            </WindowsFeatures>',
        '        </component>',
        '    </settings>',
        '    <settings pass="specialize">',
        component('Microsoft-Windows-Deployment'),
        ...run(commands),
        '        </component>',
        '    </settings>',
        // Setup copies $OEM$ from next to this file (UseConfigurationSet),
        // doesn't ask for a product key, and installs on PCs without TPM 2.0,
        // Secure Boot or 4 GB of RAM.
        '    <settings pass="windowsPE">',
        component('Microsoft-Windows-Setup'),
        '            <UseConfigurationSet>true</UseConfigurationSet>',
        '            <UserData>',
        '                <AcceptEula>true</AcceptEula>',
        '                <ProductKey>',
        '                    <WillShowUI>Never</WillShowUI>',
        '                </ProductKey>',
        '            </UserData>',
        ...run([
            'reg add "HKLM\\SYSTEM\\Setup\\LabConfig" /v BypassTPMCheck /t REG_DWORD /d 1 /f',
            'reg add "HKLM\\SYSTEM\\Setup\\LabConfig" /v BypassSecureBootCheck /t REG_DWORD /d 1 /f',
            'reg add "HKLM\\SYSTEM\\Setup\\LabConfig" /v BypassRAMCheck /t REG_DWORD /d 1 /f',
        ]),
        '        </component>',
        '    </settings>',
        '</unattend>',
        '',
    ].join('\n');
}

// OpenWin.reg, with a comment over each part that names it, as the website
// does: what goes with the apps and system packages removed, the theme and
// the taskbar, the Start menu's pins, OOBE without an internet connection,
// the options, and the file archiver's file types, if you choose it to open
// archives and disk images and it doesn't add them itself.
function registry(theme, apps, preferences, taskbar, archiver) {
    const vertical = taskbar.some(({ setting, option }) => setting.id === 'Position' && ['Left', 'Right'].includes(option[0]));
    const sections = [
        // The entry Windows Update would reinstall an app from, and what else
        // an app or system package changes: first the ones that only remove
        // the entry, then the ones that change values.
        ...apps.filter((app) => app.update || app.registry).sort((a, b) => Boolean(a.registry) - Boolean(b.registry)).map((app) => comment(`Remove ${app.name}`) + '\n' + [
            app.update && `[-HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\WindowsUpdate\\Orchestrator\\UScheduler_Oobe\\${app.update}]`,
            app.registry && keys(app.registry),
        ].filter(Boolean).join('\n\n')),
        // The policy Load a specific theme: everyone starts with it at their
        // first sign-in.
        comment(`Theme: ${theme.name}`) + '\n' +
            keys({ 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\Personalization': { ThemeFile: `C:\\Windows\\Resources\\Themes\\${theme.file}` } }),
        ...taskbar.map(({ setting, option }) => {
            // With the taskbar on the left or right, Settings names some
            // options otherwise, as the website does.
            const name = vertical && setting.vertical ? setting.vertical[setting.options.indexOf(option)] : option[0];
            return comment(`${setting.title}: ${name}`) + '\n' +
                keys({ [`HKEY_USERS\\Default\\Software\\Microsoft\\Windows\\CurrentVersion\\${setting.key}`]: { [setting.name]: option[1] } });
        }),
        // The policy Configure Start Pins: every new user's Start menu pins
        // the apps in LayoutModification.json once, so that each user can
        // change theirs. $OEM$ puts it in the default user's profile, and
        // ConfigureStartPinsJSON is its path, as an expandable string, as
        // Group Policy writes it.
        comment('Pinned apps on Start') + '\n' +
            keys({
                'HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\Explorer': {
                    ConfigureStartPins: 1,
                    ConfigureStartPinsJSON: { expand: 'C:\\Users\\Default\\AppData\\Local\\Microsoft\\Windows\\Shell\\LayoutModification.json' },
                },
            }),
        // Lets OOBE, the screens Windows asks its own questions on after
        // Setup, go on without an internet connection.
        comment('No internet needed') + '\n' +
            keys({ 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\OOBE': { BypassNRO: 1 } }),
        ...preferences.map((setting) => comment(setting.title) + '\n' + keys(setting.registry)),
    ];
    if (archiver?.registry) {
        sections.push(comment(`Default app for archives: ${archiver.name}`) + '\n' + ARCHIVE_TYPES.map((type) => keys(archiver.registry(...type))).join('\n\n'));
    }
    return 'Windows Registry Editor Version 5.00\n\n' + sections.join('\n\n') + '\n';
}

// Keys and their values, as .reg files have them: a number as a DWORD, text
// as a string, { expand } as a string that Windows expands, and null for a
// value to delete.
function keys(values) {
    return Object.entries(values).map(([key, entries]) => [
        `[${key}]`,
        ...Object.entries(entries).map(([name, value]) => {
            const start = `${name ? `"${name}"` : '@'}=`;
            if (value === null) return `${start}-`;
            if (typeof value === 'number') return `${start}dword:${value.toString(16).padStart(8, '0')}`;
            if (typeof value === 'string') return `${start}"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
            return expandable(start, value.expand);
        }),
    ].join('\n')).join('\n\n');
}

// A string that Windows expands, as .reg files have it: hex(2), then its
// UTF-16 code units, little-endian, and the one that ends it, wrapped as
// regedit wraps them.
function expandable(start, text) {
    const bytes = [];
    for (let index = 0; index <= text.length; index++) {
        const unit = index < text.length ? text.charCodeAt(index) : 0;
        bytes.push(unit & 0xff, unit >> 8);
    }
    const lines = [];
    let line = `${start}hex(2):`;
    bytes.forEach((byte, index) => {
        line += byte.toString(16).padStart(2, '0');
        if (index === bytes.length - 1) return;
        line += ',';
        if (line.length >= 77) {
            lines.push(`${line}\\`);
            line = '  ';
        }
    });
    return [...lines, line].join('\n');
}

// A comment wrapped at 78 columns, as the repository's files have them.
function comment(text) {
    const lines = [];
    let line = ';';
    for (const word of text.split(' ')) {
        if (line.length + 1 + word.length > 78 && line !== ';') {
            lines.push(line);
            line = ';';
        }
        line += ' ' + word;
    }
    lines.push(line);
    return lines.join('\n');
}

// Case-insensitive, as dir and Windows' lists sort.
function byName(a, b) {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
}

function base64(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}
