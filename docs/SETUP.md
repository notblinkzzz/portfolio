# Windows Setup and Release Guide

Commands below are instructions; account, repository, and deployment actions are not automatic.

## Toolchain and local development

The machine check on 2026-12-06 found Node 22.14.0, npm 11.1.0, Git 2.44.0, and no pnpm. Node 26 LTS is recommended before release.

```powershell
node --version
npm --version
git --version
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. Set `NEXT_PUBLIC_SITE_URL` locally and add the public Formspree form ID when available. Neither value is a secret; never add an account API key.

## Validation

```powershell
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

## GitHub

After content review and authorization:

```powershell
git init
git add .
git commit -m "Build portfolio foundation"
git branch -M main
git remote add origin <GITHUB_REPOSITORY_URL>
git push -u origin main
```

Create the empty GitHub repository in Johanne's account first. Do not commit `.env.local`, private thesis materials, unapproved screenshots, or secrets.

## Vercel

Import the GitHub repository into Vercel, select Node 26, and configure `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_FORMSPREE_FORM_ID` for Production. Preview deployments are created from branches/pull requests; Production follows the configured production branch. Vercel Hobby is appropriate only while this remains personal/non-commercial and within current plan limits.

After the stable `*.vercel.app` URL exists, restrict the Formspree form to that production hostname. Verify a real submission, notification delivery, failure behavior, mobile layout, metadata, sitemap, robots, and social preview before sharing the URL.

Subsequent content changes are made in `src/content`, reviewed locally, committed, and pushed to trigger a new deployment.
