# Unenshittify

## wipey, the slack bot

production runs wipey in socket mode: the bot connects out to slack, so slack never has to reach the site. http mode doesn't work there, because sveltekit's csrf check answers slack's form-encoded button clicks with a 403 (it only works under `bun run dev`).

to set it up:

1. make the slack app from `deploy/slack-app-manifest.yml` (socket mode is already on in it) and install it.
2. in the app settings, under basic information → app-level tokens, make a token with the `connections:write` scope.
3. put it in `/etc/unenshittify.env` as `SLACK_APP_TOKEN=xapp-...`, next to `SLACK_BOT_TOKEN`, `SLACK_HELP_CHANNEL_ID` and `SLACK_TICKETS_CHANNEL_ID`. socket mode only starts when `SLACK_APP_TOKEN`, `SLACK_BOT_TOKEN` and `SLACK_HELP_CHANNEL_ID` are all set.
4. add wipey to #unenshittify-help and #unenshittify-tickets, then `systemctl restart unenshittify`.

team access: everyone in #unenshittify-bts counts as staff (they can resolve and reopen tickets), so invite wipey to #unenshittify-bts too. it needs the `groups:read` scope to see who's in there. `INITIAL_STAFF_IDS` and the members api below are the manual fallback.

the site doesn't wait for slack when it starts. if slack can't be reached, the bot keeps retrying in the background (see `journalctl -u unenshittify`).

## backend api

send the key as `Authorization: Bearer <BACKEND_API_KEY>`, and send `Content-Type: application/json` with every non-GET request (`POST`, `PATCH`, `DELETE`), even one without a body. otherwise sveltekit's csrf check takes it for a cross-site form post and answers 403. the api answers 503 until `BACKEND_API_KEY` is at least 32 characters long and not the example value from `.env.example`.

## ship a new version

```sh
bun run --bun build
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -czf - build package.json bun.lock prisma | \
  ssh duck@hackclub.app 'cd /opt/unenshittify && rm -rf build && tar --no-same-owner -xzf - &&
    /opt/bun/bin/bun install --production --frozen-lockfile &&
    /opt/bun/bin/bun x prisma generate &&
    (set -a; . /etc/unenshittify.env; set +a; /opt/bun/bin/bun x prisma db push && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/audit-immutability.sql) &&
    systemctl restart unenshittify'
```

it runs as root on the vm, so /opt/unenshittify stays root-owned and world-readable. the service only reads it; only /var/lib/unenshittify belongs to the `unenshittify` user. `prisma db push` and `audit-immutability.sql` get `DATABASE_URL` from /etc/unenshittify.env.
