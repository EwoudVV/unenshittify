<!--
	the docs page (/docs) is made from this file. write it like the google doc:
	- **bold** shows up as a pink highlighter, *italic* as a wavy underline
	- every line that starts with "## " starts a new section. sections are numbered in order
	- "section 4" anywhere in the text links to the 4th section by itself,
	  and #unenshittify / #unenshittify-help link to the slack channels
	- leave an empty line between paragraphs, or they join into one
-->

This document answers four primary things: Can I do this, what do I make, what do I get, and what do I have to do.

## About

Apps and gadgets keep getting worse on purpose. Build an open source version that doesn’t, and get rolls for every hour you put in.

The name comes from **enshittification**, [Cory Doctorow](https://pluralistic.net/2023/01/21/potemkin-ai/)’s word for when something gets worse on purpose once people are stuck with it.

**You build an open source replacement**, software or hardware, and earn rolls for every approved hour. Spend them in the shop, or on parts for your project.

**Season 1 runs for 6 weeks**, from January 2 to February 13, 2027.

**Meet Wipey**, our mascot: a roll of toilet paper drawn by httperry. Wipey is also the Slack bot that turns your questions in #unenshittify-help into tickets.

## AI policy

**AI in hardware design is not allowed**, and AI-made designs will get rejected. This is because you don't learn anything, and mistakes cost money. However, using AI to look things up or for debugging is allowed, it just can’t design something for you.

**Autorouters are also not allowed**. Some EDAs have a built-in autorouter, which is _not_ allowed.

**Using AI to write firmware/software is okay, as long as it is declared**. It counts for ⅓ of your time. (Meaning: if your agent coded for 3 hours, you would get credited 1 hour for it).

**What declaring AI means**: tick the checkbox if you used AI, and say what you used it for. _**Undeclared AI usage is considered fraud, and the project gets rejected.**_

**Journals and readmes must be written by you**. Even if English is not your first language, or if you are not good at it, human-written text is better than AI.

**Mostly or fully AI-generated software projects can be approved**, but like every other project, it has to show quality. If it’s AI slop, with minimal effort shown, it won’t get approved.

## Rules

What “enshittified” means: **something made worse on purpose for the gain of profit**: paywalls, ads, lock-in, DRM, bricked devices, unrepairable parts. Not just bad, but bad on purpose.

What counts: **A new app, tool, device, or firmware that replaces the original**. Clients and frontends that strip out the bad parts count too.

**What doesn’t count**: self hosting something that already exists, small forks or reskins, or pull requests to someone else’s project.

It must **do the main thing that the original does**.

Anyone should be able to **follow your readme, get it running, and do the main thing**.

Your project must be licensed under any open source OSI license (or an open hardware license like CERN-OHL for hardware). Copyleft like gpl and agpl are encouraged.

Shipping means a **public repo and readme** with: **what it replaces, what got worse** (link a source: like an article or changelog), **what it does, how to install or build it**, and a picture or a demo.

**It has to be yours: no copying someone else’s work**. Credit libraries used. Forks are ok if you make something meaningful and significant on top, but only your own hours count.

Hardware projects **must have a schematic, pcb, cad, and bom in the repo, including pictures of the designs and renders.**

**Solo projects only**, because one person per project keeps reviews simple and fair.

You can **ship as many projects as you want**, each one shipped and reviewed on its own.

You must be **aged between 13 and 18** (the standard for all yswses)

**Hours only count from launch day.** If you started a project before the launch of unenshittify, only hours spent after count when shipped.

## Hours

Anything you type (software, firmware, readmes, etc.) **must be tracked in hackatime**

Everything else, **make one journal entry per work session**, with Lapse ([lapse.hackclub.com](http://lapse.hackclub.com)) being optional.

A journal entry: Date of work done, hours spent, what you did and why, what broke and how you fixed it, with pictures.

Each journal must include **at least 2 pictures, and more for longer sessions:**

| hours     | pictures |
| :-------- | :------- |
| 1 or less | 2        |
| 2         | 3        |
| 3-4       | 4        |
| 5-6       | 5        |
| 7-9       | 6        |
| 10-12     | 7        |
| 13-16     | 8        |
| 17-20     | 9        |

A function of this, for funsies: `P(h) = max(2, ⌈2√h⌉)`

A **minimum of 200 chars per journal** (excluding spaces)

Be **technical and detailed** in your journals!

**Anything you actively do for your project counts for hours.**

Hours for projects can **only count for one ysws**, no double dipping. If you have a previous project that was rejected or approved for another ysws, you **cannot reship it here** or for any other ysws.

## Software

Make your project, track it in Hackatime, and ship it with a readme so that anyone can follow.

**What counts**: Apps, web apps, desktop and command line tools, browser extensions, clients and frontends, custom firmware for a preexisting device

**All of it has to be tracked in Hackatime**

Your replacement project **cannot do the for-profit things that the original does**: no ads, tracking, paywalls, lock-in. The whole point is that you create projects free from enshittified features

If your project stores people’s data, they **should be able to easily export it**, and what exactly is saved is told to the user

**Ways to demo your project** (required):

- **Web app**: a public link that stays up, not behind a login (or give a demo login)
- **Desktop app**: a GitHub release with an installer or executable, or a release on an app store or package manager
- **Command line tool**: a package (like on PyPI, crates.io or npm), or an executable in a release
- **Browser extension**: published on the Chrome or Firefox store
- **Mobile app**: a store or test release, or a signed APK with install steps (a video only if none of those work)
- **Self hosted app**: a one command install, or a public demo
- **Custom firmware**: a release with the firmware and how to flash it, plus a video of it working on the device

**A demo video alone doesn’t count** for software, and neither does building from source. You can still add a video to show it off.

If it needs a server, **host it on Nest** (free) <https://hackclub.app/>, so reviewers and other people can try it

**What reviewers check**: that the readme has everything, passes all tests from section 3, and hackatime lines up with your commits

Tier levels for software:

- **Tier 1**: a small experiment, like a script that exports your data out of a locked app
- **Tier 2**: smaller, like a browser extension that strips out the enshittified parts
- **Tier 3**: substantial, a few parts working together, like a client with its own backend
- **Tier 4**: a very big project, polished and complete, your own core. For example, a notes app with sync, an ebook library that lets you keep your own books

## Hardware

Design it, get it reviewed, turn your rolls into parts money, build it, and ship it.

1. Design: make **schematics** (the wiring of the project, if doing a pcb), **pcb** (the circuit board, drawing the traces), **cad** (3d design), **bom** (bill of materials, the stuff you need to make your project)

   You **must include a bom** either as a .csv file at the root of your repo, or as a table in your readme.

2. Design review: **a reviewer looks at your project** and the contents of it and makes one of three decisions:

   1. **Approve**: your project is complete, makes sense, and is ready to build
   2. **Send back:** something fixable, like something in your project is missing, journals not detailed enough
   3. **Reject:** your project is low effort and low quality, substantial AI usage, frauded hours

3. Parts money: turn your rolls into parts:

   1. Your design hours **earn rolls at your project’s tier** (see the tiers section).
   2. Turn **rolls into parts money**: 1 roll = $1. Only turn what your bom needs, with shipping and tax (customs aren’t covered). The rest stay rolls for the shop. For example, 20 design hours at tier 2 = 100 rolls. With a $70 bom, you get $70 for parts and keep 30 rolls.
   3. Parts money is **paid out on an hcb card**. If you get it and never ship, nothing happens, because it paid for real design hours.

4. Build: **order your parts and build it**. Make a journal entry for every work session (see section 4). Build hours earn rolls too.

5. Ship: **everything goes in your repo** (schematic, pcb, cad, bom, firmware), with photos or a video of it working. Then it gets reviewed like any other project (see section 7).

**Parts money is only for parts**: get the cheapest parts and manufacturing that work. No spare tools or software licenses. Card purchases are checked.

## Shipping and review

Ship your project, get it reviewed within 3 days, and your approved hours turn into rolls at your tier.

**To ship your project**, send in:

- Your repo link
- A demo (see section 5), or photos or a video of your hardware
- A cover image: a screenshot or photo of your project
- Your Hackatime project, or your journal for hardware
- The AI checkbox (see section 2)

**What reviewers check**: that your readme has everything, your project follows the rules in section 3, and your hours look real.

**Your project gets one of four decisions:**

1. **Approve**: your hours count, and turn into rolls at your tier
2. **Approve with hours cut**: some hours don’t count, and the reviewer always tells you why
3. **Send back**: something is missing or broken. Fix it and ship again, as many times as you need
4. **Reject**: the project doesn’t count here (see section 3), or the hours were frauded

**The reviewer also picks your tier** (see section 8).

**If you disagree with a review**, reply to it or DM duck. Someone else on the team takes a second look, and that decision is final.

**Fraud**: faked Hackatime time goes to HQ’s fraud squad. Copying someone else’s project or hiding AI use gets your project rejected.

**Stuck, or have a question?** Ask in #unenshittify-help. Wipey, our Slack bot, turns your message into a ticket so the team can answer.

## Rolls and tiers

Every approved hour earns rolls. How many you get depends on your project’s tier. One roll is roughly $1.

The tiers 1-4:

| Tier | Rolls per hour | What it is                                                                                                         |
| :--- | :------------- | :----------------------------------------------------------------------------------------------------------------- |
| 1    | 4.5            | Small experiments                                                                                                  |
| 2    | 5              | A smaller project                                                                                                  |
| 3    | 6.5            | Substantial, several parts working together                                                                        |
| 4    | 7.5            | An ambitious, polished project, could become an actual product. Pitch it in #unenshittify-pitches before you do it |

**The reviewer picks the tier**

Good work should pay more, **quality projects are better**

Spend rolls in the shop, and/or budget for your project

A shopkeeper runs the shop and sends the parts money

## Ideas

Real things that got worse on purpose, and what you could build instead:

- **YouTube blocks ad blockers** (Oct 2023, [TechCrunch](https://techcrunch.com/2023/11/01/youtube-is-now-cracking-down-on-ad-blockers-globally/)): an ad-free YouTube client
- **Snapchat caps free Memories at 5GB** (Sep 2025, [Snap](https://newsroom.snap.com/snap-memory-storage)): a photo backup app you own
- **HP printers reject other brands’ ink** after an update (Mar 2023, [Gizmodo](https://gizmodo.com/hp-printers-drm-update-block-third-party-ink-1850211997)): hardware or firmware that works with any ink
- **Evernote cuts its free plan to 50 notes** (Dec 2023, [TechCrunch](https://techcrunch.com/2023/11/29/its-official-evernote-will-restrict-free-users-to-50-notes)): a notes app that lets you export everything
- **Kindle drops USB downloads** for your books (Feb 2025, [Android Authority](https://www.androidauthority.com/kindle-download-tool-3526576/)): an ebook library you keep
- **Spotify bricks the Car Thing** (Dec 2024, [9to5Google](https://9to5google.com/2024/12/09/spotify-officially-kills-car-thing-remaining-units-no-longer-work/)): custom firmware so it works again

Know another one? **Post it in #unenshittify.**

## FAQ

**Who can join?** Anyone aged 13 to 18.

**When does it start?** January 2, 2027. It runs for 6 weeks, until February 13. [RSVP](/#in) to hear first.

**Can I use AI?** For code, yes, as long as you declare it. It counts for a third of your time. Not for hardware design (see section 2).

**Can I work with friends?** No, every project is solo.

**Can I keep working on an old project?** Yes, but only hours after launch count. A project you already shipped to another ysws can’t be shipped here.

**Isn’t this just Cloudfall?** No. Cloudfall was about running your own versions of paid services. Here you build the replacement yourself, hardware and repair projects count, and it has to be good enough that someone could switch to it.

**Does my project have to be gpl?** No, any OSI license works (or CERN-OHL for hardware). Copyleft licenses like gpl are encouraged, not required.

**Do I need 2 hours per journal?** No. Each journal needs at least 2 pictures, and more for longer sessions (see section 4).

**Can I use AI for my pcb?** No. AI can help you learn or debug, but it can’t design your schematic, pcb or cad (see section 2).

**Does a frontend or client count?** Yes, if it strips out the bad part, like an ad-free client. Small forks and reskins don’t count (see section 3).

**Which tier will I get?** The reviewer picks it when you ship. If you’re going for tier 4, pitch it in #unenshittify-pitches first (see section 8).

**Still stuck?** Ask in #unenshittify-help.
