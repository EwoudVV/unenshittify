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
- /review: the review queue
- /review/[ship]: reviewing one ship
- /shop: the items, your rolls and ordering
- /shop/orders: your orders and where theyre at
- /fulfillment: alexs order queue and the items editor
- /admin/projects/[id]: the staff page for a project. status, tier, internal notes, every review so far, the readme, and a toggle to hide it so test or fraud projects dont count in the stats
- /admin/team: who has which role
- /admin/log: everything staff did

staff pages check your role first (see who can do what below). if you dont have it you just get a 404, not a no access page

## projects

a project has a name, software or hardware, what it replaces, what got worse (with a link to an article or changelog about it), the repo link and a short description. the repo has to be public with an open source license

## shipping

every time someone ships its a new ship on the same project. a ship has:

- a demo that meets hq's rules for its type (docs section 5), so a video alone or "build it from source" doesnt count for software. for hardware photos or a video of it working
- at least one screenshot. has to be an image, hq doesnt take gifs or videos
- for software their hackatime project name(s). dont let them type their hours, we read them. only hours after launch count
- for hardware their journal link, and if its the design review or the final ship. the design review also needs the bom total in $
- the ai checkbox and what they used it for
- an optional "anything else" box

if they ship an update to something thats already approved, only the hours since the last approved ship count

## reviewing

a ship starts as pending, then its approved, approved with hours cut, sent back or rejected. sent back just means they fix it and ship again

first someone does a quick check: theres a readme, the repo is public with a license, the demo opens, the screenshot is a real image and hackatime or the journal is linked. they tick all of it and pass it on, or send it back with a note. they cant approve anything. this way unfinished ships bounce fast and reviewers only get ones that are ready

then the real review. the reviewer puts in the approved hours, the tier (1-4), notes for the person (needed unless its a plain approve) and can flag fraud. theres also internal notes only staff see, for stuff like "check their hackatime next time". never show those to the person

rolls are approved hours times the tier rate. tier 1 is 4.5, tier 2 is 5, tier 3 is 6.5, tier 4 is 7.5. hackatime already counts ai time as 1/3 so you dont have to do anything for that, reviewers can still cut more if its mostly ai

dont let a review through if:

- its your own project
- the hours went up. they can only go down from what hackatime or the journal says, and cutting them needs a reason
- the repo is already in unified or on another project here and the reviewer didnt tick that they checked it

opening a ship claims it. everyone else sees who has it and cant submit a review for it, and the claim goes away a few minutes after you leave (forge pings while the page is open and drops it after 5 min). check it again when someone hits submit, not just when they open it. forge only shows the name so two people can still review the same thing, we should actually block it

we said reviews happen within 3 days, so sort the queue oldest first, show how long each one has waited and make it red after 3 days. at the top show how many are waiting, the oldest wait, how many get approved and how long reviews take on average

if someone disagrees with a review someone else looks at it and thats final, a "second look" flag is enough for that. when a review is done wipey should dm them the result and the notes

## hardware

when the design review gets approved the design hours turn into rolls like any other ship. then they can turn rolls into parts money in the shop (see shop). if they get the money and never finish nothing happens. the final ship works like any other ship

## rolls

pls keep a ledger (who, how much, why, which ship) and not just one number per person, so we can always see where rolls came from. the shop spends from it later

save the amount when the ship gets approved and dont recalculate old rows if the rates change. only admin can add or take away rolls by hand and it needs a reason. when the shop takes rolls lock their balance first so two orders at the same time cant spend the same rolls twice

## shop

alex runs it (fulfillment). the items and prices come from his shopkeeper tab in bts. 1 roll is about $1. the tables are already in the db from pr 6 (shop_items, shop_item_prices, shop_snapshots, shop_orders)

- an item has a name, description, picture and a price per region (us, eu, uk, in, ca, au, everywhere else). no price for a region means it cant be bought there. their region comes from their address country
- an item can have options: variants they have to pick one of (paperback or hardcover, which size) and add-ons they can tick (a charging dock). each one can add rolls on top of the price, the same in every region, and the order keeps a copy of what they picked so editing the item later doesnt change it. parts money cant have options
- alex turns items on and off himself, thats how the week 1 / week 2 / week 3 drops work. every change makes a new snapshot so old orders keep the price they paid
- grants (laptop, fairphone, pc, domain, ai credits) are $10 each and stackable, so they pick how many. that also covers addons like a ram upgrade
- physical stuff needs an address. start from the one they gave when they shipped and let them change it for the order. only fulfillment and admin see it
- only ysws eligible people can order, and only with rolls they have

ordering: lock their balance, take the rolls with a shop_order row in the ledger, then save the order as pending. they can cancel it themselves while its pending. alex gets a queue oldest first, sends it and marks it fulfilled with a tracking link or a note. if he cancels or rejects it the rolls go back as a shop_refund row with the reason. wipey dms them when their order changes

parts money: a hardware project with an approved design review can turn rolls into parts money, 1 roll = $1, up to the approved bom total minus the parts money they already got for that project. its a shop item like the rest, but the order also saves which project its for (add project_id to shop_orders). alex sends it as an hcb grant

## sending stuff to hq

hq counts projects in the unified ysws db but we dont write to it ourselves. sophia makes us an airtable base from hq's template (asked her already). when a ship gets approved we add a row to the "YSWS Project Submission" table, then someone else on the team checks it and ticks "Automation - Submit to Unified YSWS" and hq copies it over. they spot check rows and fine programs for bad ones so it has to be right

what goes in the row: Code URL, Playable URL, First Name, Last Name, Email, Description, Screenshot, Address (Line 1), Address (Line 2), City, State / Province, Country, ZIP / Postal Code, Birthday, GitHub Username, Optional - Override Hours Spent, and the hours justification (hackatime project names and dates, their hackatime id, and how the ai time was counted)

updates get their own row with only the new hours. save the airtable record id on the ship

hours can only count for one ysws, so before approving check the repo isnt already in unified. forge does that with a read only token bc its where most of their fines came from

battletown wrote a good guide for the airtable part: https://github.com/hackclub/battletown/blob/main/docs/unified-airtable-setup.md

hq's rules: https://hackclub.gitbook.io/ysws-project-submission-guidelines/BLBRN8LIfoCZhFV6oMNR

## who can do what

roles are in team_members and someone can have more than one:

- support: helps in #unenshittify-help and can do the quick check
- reviewer: the quick check and real reviews
- fraud: the quick check, and hiding fraud or test projects
- fulfillment: alex. sends parts money and the shop orders
- log: sees everything staff did
- team: adds people and changes roles, but only hands out roles they have themselves. cant hand out admin, cant change an admins roles and cant change their own
- admin: everything, and the only ones who can hand out admin

so someone can get one thing (like the log or fraud) without full admin

addresses and birthdays only show for fulfillment and admin, reviewers dont need them

## log

every time staff does something save a row: who, what, which ship or person, when, and the details (like the hours before and after). the timeline on the staff project page comes from this, and later a reviewer leaderboard can too. forge calls it audit_events

## database

something like users, projects, ships, rolls_ledger, review_claims and audit_events. reuse team_members for roles and add fulfillment to the role enum

## not for season 1

teams (everythings solo anyway), a public gallery of projects, and the bigger forge stuff like a queue per tier, a pitch step on the site (tier 4 pitches stay in slack), streaks or ai checks everywhere
