# Link Scraper

![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)
![Chromium Based](https://img.shields.io/badge/Chromium-Based-0F172A?style=for-the-badge&logo=googlechrome&logoColor=white)
![Meta4 Export](https://img.shields.io/badge/Export-.meta4-2563EB?style=for-the-badge)
![License](https://img.shields.io/badge/License-Custom%20MIT-16A34A?style=for-the-badge)

Link Scraper is a Chromium based extension that opens a floating overlay panel on the current page and collects visible `http` and `https` links.

It is built for fast link collection, include and exclude filtering, lightweight cleanup, optional descriptions, PokeHarbor ROM hack workflows, and `.meta4` export for download manager tools such as JDownloader2.

---

## Features

- Scrape links directly from the current page
- Filter results with visible **Filter In** and **Filter Out** fields
- Use **Edit** mode to remove links from the current result set
- Use **Descriptions** mode to attach notes to links
- Save filtered links as a `.meta4` file
- Copy filtered links with **Copy links**
- Work from a draggable, resizable overlay panel
- Use **Any Site** mode for general page scraping
- Scrape whole sections of a site from **Any Site** mode
- Find downloads behind buttons, in plain text, and in folders
- Use **PokeHarbor** mode for ROM hack download collection
- Scrape each PokeHarbor system with its own button, or all of them at once
- Open automatically on PokeHarbor pages
- Block ads and popups on PokeHarbor
- Keep PokeHarbor results while moving between pages
- Ignore PokeHarbor navigation, ads, sidebars, author links, footer links, and pagination links
- Choose one usable download host link per ROM hack post
- Save every current version of a ROM hack with **Every version**
- Hide links you already saved with **Only new**
- Show saved ROM hacks that have a newer version under **Updated**
- Show posts without a download link under **Skipped**
- Find dead links with **Check links** and switch to a working one when the post has it
- Prefer common download hosts such as MediaFire, Mega, Google Drive, Dropbox, Pixeldrain, GoFile, Archive.org, 1fichier, OneDrive, and GitHub releases
- Show live progress bars for scraping steps such as collecting ROM posts and finding download links
- Include system and ROM hack title descriptions in the visible output
- Show a popup when a new version is available on GitHub

---

## PokeHarbor Mode

PokeHarbor mode is designed for systems such as:

```text
GBA
NDS
GBC
RPGXP
Completed
```

It works from any PokeHarbor page.

When PokeHarbor mode is active, the extension:

1. Finds the systems in the site menu.
2. Shows a button for each system.
3. Loads every ROM hack post for the systems you pick.
4. Finds the best available download host button or link.
5. Keeps one download link per ROM hack.
6. Saves the final list as a `.meta4` file.

This prevents JDownloader2 from receiving the PokeHarbor article pages when the actual goal is to collect the host download links.

---

## Download Host Priority

PokeHarbor mode currently prioritizes download hosts in this order:

```text
MediaFire
Mega
Google Drive
Dropbox
Pixeldrain
GoFile
Archive.org
1fichier
OneDrive
GitHub releases
Other likely download links
```

Use **Host** to pick a different host first.

If no download link is found inside a ROM hack post, the item is skipped from the `.meta4` output and listed under **Skipped**.

---

## Manual Installation

1. Clone or download this repository.
2. Open `chrome://extensions/`.
3. Enable **Developer Mode**.
4. Click **Load unpacked**.
5. Select the `Link Scraper` folder.

---

## Basic Usage

1. Open the page you want to inspect.
2. Click the extension icon to open the overlay.
3. Choose **Any Site** or **PokeHarbor** mode.
4. Click **Scrape links** or pick a system.
5. Use **Filter In** and **Filter Out** if needed.
6. Switch to **Edit** or **Descriptions** mode when you want to refine the list.
7. Save the filtered result as `.meta4` when ready.

---

## Interface Preview

### Scraping

<img width="415" alt="Link Scraper scraping view" src="Images/scraping.png" />

### Filtering

<img width="415" alt="Link Scraper filtering view" src="Images/filtering.png" />

### Descriptions

<img width="415" alt="Link Scraper descriptions view" src="Images/descriptions.png" />

### Main View

<img width="960" alt="Link Scraper main view" src="Images/main-view.png" />

### PokeHarbor Scraping

<img width="415" alt="Link Scraper PokeHarbor scraping view" src="Images/pokeharbor-scraping.png" />

---

## Output Format

In the overlay, PokeHarbor results include descriptions like:

```text
GBA | Pokemon Null
https://download-host-link.example/file
```

The saved `.meta4` file stores the actual download URL inside each file entry:

```xml
<file name="GBA | Pokemon Null">
  <url>https://download-host-link.example/file</url>
</file>
```

This lets the visible list stay readable while keeping the exported file useful for download managers.

---

## Permissions

The extension uses the following permissions:

```json
{
  "permissions": ["activeTab", "scripting", "storage", "declarativeNetRequest"]
}
```

PokeHarbor mode also requires host access for PokeHarbor pages so it can read systems and individual ROM hack posts.

**Check links** requires host access for MediaFire, Mega, and Google Drive.

---

## Project Notes

- Built for Chromium based browsers
- Uses Manifest V3
- Runs as a floating overlay injected into the active tab
- No external framework required
- Designed for quick download manager workflows
- General link scraping remains separate from PokeHarbor specific scraping

---

## License

This project uses a custom MIT style license.

The name **ChimeraGaming** must remain credited as the primary original creator in public forks, redistributions, or derivative works.
