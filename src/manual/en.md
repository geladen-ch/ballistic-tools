# geladen.ch ballistics — User Manual

*Peaceful. Precise. Armed.*

geladen.ch ballistics is a client-side external ballistics suite. Everything — trajectory integration, hit-probability analysis, your saved rifles and bullets — runs in your browser. **No data is ever collected or transmitted to a server of ours.** The one optional exception is **Online weather** (off by default), which contacts public weather services directly from your device — see below. The app works offline once loaded, and installs as an app on desktop and mobile (PWA).

This software is provided with no guarantee of fitness for any particular purpose, or whatever — blah blah blah. I tried my best to make it useful (kept myself busy over a rainy weekend), and I believe it's reasonably accurate, but if you find some creative way to misuse a ballistic calculator into hurting yourself, that's on you — who am I to get in the way of natural selection?

This manual covers the fully functional tools — **Trajectory**, **Range Solver**, **Guns**, **Cd–Mach Curve**, **BC Tools**, **Rifle Precision Calculator**, the **Utilities** (**Unit Conversion**, **Reticle Designer**, **Locations & Targets**) and **Settings** — plus **Hit Probability**, usable for its current scenarios but still under active development, and **Truing Session**, marked Experimental — its statistics are validated but it hasn't yet had real-world mileage.

---

## About this manual

This is a short overview — one section per tool, covering what it does and its main controls. Some tools also have their own detailed manual, going deeper into method, edge cases, and, where it applies, the statistics behind the numbers:

- [Arsenal](#/manual/arsenal)
- [Rifle Precision Calculator](#/manual/rifle-precision)
- [Truing Session](#/manual/truing-session)
- [Labrabaco NG](#/manual/bc-labradar)
- [Backup & Sync](#/manual/backup-sync)
- [Reticle Designer](#/manual/reticle-designer)
- [Printable range card](#/manual/printable-card)

More detailed manuals for the other tools are planned.

---

## Installing the app

### Android (Chrome)

Chrome can install this app so it behaves like any other app on your phone — its own icon on the home screen, its own window with no browser bar around it, and it keeps working offline.

- Open the app in Chrome.
- Tap the **⋮** menu (top right) and choose **Install app** (older versions of Chrome call this **Add to Home screen**).
- Confirm. An icon appears on your home screen or in your app drawer, just like any other installed app.

**A separate icon for Range Solver.** Since Range Solver lives inside this same app, you can give it its own icon that jumps straight past the Home page:

- In Chrome, open the app and go into **Range Solver**.
- Open the **⋮** menu again — while Range Solver is open — and choose **Add to Home screen**.
- When Chrome asks for a name, give it something like "Range Solver" so the two icons are easy to tell apart.

Tapping this second icon opens the app directly into Range Solver, skipping Home — handy if that's the only tool you reach for in the field. Both icons currently show the same picture; only the names differ.

### iPhone / iPad (Safari)

This has to be done in **Safari** — other browsers on iPhone (including Chrome) aren't allowed to install apps to the home screen.

- Open the app in Safari.
- Tap the **Share** button (the square with an arrow pointing up, in the bottom toolbar — on iPad it's at the top).
- Scroll down the sheet that appears and tap **Add to Home Screen**.
- Confirm the name (or change it) and tap **Add**, top right.

An icon appears on your home screen, and opens in its own window without Safari's address bar — same as the Android version.

**A separate icon for Range Solver** works the same way: open **Range Solver** inside the app first, then repeat **Share → Add to Home Screen** while that page is open, and give it a distinguishing name like "Range Solver". As on Android, both icons currently show the same picture; only the names differ.

## Trajectory

Bullets don't fly in straight lines, no matter how much you'd like them to. Trajectory tracks the whole flight — drop, wind drift, velocity, time of flight — for your rifle and load (set on **Guns**, below), at every distance you care about.

**Inputs** start with the active rifle and load, shown as a short summary with a **Change** button back to Guns, plus an Atmosphere section, and a couple of settings specific to this table and chart:

- **Max range** / **Range step** — how far, and in what increments, the table is computed.
- **Line-of-sight angle** — incline/decline of the shot, in degrees, positive uphill. Leave at 0 for a flat shot. The zero elevation angle is never affected by it: the rifle is always taken to have been zeroed on the level, in calm air (in the cartridge's zero atmosphere, if you specified one in Guns), so an incline shows up in the corrections instead. On a phone or tablet that reports its tilt, the camera icon next to the field measures the angle for you — see **Camera clinometer** under Utilities below.
- **Atmosphere** — wind, temperature, pressure, humidity and presets. With **Online weather** switched on, **Get weather** fills temperature, pressure and humidity from nearby stations — see **Online weather** below.

**The table** shows one row per distance step, with toggleable columns (drop, windage, elevation/windage corrections in clicks/mrad/MOA, velocity, time of flight, Mach, energy). Elevation correction is signed for how you'd actually dial a scope: a bullet that's dropped below the line of sight shows as a *positive* number of clicks to dial **up**. Three more columns, off by default, show how much of the windage and drop comes from an optional effect, in your angular unit (Settings → Units): **Spin drift** while spin drift is on, **Coriolis** (sideways) while the Coriolis effect is on and a latitude is known, and **Eötvös** (up or down) when the azimuth is known too. Each is offered, in the table and the chart, only while it can be calculated.

You can **download the table as a CSV file**, or **copy it to the clipboard** as CSV — both use exactly the columns currently toggled on, and the field/decimal separator you've set in Settings → CSV export (so it opens correctly in whatever spreadsheet locale you use).

**The chart** plots any one column against range, with its own independent zoom/pan (drag the two range sliders under it — 50 m minimum window). It can be **downloaded as an SVG** file (the small icon above the chart), which carries no dependency on this app to view or edit later.

**Printable card**, the tab next to **Data**, makes a range card for the same rifle and load as a PDF to print: elevations by distance with their neighbouring distances, windage for a reference crosswind, optional spin drift, slope and temperature corrections, the active location's targets and photo, and the rifle's reticle with its BDC ranges and wind holds. A4 and Letter print it on one page, A5 and Half-letter on two. See the [detailed manual](#/manual/printable-card) for every setting and how to read the card.

## Hit Probability

Estimates the probability of hitting a target for a chosen firing scenario, combining your rifle and load with your own shooting precision and the uncertainty in range, temperature, pressure, and wind estimation. **Still under active development** — more scenarios and targets are planned; treat results as indicative, not a certified prediction.

**Rifle & Bullet** shows the same summary as Trajectory — the active configuration set on **Guns**; use **Change** to pick or edit it.

**Uncertainty** sets the size of every error source:

- **Own errors** — muzzle velocity consistency (SD), and either detailed bench-rifle precision + sights + shooter skill + shooting position (which scales the shooter's dispersion only), or a single simplified combined-precision figure (a group size and its convention: ES-5, ES-10, R50, or R99).
- **Condition errors** — distance, temperature, pressure, and wind estimation error; if **Moving target** is checked, also the target's lateral speed and your error in estimating it.

**Save typical** and **Load typical**, below the condition errors, store the condition errors on screen (with the moving target's switch and speed) as your typical ones, and put them back. The Range Solver's scope view computes its hit probability with them. Until you save your own, the typical ones are a laser rangefinder, a pocket thermometer and barometer, good wind estimation and a static target.

**Simulation** sets range, the target, atmosphere (temperature, pressure, altitude, humidity), an optional battle zero (rifle dialed for a different range than the target), and an aiming-point offset.

**Scenarios:**

- **Single shot** — one shot; every own-error and condition-error source applies directly.
- **Spotter-corrected shot** — a sighting shot is fired and its impact is called by a spotter, canceling the systematic offset in expectation; the corrected shot's residual error is its own dispersion plus the imprecision of the spotter's correction. Condition errors don't reappear in the corrected shot, since the spotter's call already accounts for their effect on the sighting shot.

**Targets** — a 40 × 60 cm plate (single hit/miss zone) and the ISSF 300m target (ten scoring rings). More targets are planned.

**Results** show total hit probability, per-zone probability, score as a percentage of maximum, a table of each error source's horizontal/vertical/total contribution, and an illustration of the target with a sample dispersion cloud, mean point of impact, and 95% ellipse — downloadable as SVG.

## Range Solver

A quick single-range solve: dial numbers for one shot, right now, big enough to read at arm's length or in direct sunlight — not a table, not an analysis. Its whole design goal is to show nothing you don't need at the moment of dialing: no header, no chrome beyond a small nav, no numbers you're not about to use.

Opening it replaces the app's normal navigation with its own — **Target**, **Wind**, **Atmosphere**, **Guns** (jumps to Custom/Arsenal; Done brings you back here), and **Exit solver** (always returns to Home). On a phone or tablet that supports it, the screen is kept from sleeping while Range Solver is open, so it won't dim mid-string.

- **Target** — range and line-of-sight angle, entered by hand (the camera icon next to the angle measures it — see **Camera clinometer** under Utilities below), or picked from a saved location's target list — see **Locations & Targets**, also under Utilities.
- **Wind** — speed (large +/− stepper) and direction (the same dial used elsewhere, enlarged here).
- **Atmosphere** — temperature, pressure, altitude, humidity, and presets — the same inputs as Trajectory's, minus wind, which has its own tab here. With **Online weather** switched on, **Get weather** is here too — see **Online weather** below.

**Output** recomputes live as you change any input — no Calculate button. Elevation and windage show as whole clicks, using the active rifle's own click settings from Guns, or in mrad or MOA if you prefer (Settings → **Range solver output**), each with a leading direction indicator: up/down for elevation, left/right for windage. Choose between an arrow glyph or a **+ / −** sign (Settings → **Range Solver output indicators**) — **+** always means dial up or dial right. A small footer line adds time of flight, residual velocity, and residual energy. A summary conditions bar above the readout shows range, wind, and atmosphere at a glance, so you always know what a given elevation/windage was dialed for. If an input is mid-edit (e.g. momentarily empty), the readout shows a plain **—** instead of a stray result.

Uses the same active rifle, cartridge, and bullet as Trajectory and Hit Probability (set on **Guns**) and the same zero — no separate battle-zero override here.

### Scope view

When the active rifle has a scope from the Arsenal (Guns → Arsenal → rifle → Scope), a reticle button appears at the right end of the conditions bar. It shows the rifle's reticle as seen through that scope, above a smaller readout. The setting is remembered.

- **Aiming mark** — the ring is where to put the target. **Hold** shows the full correction held on the reticle, nothing dialed; **Dial elevation** assumes the elevation is on the turret and shows only the windage hold, on the horizontal axis. In **Hold**, thin lines join the mark to both axes, so you can read off the hold on the reticle's hash marks. If the hold lies outside the field of view, an arrow at the edge points towards it. The first button in the bottom-left corner hides or shows the mark and the arrow. Tap the one that is on to switch it off: with neither on, elevation and windage are both on the turrets, and the mark sits at the reticle centre.
- **Target** — the target is drawn behind the reticle, at the aiming point and to scale for its range and the magnification. It is the selected target's own shape (set in **Locations & Targets**), or the default target (Settings → **Default target**). The button in the top-right corner hides or shows it; the setting is remembered.
- **Hit probability** — with the target shown, and when the active cartridge has both a muzzle velocity SD and a precision in the Arsenal, two numbers over the reticle's top-right quadrant: "58/91 %" is a 58 % chance for the first shot and 91 % for a second one after a spotter has called the first (a master spotter, 0.05 mrad median error). They assume the rifle is held or dialed exactly on the solution, your typical condition errors (Hit Probability → **Save typical**) and the cartridge's precision; a precision recorded for the rifle alone gets a marksman shooter, prone with a bipod and looking through high-power optics, on top. A hit is a hit anywhere on the target.
- **Zoom to ellipses** — the button beside the target's draws the first shot's two 95 % ellipses round the aiming point, your own dispersion (purple) and the condition errors (teal), and zooms in so the target and both ellipses fill 90 % of the view. The picture is then no longer bounded by the scope's field of view, so the target shows even where its aiming point lies outside it. While it is on, the magnification is frozen (the ring, pinch, the mouse wheel and zoom to reticle do nothing, and their readouts are hidden), and of the overlays only the wind holds are drawn, on the aiming point's level. The setting is remembered.
- **Zoom ring** — the scale beside or below the reticle sets the magnification, over the scope's actual zoom range, with a bar at every whole magnification. Settings → **Zoom control position in Range Solver scope view** decides where it goes: **Automatic**, the default, puts it below the reticle on a phone in portrait, so the reticle gets the full width, and beside it otherwise; **Hidden** leaves it out, so the reticle gets all the room, and shows the magnification over the reticle's top-left quadrant instead. Drag it, tap it, or use the arrow keys (Page Up / Page Down for whole steps), or pinch the reticle with two fingers or turn the mouse wheel over it; the view always zooms about the reticle centre. A fixed scope has no ring.
- **Second focal plane** — the reticle's subtensions are only true at one magnification. That magnification is highlighted on the ring, and the ring snaps to it when you are within 5 %. Anywhere else, a note shows what the subtensions are worth, and the mark moves to where the hold falls on the reticle at that magnification.
- **Zoom to reticle** — on a fixed scope, a magnifier button in the bottom-right corner enlarges the whole view on top of the scope's own power. It opens at the magnification where the reticle fills the view (5× for a reticle of only thinning bars), and − / + beside it set anything from 1× to 10×, stepping through whole magnifications and that fit; while it is on, a pinch or the mouse wheel over the reticle sets any value in that range. The label above shows the scope's power and the added magnification, e.g. "4× 3.4×"; the last setting is kept per scope until the page is reloaded. The subtensions and the holds are unchanged; only the picture is bigger.
- **BDC range labels** — on a reticle with BDC marks, the second button in the bottom-left corner labels each mark with the range it holds for, computed for the current conditions, line-of-sight angle and head- or tailwind (and for the current magnification on a second focal plane scope). A dot on the mark's level shows where to hold, moved across by spin drift when that is on. Under **Dial elevation**, the centre stands for the target's range, its elevation already on the turret, and each mark below it for that elevation plus its own. Settings → **BDC range display** sets where the ranges go. **Callout**, the default, puts them in a column at the right, each level with its mark and joined to it by a thin line that keeps clear of the other lines, the numbers and the wind holds: from the mark where there is room, otherwise from the end of the mark's row of wind holds. Numbers that would overlap move into a second column, then shrink. **Below** puts each range under its mark. **Upwind** puts it beside the mark, on the side the wind comes from (the right with no crosswind), and leaves out the holds for the opposite wind on that side. Where ranges would still crowd each other, some are left out; zoom in to see them. The setting is remembered.
- **Wind holds** — the third button in the bottom-left corner, offered while the aiming mark or the BDC range labels are shown, adds crosswind holds from either side: a dot for every quarter of a reference wind up to one and a half times it, the reference larger. With the BDC range labels on, they sit on every mark's level beside its hold; otherwise on the aiming mark's level, around a dot for the hold with no crosswind. The reference wind is 4 m/s, 10 mph, 10 km/h or 10 ft/s, after your wind speed unit, and is shown above the buttons while the wind holds are. All three buttons are remembered.
- **Overlay color and shape** — everything drawn over the reticle (the aiming mark, its lines, the arrow, the BDC range labels and the wind holds) is vermillion or blue (Settings → **Reticle overlay color**). **Auto**, the default, uses vermillion, and blue on a reticle lit red or amber. Settings → **Reticle overlay shape** draws the holds as dots, or as upright hashes (the reference wind's longer and thicker), with each hold point a small cross.

### Hit probability

An optional element of the **Fire!** pane, switched on under **Layout**, right after the flight data. It needs the active cartridge's muzzle velocity SD and precision in the Arsenal; without them the Layout dialog lists it under **Not shown** and says why. On one line it shows the target with the first shot's two 95 % ellipses round the aiming point, your own dispersion (purple) and the condition errors (teal), framed so target and ellipses fill 90 % of the view; then the **First shot**'s hit probability and the second shot's **After spotter correction**. The numbers are the scope view's, with the same assumptions (see **Hit probability** under Scope view), and the element works with the scope view off. A grey grid lies over the target in the rifle's click unit: a thick line every whole mrad or MOA, a thin one every half, the two through the aiming point among the thick ones; the key in the corner names the unit. Lines that would crowd each other are left out, the half ones first.

## Online weather

Optional, and off by default. **Get weather** fills in temperature, pressure and humidity from nearby official weather stations instead of typing them. Switch it on under **Settings → Online weather services**.

**What leaves your device.** The app contacts the weather services directly from your device, never through geladen.ch, and only when you press the button; the very first fetch downloads a few megabytes of station lists. The services see which stations are asked for; Bright Sky (German data) also gets your position to within about 50 km. With the feature off, nothing is contacted.

**Getting the weather.** In Trajectory and on Range Solver's Atmosphere tab, enter **Latitude**, **Longitude** and **Altitude above sea level**, or press **Use GPS**, then press **Get weather**. It fills in the three values, switches the preset to **Real conditions**, and the button becomes **Refresh**. The values are an estimate at your altitude, combined from several stations, with less weight for stations that cluster together or sit behind a nearer one, with the temperature brought forward to now (sun-angle model, scaled by the cloud cover reported nearby).

**Refresh** only contacts the services when a new report can exist; before that it just updates the temperature to the present moment. "Next report expected 14:20 (every 10 min)" says when.

**In Range Solver**, an active location with coordinates is used automatically (untick **Use <location> coordinates** to use GPS or typed values). **Save these as coordinates for <location>** stores a different position in the location.

**Station details**, a link under the block after a fetch, shows which stations the values come from and how much each counted, the cloud cover used, the raw reports, each service's status, and notes on known data problems in some countries. Editing the values by hand or choosing a preset hides the link.

**If it doesn't work.** If the services could not be reached, **Check availability** in Settings tests each one. On a slow connection the first fetch in a new area may give up on a large station list; press the button again a minute later. If no station has a recent enough report, nothing is changed.

## Guns

The rifle, cartridge, and bullet used by every tool that needs one — **Trajectory**, **Range Solver**, **Hit Probability** and **Truing Session**. Wherever a tool needs this configuration, it shows a short summary (name, source, muzzle velocity) with a **Change** button that jumps here; whatever you pick or edit applies everywhere and **persists across restarts**.

**Change** routes you to whichever of the two tabs below matches the active rifle's source — **Arsenal** if it's one of your own saved rifles, **Custom** otherwise. On mobile, opening Guns swaps the bottom bar to **Custom** / **Arsenal** / **Done**; on desktop, the side rail swaps the same way. **Done** returns you to whichever tool sent you here.

### Custom

Pick a built-in rifle, one of your own Arsenal rifles, or enter a rifle and bullet entirely by hand — all three options live in the same form. A few fields are worth calling out:

- **Zero range** — the range at which the rifle is sighted in. The engine solves for the launch angle that puts the bullet on the line of sight at this distance; you don't set the angle yourself.
- **Muzzle velocity vs. temperature** — optionally model how a cartridge's muzzle velocity shifts with powder temperature, instead of using one fixed value.
- **Bullet drag** — either a ballistic coefficient (BC) with a standard drag model (G1, G7, and others — see **Settings**), or, for library bullets that have one, a directly measured Cd-Mach table (more accurate, no BC involved).

**Add rifle to arsenal** / **Add bullet to arsenal**, next to the rifle and bullet fields, save the current entry into your own Arsenal library (below) for reuse.

### Arsenal

See the [detailed manual](#/manual/arsenal) for the full reference — every field, the unit rules, and the Rifle Precision integration.

Your own library of rifles, bullets, scopes and reticles, stored only on this device (browser storage) — nothing here ever leaves your browser. It is split into three tabs: **Rifles** (with the comparison and the active rifle), **Bullets**, and **Scopes**, which holds your scopes and the reticles drawn in the **Reticle Designer** (see **Utilities** below). A rifle can name one scope, and one of that scope's reticles: picking the scope copies its click values into the rifle, and gives Range Solver its **Scope view**.

**Built-in libraries.** The app ships with a built-in rifle library and eight built-in bullet libraries — **Geladen's own**, **Lapua Cd** (radar-measured Cd-Mach curves as published by the vendor), **Hornady Reverse Radar** (curves reverse-engineered from Hornady's own 4DOF calculator output), three more reverse-engineered the same way for **Berger**, **Sierra** and **Lapua** bullets, **Berger published BC** (BCs as published on Berger's own website), and **Swiss P** (Cd-Mach curves and optimal supersonic G7 BCs reverse-engineered from Swiss P's own published trajectory tables) — shown alongside anything you add yourself (your own entries are marked with a leading `*`). Each one can be **turned off individually in Settings** if you don't want it cluttering your pickers; your own saved entries are unaffected either way. The Scopes tab also lists built-in scopes and reticles — generic ones, and models from Schmidt & Bender, Horus, FinnAccuracy, Element Optics and Trijicon — next to your own; these are always shown.

**Adding and managing entries.** Add a bullet either from scratch (name, caliber, mass, BC/drag model or a pasted Cd-Mach table) or by copying a built-in one and adjusting it. Add a rifle with its own sight height, zero range, and scope click settings, then attach one or more cartridges to it (each with its own bullet and muzzle velocity). Click a rifle to make it the "Active rifle" shown at the top, with its own cartridges and an Edit button; picking one of those cartridges there is what Done applies as the active configuration used everywhere, once you leave Guns. The manufacturer field autocompletes from every enabled library plus your own Arsenal.

Caliber and manufacturer filters narrow long lists. A bullet or rifle you've edited but not yet exported shows an "Unsaved" badge.

**Saving and loading your library.** Since nothing is on a server, your library is only as safe as your browser's local storage. **Save to file** (per rifle/bullet, or "Save library…" for a multi-select export) writes a JSON file you can back up or move to another device; **Load library…** imports one back, with a per-item choice of how to resolve name conflicts (overwrite, overwrite only if newer, or keep both).

**Comparison.** Mark up to two of your own saved rifle+cartridge configurations "for comparison" (from each rifle's own row). Once two are marked, a Comparison section appears with a shared chart plotting both configurations' trajectories against the same column and range window — useful for judging two loads, or two rifles, against each other directly. Like the Trajectory chart, it has its own zoom/pan and can be **downloaded as an SVG**.

## BC Tools

Calculate a ballistic coefficient from known data, or convert a BC between different models — grouped under one tool with **BC Calculation**, **BC Conversion**, **Multiple BC**, and **Labrabaco NG** tabs, all fully usable today.

**BC Calculation** backs out a ballistic coefficient from a near velocity/range and either a far velocity or a measured time of flight between the two ranges, plus a drag model (G1/G7) and atmosphere. Switch between **Velocity** and **Time of flight** input mode depending on what you measured (e.g. two chronograph readings, versus a single time-of-flight reading over a known distance) — everything else (near velocity, both ranges, drag model, atmosphere) stays the same either way. Useful when you've measured actual velocity loss, or actual time of flight, over a known distance and want the BC that explains it, rather than trusting a published number.

**BC Conversion** converts a ballistic coefficient from one standard drag model to another at a single reference velocity — enter the source model and BC, a velocity representative of the range band you care about, and the destination model; the result updates automatically as any of them changes, no button to press. The conversion is exact at that one velocity and drifts the further your bullet's actual velocity strays from it, since different drag models have differently-shaped curves across the speed range. Both model pickers always list every standard model, regardless of which ones Settings shows or hides elsewhere.

**Multiple BC** turns 2–5 manufacturer-published BC values, each valid over its own speed band, into a bullet-specific Cd-Mach curve — drag the segment borders directly on the chart, or type them into the table below it. Enter mass and caliber (both affect the resulting curve, and the optimal BC values below it, directly — get them right), pick a drag model and speed unit, and the curve/results table update live as you go. The result can be saved straight to Arsenal, downloaded/copied as CSV, or read as a single "optimal compromise" BC per model over the bullet's own supersonic range.

**Labrabaco NG** fits a BC per shot from a Labradar chronograph export — a **.zip** of track files the device writes to its SD card, one per shot, recording velocity roughly every millisecond during flight. See the [detailed manual](#/manual/bc-labradar) for the full method, edge cases, and the statistics behind the numbers. Choose a drag model and atmosphere (no presets here — enter your own station pressure/temperature/humidity directly), then pick the zip; each track is parsed, cleaned of noisy/erroneous points, and fit for a BC automatically. Files in the zip that aren't real tracks (the device's own report or project files, or unrelated stray files) are ignored. Two adjustable filters weed out unreliable tracks before they're averaged together: a **signal quality threshold** (how well a track's cleaned points fit a straight line) and an **outlier rejection** (how far a track's own BC sits from the others') — useful for excluding a track picked up from a nearby shooting lane, or one the radar simply had a bad read on. Click a track's row to see its own velocity-vs-time chart, with kept and discarded points shown separately, and untick a track's checkbox to manually exclude it (or re-tick one the automatic filters rejected) from the averaged result. The point-cleaning and BC-fitting behind all this were calibrated against a corpus of **1,297 real Labradar tracks**, so the noise being corrected for was measured, not assumed.

**Remember:** garbage in = garbage out. Atmosphere is *very* important. If you don't know humidity, put 50%. A Kestrel is good enough (although I wish its thermometer were more precise). "Data pulled through the Internet from some 'nearest meteo station'" is not good enough. Make *very* sure you are using absolute pressure (a.k.a. station pressure), and not some altitude-adjusted one (Kestrel misleadingly uses the term "barometric pressure" to designate pressure adjusted to mean sea level — this is *not* the one we want). Typically, if you are measuring 1000+ hPa at an altitude of 500 m or above (29.5 inHg and 1500 ft for our metric-impaired friends), it probably means either you are reading the wrong pressure value (adjusted instead of absolute/station), or perhaps the End of the World is even closer than expected.

**Remember #2:** Labradar has a setting called "proj. offset"; this defines the expected distance from the muzzle to the side of the radar. Respect it (within -5 cm) — this is important! The offset refers to the distance from the barrel, *not* the distance from the muzzle; keep it in mind if your muzzle is not level with the radar, but slightly in front of, or behind, it.

**Remember #3:** one shot = one shit. You need at least 20 (for decent factory ammo) to even out the errors. Crappy surplus bullets need more shots (count on at least 30), while with high-quality projectiles 10 shots may be enough. Generally, more is better.

## Cd–Mach Curve

Backs out a bullet's own drag curve (Cd vs. Mach) from a measured distance/velocity table — e.g. Doppler radar or multi-chronograph readings — solving for the drag coefficient segment by segment, instead of assuming a standard G1/G7 shape. Works best with a sparse table (chronograph readings every ~100 m or so); dense tables (10–20 m steps) work too, but each row's own rounding error then has more influence on that one segment's result.

**Distance / velocity table** — paste one distance/velocity pair per line (tab, space, or semicolon separated; decimal point or comma both work), at least 3 rows. **Table units** lets you say whether the pasted numbers are **Modern (m, m/s)** or **Archaic (yd, fps)** — independent of your own unit preference, since the source data's units don't have to match what you prefer to see elsewhere in the app.

Below the table: the same mass and caliber fields Arsenal uses, and an independent **Atmosphere** section (defaults to standard sea level) — the solver needs both to fly a synthetic trajectory over each segment and work out what Cd would reproduce the measured velocity drop.

**Compute** produces two tables:

- **Interpolated** — the recovered curve read back at a fixed, dense set of reference Mach numbers; this is the one to use downstream (e.g. saving to Arsenal).
- **Calculated (raw per-segment)** — the underlying per-segment values before interpolation, hidden by default (**Show per-segment (calculated) table**).

Either table can be **downloaded as CSV** or **copied to the clipboard** (Settings → CSV export's field/decimal separator applies here too). A segment the solver couldn't use — velocity didn't decrease, distance didn't increase, or the solve didn't converge — is skipped and listed, without affecting the rest of the table.

**The chart** plots the Calculated points and the Interpolated line, alongside G1 and G7 reference curves scaled to match your bullet's own curve at Mach 2.0 — a quick visual read on how standard, or not, this bullet's drag shape is. Downloadable as SVG, same as Trajectory's chart.

**Save to Arsenal** sends you to Guns → Arsenal's Add bullet form with mass, caliber, and the Cd-Mach table pre-filled — choose **Calculated (raw per-segment)** or **Interpolated (smoothed)** as the source next to the button. Enabled only once a result exists.

## Rifle Precision Calculator

See the [detailed manual](#/manual/rifle-precision) for the full method, edge cases, and the statistics behind the numbers.

Measures real rifle precision from photos of paper targets — no laser rangefinder or fancy gear, just a phone photo of a ruler and your bullet holes. Organizes work as **Projects** (one rifle/load/distance combination) → **Targets** (one photo each) → **Groups** (a point of aim and the shots fired at it) — and pools every usable group across every usable target in a project into one combined precision report.

**Projects.** A project has a name, the distance to target, and the caliber — every target and group inside it is assumed shot at that same distance with that same caliber. **Save to file** / **Save library…** / **Load library…**, at the top and per-project, back up or restore projects the same way Arsenal does for rifles and bullets — nothing here ever leaves your browser.

**Adding a target.** Choose a photo of the target sheet (rotate if needed, then confirm), which opens straight into marking:

- **Calibrate the scale** — tap two points a known distance apart (a ruler laid on the target, or any feature of known length), then type that real-world length. **Done calibrating** moves on; **Recalibrate** revisits it later without losing the existing points.
- **Point of aim** — tap where this group was aimed at.
- **Mark impacts** — tap each bullet hole; keep tapping to add more. Every placed point (calibration, point of aim, impacts) can be dragged to nudge it afterward. **Delete an impact** switches to a mode where tapping a shot's own number removes it.
- A target sheet can hold several **groups** (e.g. more than one 5-shot group printed on the same sheet) — switch between them or start a new one from the group selector. Each group's own line shows its shot count and **ES** (extreme spread — the distance between its two farthest-apart impacts).
- **Save group overview image** downloads a PNG of the currently-active group as marked, cropped to whatever you have zoomed/panned to.

A target needs calibration, a point of aim, and at least one impact to be usable; one missing any of those shows a badge and a hint spelling out exactly what's left.

**The report** ("View report", once at least one target is usable) pools every shot from every usable group and target — each shot measured relative to its own group's point of aim, so groups aimed at different spots on the sheet still combine correctly — into one set of statistics:

- A **results display units** selector (your own configured unit, mrad, or MOA) governs every value in the legend and Numbers table below.
- **Aggregate results** — the pooled scatterplot — and its **Legend** sit side by side. Only the impacts themselves, the point of aim, and the average point of impact are always drawn; everything else is optional.
- The **Numbers** table lists every statistic (confidence interval, average point of impact, standard deviation, R50/R95/R99 — the radius containing 50/95/99% of impacts — R95's own confidence interval, and ES5x/ES10x, the average expected 5- and 10-shot group size) with a **Show on image** checkbox per row that adds it to the diagram, legend, and exported image alike.
- **Image options** — grid overlay (mrad or MOA spacing), impacts drawn to true bore scale, a 1-MOA reference circle, a hit-probability circle driven by a slider, a scale bar, and **Save legend with results image** (on by default) for the SVG export below.
- The **Confidence-o-meter** rates how much a group this size can actually be trusted — few shots and a wide confidence interval land you well below the "bullshit threshold"; enough shots and it climbs toward "Awesome." It's baked into the SVG export too, replacing the plain confidence-interval text.
- **Export CSV** downloads every pooled shot's raw coordinates, in your own preferred units and with each unit named in its column header; the small icon next to Aggregate results **exports the diagram as SVG** — with the legend and confidence gauge included if that checkbox is on.

Every one of these settings — display units, which numbers show on the image, grid, image options, slider position — is remembered and restored the next time you open this report, even after restarting the app.

## Truing Session

*Experimental.* See the [detailed manual](#/manual/truing-session) for when the tool is worth using, what a session can and cannot tell you, and the full model and statistics behind it.

When the rifle and the app disagree, a miss alone does not say why: a wrong muzzle velocity, a wrong BC, a shifted zero, a scope that gives less than its stated click value and a bad wind call can all produce the same miss. This tool plans a short session that tells those causes apart, guides you through shooting it, and reports what it found. When two causes cannot be separated, it says so. It is the last step of setting up a rifle, not the first: chronograph your load, measure the sight height, check your zero and your scope's tracking, and start from a reliable BC before you go truing. If you can measure the BC directly ([Labrabaco NG](#/manual/bc-labradar) or two chronographs in BC Tools), that is usually at least as precise.

It works on the active Arsenal rifle and cartridge and the active shooting location, and runs in three steps:

- **Prepare** — enter the average weather you expect while shooting, not just a reading of the moment: it shapes how the rounds are split between the targets and what you can expect from the session. Use station pressure (not the sea-level pressure a phone gives); without a clear forecast, the standard pressure at the range's altitude will do. Tick the homework you have really done, and set the total number of rounds. The tool picks the best near/far pair from your location's targets, splits the rounds between them, suggests round counts from minimal to deluxe, and grades the plan from A to D before you fire a shot. Before you start, it asks you to range the far target again and, unless the range is declared flat, to measure its angle. The result depends on that distance more than on anything else.
- **Shoot** — the tool walks you out from near to far one step at a time, each step only after the previous one has landed on the backdrop. Before each string of at most three rounds it shows what to dial. You record the come-up that would put the impacts on the point of aim, how well you could read them, the wind you set, and, with a chronograph, each round's velocity. A string you could not see is a normal outcome: the tool steps back and retries. A live readout shows what it has learned so far.
- **Conclude** — a ranked list of findings, each with its size and margin: a drag (BC) correction, a zero correction, corrected come-ups for the distances you shot, the muzzle velocity, and anything the session could not determine. A BC correction is offered only at grade A or B with at least five chronograph readings from the session. Saving it writes a **BC gain factor** to the cartridge (1.00 by default; the bullet's own data is unchanged), which Trajectory, Range Solver and Hit Probability then use.

A chronograph is the most valuable thing you can bring: without one the tool never offers a BC correction, and you get only come-ups and a zero check for the distances you shot. Supersonic flight only.

## Utilities

Small helpers that belong to no single workflow, grouped under their own heading on Home, on the Utilities page and in the menu. On a narrow phone the bottom bar leaves out its Utilities tab when there is no room for it; Home always lists them.

### Unit Conversion

Converts a value between modern and archaic units for angle, range, length, speed, mass, temperature and pressure: edit any field, and every other unit in its group updates immediately.

### Reticle Designer

Draws a rifle scope reticle by drag and drop — for a fixed, first focal plane (FFP) or second focal plane (SFP) scope, in mrad or MOA — and saves it to the Arsenal, where a scope can list it (see §5.9 of the [Arsenal manual](#/manual/arsenal)). The Arsenal's Scopes tab opens it on a new reticle or on the one you chose to edit. See the [detailed manual](#/manual/reticle-designer) for every element, option and limit.

- **Elements** — horizontal and vertical lines, dots, thinning bars, circles, horseshoes, chevrons, numbers, your own SVG shapes, and BDC marks, which Range Solver's scope view labels with ranges. Pick one from the palette and click or drag in the view to place it, then drag it around or fine-tune it in its settings. Every position is measured from the reticle centre.
- **Editing** — mirror or repeat an element, group several and set their shared settings at once, select with a rectangle, and undo or redo with the icons above the view. Snapping shows a live readout while you place.
- **Illumination and magnification** — a reticle can be lit red, amber or green, element by element; the magnification slider shows how it looks at other settings of the reference scope.
- **Insert whole reticle…** copies one of your reticles or a built-in one into the reticle being edited, as a single undo step — a quick start for a variant.
- **Save to arsenal** stores the reticle and keeps you in the Designer, with a short confirmation; with nothing unsaved the button reads **Return to arsenal**. **Discard changes** goes back to the last saved version, and **New reticle** starts over. Manufacturer and model are required to save.

### Locations & Targets

Optional: save a shooting location's targets once — their range and line-of-sight angle, and, if you attach a photo taken from the shooting position, where each one is on it — then pick them straight from the Target tab on later visits instead of dialing range and angle by hand every time. Wind and atmosphere are never part of a saved target, only range, angle, and (with a photo) position.

**Locations & Targets** is a tool of its own under Utilities, and it also opens from Range Solver's Target tab and from the Truing Session, which works on the active location's targets. **Done** takes you back to wherever you opened it from. The rest of this section starts from Range Solver's Target tab.

The Target tab's own **Locations & Targets** row shows the active location's name (nothing, if you're not using one), a dropdown of its targets, and up to three icons:

- A photo-frame icon, **Pick target from photo** (only shown once the active location has a photo attached) — opens that photo full-screen; tap any already-placed target's pin to select it immediately, or a chip (stacked top-left) for one that hasn't been placed on the photo yet. Nothing changes until you tap one.
- A sync icon, **Update this target with the current range/angle** — appears once the range/angle currently dialed no longer matches the selected target's own saved values (e.g. you nudged range by hand after picking it). Updates the saved target to match what's currently dialed.
- **Manage locations** — opens the Locations & Targets library itself (below). **Done** there returns you to this tab.

Picking a target (dropdown, photo, or chip) copies its range and angle into the Target tab as a one-time, free edit, not a live link — you can still nudge the dialed numbers afterward without touching the saved target (that's what the sync icon above is for, if you want to keep it in sync).

**Managing locations.** The library screen splits your locations into **Current location** (whichever one is active, or **No location — single target, manual entry** if none is) and **Known locations** (everything else). Tapping a Known location activates it — moves it to Current and scrolls there — without leaving this screen. Only the current location shows **Edit** and its target list; every location, current or known, shows **Backup to file** and **Delete**. **Backup library to file…** / **Load backup from file…**, at the top, back up or restore the whole library at once, the same way Arsenal does for rifles and bullets.

A location has a name, an optional altitude (if set, activating the location fills in the Atmosphere tab with the standard atmosphere at that altitude and 50% humidity — but only if you haven't already changed atmosphere values yourself this session), and an optional photo. It can also have a latitude and longitude (decimal degrees; pasting "47.37, 8.54" into either box fills both; a position needs both numbers, and exactly 0, 0 is refused; **Use GPS** fills both from the device, and the altitude too when the device reports one) — Range Solver uses them for **Online weather**. Its targets each have a name (optional — defaults to "Target 1", "Target 2", etc.), notes, range, and line-of-sight angle. A target can also have a shape, picked from the **Hit Probability** targets (a circle gong and a rectangle plate take their own size), which Range Solver's scope view draws; **Default** uses the one from Settings → **Default target**.

**Target order.** Once a location has two or more targets, **Order in Range Solver**, above its target list, chooses how Range Solver lists them: **By distance** (nearest first, the default) or **As listed here** (the order of the list on this screen). The same order sets the printable card's T1, T2 … labels and which target is selected when the location is activated. To reorder, drag a target by the grip at the left of its row, or focus the grip and press the up or down arrow key; dragging near the top or bottom of the screen scrolls the page. The list can be arranged while the location is still set to **By distance**, and switched once it is ready. New targets are added at the end. An unnamed target is numbered by its place in this list, so "Target 3" moved to the top becomes "Target 1". Reordering waits while an edit form is open.

**Placing a target on the photo.** Once a location has a photo, each of its targets gets a **Place it** button (in its row, and inside its own edit form) that opens the photo full-screen for that one target: tap or drag to position its pin, drag empty space to pan, pinch (or the nav bar's own **Zoom in** / **Zoom out** buttons) to zoom. Every other already-placed target on the same photo shows as a small dot labeled with its name, range, and angle, so you can place the new one relative to them. **Clear pin** removes the placement; **Done** saves it and returns to the library. A target not yet placed on the photo (on a location that has one) shows a **Not placed** badge in its row as a reminder.

**Target direction.** While Settings → **Coriolis effect** is on, a target also has an optional **Azimuth**: its direction from true north, in degrees, for the vertical part of that effect. Type it in, or measure it together with the angle with the camera clinometer. Range Solver shows it under range and angle, and the Truing Session asks for it in its target check.

### Camera clinometer

On a phone or tablet whose motion sensors report tilt, a camera icon (**Measure the angle with the camera**) sits next to every line-of-sight angle field: in Trajectory, in Range Solver's Target tab, in a location's target form, and in the Truing Session's far-target check and re-checks. It opens the rear camera full-screen, with a crosshair on the optical axis and the live angle to 0.1°. Put the crosshair on the target, hold still until it says steady, and tap **Confirm**; the angle shows large for two seconds and goes into the field. Zoom with the buttons or by pinching. Without camera access the angle is still measured; only aiming is harder.

Uncalibrated, a reading can be off by a degree or more. **Calibrate**, once per phone, takes two pairs of readings: the phone standing upright on its bottom edge on a firm surface, then turned half a turn, hands off; then a sharp, distant target sighted with the phone upright, and again upside down. The calibration is stored on this device only; **Reset calibration** clears it.

While Settings → **Coriolis effect** is on, the clinometer also reads the phone's compass and shows the direction the camera points in as **Azimuth**, corrected from magnetic to true north for your position (the active location's, or the one entered for the online weather; without a position it is shown as magnetic). **Confirm** fills in the azimuth together with the angle. Keep the phone away from steel and magnets: the compass is much less precise than the tilt, but a few degrees hardly change the effect. A phone without a compass measures the angle only.

## Settings

- **Language** — English, Français, Русский, Deutsch, Italiano.
- **Units** — one preferred unit per measurement kind (velocity, wind speed, distance, small lengths, altitude, temperature, pressure, angular dispersion, energy), mixed metric/imperial freely; applies everywhere that measurement appears.
- **Built-in libraries** — show/hide the built-in rifle library and each of the eight built-in bullet libraries individually (see **Guns** above).
- **Ballistic models** — show/hide individual standard drag models (G1, G7, ...) from every drag-model picker in the app, to declutter it down to the ones you actually use. A model you hide stays available wherever it's already selected (a manually entered bullet, a library bullet's own model) — hiding it only affects future choices, never an existing one. At least one model must always stay visible.
- **Theme** — pick from three illustrated thumbnails, applied everywhere immediately: **Dark color** (the default), **High contrast light** (a white background with black text, for maximum visibility in direct sunlight), and **High contrast dark** (a black background with maximum-contrast text and colors, for when you need the screen brightness turned up to see it outdoors and want to save battery while doing it).
- **Impact color** — the color every drawn bullet impact uses, picked from five swatches. It applies to Hit Probability's simulated impacts and to the Rifle Precision Calculator's own marked ones alike — on the photo while marking, in the group overview PNG, and in the precision report's diagram, legend and SVG export. The white/dark edge around each impact is deliberately fixed: it's what keeps the dot's outline visible against target artwork or a photo, whichever color you pick.
- **Range Solver output indicators** — whether Range Solver's elevation/windage readout shows a direction arrow or a **+ / −** sign (see **Range Solver** above).
- **Range solver output** — whether Range Solver gives elevation and windage in **Clicks** (the default, after the active rifle's own click values), in mrad or in MOA.
- **Target label visibility** — how target names show when you pick a target from a location's photo: always, hidden near the pointer with the closest target shown, or hidden until tapped (tap again to select). Hiding near the pointer needs a mouse.
- **Zoom control position in Range Solver scope view** — where Range Solver's scope view puts its zoom ring: **Automatic** (below the reticle on a phone in portrait, beside it otherwise), always beside, always below, or **Hidden** (no ring: zoom with a two-finger pinch or the mouse wheel, the magnification shown over the reticle in the overlay colour). The Printable card's scope view always places its ring automatically.
- **Reticle overlay color**, **Reticle overlay shape**, **BDC range display** — how the scope view draws over the reticle (see **Scope view** above).
- **Default target** — the target Range Solver's scope view draws for a range entered by hand, and for every saved target without a shape of its own. CH field 'G' until you pick another.
- **Interface scale** — enlarges the whole interface, from 100 % to 200 %.
- **Wind direction dial appearance** — **Clock** or **Clean**, for the wind direction dial wherever it appears.
- **Spin drift calculation** — how (or whether) horizontal drift caused by the bullet's own gyroscopic spin is factored into windage, in Trajectory, Range Solver, and Arsenal:
  - **Off** (the default) — windage reflects wind only.
  - **Simple (Litz)** — Bryan Litz's well-established empirical formula.
  - **Advanced (McCoy 4-DOF)** — a full 4-degree-of-freedom physics model, built from the bullet's own mass, caliber, length, and twist rate.

  Either method falls back automatically (Advanced → Simple → Off) when the active bullet is missing the data it needs. **Account for spin drift when zeroing**, shown once a method is chosen, shifts the rifle's own horizontal aim so its zero already absorbs the drift by the zero range — the same thing dialing a scope's windage turret would do for you at the range.
- **Coriolis effect (Earth's rotation)** — off by default. The Earth turns under the bullet in flight: shots drift right in the northern hemisphere (left in the southern), and a shot fired east lands slightly high, one fired west slightly low — each about 0.1 mrad at 1000 m. Applied in Trajectory, Range Solver and the Truing Session, never in Hit Probability or on the printable card. The latitude comes from the active location's coordinates, otherwise from your position (the one entered for the online weather; with online weather off, the same latitude and longitude boxes with **Use GPS** appear instead, in Trajectory as a **Geographic position** block of their own, in Range Solver in the Atmosphere tab). The east–west part also needs the target's **Azimuth**. Without a latitude the effect is left out. The rifle's zero never includes it.
- **Local gravity** — off by default. Uses the gravity at the shot's latitude and altitude instead of the standard value: weakest at the equator, strongest at the poles, practically the standard value in central Europe (up to about 0.05 mrad at long range). Applied in Trajectory and Range Solver, with the same latitude as the Coriolis effect; never in the Truing Session, Hit Probability or on the printable card.
- **CSV export** — the field separator (comma/semicolon/tab) and decimal separator (dot/comma) used by Trajectory's CSV download and clipboard copy. Pick whichever pair your spreadsheet software expects.
- **Online weather services** — off by default (see **Online weather**). Switched on, it shows the **Search radius** (default 150 km), the **Maximum report age** (default 90 min), **Combine nearby stations** (off: nearest station only), **Bring temperature forward to now**, and one **Auto / Off** choice per service (Auto: used where the service covers your area, paused for 3 hours after repeated failures). Each Auto service shows whether it was reachable at the last check (kept 30 minutes or until the app restarts); **Check availability** repeats the check, and switching a service to Auto checks it at once. If no service set to Auto is reachable, Settings says the feature is unusable and the tools hide **Get weather**. **Clear weather cache** deletes the downloaded station lists and the saved last result.
- **Backup & Sync** — experimental, off by default. Keeps your Arsenal, Locations, and Rifle Precision libraries in sync across your own devices through a cloud-synced folder you already have (OneDrive, Google Drive, NextCloud, ...) — no account with this app, nothing sent to any server of mine. See the [detailed manual](#/manual/backup-sync) for how to set it up, and its very real Chrome-only limitations.
- **Notify me about application updates** — on by default: tells you when the app has been updated.
- **Show Troubleshooting pane on Home page** — off by default: adds a pane to Home that downloads diagnostic information about the app's startup and caching, and can rebuild the offline cache — useful when reporting a problem.
