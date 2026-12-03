# Unenshittify (Site + Wipey Slack Bot)

This is a Hack Club up-and-coming YSWS. It combines the SvelteKit RSVP landing page with **Wipey**, the support-ticket Slack bot and backend REST API, backed by **PostgreSQL + Prisma**.

## What It Does
1. **Landing page & RSVP auto-inviter:** People RSVP with their email on the site (`rsvps` table) and Wipey invites them into `#unenshittify` (`SLACK_CHANNEL_ID`), retrying waiting users every 10 minutes.
2. **Help channel tickets (`#unenshittify-help` ↔ `#unenshittify-tickets`):**
   * Top-level posts (including screenshots via `file_share`) open a ticket in `tickets`, reply in-thread with a docs link + **Mark Resolved** button, react with `:thinking_face:`, and mirror a card into `#unenshittify-tickets`.
   * Broadcast pings (`@channel`, `@here`, `@everyone`) and staff announcement posts starting with `📌`, `:pushpin:`, `[pin]`, or `[no-ticket]` are ignored cleanly.
   * Only the ticket creator or `team_members` with `support` / `admin` can click **Mark Resolved** or **Reopen**.
3. **Backend REST API (requires `Authorization: Bearer <BACKEND_API_KEY>`):**
   * `GET /api/health`
   * `GET /api/tickets`, `GET / DELETE /api/tickets/[id]` (live-fetches Slack replies via `conversations.replies`)
   * `POST /api/tickets/[id]/resolve`, `POST /api/tickets/[id]/reopen`
   * `GET / POST /api/members`, `GET / PATCH / DELETE /api/members/[slackUserId]` (`roles`: `support`, `reviewer`, `admin`)

---

## Local Testing Setup (Mac / Dev)
1. Copy `.env.example` to `.env` and fill in your Slack tokens + channel IDs:
   ```sh
   cp .env.example .env
   ```
2. Start local Postgres and push the Prisma schema:
   ```sh
   docker compose up -d
   npm install
   npx prisma generate
   npm run db:push
   ```
3. Run the dev server (uses Socket Mode when `SLACK_APP_TOKEN` is set):
   ```sh
   npm run dev
   ```
4. Set Wipey's Slack App Icon in **api.slack.com/apps → Basic Information → Display Information** using `static/bot-icon.png`.

---

## Nest Server Setup (Production)
Live at `https://unenshittify.duck.hackclub.app` on port `8795` behind Nest's proxy (`deploy/unenshittify.service`).

### First-Time Server Setup
Clone or copy this repo onto the Nest VM, then run the idempotent setup script as root:
```sh
sudo bash deploy/setup.sh
```
The script will:
* Install missing system packages (`curl`, `unzip`, `postgresql`) and **Bun** (`/opt/bun/bin/bun`)
* Create the `unenshittify` system user, `/opt/unenshittify`, `/var/lib/unenshittify`, and local Postgres role/database
* Generate `/etc/unenshittify.env` (chmod `600`) with a random `BACKEND_API_KEY` and `DATABASE_URL`
* Install dependencies, run `prisma generate` + `prisma db push`, build with `bun run --bun build`, and enable `unenshittify.service`

*(If using an external Postgres like Neon instead of local Postgres, run `SKIP_LOCAL_POSTGRES=1 sudo bash deploy/setup.sh` and set `DATABASE_URL` in `/etc/unenshittify.env`.)*

Then edit `/etc/unenshittify.env` with your Slack values (`SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_HELP_CHANNEL_ID`, `SLACK_TICKETS_CHANNEL_ID`, `INITIAL_STAFF_IDS`) and restart:
```sh
sudo systemctl restart unenshittify
sudo journalctl -u unenshittify -f
```

### Slack Connection on Nest (HTTP Webhooks vs Socket Mode)
* **Option A — HTTP Webhooks (recommended on Nest):** Leave `SLACK_APP_TOKEN` empty in `/etc/unenshittify.env`, disable Socket Mode in [deploy/slack-app-manifest.yml](deploy/slack-app-manifest.yml), and point Slack's URLs to:
  * **Event Subscriptions Request URL:** `https://unenshittify.duck.hackclub.app/api/slack/events`
  * **Interactivity Request URL:** `https://unenshittify.duck.hackclub.app/api/slack/interactivity`
* **Option B — Socket Mode:** Set `SLACK_APP_TOKEN=xapp-...` in `/etc/unenshittify.env` and keep Socket Mode enabled in Slack (no webhook URLs needed).

### Shipping Updates to Nest
```sh
bun run --bun build
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -czf - build package.json prisma | \
  ssh duck@hackclub.app 'rm -rf /opt/unenshittify/build && tar --no-same-owner -C /opt/unenshittify -xzf - && cd /opt/unenshittify && /opt/bun/bin/bun install --production && /opt/bun/bin/bun x prisma generate && /opt/bun/bin/bun x prisma db push && systemctl restart unenshittify'
```
