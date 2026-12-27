# AccessForge AI: demo video script (about 2:30)

**Record "before" first.** In the Vercel dashboard (project `accessforge` → Deployments), open the production deployment from **25 Nov 2026** (commit `6eeb2f6`). Its URL never changes. If you can't find it, show screenshots of the starting-point README's status table instead.
**Record "after" on** https://accessforge-zeta.vercel.app. Use a 1440-wide browser window and close other tabs.

---

### 0:00–0:20 | The problem
**Screen:** the home page, with the 3D city.
**Say:** "A sidewalk route only works for a wheelchair user if *every* corner is passable. Cities usually fix barriers one at a time, so a budget can fix one ramp while a broken slab a block away still blocks the same trip. AccessForge picks repairs as a *set*: the combination that opens the most complete trips for the money."

### 0:20–0:40 | Before
**Screen:** the 25 Nov deployment. Show the Fremont-only map and the budget slider in "repair units".
**Say:** "This is where we started a week ago: one city, Fremont, with unchecked map data, and a budget in made-up 'repair units'. It worked, but only as a demo."

### 0:40–1:05 | Nine real cities, plus any US city
**Screen:** home → scroll to the city cards and US map → open **Chicago**. Click one barrier pin and show its source badge. Then go back, type a city we don't cover (for example "Austin") and show the **Estimate** page.
**Say:** "Now there are nine cities with about 7,900 real barrier labels from Project Sidewalk, and every pin names its source. Type any other US city and you get an estimate from OpenStreetMap, clearly marked as one."

### 1:05–1:40 | The planner, in real dollars
**Screen:** **Repair planner** with Chicago. Drag the budget slider and point out the repairs lighting up, the 3D intersection building each repair, and the "who this plan reaches" counts. Toggle **equity weighting**.
**Say:** "Budgets are in real dollars now. Every repair is priced from a published benchmark, and the planner links to it. As I move the slider, the engine picks the set that opens the most trips and counts the residents, clinics and transit stops it reaches. Equity weighting favours higher-need neighbourhoods."

### 1:40–2:00 | Proof: before and after, and Ask
**Screen:** **Route analysis**. Click the first example: *"Can I get from Damen & Jackson to the CORE Center in a wheelchair?"*
**Say:** "You can just ask. Today this trip to a clinic is about 1,090 metres in a wheelchair. With the plan's repairs it's 374, under a third of the distance."

### 2:00–2:20 | Report with a photo
**Screen:** **Report a barrier**. Add a photo of a cracked sidewalk, wait for the suggestion, press **Confirm type and severity**, drop the pin. Don't send it.
**Say:** "Residents can report a barrier with a photo. Location data is stripped on the device, and a small model running *on your phone* suggests the type, but nothing is sent until you confirm it."

### 2:20–2:30 | Close
**Screen:** **What's new** page.
**Say:** "One city became nine, repair units became dollars, and a guess became a before-and-after you can check. Everything is labelled as a modeled estimate, and every limit is in our patch notes."

---

**Tips:** Read the script once out loud before recording. If a 3D scene loads slowly, wait a second before you talk. Under 3 minutes is the hard limit.
