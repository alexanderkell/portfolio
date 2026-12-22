# My pictures

A one-page photography site.

1. Double-click **Start Portfolio.command**. The editor opens at http://localhost:4321/admin/.
2. Drop in your pictures. They are ordered newest first by the date in each photo; drag them if you prefer your own order. Everything saves automatically.
3. Set your name under **Name, fonts and links**, and pick a font there.
4. Choose **Export website**, then run `git add -A && git commit -m "Update pictures" && git push` from this folder. Repeat this after making changes.

GitHub Pages serves the `docs` folder of the `main` branch. That folder is replaced on every export, so don't edit it by hand.

The editor only runs on this computer; it is not part of the exported site.

- `content/`: your text and pictures. **Back this folder up.** Pictures are web-sized copies, so keep your originals elsewhere.
- `content/.trash/`: pictures you removed, in case you want one back.
- `static/CNAME`: your domain name, for GitHub Pages.
- `public/site.css`: the look of the site.
