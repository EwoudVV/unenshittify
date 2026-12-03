# Unenshittify

This is a Hack Club up-and-coming YSWS

## the site

a landing page with an rsvp form. people type their email, it gets saved, and they get added to #unenshittify on the hack club slack: right away if they're on the slack, or once they join with that email.

### run it

```sh
bun install
bun run dev
```

rsvps go to `.data/rsvps.json`. without a slack token nobody gets added to the channel, which is fine for testing. see `.env.example`.

### where things are

- `src/routes/+page.svelte`: the page
- `src/routes/+page.server.ts`: what happens when someone rsvps (email check, rate limit, a hidden field that catches bots)
- `src/lib/server/`: saving rsvps (one json file) and the slack invites, retried every 10 minutes
- `src/lib/components/Wobble.svelte` and `src/lib/wobble.ts`: the hand-drawn outlines that boil like the mascot
- `src/routes/layout.css`: colors and fonts. every color is from the mascot

### deploy

live at https://unenshittify.duck.hackclub.app. it runs on duck's nest vm as a systemd service on port 8795, behind nest's proxy. the domain is set in the nest dashboard (hackclub.app/dashboard/domains).

to ship a new version:

```sh
bun run --bun build
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -czf - build package.json | ssh duck@hackclub.app 'rm -rf /opt/unenshittify/build && tar --no-same-owner -C /opt/unenshittify -xzf - && systemctl restart unenshittify'
```

first time only (all done except the slack app and its token):

- install bun 1.4.5 to /opt/bun (from github.com/oven-sh/bun releases, check it against SHASUMS256.txt)
- make a `unenshittify` user, and /var/lib/unenshittify owned by it (mode 700)
- put `SLACK_BOT_TOKEN=xoxb-...` in /etc/unenshittify.env (mode 600)
- copy `deploy/unenshittify.service` to /etc/systemd/system/ and `systemctl enable --now unenshittify`
- the slack app: make it from `deploy/slack-app-manifest.yml`, install it, then `/invite @unenshittify` in #unenshittify

the list of rsvps is /var/lib/unenshittify/rsvps.json on the vm. stop the service before editing it by hand, or it gets overwritten.
