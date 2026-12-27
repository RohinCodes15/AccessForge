# AccessForge AI — 3-Minute Demo Script

**Target length:** 3:00 (~420 spoken words at a calm pace)

> **Before you record or present:**
> - Run the app locally with the API connected (`docs/DEPLOYMENT.md` §2) so live budget changes, the **Prioritize repairs near clinics, transit stops, and schools** toggle, any-city OpenStreetMap estimates, and `/report` submission all respond in real time.
> - Keep the modeled-estimate disclaimers visible on screen. Never describe outputs as official ADA inspections, contractor bids, or safe-route guarantees.

---

## 0:00–0:55 — Opening on Chicago's Repairs

- **On screen:**
  1. Open `/city/chicago` showing the 2 km × 2 km focus area around Little Italy / UIC and the Illinois Medical District (671 Project Sidewalk barriers). Click one barrier pin to show its source badge (`Project Sidewalk`, CC0 1.0) and scroll the paired keyboard-accessible list.
  2. Switch to `/planner`, select **Chicago, IL**, and drag the modeled US dollar budget slider up toward **\$10,000** so coordinated repairs light up on the map (up to 11 selected repairs in Chicago's saved \$10,000 plan).
  3. Scroll briefly to **Wheelchair route before and after** to show a blocked trip becoming passable under that repair set.
- **Say:**
  > "In December 2026, a federal judge rejected Chicago's bid to dismiss a sidewalk accessibility class action, ruling that city sidewalks are a public service covered by the ADA. The hard part for any city isn't just finding broken concrete—it's deciding which fixes to fund first when budgets are tight. A sidewalk only works if the whole route works. If a city ranks barriers one by one, it can spend thousands on a single corner while another broken ramp one block away still blocks the trip.
  >
  > Here in Chicago's Near West Side and Illinois Medical District, AccessForge loads 671 real crowdsourced barriers from Project Sidewalk, each tagged with its source and license and paired with a keyboard-accessible list. In the planner, we price repairs in modeled US dollars from published municipal benchmarks—not abstract points. As I move the budget slider, AccessForge evaluates repairs as a group on real streets, lighting up the combination of fixes that opens the most complete wheelchair routes—and showing the exact trip before and after."

---

## 0:55–1:40 — Any-City Search

- **On screen:**
  1. Return to the home page city chooser to briefly show all eight Project Sidewalk cities (**Washington, DC**, **Seattle**, **Chicago**, **St. Louis**, **Columbus**, **Paterson**, **Pittsburgh**, and **Teaneck**) plus **Fremont**.
  2. Type another US city without a Project Sidewalk dataset (for example, **Austin, TX** or **Denver, CO**) to trigger the on-demand any-city estimate (`GET /cities/estimate`), showing the `osm_inferred` badge and the 2 km × 2 km estimate notice.
- **Say:**
  > "We built real-data maps for eight Project Sidewalk cities—from Chicago and St. Louis to Columbus, Pittsburgh, and Seattle—plus Fremont. But most US cities don't have a Project Sidewalk dataset yet.
  >
  > With any-city search, you can type another US city, and AccessForge geocodes its center with OpenStreetMap Nominatim and scans a two-kilometer box via Overpass for raised curbs, steps, missing sidewalks, `wheelchair=no` tags, and rough surfaces. Every point is clearly labeled as an OpenStreetMap estimate. We're upfront about the limit: volunteer map tags are uneven, so a quiet map does not mean an accessible street—it's a transparent starting point for local checking."

---

## 1:40–2:20 — The Equity Toggle

- **On screen:**
  1. Return to `/planner` (with the live API running so the switch is active).
  2. Toggle **Prioritize repairs near clinics, transit stops, and schools** off, pause 2 seconds as the chosen repairs and map highlights update, then toggle it back on.
- **Say:**
  > "Next is the equity toggle: *Prioritize repairs near clinics, transit stops, and schools*. When I switch it off and back on, you can see how the recommended repair set shifts.
  >
  > Under the hood, our modeled equity score blends 50 percent aggregate Census ACS 5-Year tract need—lower median household income and higher neighborhood disability share, with zero individual disability data—plus 25 percent proximity to healthcare clinics and 25 percent proximity to transit stops. Because any weighting is a policy choice, we document every formula and limit in `docs/METHODS.md` and let communities compare weighted and unweighted plans side by side."

---

## 2:20–3:00 — The Report & Close

- **On screen:**
  1. Open `/report`. Pin a location on the map, select a barrier type and severity, and show the optional photo upload control (noting EXIF location stripping and the experimental on-device suggestion).
  2. Submit a test report (or show the pending status notice) and end on the footer's modeled-estimate disclaimer and **What's new** link.
- **Say:**
  > "Finally, open data is never complete on its own. On the Report page, any resident can pin a barrier without creating an account. If they attach a photo, location metadata is stripped on both the browser and the server, and only signed-in reviewers can open uploaded photos. An optional on-device model can suggest a barrier type, though we warn users it's experimental and needs a human check.
  >
  > Every report stays pending until a reviewer confirms or rejects it with a written reason in an append-only audit log. Everything in AccessForge is clearly marked as a modeled planning estimate—turning public data and community reports into transparent, defensible sidewalk repair plans."
