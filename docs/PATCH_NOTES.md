# AccessForge AI: Patch Notes, v2.0 ("Unfinished Business" week, 21–27 Dec 2026)

**Starting point:** commit [`6eeb2f6`](https://github.com/RohinCodes15/AccessForge/commit/6eeb2f6) (25 Nov 2026), the last commit before kickoff.
**Live site:** https://accessforge-zeta.vercel.app

AccessForge helps a community decide **which sidewalk repairs to fund first**. A route only works for a wheelchair user if every block and corner on it is passable, so AccessForge picks repairs as a group, choosing the set that opens the most complete trips for the money.

> Everything AccessForge shows is a **modeled planning estimate**. It is not an ADA inspection, a contractor bid or a guarantee that a route is safe. AccessForge is independent and has no partnership with any city.

---

## Before and after, in one table

| | Before (25 Nov) | After (this week) |
|---|---|---|
| Cities | 1: Fremont, CA, with the map locked to California | **9 cities with data**, plus an **estimate for any US city** from OpenStreetMap |
| Barrier data | Fremont map tags, nobody had checked them, plus test reports | **About 7,900 real barrier labels** from Project Sidewalk (CC0) in 8 cities, Seattle open data, and OpenStreetMap for Fremont. Each one names its source and licence |
| Repair budget | Abstract "repair units" from 0 to 2 | **US dollars**, each barrier type priced from a public cost benchmark that the planner links to |
| What a plan tells you | Which repairs to fund | Which repairs to fund, **how many residents, clinics and transit stops it newly reaches**, and the wheelchair route **before and after** on real streets |
| Fairness | Not built | **Optional equity weighting**, and maps coloured by a modeled equity score |
| Reporting a barrier | Text and a map pin | **Photo** (metadata stripped), **labelled on your device** by a small image model, which you then confirm |
| Asking about a trip | Not built | Type a question like *"Can I get from Damen & Jackson to the CORE Center in a wheelchair?"* |
| Look | First-version UI | Redesigned: a light "Civic Daylight" theme with lit **3D street scenes** on every page, and a still picture where 3D is unavailable |
| Accessibility | Map plus list | Same, plus full keyboard use of maps, menu, search and reports, contrast tests on every colour pair, and reduced-motion support everywhere |

---

## Added

- **Eight new real-data cities.** Washington DC, Seattle, Chicago, St. Louis, Columbus, Paterson, Pittsburgh and Teaneck load crowdsourced barrier labels from [Project Sidewalk](https://projectsidewalk.org). The six newest each cover a 2 km × 2 km area around hospitals, schools, libraries and transit.
- **Any US city, as an estimate.** Type a city the site does not have and AccessForge builds a rough map from OpenStreetMap tags on a page clearly marked **Estimate**. If one OpenStreetMap server fails, it tries a second.
- **Dollar budgets.** The planner slider is in US dollars. Curb ramps, broken or lifted panels, poles, signs, plants and other obstacles each get a price from a published benchmark, and the planner links to that benchmark. Barrier types with no sourced price are never funded and never get a made-up cost.
- **"Who this plan reaches."** Every plan counts the residents, clinics and transit stops that become newly reachable by wheelchair.
- **Before-and-after routes on real streets.** Choose a start and an end by clicking, from the keyboard or from a list. AccessForge draws both wheelchair routes and gives their distance, the barriers avoided and the barriers still in the way.
- **Equity weighting.** One switch favours repairs in higher-need Census tracts (measured by income and disability rates) and near clinics and transit. City maps can also be coloured by this modeled equity score. Its weights are stated defaults, not a formula any community has agreed on.
- **Ask a route question.** On `/routes`, type a plain-English question and AccessForge finds the two places and answers with the route. The question is read by simple rules on your device. No AI service is called.
- **Photo reports with on-device labelling.** Take or choose a photo. The browser redraws it, which removes location and all other metadata, and a small image model (TinyCLIP, MIT) **running on your device** suggests the barrier type and severity. The form stays empty until you **confirm** the suggestion or choose your own, so a wrong guess is never sent unseen. Your receipt links to the new report on the map.
- **3D intersection for the chosen repairs.** Next to the budget, a low-poly street corner builds each selected repair in place and labels its cost, type and price source.
- **Chicago trip story.** The Chicago page follows one real trip to the Ruth M. Rothstein CORE Center clinic. With the $10,000 plan, the wheelchair route drops from about 1,195 m to 475 m.
- **City cards and a US coverage map** on the home page, with each city's label count and the share of its streets that have been mapped.
- **Shareable city reports.** Each city's $10,000 plan is available as a web page that lists every cost source.

## Changed

- **Complete redesign.** Every page now uses one design system ("Civic Daylight": paper background, white cards, deep-green actions) with dark, lamp-lit 3D street scenes beside page titles. A street lamp switches on wherever a repair opens the way.
- **The home page starts with a city.** Pick or search a city first, then explore its map.
- **Plans count only real blockers.** Barriers rated 3 or higher block a route in the model. Temporary labels, such as construction or a parked car, never enter a plan.
- **"Pending" is now "Unverified"** everywhere, which is what it actually means.
- **Honest data labels.** When a city's live database is offline, the planner and routes pages show plans the engine worked out in advance, with their date, and say so on the page.

## Fixed

- The map could zoom out to the whole world while you scrolled the page. The mouse wheel now scrolls the page, and Ctrl or ⌘ plus the wheel zooms the map.
- The opening fly-over could not be stopped and sometimes left the city half loaded. It now stops when you touch the map, and it has a **Skip animation** button.
- Cities with thousands of barriers (Teaneck has about 2,600) froze the map for seconds. Markers are now grouped and drawn only when in view.
- The Fremont map showed only 56 of its 132 barriers.
- On phones, map hints said "click", controls were cut off on the narrowest screens, and the photo suggestion covered the photo it asked you to check.
- Keyboard focus was lost when a city estimate failed or was retried, and when photo labels arrived.
- The API build broke because the engine was listed twice in `requirements.txt`.
- The example questions in the Ask box named places outside the data areas, so all three failed on the live site. They now use places inside the data areas, checked against the live API, and asking about DC, Seattle or Fremont explains why those cities can't answer yet.

## Known limits (honest list)

- **Plans are precomputed.** The live database does not hold street networks yet, so every city's repairs are worked out in advance for budgets up to $10,000. The six newer cities compare any trip inside their 2 km area. DC, Seattle and Fremont offer the listed trips only.
- **Estimated cities are rough.** They come from OpenStreetMap tags, which nobody has checked on site.
- **The photo model is often wrong on phone photos.** It got 76% of types right on its test set when it was confident, but that set was street-view crops, not phone photos, and severity is weak (45% right). Always check its suggestion before you send.
- **Missing sidewalks and unrated barriers stay on the map** but do not change a plan.
- **No city partners or field results yet.** Repair statuses are reviewer records, not city work orders.
