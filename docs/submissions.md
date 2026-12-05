# submissions on the site

for nilu and httperry. this is what the shipping part of the platform has to do for season 1. build it with the ui kit (pr 4). ask duck if something's unclear.

**short version:** people sign in with hack club auth, add a project, and ship it from the site. reviewers review on the site. approved ships turn into rolls and get sent to hq's airtable so they count.

## sign in

- hack club auth (oauth). scopes: `openid profile email name slack_id verification_status`
- `verification_status` tells us if someone is `ysws_eligible` (13 to 18, id checked). only eligible people can ship. anyone can look around
- birthday and address only come from hca once hq makes our app official (sophia's been asked). until then, ask for them on the site the first time someone ships, not at sign up
- link hackatime with hackatime oauth so we can read hours per project (half life does it like this: `GET /api/v1/users/:id/stats`)

## pages

- `/projects`: your projects and where each one is at
- `/projects/new`: add a project
- `/projects/[id]`: the project, its ships, review notes, and the ship button
- `/review`: the queue, for team members with the `reviewer` or `admin` role (the `team_members` table already has these roles)
- `/review/[ship]`: one ship with the review form
- the shop comes later, in its own spec

## a project

- name
- software or hardware
- what it replaces
- what got worse, with a source link (article, changelog)
- repo link. public, with an open source license (osi for software, cern-ohl or similar for hardware)
- a one or two line description

## a ship

every time someone submits, that's a new ship on the same project.

- demo: a live link for web apps, a release for apps and tools, or a video. hardware: photos or a video of it working
- at least one screenshot (an image, not a gif or video. hq needs one)
- software: the hackatime project name(s). we read the hours, they don't type them. only hours from launch day on count
- hardware: their journal link
- hardware only: which stage it is, design review or final ship. design review also asks for the bom total in $
- "i used ai" checkbox, and what for (required when ticked)
- anything else (optional)
- an update to an already approved project is a new ship, and only the hours since the last approved ship count

## reviewing

- status: `pending`, then `approved`, `approved_hours_cut`, `sent_back` or `rejected`
- sent back means they fix it and ship again (new ship, same project)
- the reviewer fills in: approved hours, tier (1 to 4), notes to the person (required for anything but a plain approve), and a fraud flag
- rolls = approved hours × the tier rate. tier 1 is 4.5, tier 2 is 5, tier 3 is 6.5, tier 4 is 7.5
- hackatime already counts ai coding time as 1/3. reviewers can cut more for mostly-ai projects
- reviews should happen within 3 days, so show how old each ship is in the queue, oldest first
- if someone disagrees with a review, a different team member takes a second look and that answer is final. a "second look" flag on the ship is enough
- when a ship is reviewed, wipey dms the person the result and the notes

## hardware

- design review approved: the design hours earn rolls, and parts money = whichever is smaller, those rolls or the bom total. alex sends it as an hcb grant. the rest stays as rolls
- final ship: build hours earn rolls like any other ship
- funded but never shipped: nothing happens

## rolls

- keep a ledger table (user, amount, reason, ship id) instead of just a balance, so every roll can be traced
- the shop spends from it later (prices in rolls, maybe regional pricing)

## sending approved ships to hq

hq counts projects in its unified ysws db. we never write there directly, we write to our own airtable base and hq's automation copies it over.

- sophia makes our base from hq's ysws template and gives us an api key (asked her already)
- on approval, upsert one row into the `YSWS Project Submission` table with: `Code URL` (repo), `Playable URL` (demo), `First Name`, `Last Name`, `Email`, `Description`, `Screenshot` (as `[{url}]`), `Address (Line 1)`, `Address (Line 2)`, `City`, `State / Province`, `Country`, `ZIP / Postal Code`, `Birthday`, `GitHub Username`, `Optional - Override Hours Spent` (approved hours), and the justification (hackatime project names and dates, their hackatime id, and how the ai time was counted)
- updates get a new row with only the new hours
- a second team member checks each row and ticks `Automation - Submit to Unified YSWS`. hq spot-checks rows and fines programs for bad ones
- store the airtable record id on the ship
- hours can only count for one ysws. forge reads unified with a read-only token to catch repos already shipped somewhere else, which is its biggest source of fines. worth doing the same before approving
- good how-to: https://github.com/hackclub/battletown/blob/main/docs/unified-airtable-setup.md and hq's rules: https://hackclub.gitbook.io/ysws-project-submission-guidelines

## database, roughly

- `users`: hca id, slack id, name, email, eligible, github username, hackatime id, and birthday and address once we have them
- `projects`
- `ships`
- `rolls_ledger`
- reuse `team_members` for reviewer access

## not in season 1

- teams (every project is solo anyway)
- the shop (own spec, with alex)
- a public gallery of shipped projects (maybe later)
