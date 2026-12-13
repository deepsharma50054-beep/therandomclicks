# Cloudinary-powered photo albums

This is the existing The Random Clicks site with a Cloudinary catalog build. Copy the files in this archive into the repository root, including the hidden `.github` directory.

The sync lists Cloudinary's dynamic asset folders under `therandomclicks`. Folders with the same name are combined into one website album across parent folders, ignoring letter case and surrounding whitespace. Existing folder links open the combined album. Empty folders can still appear as albums. The `logo` folder and its descendants are excluded. Photos stored directly in an album appear in that album. The homepage gallery, featured reel, and search use the same catalog. Before a catalog is generated, local preview shows the existing Cloudinary collection photos. The featured reel and main gallery populate from the generated catalog.

## Activate GitHub Pages sync

1. Confirm this site is hosted on GitHub Pages and the Cloudinary environment `dfoirz0ps` uses dynamic folders. Review the photos below `therandomclicks` before publishing. Treat this folder as public portfolio content.
2. In GitHub repository settings, open **Secrets and variables → Actions**. Create repository secrets named `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` with values from Cloudinary. Use these secret fields for the credentials.
3. Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Confirm the existing custom domain in Pages settings.
4. Once the files are merged into `main`, open **Actions → Sync Cloudinary and publish site** and run the workflow. Check the deployment and open the new collections on the site.
5. Create a sample empty folder beneath `therandomclicks`, run the workflow, and confirm that the album appears. Upload a photo, run again, and confirm it appears in that album and in search.

The workflow attempts an update hourly at minute 23, on a push to `main`, or when run manually. Scheduled runs may be delayed. They are subject to GitHub Actions availability and Cloudinary Admin API quotas. A failed catalog build skips deployment, preserving the last published site.

For local preview, serve the repository directory with `python3 -m http.server 8000` and open `http://localhost:8000`. To generate a real catalog locally, supply the two credential variables privately and run `python3 tools/sync_cloudinary.py`. The generated catalog contains public delivery URLs and photo titles. The published site includes only HTML, CSS, JavaScript, and the domain file.
