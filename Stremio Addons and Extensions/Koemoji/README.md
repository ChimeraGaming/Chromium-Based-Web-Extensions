<img width="256" alt="Koemoji logo" src="icon.png" />

# Koemoji - Anime Sub/Dub Detection for Stremio

See if an anime stream is **Sub** or **Dub** before you press play. Koemoji reads the streams from your other Stremio addons and labels each one.

In Japanese, *koe* is voice and *moji* is text.

![Version](https://img.shields.io/badge/version-1.0.0-blueviolet)
![License: MIT](https://img.shields.io/badge/license-MIT-green)
![Made With](https://img.shields.io/badge/made%20with-%E2%9D%A4-red)

**[Open the setup page](https://chimera-sub-dub.chimeragaming.workers.dev)**

---

## Features

- Label anime streams as 🟡 Sub or 🟣 Dub
- Pick Anime Sub or Anime Dub from the Stremio episode dropdown
- Use one entry with everything labeled instead, if you prefer
- Find your stream addons by signing in to Stremio, or add links by hand
- Choose up to 4 dub languages, listed from the languages your addons have
- Pick the dot color for Sub and each dub language
- Check the real audio tracks of ready to play streams
- Check all ready to play streams for more accurate labels
- Show ready to play streams first
- Hide other languages or streams with no label
- Test your addons on the setup page with a Stremio style preview
- See what an addon error means
- Run with no external dependencies

---

## Interface Preview

### Setup Page

<img width="960" alt="Koemoji setup page" src="Images/setup.png" />

### Colors and Languages

<img width="960" alt="Dot colors and dub languages on the setup page" src="Images/colors.png" />

### Stremio

<img width="960" alt="Anime Sub and Anime Dub in the Stremio episode dropdown" src="Images/stremio.png" />

---

## Installation Guide

1. Open the [setup page](https://chimera-sub-dub.chimeragaming.workers.dev).
2. Click **Find my addons** and sign in to Stremio, or add your addon links by hand.
3. Choose your settings.
4. Click **Test my addons** to see your streams.
5. Install **Anime Sub** and **Anime Dub**.

Addons installed on your Stremio account show up on your other devices too.

Your settings are saved in the install link. To change them, open the setup page and install again over the old one.

---

## What the Labels Mean

| Label | Meaning |
| --- | --- |
| 🟡 Sub | Japanese audio |
| 🟣 Dub | Audio in one of your dub languages |
| 🟡🟣 Sub + Dub | Both audio tracks, shown when you use one entry |
| ⚪ Language | Audio in another language |
| ✓ | The real audio tracks were checked |
| ? | The release did not say it outright |

These are the default colors. With more than one dub language, each label also says the language, such as 🟣 English Dub or 🟢 Spanish Dub.

Koemoji may not catch every stream. Labels go by release names, file names, and language tags, unless there is a ✓.

---

## Audio Check

- The first few ready to play streams are opened to read their audio languages
- **Check all ready to play streams** covers up to 72 streams and can take up to about 40 seconds
- Each checked stream can be added to your debrid account's list, the same as when you play it
- Streams that are not downloaded yet are never opened

---

## Privacy

- Addon links can hold private account keys, and they become part of your install link, so do not share it
- The addon has no database and does not save your links. Streams from your addons are kept in memory for a minute, so Anime Sub and Anime Dub can share them
- The Stremio sign in is used once to read your addon list and is then forgotten
- Episodes are also looked up on Torrentio for release names, without your links

---

## Host Your Own

You need [Node.js](https://nodejs.org/) and a free [Cloudflare](https://www.cloudflare.com/) account.

1. Clone this repository and open this folder.
2. Change both `chimera-sub-dub` names in `wrangler.toml` to your own.
3. Run `npx wrangler deploy`.

To run it on your computer, use `npm start` and open `http://127.0.0.1:7010`.

---

## License

This project is licensed under the [MIT License](LICENSE) (c) 2025 Chimera Gaming.

---

## Credits

Built by [Chimera Gaming](https://github.com/ChimeraGaming)  
The logo image was made using ChatGPT (Computer Rendered Artificial Picture).  
Special thanks to the Stremio community for continued inspiration.
