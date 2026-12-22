# What's New — December 2026

AccessForge helps communities map sidewalk barriers and choose the combination of repairs that opens the most accessible routes within a budget.

> AccessForge outputs are modeled planning estimates. They are not official ADA inspections, contractor bids, or safe-route guarantees.

## New in December

- **Eight real cities with sidewalk barrier data:** Explore imported Project Sidewalk accessibility barriers across Washington, DC, Seattle, Chicago, St. Louis, Columbus, Paterson, Pittsburgh, and Teaneck—plus an OpenStreetMap-based fallback for Fremont. Each new city focuses on a dense 2 km by 2 km area around hospitals, schools, libraries, and transit.
- **A new look, lit by street lamps:** Every page is redesigned around one idea: a lamp comes on where a repair opens the way. The home page opens on a 3D model of real streets, repairs light up on the map as you move the budget, and every animation becomes an instant change when your device asks for less motion.
- **City-first home page:** Start right from the home page by picking or searching across all nine supported cities.
- **Clear data sources on every barrier:** Every pin and list row displays its data source and license—whether from Project Sidewalk, municipal open data, or OpenStreetMap tags—and every map is paired with a keyboard-accessible list.
- **Repair planner in modeled US dollars:** Adjust a dollar budget slider on the map to compare sidewalk repair sets using public unit-cost benchmarks instead of abstract repair units.
- **Optional equity weighting:** Turn on equity weighting in the planner to favor repairs that open routes near priority everyday services.
- **Real-street route comparisons:** Pick start and end points to compare wheelchair routes on real streets before and after a planned set of repairs.
- **Privacy-first photo reporting:** Attach a photo when reporting a barrier. Location metadata is stripped on both your device and the server, and only reviewers can view uploaded photos. An optional on-device assistant can suggest a barrier type and severity.

## Why it matters

- **Whole trips, not isolated fixes:** A sidewalk is only usable when every block along it is passable. Ranking barriers one at a time can spend a tight budget on fixes that still leave a route blocked one corner away. Evaluating repairs as a group shows which combinations actually unlock complete trips.
- **Real cities, real constraints:** From federal sidewalk lawsuits in Chicago to multi-year repair queues in St. Louis and curb-ramp budgets in Columbus, cities face hard choices about where limited repair dollars go first.
- **Transparent estimates:** Showing the data source and license of every barrier, and pricing repairs in modeled dollars, makes it clear what comes from crowdsourced labels, municipal open data, or map-tag estimates.
- **Built for everyone:** Pairing every map with a keyboard-accessible list ensures residents and planners do not have to rely on a visual map alone.

## What still doesn't work

- **Arbitrary city lookup is not built yet:** You can explore eight real-data cities (Washington, DC, Seattle, Chicago, St. Louis, Columbus, Paterson, Pittsburgh, and Teaneck) plus Fremont's map-tag fallback, but you cannot type in any city in the world yet.
- **Live city plans are limited:** The live database does not hold any city's street network yet. Until it does, Washington, DC, Seattle and Fremont show results that the AccessForge engine worked out ahead of time, with their date. The six newer cities are planned live on a small OpenStreetMap focus area that counts only tagged stairs and raised curbs, not the Project Sidewalk barriers on their maps. None of the six gets a recommended repair yet.
- **Fremont's barriers are read from map tags:** They are inferred from OpenStreetMap tags, and nobody has checked them on site.
- **On-device photo suggestions are often wrong:** The optional barrier type and severity suggestion is experimental and should always be checked before submitting.
- **No city partnerships or measured field outcomes yet:** AccessForge is an independent project, and repair statuses reflect reviewer records rather than official city work orders.
