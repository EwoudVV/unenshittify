# Unenshittify

the site and slack bot for [unenshittify](https://unenshittify.duck.hackclub.app), a hack club ysws where teens build open source versions of things that got worse on purpose.

## wipey, the slack bot

production runs wipey in socket mode: the bot connects out to slack, so slack never has to reach the site. http mode doesn't work there, because sveltekit's csrf check answers slack's form-encoded button clicks with a 403 (it only works under `bun run dev`).

to set it up:

1. make the slack app from `deploy/slack-app-manifest.yml` (socket mode is already on in it) and install it.
2. in the app settings, under basic information → app-level tokens, make a token with the `connections:write` scope.
3. put it in `/etc/unenshittify.env` as `SLACK_APP_TOKEN=xapp-...`, next to `SLACK_BOT_TOKEN`, `SLACK_HELP_CHANNEL_ID` and `SLACK_TICKETS_CHANNEL_ID`. socket mode only starts when `SLACK_APP_TOKEN`, `SLACK_BOT_TOKEN` and `SLACK_HELP_CHANNEL_ID` are all set.
4. add wipey to #unenshittify-help and #unenshittify-tickets, then `systemctl restart unenshittify`.

replying in the thread under a ticket's card in #unenshittify-tickets sends the reply to the asker's thread in #unenshittify-help, posted by wipey with your name and picture. start a reply with `!` to keep it as a note for the team. files aren't copied (the asker can't open files from a private channel). this needs the `groups:history` and `chat:write.customize` scopes and the `message.groups` event.

team access: everyone in #unenshittify-bts counts as staff (they can resolve and reopen tickets), so invite wipey to #unenshittify-bts too. it needs the `groups:read` scope to see who's in there. `INITIAL_STAFF_IDS` and the members api below are the manual fallback.

the site doesn't wait for slack when it starts. if slack can't be reached, the bot keeps retrying in the background (see `journalctl -u unenshittify`).

## backend api

send the key as `Authorization: Bearer <BACKEND_API_KEY>`, and send `Content-Type: application/json` with every non-GET request (`POST`, `PATCH`, `DELETE`), even one without a body. otherwise sveltekit's csrf check takes it for a cross-site form post and answers 403. the api answers 503 until `BACKEND_API_KEY` is at least 32 characters long and not the example value from `.env.example`.

## logging in

people log in with hack club auth: `/auth/login` sends them there, `/auth/callback` brings them back, and `/account` shows who they are and whether they can ship (hack club verified their id and they're 13-18). it needs `HCA_CLIENT_ID` and `HCA_CLIENT_SECRET` from the "unenshittify" app on [auth.hackclub.com/developer/apps](https://auth.hackclub.com/developer/apps), and answers 503 without them.

the app only sends people back to the callback urls saved on it: `https://unenshittify.duck.hackclub.app/auth/callback` and `http://localhost:5173/auth/callback`. a new domain needs its callback added there first.

each login saves or updates a `users` row from hca and makes a `sessions` row. the cookie holds a random token, the table only its sha-256. sessions last 30 days and renew when someone uses the site. the hca access token isn't kept.

## projects and shipping

logged in people add projects at `/projects/new` and ship them at `/projects/[id]/ship`, all from `docs/submissions.md`. the pieces it talks to:

- **github**: a new project's repo has to be public with a license. github repos get checked right away (60 checks an hour without `GITHUB_TOKEN`), other hosts are left for the quick check.
- **hackatime**: people link their hackatime account from `/projects` (`/auth/hackatime` sends them there, `/auth/hackatime/callback` brings them back), and only its user id is saved on their `users` row. linking is optional: without it, hours are found through the slack id from hack club auth. each software project also picks its hackatime project on the project form, and can't ship without one. hours come from hackatime's public api, found by the linked id or else the slack id. kairos only knows slack ids, so it's always asked by slack id. people with private stats get told to turn them on. hours count from the last approved ship, or from `SEASON_START` if that's later.
- **hack club cdn**: screenshots go to the cdn with `CDN_API_KEY` (a key from a verified account, unverified ones only get 50 mb). only still png, jpg and webp under 8 mb get through, renamed to `screenshot.png` and so on. without the key the ship form says shipping isn't open yet.
- **birthday and address**: asked once, on someone's first ship, saved on their `users` row and never put in `audit_events`.

uploads need a bigger body limit than sveltekit's 512 kb default, so production sets `BODY_SIZE_LIMIT=50M`.

## ship a new version

```sh
bun run --bun build
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -czf - build package.json bun.lock prisma | \
  ssh you@your-server 'cd /opt/unenshittify && rm -rf build && tar --no-same-owner -xzf - &&
    /opt/bun/bin/bun install --production --frozen-lockfile &&
    /opt/bun/bin/bun x prisma generate &&
    (set -a; . /etc/unenshittify.env; set +a; /opt/bun/bin/bun x prisma db push && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/audit-immutability.sql) &&
    systemctl restart unenshittify'
```

`deploy/setup.sh` makes these folders the first time. `prisma db push` and `audit-immutability.sql` get `DATABASE_URL` from the env file.

## database backups

`unenshittify-backup.timer` makes a copy of the database every day. it keeps the last 14 days in `/var/backups/unenshittify/daily` and one copy per week, for 8 weeks, in `weekly`. every copy is read back and checked before any old one is deleted, so a broken run never costs a good copy.

the copies have personal info in them, so keep them private.

to install or update it, from the repo:

```sh
tar -czf - -C deploy/backup . | ssh you@your-server 'set -e; t=$(mktemp -d); tar --no-same-owner -xzf - -C $t
  install -d -m 700 /var/backups/unenshittify
  install -m 755 $t/unenshittify-backup /usr/local/sbin/
  install -m 644 $t/unenshittify-backup.service $t/unenshittify-backup.timer /etc/systemd/system/
  rm -r $t; systemctl daemon-reload; systemctl enable --now unenshittify-backup.timer'
```

on the server:

- see if it works: `systemctl status unenshittify-backup` and `systemctl list-timers unenshittify-backup`
- make a copy right now, like before a risky change: `systemctl start unenshittify-backup`
- see the copies: `ls -lh /var/backups/unenshittify/daily`

### getting data back

always restore into a new database first and look at it. this doesn't touch the live one:

```sh
f=/var/backups/unenshittify/daily/<the copy you want>.dump
su postgres -c 'createdb -O unenshittify unenshittify_restored'
su postgres -c 'pg_restore --exit-on-error -d unenshittify_restored' < "$f"
su postgres -c 'psql unenshittify_restored'
```

if only a few rows are missing, copy just those over by hand. to swap the whole database, everything that happened after the copy is lost, so make a fresh copy first. then:

```sh
systemctl start unenshittify-backup
systemctl stop unenshittify
su postgres -c 'psql -c "alter database unenshittify rename to unenshittify_old" -c "alter database unenshittify_restored rename to unenshittify"'
systemctl start unenshittify
```

check the site, and drop `unenshittify_old` once you're sure.

## deploying on orchard

[orchard](https://docs.orchard.hackclub.com) is hack club's hosting. it builds the `Dockerfile` from github and runs the site on port 3000. every start runs `prisma db push` and then `prisma/audit-immutability.sql` (the triggers that keep `audit_events` and `rolls_ledger` append-only) before the site comes up, so schema changes ship with a normal deploy. if a change would lose data, the push refuses and the new version doesn't start (the reason is in the app's logs).

when you make the app:

- reach: **public link**. the default, private link, needs an orchard sign-in.
- replicas: **exactly 1**. wipey keeps one socket mode connection to slack, the rsvp invite sweep runs every 10 minutes, and the rsvp rate limit lives in memory. a second copy would run the sweep twice and keep a rate limit of its own.
- health check (settings → health checks): http, path `/api/health`, port 3000, set to stop sending traffic until it passes.

secret variables. mark them secret, so nobody can read them back and orchard keeps them out of the docker build:

- `DATABASE_URL`: choose "use a resource" and pick the orchard postgres database. the connection string stays secret that way.
- `SLACK_BOT_TOKEN` and `SLACK_APP_TOKEN`: wipey's tokens (see "wipey, the slack bot").
- `BACKEND_API_KEY`: see "backend api".
- `UI_DEV_PASSWORD`: the password for the ui kit at /ui. without it /ui is a 404.
- `KAIROS_API_KEY`: the kairos program key. with it, hours come from kairos instead of hackatime.
- `HCA_CLIENT_ID` and `HCA_CLIENT_SECRET`: see "logging in". add `https://unenshittify.hackclub.com/auth/callback` to the hca app first.
- `HACKATIME_CLIENT_ID` and `HACKATIME_CLIENT_SECRET`: from the oauth app on [hackatime.hackclub.com/oauth/applications](https://hackatime.hackclub.com/oauth/applications). add `https://unenshittify.duck.hackclub.app/auth/hackatime/callback` (and `https://unenshittify.hackclub.com/auth/hackatime/callback` once that domain works, plus the localhost one) as redirect uris first. without them the link button just doesn't show.

plain variables:

- `SLACK_HELP_CHANNEL_ID`, `SLACK_TICKETS_CHANNEL_ID` and `INITIAL_STAFF_IDS`: see `.env.example`.
- `SLACK_SHIPLOG_CHANNEL_ID`: the public shiplog channel, where wipey posts approved and sent back ships (never rejections or hidden projects). wipey has to be in the channel. leave it unset and nothing gets posted.
- `DOCS_URL`: `https://unenshittify.hackclub.com` once the domain is live. the default is still the nest address.
- `ORIGIN`: the address people open, `https://unenshittify.hackclub.com`. sveltekit answers form posts (the rsvp form) from any other address with a 403, so while testing on orchard's own url, set it to that url.
- `ADDRESS_HEADER=CF-Connecting-IP`, once the domain is live. cloudflare puts each visitor's ip in that header. without it, the rsvp rate limit (8 tries per 10 minutes) counts everyone as one visitor. leave it out on orchard's own url: the header may be missing there, and then the form fails.

not needed on orchard:

- `RSVP_DATA_DIR`: it only points at the old rsvps.json import, and there's no such file on orchard.
- `SLACK_SIGNING_SECRET`: socket mode doesn't use it.
- `SLACK_CHANNEL_ID`, `SLACK_STAFF_CHANNEL_ID` and `SLACK_WORKSPACE_URL`: the defaults (#unenshittify, #unenshittify-bts and hack club's slack) are right.
- `HOST` and `PORT`: the dockerfile sets them.

the domain: add `unenshittify.hackclub.com` under network → domains, then add this record to `hackclub.com.yaml` in [hackclub/dns](https://github.com/hackclub/dns). it's the proxied cname hq uses for orchard apps:

```yaml
unenshittify:
  type: CNAME
  value: a.ingress.tier2.infra.hackclub.com.
  octodns:
    cloudflare:
      proxied: true
```

## license

[agpl-3.0](LICENSE). if you run a changed version as a site, you have to share your code too.

fonts, icons, photos and other things we didn't make keep their own licenses, listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
