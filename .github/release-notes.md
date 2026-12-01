## New: native builds for Windows on ARM *(untested)*
Optimusic now has installers built for **ARM64 Windows PCs** (Snapdragon laptops, Surface Pro X and other ARM devices). Until now, those PCs ran the x64 version through emulation, which is slower and uses more battery; the ARM64 version runs natively.

These builds come from the same code as the x64 version, but haven't been tried on a real ARM PC yet. If you have one, please [let us know how it goes](https://github.com/ImCYMBIOT/optimusic/issues/11). If something doesn't work, the x64 installer still works on ARM through emulation.

**Already using Optimusic on an ARM PC?** Download `Optimusic-Windows-ARM64-Setup.exe` below and install it over your current copy. You only need to do this once: the x64 version updates itself to newer x64 versions, and from then on the ARM64 version updates itself the same way.

Nothing else has changed since v0.4.4 (synced lyrics).

## Downloads
| Platform | File |
|---|---|
| Windows | `Optimusic-Windows-Setup.exe` (recommended, no admin needed) or `Optimusic-Windows.msi` |
| Windows on ARM *(untested)* | `Optimusic-Windows-ARM64-Setup.exe` or `Optimusic-Windows-ARM64.msi`, for Snapdragon laptops and other ARM64 PCs |
| macOS *(untested)* | `Optimusic-macOS.dmg`, for Apple silicon and Intel |
| Ubuntu / Debian | `Optimusic-Linux.deb`: `sudo apt install ./Optimusic-Linux.deb` |
| Other Linux | `Optimusic-Linux.AppImage`: `chmod +x` it and run |

The same files are also here with the version in their names. Files ending in `.sig`, `.tar.gz` and `latest.json` are for the updater; you don't need them.

Already on v0.3.0 or later? With updates set to Notify me, **Update to v0.4.5** appears in your tray menu.

The installers aren't code-signed yet: on Windows, SmartScreen may warn the first time (More info → Run anyway); on macOS, open System Settings → Privacy & Security and click Open Anyway.

[Code signing policy](https://github.com/ImCYMBIOT/optimusic#code-signing-policy) · [Privacy policy](https://github.com/ImCYMBIOT/optimusic/blob/main/PRIVACY.md)

Not affiliated with, endorsed by, or sponsored by Google, YouTube, Apple, Microsoft or Discord.
