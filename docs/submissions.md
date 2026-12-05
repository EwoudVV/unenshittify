# submissions

ok so this is how submissions should work on the site. build it with httperry's ui kit. if something doesnt make sense just ask me

## logging in

people log in with hack club auth. ask for openid, profile, email, name, slack_id and verification_status. verification_status tells you if theyre ysws eligible (13-18 and id verified). only eligible people can ship, anyone can look around

hq also needs their birthday and address, but hca only gives us those once hq makes our app official. i asked sophia. until then just ask for them the first time someone ships

they should link hackatime too (hackatime oauth) so we can get hours per project. half life does it with GET /api/v1/users/:id/stats if you want to see how

## pages

- /projects: your projects
- /projects/new: add one
- /projects/[id]: the project, its ships, review notes and the ship button
- /review: the review queue, only for people with the reviewer or admin role in team_members
- /review/[ship]: reviewing one ship

the shop comes later, alex and i will figure that one out

## projects

a project has a name, software or hardware, what it replaces, what got worse (with a link to an article or changelog about it), the repo link and a short description. the repo has to be public with an open source license

## shipping

every time someone ships its a new ship on the same project. a ship has:

- a demo. live link, release or video. for hardware photos or a video of it working
- at least one screenshot. has to be an image, hq doesnt take gifs or videos
- for software their hackatime project name(s). dont let them type their hours, we read them. only hours after launch count
- for hardware their journal link, and if its the design review or the final ship. the design review also needs the bom total in $
- the ai checkbox and what they used it for
- an optional "anything else" box

if they ship an update to something thats already approved, only the hours since the last approved ship count

## reviewing

a ship starts as pending, then its approved, approved with hours cut, sent back or rejected. sent back just means they fix it and ship again

the reviewer puts in the approved hours, the tier (1-4), notes for the person (needed unless its a plain approve) and can flag fraud

rolls are approved hours times the tier rate. tier 1 is 4.5, tier 2 is 5, tier 3 is 6.5, tier 4 is 7.5. hackatime already counts ai time as 1/3 so you dont have to do anything for that, reviewers can still cut more if its mostly ai

we said reviews happen within 3 days, so sort the queue oldest first and show how old each one is. if someone disagrees with a review someone else looks at it and thats final, a "second look" flag is enough for that. when a review is done wipey should dm them the result and the notes

## hardware

when the design review gets approved the design hours turn into rolls, and they get parts money for whichever is smaller, their rolls or their bom total. alex sends it as an hcb grant and the rest stays as rolls. if they get the money and never finish nothing happens. the final ship works like any other ship

## rolls

pls keep a ledger (who, how much, why, which ship) and not just one number per person, so we can always see where rolls came from. the shop spends from it later

## sending stuff to hq

hq counts projects in the unified ysws db but we dont write to it ourselves. sophia makes us an airtable base from hq's template (asked her already). when a ship gets approved we add a row to the "YSWS Project Submission" table, then someone else on the team checks it and ticks "Automation - Submit to Unified YSWS" and hq copies it over. they spot check rows and fine programs for bad ones so it has to be right

what goes in the row: Code URL, Playable URL, First Name, Last Name, Email, Description, Screenshot, Address (Line 1), Address (Line 2), City, State / Province, Country, ZIP / Postal Code, Birthday, GitHub Username, Optional - Override Hours Spent, and the hours justification (hackatime project names and dates, their hackatime id, and how the ai time was counted)

updates get their own row with only the new hours. save the airtable record id on the ship

hours can only count for one ysws, so before approving check the repo isnt already in unified. forge does that with a read only token bc its where most of their fines came from

battletown wrote a good guide for the airtable part: https://github.com/hackclub/battletown/blob/main/docs/unified-airtable-setup.md

hq's rules: https://hackclub.gitbook.io/ysws-project-submission-guidelines

## database

something like users, projects, ships and rolls_ledger. reuse team_members for who can review

## not for season 1

teams (everythings solo anyway), the shop, and a public gallery of projects
