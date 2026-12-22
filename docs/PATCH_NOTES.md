# What's New — December 2026

AccessForge helps communities map sidewalk barriers and choose the combination of repairs that opens the most accessible routes within a budget.

> AccessForge outputs are modeled planning estimates. They are not official ADA inspections, contractor bids, or safe-route guarantees.

## What's new

- **City-first home page:** Start right from the home page by picking or searching for Washington, DC, Seattle, or Fremont.
- **Real barrier maps with clear sources:** Explore imported accessibility barriers in Washington, DC and Seattle with source badges, plus an OpenStreetMap-based fallback for Fremont. Every map is paired with an accessible list.
- **Repair planner in modeled US dollars:** Adjust a dollar budget slider on the map to compare sidewalk repair sets using public unit-cost benchmarks instead of abstract repair units.
- **Optional equity weighting:** Turn on equity weighting in the planner to favor repairs that open routes near priority everyday services.
- **Real-street route comparisons:** Pick start and end points to compare wheelchair routes on real streets before and after a planned set of repairs.
- **Privacy-first photo reporting:** Attach a photo when reporting a barrier. Location metadata is stripped on both your device and the server, and only reviewers can view uploaded photos. An optional on-device assistant can suggest a barrier type and severity.

## Why it matters

- **Whole trips, not isolated fixes:** A sidewalk is only usable when every block along it is passable. Ranking barriers one at a time can spend a tight budget on fixes that still leave a route blocked one corner away. Evaluating repairs as a group shows which combinations actually unlock complete trips.
- **Transparent estimates:** Showing the data source and license on every barrier—and pricing repairs in modeled dollars—makes it clear what comes from crowdsourced labels, municipal open data, or map-tag estimates.
- **Built for everyone:** Pairing every map with a keyboard-accessible list ensures residents and planners do not have to rely on a visual map alone.

## What still doesn't work

- **Only three cities are supported so far:** You can explore Washington, DC, Seattle, and Fremont, but arbitrary city lookup is not built yet.
- **Live city plans and street routes need a loaded database:** On the live website, city-level plans and real-street route checks do not load yet because the live database still needs each city's street network imported. The example two-barrier corridor network still works.
- **Fremont's live map is empty on the deployed page:** Fremont's fallback barriers are inferred from OpenStreetMap tags rather than field-verified and are not yet imported onto the live Fremont city page.
- **On-device photo suggestions are often wrong:** The optional barrier type and severity suggestion is experimental and should always be checked before submitting.
- **No city partnerships or measured field outcomes yet:** AccessForge is an independent project, and repair statuses reflect reviewer records rather than official city work orders.
