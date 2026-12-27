# AccessForge AI: Checkpoint "Unfinished Business" submission

- **Try it:** https://accessforge-zeta.vercel.app (no login, nothing locked)
- **Repository:** https://github.com/RohinCodes15/AccessForge
- **Starting point (last commit before kickoff):** https://github.com/RohinCodes15/AccessForge/commit/6eeb2f6 (25 Nov 2026)
- **Patch notes:** [docs/PATCH_NOTES.md](PATCH_NOTES.md), also at `/whats-new` on the site
- **Demo script:** [docs/DEMO_SCRIPT.md](DEMO_SCRIPT.md)

## What it is and who it's for

Cities have limited money for sidewalk repairs, and they usually rank barriers one at a time: the worst curb ramp first, then the next. But a wheelchair user needs **every** block and corner of a trip to be passable. Fixing one ramp does nothing if a broken slab one block away still blocks the same trip.

AccessForge treats repairs as a **set**. It loads real, crowdsourced barrier data onto a city's real street network, prices every repair in dollars from public benchmarks, and picks the combination that **opens the most complete trips** to clinics, schools, transit and groceries for a given budget. It then shows the proof: the wheelchair route before and after the repairs, and how many residents, clinics and transit stops are newly reachable.

It is for:
- **City staff and council members** deciding what a sidewalk budget should fund first.
- **Disability advocates and residents** who want evidence for which fixes matter most, and a simple way to report a barrier with a photo.
- **Anyone curious about their own city**: search any US city to get an estimate.

Everything is labelled as a **modeled planning estimate**, never an ADA inspection or a safe-route guarantee, and every barrier names its source and licence.

## Where it was at kickoff, and why we stopped

At the starting point (25 Nov), AccessForge worked for **one city, Fremont, CA**. Its barriers were unverified OpenStreetMap tags and test reports, the budget was in abstract "repair units" (0 to 2) instead of dollars, and the map was locked to California. Reporting, reviewing, the optimizer and a pilot dashboard all worked, but only in that small sandbox. Real costs, photos, equity weighting and any second city were on the "not built" list.

We stopped because the next step was a data problem, not a coding one. Making the tool believable meant real barrier data in more cities, real repair prices and real street networks, and that was too much to take on beside school.

## What we built this week

The full list is in the [patch notes](PATCH_NOTES.md). Highlights:

1. **One city became nine, plus any US city.** About 7,900 real Project Sidewalk barrier labels in 8 cities, Seattle open data, and Fremont from OpenStreetMap. Type any other US city and you get an estimate, clearly marked as one.
2. **Real dollars.** Every barrier type is priced from a published benchmark, and the planner links to it. A barrier type with no sourced price is never given a made-up one.
3. **Proof that a plan works.** Before-and-after wheelchair routes on real streets, and counts of the residents, clinics and transit stops each plan reaches. In Chicago, the $10,000 plan cuts a wheelchair trip to the CORE Center clinic from about 1,095 m to 375 m.
4. **Equity weighting.** An optional switch favours repairs in higher-need Census tracts and near clinics and transit, with its formula published.
5. **Ask in plain English.** "Can I get from Damen & Jackson to the CORE Center in a wheelchair?" returns the modeled route.
6. **Photo reports, labelled on your device.** Photo metadata is stripped, a small image model suggests the barrier type and severity, and nothing is sent until you confirm it.
7. **A full redesign** with lit 3D street scenes, keyboard access to every map, colour-contrast tests and reduced-motion support.

**Quality:** 1,140+ web unit tests, 208 browser tests, 202 engine tests and 274 API tests pass. Coverage is 98% for the engine and 86% for the API.

## What we'd do with another week

- **Load street networks into the live database**, so every city plans live at any budget instead of using plans worked out in advance.
- **Test the photo model on real phone photos.** It was measured on street-view crops (76% of types right when confident), and severity is weak.
- **Work with one real city or advocacy group** to check our modeled plans against what's on the ground. We have no partners or field results yet.
- **Count missing sidewalks and unrated barriers** in plans, which are currently shown on the map only.

## AI disclosure

We used AI coding assistants (Claude Code, OpenAI Codex and Google Gemini) to write and review code, tests and docs, working on separate branches that we planned, merged and checked ourselves. The photo feature runs TinyCLIP (an open image model, MIT licence) on the user's device, with a small classifier we trained on Project Sidewalk labels. The Ask feature uses no AI: it reads the question with simple rules.
