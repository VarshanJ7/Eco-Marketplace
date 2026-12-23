# PutraMarketplace

A marketplace where verified UPM students buy, sell and swap pre-owned items.

| Folder | What it is |
|---|---|
| `web/` | The website: Next.js 16, Tailwind CSS |
| `api/` | The server: Express, Prisma, PostgreSQL |
| `e2e/` | Browser tests that use the site like a student would |
| `legacy-php/` | The first PHP version, kept for reference. Nothing uses it |

The Smart Swap Matcher is in `api/src/lib/matcher.ts`. The AI Listing Generator is in `api/src/lib/ai.ts`.
The database design is in `api/prisma/schema.prisma`.

## Run it on your computer

You need [Node.js 22](https://nodejs.org) and [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or your own PostgreSQL).

```bash
docker compose up -d              # starts the database

cd api
cp .env.example .env              # then set JWT_SECRET to any long random text
npm install
npm run build
npm run db:migrate
npm run db:seed -- --demo         # sample students and items
npm run dev                       # leave this running
```

In a second terminal:

```bash
cd web
npm install
npm run dev                       # open http://localhost:3000
```

Log in as `aina@student.upm.edu.my` or `weijie@student.upm.edu.my` (students) or `admin@putramarket.local` (admin).
The password for all of them is `putra12345`. Until email is set up, confirmation links are printed in the `api` terminal.

## Tests

```bash
cd api && npm test                # needs a database called putramarket_test
cd e2e && npm install && npx playwright install chromium && npm test   # needs putramarket_e2e
```

Create the two test databases once with
`docker compose exec db createdb -U putra putramarket_test` and the same command for `putramarket_e2e`.

## Put it online

**1. Accounts to create:** [Railway](https://railway.com), [Vercel](https://vercel.com), [Cloudinary](https://cloudinary.com),
[Brevo](https://www.brevo.com) and an [OpenAI API key](https://platform.openai.com). Never put these keys in GitHub.

**2. Railway (server and database).** Create a project from this repository, set the root folder to `api`, and add a PostgreSQL database.
`api/railway.json` already holds the build and start commands. Set these variables:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `JWT_SECRET` | the output of `openssl rand -hex 32` |
| `WEB_URL` | your Vercel address |
| `BREVO_API_KEY`, `MAIL_FROM_EMAIL` | from Brevo, using a sender you confirmed there |
| `CLOUDINARY_URL` | from the Cloudinary dashboard |
| `OPENAI_API_KEY` | from OpenAI |

Email goes through Brevo's web API because Railway blocks SMTP on its Free, Trial and Hobby plans.
Run only one copy of the server, because live notifications are kept in its memory.

**3. Vercel (website).** Import this repository, set the root folder to `web`, and set `API_URL` to the Railway address.

**4. Make yourself an administrator.** Register normally on the site, then run this on Railway:
`npm run make-admin -- your-id@student.upm.edu.my`
