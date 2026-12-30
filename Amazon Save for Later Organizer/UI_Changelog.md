## **2026**

## December 30th  
<img width="400" alt="Sidebar" src="Images/sidebar.png" />  <img width="400" alt="Search" src="Images/search.png" />  
<img width="800" alt="Trending popup" src="Images/trending.png" />

---

## **2025**

## June 18th  
![image](https://github.com/user-attachments/assets/031beea4-4d7b-4009-b9a1-5ab710e6bfe0)  
![image](https://github.com/user-attachments/assets/34b9f87c-243d-4885-860f-b7cc613f39cf)

---

## June 19th  
![image](https://github.com/user-attachments/assets/72f48174-b803-4986-b940-0f1284440ede)  ![image](https://github.com/user-attachments/assets/d305202a-79a6-4b6c-a14f-8e3ef98d959d)  ![image](https://github.com/user-attachments/assets/a111d25a-9720-429f-8208-2fe22b83e9c9)  
![image](https://github.com/user-attachments/assets/158825f8-2ac7-461e-91e5-258f5f6612d3)  ![image](https://github.com/user-attachments/assets/8ea3fdd0-dbfa-4e36-8333-a78074edd8c1)

---

## Extension Changelog - Amazon Save For Later Organizer

---

### [v3.0] - New Scan, Sorting & Sidebar Tools

#### Added
- Subcategories in every category, with a third level for bigger ones.
- Phones sorted by model, then exact version.
- Clothing and baby clothes sorted by gender, then size.
- Size shown on clothing items.
- Custom categories with the `✎` button.
- `Discontinued or No Longer Available` group with a `Find similar` button.
- `🗑` button that deletes the item from Amazon too.
- `Delete all` button on subfolders.
- Duplicates are removed from Amazon after a scan, keeping one.
- Search finds misspelled words, words in any order, and descriptions like `thing to keep drinks cold`.
- Trending popup with up to 50 items on Amazon, sorted into categories.
- Gender, age, and interest questions for the trending popup, with none of it saved.
- Price drop labels.
- Filters for price drops, unavailable items, items saved twice, and moved items.
- `Export CSV` button.
- Found, saved, and removed duplicate counts.
- Main folder and subfolder counts, with new ones clickable.
- Time remaining and last scanned date.
- `Copy scan report` button.
- Sidebar resizing from any edge or corner.
- Version number in the sidebar.
- Update popup for new GitHub releases.

#### Changed
- Scans run in the background and are much faster.
- Scans check a second time when items are missing.
- Items show up during the scan without the `Populate` button.
- List and scan progress stay when you move between Amazon pages.
- Categories start collapsed and sort A to Z.
- Amazon's own category is used when the title is not clear.

#### Fixed
- Delay when dragging the sidebar.

---

### -v2.0.1] - Cleanup
- Cleaned up the code in manifest, style.css, and content.js.

---

### [v2.0.0] - Sidebar v2 Cleanup
- Scan status now shows `Populated X Lost Items`.
- The message shows after all the tabs are opened and the data is sent.
- The count in the message is now correct.

---

### [v1.9.0] - Toggle Button and Dragging
- Added a 🗂️ floating button you can drag around.
- The button changes to ❌ when the sidebar is open.
- The sidebar remembers if it was open or closed between page loads.
- Dragging is faster.

---

### [v1.8.0] - Scan Button Hides Itself
- The `Populate` button goes away once all tabs are populated.
- You can't start the scrape again by mistake.
- The status message updates at the end.

---

### [v1.7.0] - Scroll Slider
- Added a neon scroll slider to the sidebar.
- The slider only moves the results below the search bar.
- Hid the default scrollbar.

---

### [v1.6.0] - Drag Fix
- The sidebar now moves with the mouse with no delay.
- Removed the `setTimeout` that caused the lag.

---

### [v1.5.0] - Scan Steps
- Simplified the `scanButton` steps to start, running, and populate.
- Results are now counted correctly while populating.
- The `progress-bar` updates on each scan step.

---

### [v1.4.0] - Style Fixes
- Fixed the spacing on the search bar and result list.
- Fixed scroll detection and wrong populate counts.
- Changed the `item-line` spacing and hover color.

---

### [v1.3.0] - Sidebar Loading Fixes
- Fixed the sidebar not showing up on some page loads.
- Fixed the `DOMContentLoaded` listener and its fallback.
- The sidebar no longer loads more than once on a page.

---

### [v1.2.0] - Button Fade
- The `Populate` button fades out when the scan is done.
- The rest of the sidebar slides up to fill the space.
- No more blank area at the top of the sidebar.

---

### [v1.1.0] - Neon Theme Everywhere
- Added the neon glow to the rest of the sidebar.
- The progress bar now matches, with the same gradient, pulse, and shadow.
- Replaced the old plain colors.

---

### [v1.0.0] - Neon Theme
- Added a dark neon theme with glowing gradients.
- Progress bar, search, cards, and sidebar now match.
- Finished the layout and animations.

---

### [v0.11.0] - Duplicate Button Fix
- The `Rename` button no longer shows up more than once.
- Handlers are not added again on each repopulate.
- Small fixes to button alignment.

---

### [v0.10.0] - Repopulate Button
- Added a `Repopulate` button to rebuild the list without scanning again.
- Scanned items are kept in memory to use later.
- It only scans again if you tell it to.

---

### [v0.9.0] - Rename Untitled Items
- Added a rename step for items labeled `Untitled Item #`.
- Checks the page again to find the real titles.
- Updates the names in the list and shows how many were renamed.

---

### [v0.8.0] - Category Logging
- Cleaned up the console output so it's easier to read.
- Each scan step shows what item is being sorted and how.
- Added a scan summary with sorted and failed item counts.

---

### [v0.7.0] - Title Cleanup
- Added `getBestTitle()` to get titles the same way every time.
- Fixed items with short or missing link text.
- Removed extra spaces and filler text from titles.

---

### [v0.6.0] - Search
- Added a search bar to the sidebar.
- The list filters as you type.
- Items stay in their categories while you search.

---

### [v0.5.0] - Categories in the Sidebar
- Items now show in categories you can collapse.
- Each item shows as a shortened link.
- Out of stock items and broken links are marked.

---

### [v0.4.0] - Scrolling Scan
- Added a scan that scrolls the page using `setInterval`.
- Collects `data-itemid` elements as it scrolls.
- Tracks how many items were seen and about how many are left.

---

### [v0.3.0] - First Sidebar
- Added a floating sidebar with buttons and categories.
- Buttons: `Start Scan`, `Stop`, `Populate`.
- Added a status line for scan progress.

---

### [v0.2.0] - Keyword Categories
- Added `CATEGORY_KEYWORDS` to sort items automatically.
- Added `classifyProduct()` to score items by keyword matches.
- Console logs now include the category and match count.

---

### [v0.1.0] - First Console Scan
- Basic console script for scanning "Save for Later" items.
- Gets the title from the link, image, or span.
- Results only show in the console, no categories or UI.
