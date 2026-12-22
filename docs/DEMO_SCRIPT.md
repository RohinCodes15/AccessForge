# AccessForge AI — 2-Minute Demo Script

**Target length:** 2:00 (~275 spoken words at a calm pace)

> **Presenter note:** If presenting on the live site (`https://accessforge-zeta.vercel.app`) before city street networks are imported into the live database, use the city pages for DC and Seattle barrier maps and switch to the built-in "Two-barrier corridor" network (or a local instance with an imported city database) for the planner and route comparison steps.

## 0:00–0:20 — Hook & The Problem
- **On screen:** AccessForge home page with the city chooser.
- **Say:** "A sidewalk is only accessible if the whole route works. Most cities rank repairs one barrier at a time—so a tight budget can fix a curb ramp while another broken block right around the corner still blocks the trip. AccessForge AI scores sidewalk repairs as a group on a connected street network, so communities can fund the fixes that actually open complete routes."

## 0:20–0:45 — City Picker & Barrier Map
- **On screen:** Select **Washington, DC** or **Seattle** from the home page, pan the barrier map, click one pin to show its source badge, and scroll the paired accessible list.
- **Say:** "Starting from our city-first home page, we support Washington, DC, Seattle, and Fremont. DC and Seattle load real crowdsourced Project Sidewalk barrier exports, while Fremont uses an OpenStreetMap fallback for cities without a dedicated dataset. Every barrier shows its source and license, and every map has a keyboard-accessible list right beside it."

## 0:45–1:20 — Repair Planner, Dollar Budget & Equity Weighting
- **On screen:** Open **Planner**, slide the modeled US dollar budget slider, and toggle **Equity weighting** to show the selected repair set update on the map.
- **Say:** "In the repair planner, budgets are now in modeled US dollars based on public unit-cost benchmarks rather than abstract points. As we move the dollar slider, the engine chooses a coordinated set of repairs that unlocks the most reachable destinations together—using exact search on small networks and a deadline-limited greedy solver on larger ones. We can also turn on equity weighting to prioritize repairs near essential everyday services."

## 1:20–1:45 — Before-and-After Route Analysis
- **On screen:** Select start and end points to run route analysis and highlight the before-and-after wheelchair route comparison.
- **Say:** "To make the impact concrete, route analysis snaps start and end points onto the same street network snapshot and compares the wheelchair route before and after the planned repairs—showing exactly which blocked trips become passable under that budget."

## 1:45–2:00 — Privacy-First Reporting & Close
- **On screen:** Briefly open **Report** to show the photo upload option and return to the disclaimer footer / What's New link.
- **Say:** "Residents can also submit photo reports—with location metadata stripped on both the device and server so only reviewers can view images. Everything is clearly labeled as a modeled planning estimate, turning open data into transparent, actionable sidewalk repair plans."
