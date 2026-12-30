OpenWin installs Windows 11 the way an open-source operating system would ship:
open-source apps out of the box, without most of the preinstalled apps, and with
a local account instead of a Microsoft account.

On **[openwin.dev](https://openwin.dev)**, OpenWin's website, you choose your
theme, browsers, apps and settings, and download what Windows Setup needs to
install Windows with them: an answer file for Windows Setup (`autounattend.xml`)
and an `$OEM$` folder with everything it installs. You add them to the official
Windows 11 installer from Microsoft, either on a USB drive or in a virtual
machine.

[![Donate on Ko-fi](docs/donate.svg)](https://ko-fi.com/cris2k47)

## What you choose

![OpenWin's website on Home: the theme's background beside what OpenWin is and the two downloads, then cards to find OpenWin's source code, see how to install, see what's inside and choose a theme](docs/home.jpg)

The website looks and works like Windows 11's Settings app, with its pages in a
navigation pane and a box in its title bar that finds any app or setting on
them: *Home*, like Settings' *Home*, with what OpenWin is, its two downloads,
themes to choose from, and how to install, what's inside and where the source
code is, then a page for each choice, with *Personalization*, *Software* and
*Remove* as menus, which open to show their pages under them, as in WinUI's
navigation: *Themes*, *Start* and *Taskbar* under *Personalization*, *Browser*
and *File archiver* under *Software*, and *Apps* and *System packages* under
*Remove*:

- **Your theme**, on a page like Settings' *Themes*, from the ones that come
  with Windows: Windows (light) or (dark), Windows spotlight, Glow, Captured
  Motion, Sunrise or Flow, or one from the Microsoft Store, which you add
  with *Use custom theme*, with a link to it. *Browse themes* opens the
  Store's themes, in the Store app on Windows.
  Everyone who signs in starts with the theme's background, accent color, and
  light or dark mode, and Settings has the themes you add for everyone. Your
  browser keeps them until you delete them, with a right-click. The website
  takes the theme's mode and accent colors, as Settings does, and its
  background tints the website as Mica tints Settings.

  ![The Themes page: the current theme's background, color, sounds and mouse cursor, and the themes that come with Windows to choose from](docs/themes.jpg)

- **Your Start menu**, on a page like Settings' *Start*, with the apps pinned
  to it. *Pin apps*, beside their title, opens *Choose an app*, as Settings'
  *Add an app* does, with your browsers and the apps that come with Windows,
  except the ones you remove, and you put them in order by dragging them or
  from each one's menu, which unpins it too. Everyone who signs in starts
  with them, and can change theirs.

  ![The Start page: the apps pinned to Start, in order, each with a handle to drag it and a menu, under their title, with Pin apps](docs/start.jpg)

- **Your taskbar**, on a page like Settings' *Taskbar*: the apps pinned to
  it, which you choose as you do Start's, and its position, the alignment of
  its icons and its size. Everyone who signs in starts with them, and can
  change theirs. Windows is turning on positions other than the bottom for a
  few PCs at a time, and until a PC has them, its taskbar stays at the
  bottom.

  ![The Taskbar page: the apps pinned to the taskbar, with Pin apps beside their title, then the taskbar's position, the alignment of its icons and its size](docs/taskbar.jpg)

- **Your browsers**: any of Brave, Google Chrome, Microsoft Edge and
  LibreWolf, or none, which of them is your default browser, the one that
  opens web pages and PDFs, and whether they use hardware acceleration.

  ![The Browser page: Brave as the default browser, the switch that disables hardware acceleration, and Brave, Google Chrome, Microsoft Edge and LibreWolf to choose from, with Brave checked](docs/browser.jpg)

- **Your file archiver**: NanaZip (a version of 7-Zip with Windows 11's look),
  7-Zip or none, and your default app for archives and disk images: the one
  you choose, or Windows Explorer, which comes with Windows and opens them
  already.

- **The apps to remove**, from the ones Windows comes with, in a grid like
  the one of Settings' *Installed apps*, each with its own icon. The ones
  OpenWin recommends removing are already checked.

  ![The Apps page: the apps that come with Windows in a grid, each with its icon, name and a checkbox, the recommended ones checked](docs/apps.jpg)

- **The system packages to remove**, which come with Windows itself rather
  than as apps, such as OneDrive, in the same kind of grid, each with its
  icon from Windows, Windows Security's for Defender. Here too, the
  recommended ones are checked.

- **Your options**, on *Options*: File Explorer's, the mouse's and others,
  which everyone who signs in starts with.

  ![The Options page: File Explorer's options, Disable mouse acceleration, Disable cloud optimized content and Install updates manually, each with a toggle](docs/options.jpg)

Then the *Download* page has your choices in tiles, as Settings' *About* page
has a PC's, each a link back to its page. Choose where you'll install it, *On a
PC* or *In a virtual machine*, and download it: your browser puts the download
together, with the latest installers, and you save it as `OpenWin.zip` for a
USB drive or as `autounattend.iso` for a virtual machine. Under it are the steps
to install it there, as below.

![The Download page: your choices in tiles, each with what you chose, then OpenWin.zip, with On a PC and Download, and how to install it on a PC, in numbered steps](docs/download.jpg)

Before you save it, *See what's inside* lists every file in it, with what each
one is for and exactly what's in it: the text of each file OpenWin writes or
keeps in this repository, and for the installers and OpenWin's packages, where
they come from, with the SHA-256 of each package and the files in it.

![What's inside OpenWin.zip: its files in a tree, and autounattend.xml with what it's for, its size, where it goes on the PC and its text](docs/whats-inside.jpg)

Your browser writes the files itself and asks the website only for the
installers and packages. The website has no accounts and keeps nothing about
you, only a count of the downloads each day, by file and default browser. It
counts only the first download from each web browser, which remembers that it
was counted, so downloading again doesn't add to the count. *Home* shows how
many there have been in all.

### Presets

Once you change any of OpenWin's recommendations, the website's address has
your choices in it, as a short code, and the *Download* page has *Copy link*
under them, to copy it: a link that opens that page with them already made, to
share or keep as a preset, such as
[openwin.dev/?p=siV-i45PrbkDKAyAQA](https://openwin.dev/?p=siV-i45PrbkDKAyAQA),
which has Google Chrome, the Glow theme and OneDrive kept.
The code has every choice, so a preset stays as it was made, even when OpenWin's
own recommendations change. Apps, system packages and settings added to the
website later start as it recommends them.
It has the themes you added from the Microsoft Store too, by their ID in the
Store, and which one everyone starts with: where it opens, the page adds them
from the Store, saying how far along it is, and the download waits for them.

## What you get

**Open-source apps by default**
- **Brave**, unless you make another browser your default, is the default
  browser and PDF viewer, pinned to the Start menu and taskbar, and follows the
  Windows display language. It skips its welcome page the first time it opens,
  and each user starts with these settings, which they can change later in
  Brave's settings:
  - No Brave VPN, Leo AI, Wallet or Rewards buttons, and no Leo AI, Brave Talk
    or Wallet in the sidebar.
  - No Leo suggestions in the address bar or Leo items in the right-click menu,
    and no Brave Commands suggestions.
  - A New Tab page with a clock, without sponsored images, Brave News or the
    Rewards, Talk and VPN widgets.
  - Downloads go straight to the Downloads folder without asking where.
  - Brave's anonymous usage statistics (P3A) are off.
- **NanaZip**, a version of 7-Zip with Windows 11's look, opens archives and
  disk images: zip, 7z, rar, tar, gz, xz, zst, iso, cab, wim, vhd(x), dmg and
  more. You can have 7-Zip instead, or neither, and Windows Explorer can open
  them, as Windows has it.

**With Google Chrome**
- **Google Chrome** is installed for everyone, instead of Brave or with it,
  and as your default browser, it's the default PDF viewer too, pinned to the
  Start menu and taskbar. Chrome itself keeps all its default settings.

**With Microsoft Edge**
- **Microsoft Edge** stays installed, as Windows ships it, and as your default
  browser, it's pinned to the Start menu and taskbar. It skips its welcome
  screens the first time it opens and doesn't prompt you to use its
  recommended browser settings. Each user starts with these settings, which
  they can change later in Edge's settings:
  - No Copilot button on the toolbar.
  - The Downloads button is always shown.

**With LibreWolf**
- **LibreWolf**, a version of Firefox focused on privacy, with uBlock Origin,
  is installed for everyone, with a shortcut on the desktop, and as your
  default browser, it's the default PDF viewer too, pinned to the Start menu
  and taskbar. LibreWolf doesn't update itself: LibreWolf WinUpdater, which
  its installer adds, updates it when you open it. LibreWolf keeps all its
  default settings, and each user starts with the shortcut it adds to the
  Start menu itself the first time it opens, which Windows pins it by.

**With more than one browser**
- Each browser you choose is installed, with its settings above, and your
  default browser opens web pages and PDFs and is pinned to the Start menu and
  taskbar. You can pin the others too, on the *Start* and *Taskbar* pages.

**Without any browser**
- Windows has none, as Microsoft Edge is uninstalled too, and no app opens web
  pages and PDFs until you install one, from the Microsoft Store, for
  instance.

**No bloat**
- Microsoft Edge is uninstalled, unless you choose it.
- The apps you choose are removed for everyone. OpenWin recommends removing
  these: Clipchamp, Clock, Camera, Copilot, Dev Home, Family, Feedback Hub,
  Get Help, Microsoft 365 Copilot, Microsoft Bing, News, Outlook (new), Phone
  Link, Power Automate, Quick Assist, Solitaire Collection, Sound Recorder,
  Sticky Notes, Teams, To Do, Weather and Widgets. Removing Microsoft Bing
  turns off web results in Search too, and removing Copilot sets the two
  registry values that keep Edge Update from installing it again on Home
  editions.
- The system packages you choose are replaced with empty ones, which keeps
  Windows Update working. OpenWin recommends removing OneDrive and Recall,
  whose packages take its feature, which starts off, and its app, which
  waits in WinSxS until the feature is turned on. Microsoft Defender can go
  too, which also takes Windows Security's icon by the clock out of the
  startup apps. Windows Security stays, without Virus & threat protection, so
  you can still turn SmartScreen, phishing protection, the firewall and Core
  isolation on and off.
- The Start menu pins only your default browser, Microsoft Store, Settings,
  Photos, Paint, Calculator, Notepad, Snipping Tool and File Explorer, and the
  taskbar pins only File Explorer and your default browser, unless you pin
  others, unpin them or put them in another order.

**Options you choose, which start like this**
- File Explorer shows file name extensions and hidden files, and opens to
  This PC.
- The classic right-click menu, as in Windows 10.
- Mouse acceleration is off.
- Windows Update downloads and installs updates by itself, as usual. You can
  have it do that only when you choose to, in Settings, except on Home
  editions.
- Windows Update installs drivers, as usual. You can turn that off, except on
  Home editions.
- Windows Update installs the Malicious Software Removal Tool and runs it each
  month, as usual. You can turn that off.
- No cloud optimized content: Windows doesn't set Spotlight as your
  background or pin Outlook and the apps it promotes.
- Your browsers use hardware acceleration, as usual. You can turn that off for
  all of them, and each user can turn it back on in each browser's settings.

**Easier setup**
- Works on PCs without TPM 2.0, Secure Boot or 4 GB of RAM.
- Uses a local account: no Microsoft account and no internet connection needed.
- Skips the privacy settings screen, leaving its optional settings off.

## Install from a USB drive

1. Make a Windows 11 USB drive with the [Media Creation Tool](https://www.microsoft.com/software-download/windows11).
2. On [openwin.dev](https://openwin.dev), make your choices and download
   `OpenWin.zip`, with *On a PC*.
3. Extract it and copy `autounattend.xml` and the `$OEM$` folder to the root of
   the USB drive, next to `setup.exe`.
4. Boot the PC from the USB drive.

## Install in a virtual machine

1. Download the Windows 11 ISO from [Microsoft](https://www.microsoft.com/software-download/windows11).
2. On [openwin.dev](https://openwin.dev), make your choices and download
   `autounattend.iso`, with *In a virtual machine*.
3. Create the virtual machine with at least 2 CPUs and the Windows 11 ISO as its
   boot CD/DVD drive. Windows 11 Setup refuses machines with a single CPU.
4. Add a second CD/DVD drive with `autounattend.iso`.
5. Start the virtual machine and press a key when it says *Press any key to boot
   from CD or DVD*. Windows Setup finds `autounattend.xml` on the second drive
   by itself.

Tips for some hypervisors:
- **VirtualBox**: turn off VirtualBox's own unattended installation when you
  create the machine: untick *Proceed with Unattended Installation* (VirtualBox
  7.2 and later) or tick *Skip Unattended Installation* (7.0 and 7.1).
  Otherwise VirtualBox installs Windows with its own answer file and OpenWin is
  ignored. Then add the second drive in *Settings → Storage*.
- **VMware Workstation**: choose *I will install the operating system later*
  to avoid Easy Install, then add the second CD/DVD drive.
- **Hyper-V**: use a Generation 2 machine and add the second DVD drive to its
  SCSI controller.
- **virt-manager / QEMU**: add a second CDROM device.

## What Setup still asks you

- Your language, time format and keyboard.
- Which edition of Windows 11 to install, such as Home or Pro, unless the PC
  has a license in its firmware (see [Activation](#activation)).
- Where to install Windows. **Setup can erase the drive you pick, so back up first.**
- Your region and keyboard layout.
- On a PC without a wired connection, a Wi-Fi network. Choose *I don't have
  internet* to stay offline.
- A name and password for your account, plus three security questions if you
  set a password.

## Activation

Setup doesn't ask for a product key. It lets you choose which edition of
Windows 11 to install instead. A PC that came with Windows usually has a license
in its firmware, and Setup then installs that license's edition without asking.

Windows activates on its own once it's online if the PC has a license for the
edition installed, either in its firmware or as a digital license from an
earlier Windows 10 or 11. Otherwise, enter a product key in
*Settings → System → Activation*.

## How the download is made

Everything happens in your browser, with the website on [Cloudflare](https://workers.cloudflare.com/):

- [`site/setup.js`](site/setup.js) lists what you can choose and writes the
  files your choices need: `autounattend.xml`, the scripts that remove the
  apps and packages you choose (`RemoveApps.cmd` and `RemovePkgs.cmd`),
  `OpenWin.reg`, with a comment naming each setting as the website does, the
  default apps, which name your default browser and your file archiver, if you
  choose it for archives, the Start menu's and the taskbar's pins, the apps
  you pin, in your order, LibreWolf's shortcuts in the Start menu and on the
  desktop, if you choose it, and your browsers' settings that turn hardware
  acceleration off, if you disable it.
- The rest comes from the installers and from this repository's `$OEM$` folder,
  which the site's build bundles: the files in it that your choices need, such
  as `RemoveEdge.cmd` and your browsers' settings. [`worker.js`](worker.js)
  streams the installers from their official links, which don't let other
  websites download from them: the latest 7-Zip, NanaZip and LibreWolf from
  their latest releases, on GitHub and librewolf.dev, and Brave and Chrome from
  the links Brave and Google keep for their latest version, each if you choose
  it.
- The themes you add from the Microsoft Store, which your browser reads:
  each one's `.theme` file, which `setup.js` writes, goes in
  `C:\Windows\Resources\Themes` with Windows' own, and its pictures in a
  folder of its own in `C:\Windows\Web\Wallpaper`. A function on Vercel,
  [`vercel/api/store-theme.js`](vercel/api/store-theme.js), finds its package
  as the Store app does, and `worker.js` streams it from Microsoft's servers,
  which your browser checks against the SHA-256 the Store gives for it. The
  Store's service has a certificate from Microsoft's own root, which only
  Windows trusts: Cloudflare's Workers can't be told to trust it, and Vercel's
  functions can.
- [`site/zip.js`](site/zip.js) and [`site/iso.js`](site/iso.js) write the zip
  and the ISO image.
- *See what's inside*, under the download, lists the same files, from
  `setup.js`, with what each one is for: its text, or for an installer or a
  package, where it comes from, and for a package, the SHA-256 it's checked
  against. To show what's in a package, your browser downloads it, checks it
  the same way and lists the files in it.
- Once its first download is ready, your browser tells [`worker.js`](worker.js)
  which file it made and with which default browser, if any, and that day's
  count for them goes up by one, as does the total that *Home* shows, in a
  [D1](https://developers.cloudflare.com/d1/) database. That's all the website
  keeps.

Windows Setup then works as it always has with an answer file: as Windows starts
for the first time, it runs the scripts and installers without a window, and
then shows its own setup screens, without the ones for a Microsoft account and
for privacy.

## Always up to date

Your download has the latest NanaZip or 7-Zip, Brave, Google Chrome and
LibreWolf, the ones you choose, which your browser downloads as it makes it:
Brave and Chrome from the links Brave and Google keep for their latest
version, and 7-Zip, NanaZip and LibreWolf from their latest releases, which
`worker.js` looks up, as their files' names have their versions. The download
names them `7z-x64.exe`, `NanaZip.msixbundle`, with its license, `NanaZip.xml`,
and `librewolf-windows-x86_64-setup.exe` for any version. Edge comes with
Windows and updates itself.

GitHub refuses NanaZip to the website from some of Cloudflare's locations. Your
download then has the website's own copy, which the site's build gets from
NanaZip's latest release: the latest version when the website was last updated.
Your browser checks it against the SHA-256 of the one the build got.

The packages that replace Windows' system packages aren't in this
repository either. For each system package on the site, the site's build
makes OpenWin's package, such as `OpenWin-OneDrive`, with
[`build/packages.mjs`](build/packages.mjs). It has an empty package for each
of Windows' packages it replaces, with the same name and a higher version,
as hidden parts of it, the way Windows' language packs have theirs, so DISM
lists only OpenWin's package. `RemovePkgs.cmd` installs it, and Windows
replaces its own packages with the empty ones. Windows' packages for each
language, which hold only the text in that language, stay.

The packages are signed with a certificate made for each build, which
Windows accepts once `RemovePkgs.cmd` adds an empty test root key to the
registry.

Changes are tested on the [dev](https://github.com/cris2k47/OpenWin/tree/dev)
branch first.

## Run the website

[openwin.dev](https://openwin.dev) is this repository's `main` branch, as a
Cloudflare Worker with static assets, which [`wrangler.jsonc`](wrangler.jsonc)
describes. To publish a copy, in the [Cloudflare dashboard](https://dash.cloudflare.com/),
create an application from this repository with *Create application → From Git
repository*, with these settings:

- Build command: `node build/build.mjs`
- Deploy command: `npx wrangler deploy`

It answers only on the domains you add in the Worker's *Domains* tab. For a
copy to answer on its `workers.dev` address too, set `workers_dev` to `true`
in `wrangler.jsonc`.

Themes from the Microsoft Store need a [Vercel](https://vercel.com/) project
too, for the function in [`vercel/`](vercel), which Vercel's free Hobby plan
runs. In Vercel, import this repository with *Add New → Project*, set its
*Root Directory* to `vercel`, and add the environment variable
`STORE_LOOKUP_KEY`, with a long random value, such as one from
`openssl rand -hex 32`. The function answers only requests with that key. Put
its address, `https://<project>.vercel.app/api/store-theme`, in `STORE_LOOKUP`
under `vars` in `wrangler.jsonc`, and add the key to the Worker as a secret
named `STORE_LOOKUP_KEY`, in its *Settings → Variables and secrets*. Without
them, the copy has only Windows' own themes.

To try a branch before merging it into `main`, turn on *Builds for Preview
branches* in the Worker's *Settings → Builds*, and *Preview* under *Worker URL*
in its *Domains* tab. Each push to a branch other than `main` then builds a
preview of it, at `<branch>-openwin.<subdomain>.workers.dev`, which counts
downloads in the same database. Its *Access* tab can keep previews to you.
Previews find themes at the address in `STORE_LOOKUP` under `previews` in
`wrangler.jsonc`, here Vercel's deployment of `dev`, which Vercel makes on each
push to it, at `https://<project>-git-dev-<team>.vercel.app/api/store-theme`.
Vercel keeps a branch's deployments to you unless *Vercel Authentication* is
off, in the project's *Settings → Deployment Protection*. Previews need the
key too: add it with *Previews Base* chosen in the Worker's *Settings →
Variables and secrets*, which gives it to the previews made after that. For
one already made, run
`npx wrangler preview secret put STORE_LOOKUP_KEY --name <branch>`.

Cloudflare creates the D1 database for the download counts,
`openwin-downloads`, on the first deploy. *Home* shows the total. To see the
counts by day, file and default browser, `None` for downloads without one, open
the database in the dashboard under *Storage & databases → D1 SQL database*,
and run this in its *Console*:

```sql
SELECT day, file, browser, count FROM downloads ORDER BY day DESC
```

To try it on your computer, with [Node.js](https://nodejs.org/) 18 or later:

```bash
node build/build.mjs
```

```bash
npx wrangler dev
```

Downloads you make there count in a local copy of the database, not the
website's. To add themes from the Microsoft Store there, put the key in a file
named `.dev.vars`, next to `wrangler.jsonc`, which Git leaves out:

```
STORE_LOOKUP_KEY=<the key>
```

## Repository layout

```
site/                     The website's page, and what writes your download
worker.js                 Streams the installers and the Store's themes, and counts downloads
wrangler.jsonc            How Cloudflare runs the website
vercel/                   The function on Vercel that finds a theme's package in the Microsoft Store
build/                    The site's build, and the packages it makes
$OEM$/                    The files a download can have as they are
  $$/Setup/Scripts/       RemoveEdge.cmd
  $1/Users/Default/       Brave's and Edge's settings for every new user
docs/                     Screenshots and the Donate button for this README
.github/FUNDING.yml       GitHub's Sponsor button
```

Each download has the files of `$OEM$` that your choices need, and the ones
`site/setup.js` writes. Windows Setup copies `$OEM$\$$` to `C:\Windows` and
`$OEM$\$1` to `C:\`.

## License

OpenWin is under the [MIT License](LICENSE). Brave, Chrome, LibreWolf, 7-Zip
and NanaZip, which it installs, keep their own licenses, as do the themes you
add.

## Credits

- [Brave](https://brave.com/) by Brave Software, under the Mozilla Public License 2.0.
- [Google Chrome](https://www.google.com/chrome/) by Google, under the [Google Chrome Terms of Service](https://www.google.com/chrome/terms/).
- [LibreWolf](https://librewolf.net/) by the LibreWolf community, under the Mozilla Public License 2.0.
- [7-Zip](https://www.7-zip.org/) by Igor Pavlov, under the GNU LGPL with the unRAR restriction.
- [NanaZip](https://github.com/M2Team/NanaZip) by Kenji Mouri and M2-Team, under the MIT License, with 7-Zip's code in it under 7-Zip's, and its logo by Shomnipotence, under [CC BY-ND 4.0](https://creativecommons.org/licenses/by-nd/4.0/).
- The website's icons are [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) by Microsoft, under the MIT License.

Windows is a trademark of Microsoft, and the pictures of its themes and the
icons of its apps and system packages on the website are Microsoft's. OpenWin isn't affiliated with
Microsoft, Brave Software, Google, LibreWolf, 7-Zip or NanaZip.
