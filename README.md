# Unenshittify

## deploying on orchard

[orchard](https://docs.orchard.hackclub.com) is hack club's hosting. it builds the `Dockerfile` from github and runs the site on port 3000. every start runs `prisma db push` before the site comes up, so schema changes ship with a normal deploy. if a change would lose data, the push refuses and the new version doesn't start (the reason is in the app's logs).

when you make the app:

- reach: **public link**. the default, private link, needs an orchard sign-in.
- replicas: **exactly 1**. wipey keeps one socket mode connection to slack, the rsvp invite sweep runs every 10 minutes, and the rsvp rate limit lives in memory. a second copy would run the sweep twice and keep a rate limit of its own.
- health check (settings → health checks): http, path `/api/health`, port 3000, set to stop sending traffic until it passes.

variables:

- `DATABASE_URL`: choose "use a resource" and pick the orchard postgres database. that keeps the connection string secret too.
- secrets: `SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`, `BACKEND_API_KEY`, and `SLACK_SIGNING_SECRET` if you set it. mark them secret, so nobody can read them back and orchard keeps them out of the docker build.
- `ORIGIN`: the address people open, `https://unenshittify.hackclub.com`. sveltekit answers form posts (the rsvp form) from any other address with a 403, so while testing on orchard's own url, set it to that url.
- `ADDRESS_HEADER=CF-Connecting-IP`, once the domain is live. cloudflare puts each visitor's ip in that header. without it, the rsvp rate limit (8 tries per 10 minutes) counts everyone as one visitor. leave it out on orchard's own url: the header may be missing there, and then the form fails.
- everything else (channel ids, `INITIAL_STAFF_IDS`, `DOCS_URL`) is a plain value. `src/env.ts` lists them all.

the domain: add `unenshittify.hackclub.com` under network → domains, then add this record to `hackclub.com.yaml` in [hackclub/dns](https://github.com/hackclub/dns). it's the proxied cname hq uses for orchard apps:

```yaml
unenshittify:
  type: CNAME
  value: a.ingress.tier2.infra.hackclub.com.
  octodns:
    cloudflare:
      proxied: true
```
