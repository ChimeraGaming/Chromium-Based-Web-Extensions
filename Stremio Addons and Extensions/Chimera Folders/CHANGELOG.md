# Changelog

All notable changes to this project are documented here.

---

## 5.x.x - New UI and Trakt
<details>
<summary>View 5.x.x updates</summary>

### 5.0.0 - UI Redesign and Feature Expansion
<details>
<summary>View changes</summary>

#### Added
- `+` button on Stremio posters for quick adding.
- `Import` from your Stremio library.
- `Random` pick for something to watch.
- Profile tabs.
- Compact Folder View layout.
- Covers, progress bars, and season and episode counts on saved titles.
- Sorting for saved titles.
- `Undo` after removing a title.
- Folder colors and icons.
- Encryption for locked folders.
- Automatic backups with restore.
- Trakt Scrobbling+ status light and watched marks.
- Update popup for new GitHub releases.

#### Changed
- New look for the side panel, folder window, dialogs, and settings page.
- Launcher can be dragged, and it keeps its position along with the folder window.
- GitHub and Discord links are now on the settings page.
- Faster with large libraries.

#### Fixed
- Add button and title detection on Stremio Web 6.
- Drag and drop in Edit mode.
- Setting that allows deleting locked folders without a PIN.

</details>

</details>

---

## 4.x.x - Settings and Expansion
<details>
<summary>View 4.x.x updates</summary>

### 4.0.0 - Settings Import Export and Feature Expansion
<details>
<summary>View changes</summary>

- Added a dedicated settings page that opens in a new tab from the sidebar
- Added full export and import support for folders, saved links, settings, and lock data
- Moved saved data into shared extension storage and added migration from the earlier localStorage format
- Added Sidebar Left, Sidebar Right, and Folder View layout modes
- Added a draggable explorer style folder window with repo branding and a launcher to reopen it after closing
- Added full Edit mode with folder rename, saved title rename, folder reordering, and drag and drop moves between folders
- Added sidebar search and remembered folder collapse state
- Added fullscreen auto hide as a toggle in settings
- Added refined sidebar controls with Home, GitHub, Discord, Settings, Pin, Add, Edit, and Close actions
- Added a statistics panel in settings for shows watched, movies watched, and total watch time
- Added folder locking with per folder PINs or passwords
- Added master override support with 4 digit code, 6 digit code, or password options
- Added a master setting that can allow deletion of locked folders without entering the folder credential
- Restored and fixed the extension icon in Folder View branding
- Kept the Stremio matched color direction while expanding the interface and settings system

</details>

</details>

---

## 3.x.x - Open Source and Expansion
<details>
<summary>View 3.x.x updates</summary>

### 3.1.0 - Create Folder Fix
<details>
<summary>View changes</summary>

- Fixed Create Folder button functionality
- Connected missing event handler
- Restored full sidebar functionality
- Minor internal code cleanup

</details>

### 3.0.1 - Open Source Release
<details>
<summary>View changes</summary>

- Replaced minified code with readable source
- Switched to MIT License
- Added full README with install instructions
- Updated manifest to use addon.js
- Cleaned project structure

</details>

### 3.0.0 - Release Candidate 1
<details>
<summary>View changes</summary>

- Added GitHub button to UI
- Linked to public repository
- Styled button to match theme
- Minor UI polish

</details>

</details>

---

## 2.x.x - Dark Mode and Modern UI
<details>
<summary>View 2.x.x updates</summary>

### 2.10.0 - Full UI Overhaul
<details>
<summary>View changes</summary>

- Complete dark mode rework to match Stremio visual theme
- Home and Add buttons redesigned with gradient styling
- Sidebar can minimize and reveal on hover
- Folder groups collapse and expand with animated indicators
- Added confirmation prompts before deleting folders or shows
- Improved sidebar transitions
- Cleaned and organized code structure

</details>

### 2.9.1 - Sidebar Button Polish and Minimize Fix
<details>
<summary>View changes</summary>

- Re added sidebar minimize button
- Aligned Home, Add, and Minimize buttons into one row
- Added hover effects and smooth transitions
- Minor CSS cleanup

</details>

### 2.9.0 - Show Management and Confirmations
<details>
<summary>View changes</summary>

- Added remove buttons for shows inside folders
- Added confirmation prompts before removing shows
- Added confirmation before deleting folders
- Improved toast notifications
- Minor UI alignment fixes
- Added LICENSE file

</details>

### 2.8.0 - Chrome Extension Ready
<details>
<summary>View changes</summary>

- Built manifest.json for Chrome Extension
- Added extension icon support
- Minified code for release
- Separated private and public code
- Prepared project for GitHub releases

</details>

### 2.7.0
<details>
<summary>View changes</summary>

- Improved Home and Add button styling
- Added icons to buttons
- Improved responsiveness
- Minor sidebar fixes

</details>

### 2.6.0
<details>
<summary>View changes</summary>

- Added folder expand and collapse system
- Improved spacing and readability
- Added subtle animations

</details>

### 2.5.0
<details>
<summary>View changes</summary>

- Added duplicate detection for shows
- Prevented duplicate entries
- Added duplicate warning toast

</details>

### 2.4.0
<details>
<summary>View changes</summary>

- Made folder entries clickable
- Added navigation to show pages
- Improved route handling

</details>

### 2.3.0
<details>
<summary>View changes</summary>

- Improved toast appearance
- Increased readability
- Added fade animations

</details>

### 2.2.0
<details>
<summary>View changes</summary>

- Added Add to Folder button
- Improved layout with Home button
- Updated sidebar header structure

</details>

### 2.1.0
<details>
<summary>View changes</summary>

- Added Home button
- Added redirect to homepage
- Minor styling improvements

</details>

### 2.0.0 - Dark Mode Transformation
<details>
<summary>View changes</summary>

- Rebuilt UI with dark theme
- Improved layout and spacing
- Updated fonts
- Improved visual hierarchy

</details>

</details>

---

## 1.x.x - Light Mode Era
<details>
<summary>View 1.x.x updates</summary>

### 1.3.0
<details>
<summary>View changes</summary>

- Added folder selection modal
- Added toast notification on add
- Prepared dynamic folder updates

</details>

### 1.2.0
<details>
<summary>View changes</summary>

- Added Add Show functionality
- Implemented local storage
- Added validation for empty names

</details>

### 1.1.0
<details>
<summary>View changes</summary>

- Fixed folder creation issues
- Prevented duplicate folder names
- Added basic toast messages

</details>

### 1.0.0
<details>
<summary>View changes</summary>

- Initial release
- Sidebar folder system
- Basic UI

</details>

</details>

---

# Notes
- 5.x.x focuses on the new UI and Trakt
- 4.x.x focuses on settings and feature expansion
- 3.x.x focuses on open source and structure
- 2.x.x focuses on UI and functionality
- 1.x.x is the foundation
