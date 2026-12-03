# Unenshittify

## wipey, the slack bot

production runs wipey in socket mode: the bot connects out to slack, so slack never has to reach the site. http mode doesn't work there, because sveltekit's csrf check answers slack's form-encoded button clicks with a 403 (it only works under `bun run dev`).

to set it up:

1. make the slack app from `deploy/slack-app-manifest.yml` (socket mode is already on in it) and install it.
2. in the app settings, under basic information → app-level tokens, make a token with the `connections:write` scope.
3. put it in `/etc/unenshittify.env` as `SLACK_APP_TOKEN=xapp-...`, next to `SLACK_BOT_TOKEN`, `SLACK_HELP_CHANNEL_ID` and `SLACK_TICKETS_CHANNEL_ID`. socket mode only starts when `SLACK_APP_TOKEN`, `SLACK_BOT_TOKEN` and `SLACK_HELP_CHANNEL_ID` are all set.
4. add wipey to #unenshittify-help and #unenshittify-tickets, then `systemctl restart unenshittify`.

the site doesn't wait for slack when it starts. if slack can't be reached, the bot keeps retrying in the background (see `journalctl -u unenshittify`).

## backend api

send the key as `Authorization: Bearer <BACKEND_API_KEY>`, and send `Content-Type: application/json` with every non-GET request (`POST`, `PATCH`, `DELETE`), even one without a body. otherwise sveltekit's csrf check takes it for a cross-site form post and answers 403. the api answers 503 until `BACKEND_API_KEY` is at least 32 characters long and not the example value from `.env.example`.
