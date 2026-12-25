# AccessForge AI — 3-Minute Demo Script

**Target length:** 3:00 (~430 spoken words at a calm pace)

> **Before you record or present:**
> - Run the app locally with the API connected (`docs/DEPLOYMENT.md` §2) so Chicago's trip story, live budget changes, the **Prioritize repairs near clinics, transit stops, and schools** toggle, any-city OpenStreetMap estimates, plain-English route questions on `/routes`, and photo reporting on `/report` all respond in real time.
> - Keep the modeled-estimate disclaimers visible on screen. Never describe outputs as official ADA inspections, contractor bids, or safe-route guarantees.

---

## 0:00–0:55 — Opening on Chicago's Trip Story & Repairs

- **On screen:**
  1. Open `/city/chicago` and scroll to **"A wheelchair trip to a Chicago clinic"** (Census block to Ruth M. Rothstein CORE Center). Start on **Today** (blocked within 800 m; 1,195 m / ~20 min detour), then click **After planned repairs** (open at 475 m / ~8 min; 719 m and ~12 min saved).
  2. Pan Chicago's 671 Project Sidewalk barriers (clicking one pin to show its CC0 1.0 source badge and paired accessible list), then open `/planner` for **Chicago, IL** and slide the modeled US dollar budget slider toward **\$10,000**.
- **Say:**
  > "In December 2026, a federal judge rejected Chicago's bid to dismiss a sidewalk accessibility class action, ruling that city sidewalks are a public service covered by the ADA. A sidewalk only works if the whole route works—and you can see why right here on Chicago's page.
  >
  > This modeled wheelchair trip from a residential Census block to the Ruth M. Rothstein CORE Center is blocked within 800 meters today, forcing a 1,195-meter, 20-minute detour. Toggle *After planned repairs*, and the trip opens at 475 meters—about 8 minutes, saving 719 meters and 12 minutes. Across Chicago's 671 crowdsourced Project Sidewalk barriers, our planner prices repairs in modeled US dollars from published municipal benchmarks and chooses repairs as a connected group, lighting up the combination that opens the most complete trips."

---

## 0:55–1:35 — Any-City Search & the Equity Toggle

- **On screen:**
  1. Show the home page city search covering all eight Project Sidewalk cities plus Fremont, then type another US city (for example, **Austin, TX** or **Denver, CO**) to run an on-demand OpenStreetMap estimate (`GET /cities/estimate`), highlighting the `osm_inferred` badge and estimate caveat.
  2. Return to `/planner` and toggle **Prioritize repairs near clinics, transit stops, and schools** off and back on to show the selected repair set update.
- **Say:**
  > "Beyond our eight Project Sidewalk cities, any-city search lets you type another US city to scan a two-kilometer OpenStreetMap box for raised curbs, steps, missing sidewalks, and rough surfaces—clearly labeled as an unverified estimate because volunteer map tags are uneven.
  >
  > Back in the planner, the equity toggle lets communities compare unweighted plans with plans weighted by 50 percent aggregate Census ACS tract need—using zero individual disability data—plus 25 percent clinic proximity and 25 percent transit proximity."

---

## 1:35–2:20 — Plain-English Route Questions

- **On screen:**
  1. Open `/routes` and focus **"Ask about a route"** (noting the `Modeled estimate` badge).
  2. Click or type an example question—such as *"Can I get from Union Station to Northwestern hospital in a wheelchair?"* or *"Can I get from Fremont BART to Washington Health in a wheelchair?"*—and point to the modeled status, recorded barriers, before-and-after repair summary, and snap/coverage caveats.
- **Say:**
  > "Most people don't think in graph nodes—they have a plain-English question: *Can I get from Fremont BART to Washington Health in a wheelchair?*
  >
  > On the Routes page, you can ask that directly. A deterministic browser parser—not a generative LLM guessing streets—resolves the origin, destination, and mobility profile against our covered cities and queries the street-routing engine. It returns the modeled status, lists barriers on or avoided by the route, shows what planned repairs would change, and flags coverage or snap-distance caveats."

---

## 2:20–3:00 — Barrier Photos, Reporting & Close

- **On screen:**
  1. Open `/report`, pin a location, and attach a barrier photo to show the optional on-device suggestion and EXIF/privacy notice.
  2. Point to the disclaimer footer and **What's new** link as you close.
- **Say:**
  > "Finally, open data always has gaps. On the Report page, residents can pin a barrier and attach a photo without an account. Both the browser and server strip all EXIF and GPS metadata, resize the image, and restrict photos to signed-in reviewers—never exposing them publicly. An optional on-device TinyCLIP model can suggest a barrier type, and we publish its measured limits right in the repo: 76 percent accuracy at 60 percent confidence on street-view crops, not phone photos, so a human always checks before submitting.
  >
  > Every cost, equity score, and route in AccessForge is clearly labeled as a modeled planning estimate—turning open data and resident reports into transparent, verifiable sidewalk repair plans."
