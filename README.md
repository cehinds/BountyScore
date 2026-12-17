# Bounty Board

A phone-first, offline-capable web app (PWA) for running a cash-bounty challenge while someone plays a video game: tap to count enemies, field bosses, dungeons cleared, and deaths, fell bosses with date and time stamps, and track a live payout ring against a budget. Elden Ring is built in; you can add any game.

## Run locally

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` in your browser. (Opening `index.html` directly from disk via `file://` won't work because ES modules require HTTP.)

## Deploy to GitHub Pages

1. Push the contents of this repository to GitHub (root of `main`).
2. In your GitHub repo go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**, select `main` and `/ (root)`, then **Save**.
3. Wait about a minute and visit `https://<your-user>.github.io/<repo-name>/`.

The empty `.nojekyll` file tells GitHub Pages to serve files as-is without running Jekyll.

## Install on a phone

- **iPhone / iPad:** open the site in Safari → tap **Share** → **Add to Home Screen**.
- **Android:** open the site in Chrome → tap **⋮** → **Install app** (or **Add to Home screen**).

Once installed, it launches full screen and works offline via the versioned service worker cache.

## Saves and backups

All profiles, saves, and custom games are stored locally in `localStorage` on your device—no server or network calls are made.

- Open **☰ → Profiles and saves → Backup → Export file** (or **Copy backup**) periodically to save a JSON backup.
- Use **Import a backup file** or **Import pasted text** to restore saves or transfer them to another device.
- Clearing browser/site data or uninstalling the PWA removes `localStorage`, so export a backup first.

## Adding a game

Open **☰ → Games → New game**, enter a game name, and add targets one per line using `Name | tier | difficulty`:

```
Hornet | main | 2
Mantis Lords | main | 3
The Radiance | main | 5
Nightmare King Grimm | optional | 5
Vengefly King | mob | 1
```

- **Tier:** `main`, `optional`, or `mob`
- **Difficulty:** `1` to `5`

Procedural bounties are calculated from tier weight (`Main 1`, `Optional 1.6`, `Mob 0.35`) × `difficulty^1.5`, splitting 75% of the budget across bosses, 12% across first-try bonuses, 3% for enemies, and 10% for field bosses. You can also set a custom game as the default or save an edited run's target list as a new game in **Settings**.

## Updating

When deploying updates, bump `CACHE` in `sw.js` (e.g., `bounty-board-v2`) so installed copies refresh their cached app shell.
