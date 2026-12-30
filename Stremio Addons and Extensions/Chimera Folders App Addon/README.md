# Chimera Folders App Addon for Stremio

> Early version. The [Chimera Folders](../Chimera%20Folders) web extension is the main release.

Make your own folders and see them as rows on the Stremio home and Discover pages.

![Version](https://img.shields.io/badge/version-0.4.0-blueviolet)
![License: MIT](https://img.shields.io/badge/license-MIT-green)
![Made With](https://img.shields.io/badge/made%20with-%E2%9D%A4-red)

---

## Features

- Make, rename, move, and delete folders on the addon page
- Search for movies and shows and add them to a folder
- **Save to a folder** link on movie and show pages in Stremio
- Show each folder as its own row
- Same folders on every device signed in to your Stremio account
- Import from the Chimera Folders web extension

---

## How to Use

1. Open the addon page and make a folder.
2. Click **Add titles** to search for movies and shows.
3. Click **Install in the Stremio app** or **Install in Stremio Web**.

To edit your folders later, open the addon in Stremio and click **Configure**.

---

## Notes

- New titles show up in Stremio without reinstalling
- After adding, renaming, moving, or deleting folders, click install again and select **Upgrade** in Stremio
- Empty folders stay hidden until they have a title
- Your link opens your folders, so keep it private
- Folders and titles are saved on the server that runs the addon

---

## Hosting

The addon runs on [Cloudflare Workers](https://workers.cloudflare.com) and saves folders in a D1 database.

1. Install [Node.js](https://nodejs.org).
2. Run `npm install`.
3. Run `npm run deploy` and sign in to Cloudflare.

Run `npm start` to test it on your own computer.

---

## License

This project is licensed under the [MIT License](LICENSE) (c) 2025 Chimera Gaming.

---

## Credits

Built by [Chimera Gaming](https://github.com/ChimeraGaming)  
Special thanks to the Stremio community for continued inspiration.
