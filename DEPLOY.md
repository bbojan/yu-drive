# Publishing YU DRIVE on GitHub Pages

The project is ready for GitHub Pages. You only have to create the GitHub
repository, push to it, and switch Pages on once.

## 1. Create the repository and push

Use **one** of these two options.

### Option A: GitHub CLI (`gh`)

Run these from the project folder (`yu-drive`):

```bash
gh auth login
```

```bash
gh repo create yu-drive --public --source . --remote origin --push
```

This creates `github.com/<your-user>/yu-drive`, adds it as `origin` and pushes `main`.

### Option B: the GitHub website

1. Go to https://github.com/new, name the repository `yu-drive` and leave it **empty**
   (no README, no .gitignore, no licence).
2. In the project folder, run the following, replacing `<your-user>` with your GitHub user name:

```bash
git remote add origin https://github.com/<your-user>/yu-drive.git
```

```bash
git push -u origin main
```

## 2. Turn on Pages (one time)

1. Open the repository on GitHub and go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.

With the CLI you can do the same thing in one command:

```bash
gh api -X POST repos/{owner}/yu-drive/pages -f build_type=workflow
```

## 3. Deploy

- The workflow `.github/workflows/pages.yml` runs on every push to `main`.
  The push in step 1 already started it. If it failed because Pages was not on
  yet, open the **Actions** tab → **Deploy to GitHub Pages** → **Run workflow**.
- It takes about a minute. The game is then live at:

  **https://&lt;your-user&gt;.github.io/yu-drive/**

  You can also run `gh run watch` to follow it, or check **Settings → Pages**
  for the exact URL.

## 4. Updating the game later

Commit and push. Every push to `main` redeploys automatically:

```bash
git push
```

## Check a build locally before pushing

```bash
npm run build
```

```bash
npx vite preview --port 5300
```

Then open http://localhost:5300/.

## Notes

- If you name the repository something else, nothing changes: the build uses
  relative paths (`base: './'` in `vite.config.ts`).
- Handy URLs once it is live: `.../yu-drive/?autopilot` for a demo race, and
  `.../yu-drive/?touch` to force the phone controls on a desktop browser.
- The radio streams use HTTPS, so they play on the Pages site. Browsers still
  need one click or key press before audio can start.
- Language choice is saved per browser, and Serbian Cyrillic is the default.
