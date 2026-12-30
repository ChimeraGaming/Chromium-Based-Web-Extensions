# Mod Update Checker

Version 3.0

A Chromium-based extension that scans Minecraft modpacks and helps map mods to a selected target Minecraft version.

Built to speed up upgrade, downgrade, compare, duplicate, and targeted update workflows.

---

## Overview

Mod Update Checker analyzes ZIPs and folders, then compares each mod against supported sources.

The results table shows:

- Mod name
- Current version
- Selected version
- Match status
- Upgradable or Downgradable state by mode
- Last updated date
- Direct and site links

---

## Core Features

- Single upload button with ZIP and Folder picker
- Header filters with multi-token `;` matching
- Last Updated filter plus newest and oldest sort
- Match links split into:
  - `Direct - Source` for downloads and export
  - `Site - Source` for project pages
- Export to `.meta4` for JDownloader2
- `Download All` for filtered direct links
- `Update My Mods Folder` with a backup ZIP
- `Save as ZIP` for the full updated pack
- Exact file matching for renamed mods
- Alternatives for mods with no match
- Status reasons for each mod
- Dark and light toggle in the results
- Update popup for new GitHub releases
- Theme support:
  - Light
  - Dark
  - Github (Dark)
  - SNES
- Draggable in-page panel that auto closes after successful scans

---

## Scan Modes

- `Upgrade Current Pack`
- `Downgrade Current Pack`
- `Missing Mods (Compare Old and New)`
- `Check for Updates`
- `Duplicate Check`
- `Attempt to update mod (Fabric only)`

---

## Attempt To Update Mod (Fabric Only)

This mode takes one Fabric JAR and:

- Opens the archive
- Locates `fabric.mod.json` or `fabric.mod.jsonm`
- Updates `minecraft` dependency to the selected target version
- Updates Fabric Loader dependency using the minimum available loader for the target version
- Rebuilds the JAR and prompts for output filename

---

## Settings

- Target Minecraft version database
- Search mode default
- Reverse search toggle
- Include beta and alpha toggles
- Fuzzy replacement search toggle
- Theme and table density
- Additional Sources list
- Prefer Additional Sources toggle
- API keys:
  - CurseForge API key
  - Modrinth API key optional

---

## Additional Sources

Additional Sources can be added one URL per line.

If `Prefer Additional Sources over Modrinth/CurseForge` is enabled, those sources are checked first and fallback sources are used only when no match is found.

---

## Interface Preview

### Panel

<img width="380" alt="Mod Update Checker panel" src="Images/preview-panel.png" />

### Scan Results

<img width="840" alt="Mod Update Checker scan results in dark mode" src="Images/preview-results-dark.png" />

### Light Mode

<img width="840" alt="Mod Update Checker scan results in light mode" src="Images/preview-results-light.png" />

---

## Installation

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Enable Developer Mode.
4. Click `Load unpacked`.
5. Select the extension folder.

---

## Usage

1. Open Modrinth or CurseForge.
2. Open the panel.
3. Select scan mode.
4. Select target Minecraft version.
5. Upload ZIP or Folder.
6. Review and filter results.
7. Export `.meta4` or use `Download All`.
8. Use `Update My Mods Folder` or `Save as ZIP` to update the whole pack.

---

## Notes

- This tool assists discovery and matching. It does not guarantee full pack compatibility.
- Some mods may not have files for the selected target version.
- If CurseForge API is not configured, CurseForge rows can show `ADD CURSEFORGE API`.
- Version `26.4.1` is included in the default version database.
- If you want something added, please open a GitHub issue.

---

## Release Status

Current stable release: `3.0`

For full release history, see [CHANGELOG.md](./CHANGELOG.md).

---

## License

See `LICENSE`.

---

## Author

ChimeraGaming  
GitHub: https://github.com/ChimeraGaming
