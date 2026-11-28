# Dhanaakshi Corporation

Complete company website and Admin CMS, ready for a Node.js host such as Hostinger or Vercel. The application source is at the repository root; do not select a `Full_Project` subdirectory.

Includes responsive visitor pages, 33 projects, 6 services, client directory, company profile PDF, local fonts, maps, two contact numbers, a Footer editor, draft/preview/publish, roles, media uploads and JSON content backup/restore.

## Run locally

Use Node.js 24.x and npm.

```sh
npm ci
npm run build
npm test
npm run dev
```

Open `http://localhost:3000`. Without service settings, the public website serves the bundled source content and Admin shows a setup message.

Copy `.env.example` to `.env.local` and fill it in to enable the CMS locally. For production, enter the values directly in the hosting provider's environment settings.

## Database, storage and Admin

1. Run [supabase/setup.sql](supabase/setup.sql) in your Supabase SQL Editor. It creates the isolated `dc_hostinger_cms` schema and is safe to rerun without resetting existing content.
2. Create a **private** Supabase Storage bucket named `dhanaakshi-hostinger-media`.
3. Create a confirmed Supabase Authentication user for the owner.
4. Configure the following environment variables on the host. Use [.env.example](.env.example) for the complete format.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `SITE_URL` | Your canonical HTTPS domain, such as `https://your-domain.example`; no path |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable or anon key |
| `SUPABASE_SECRET_KEY` | Server-only secret or service-role key |
| `POSTGRES_URL` | Supabase transaction-pooler PostgreSQL connection URI |
| `CMS_OWNER_EMAIL` | Email of the confirmed owner account |
| `SUPABASE_STORAGE_BUCKET` | `dhanaakshi-hostinger-media` |
| `POSTGRES_PASSWORD` | Optional raw password override for special characters |
| `GOOGLE_MAPS_API_KEY` | Optional; leave empty to use the existing free map fallback |

Then run `npm run check:setup` where the environment values are available. Open `/admin` to sign in. Add other confirmed Supabase users through Admin's Users screen and assign their roles.

## Hostinger Node.js deployment

Connect this GitHub repository as a Node.js Web App, or upload its source files.

| Setting | Value |
| --- | --- |
| Root directory | Repository root (`.`) |
| Framework | Express |
| Node.js | 24.x |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Start command | `npm start` |
| Entry file | `server.js` |

The host supplies `PORT`. Set the environment variables above before using Admin.

For Gujarati instructions, see [START_HERE_GUJARATI.txt](START_HERE_GUJARATI.txt).

## Vercel deployment

Import this repository into Vercel, use the repository root, choose the Express framework and Node.js 24.x, and enter the same environment variables. Leave Output Directory unset. [vercel.json](vercel.json) records the install and build commands.

The root `app.js` exports the Express application; `public/assets` provides the public assets. Use Vercel's Git integration for deployments from future pushes. For preview domains that need Admin, set `SITE_URL` to that preview's actual HTTPS origin.

Official reference: [Express on Vercel](https://vercel.com/docs/frameworks/backend/express).

## Static hosting without Admin

The checked-in `public_html/` directory contains the exported visitor website. Upload its **contents** into your domain's `public_html` directory.

To regenerate it from the bundled source content:

```sh
npm run export:static
```

Set `SITE_URL` in that command's environment to include canonical URLs and a sitemap for your domain. Static export reads the source content, not the live CMS database; edits require a new export and upload. The full editable Admin needs the Node.js application.

## Migrate an existing website's content

The repository includes the original source content and bundled assets. Saved changes and uploaded files in an existing hosted Admin are stored separately.

Download its JSON backup and uploaded media first. On the new site, import each media file with its original ID, restore the JSON backup, preview and publish. This preserves the backup's media references.

## Repository contents

| Path | Purpose |
| --- | --- |
| `app.js`, `server.js`, `server/` | Express application, authentication, sessions, database and storage adapters |
| `cms/` | Visitor rendering and Admin CMS |
| `content/` | Source content, project locations and artwork |
| `public/assets/` | Website styles, scripts, images, fonts, maps and profile PDF |
| `public_html/` | Ready-to-upload static visitor website |
| `supabase/setup.sql` | Database schema |
| `scripts/`, `tests/` | Package verification, setup verification, static export and automated checks |

Private environment files and dependencies are excluded from Git. No hosted credentials or preset Admin password are included.
