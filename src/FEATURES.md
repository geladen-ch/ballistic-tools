# geladen.ch ballistics — features as of 2026-12-26 18:37 CET, v271 release 4.7.10
(updated from time to time, check the [release history](#/release-history) for the very latests and greatest)

geladen.ch ballistics is a client-side external ballistics suite — trajectory integration, hit-probability analysis, BC and drag-curve tools, a field range solver, a guided truing session, and a photo-based rifle precision calculator, plus your saved rifles, bullets, and locations, all running entirely in the browser with nothing ever sent to a server. Below is a quick bullet-point inventory of what each tool does. Items marked **★** are things you don't typically get in commodity ballistic solvers.

## Whole-app traits

- ★ Free as in freedom (AGPL-3.0, open source) — and free as in beer: no subscription, no account/registration, no paywalled "premium" tier. Every feature above is just... in the app. There is no upsell to a "deluxe pro elite" edition; this is that edition
- ★ 100% client-side — no server, no telemetry, no data collection ever. The one optional exception is Online weather (off by default, see below), which contacts public weather services directly from your device when you switch it on
- Works fully offline once loaded; installable as a PWA on desktop and mobile
- All personal data (rifles, bullets, locations, precision projects) lives only in local browser storage, with explicit JSON backup/restore for every library, plus an optional device-to-device Backup & Sync (see below)
- Mixed metric/imperial units, per measurement kind
- Language: English, Français, Русский, Deutsch, Italiano
- Show/hide individual built-in libraries and drag models
- Three themes, including two high-contrast modes for outdoor use

## Ballistic Engine

Shared numerical core behind Trajectory, Range Solver, Guns' comparison chart, Hit Probability, and Truing Session — not tied to any one tool.

- RK4 numerical integration for trajectory computation, not a coarser Euler/Heun-style stepper
- ★ Optional 4DOF Modified Point Mass stepper alongside the standard 3DOF point-mass model
- ★ Spin drift, three ways (picked in Settings): **Off**; **Simple** — Litz's well-established empirical formula; or **Advanced** — McCoy's own gyroscopic-lift equations run through the 4DOF stepper, physically derived rather than curve-fit, with a length-to-caliber transverse-MOI fit calibrated against Lapua 6DOF data (replacing McCoy's book's one-size-fits-all .308"/168gr SMK constant). Falls back automatically (Advanced → Simple → Off) when a bullet lacks the data a mode needs
- ★ Live gyroscopic stability (Sg) via Miller's Twist Rule, with an altitude/density correction Miller's original formula doesn't have — Sg reflects the atmosphere you're actually shooting in, not just a factory-spec number
- Muzzle velocity vs. powder temperature modeling, instead of one fixed MV
- ★ Directly measured Cd-Mach drag tables as a drop-in alternative to BC + a standard drag model, per bullet
- ★ Inclined shots get proper atmosphere along the whole flight, not just a tilted line of sight — pressure, temperature, air density and speed of sound are recomputed at every integration step from the bullet's own current altitude (muzzle altitude plus how far up or down it's actually flown), not held fixed at the muzzle's reading
- ★ Trued cartridges: a BC correction stored on a cartridge (the *BC gain factor*, from a Truing Session or typed in by hand) is used by every tool that computes a trajectory, including cartridges that borrow their zero from another one
- ★ Earth effects, each switched on in Settings and off by default: Coriolis (horizontal, from the latitude) and Eötvös (vertical, which also needs the target's bearing from true north), plus local gravity (WGS84 normal gravity at the latitude and altitude) instead of a fixed constant

## Trajectory

- Full drop/windage/velocity/time-of-flight table
- Toggleable columns, signed elevation clicks matching how you'd actually dial a scope
- Incline/decline (line-of-sight angle) shot support
- CSV export/clipboard copy with configurable field/decimal separator
- ★ Chart isn't fixed to drop — plot any one of drop, windage, elevation/windage correction (clicks, mrad, or MOA), velocity, time of flight, Mach, energy, or the spin drift, Coriolis and Eötvös shares of the correction (also as table and CSV columns) against range, independently zoomable/pannable, SVG export
- ★ Trajectory info panel: zero angle, plus the apex of the arc (peak height and the distance it occurs at)
- ★ Max point blank range — given a target height and where you aim on it (center or bottom edge), solves the farthest zero distance that keeps the whole trajectory inside the target, with the elevation (clicks and absolute) that zero requires
- ★ Danger zone columns and chart — for any zero distance, how far before and after it the trajectory stays within the target, plotted as a band across a range of zero distances rather than a single number
- Optional zero-range override scoped to this tool's own calculations only — never touches the zero range configured in Guns, and respects a cartridge zeroed off another cartridge's ballistics

## Hit Probability

- ★ Deterministic analytical solve, not Monte Carlo sampling — error-function integration over rectangular zones, and Gauss–Legendre quadrature over circular rings, gongs and silhouette profiles (never an equal-area-square stand-in for a circle), so results are exact and instant rather than a simulated approximation
- ★ Full uncertainty budget: muzzle velocity SD, bench precision, shooter skill, shooting position, sights (open iron, diopter, optics), range/temperature/pressure/wind estimation error, all decomposed per-source in the results
- ★ Spotter-corrected shot scenario — models a called sighting shot canceling systematic offset, distinct residual error from a cold single shot
- Moving-target support (lateral speed + estimation error)
- Battle-zero (rifle zeroed for a different range than the target)
- ★ 21 built-in target types to solve against, not just a generic hit/miss zone — ISSF 300m, CH 300m B4/B10, CH field targets E/F/G/H/K, CH NTTC score, USSR №4/№5/№8, IPSC Target/Popper (plus mini variants), Killer Tubby, El Intendente, circle gong, rectangle plate, 2×2m square — each with its own scoring zones, so results include a real score, not just a hit probability
- ★ Per-zone probability, score %, dispersion cloud + 95% ellipse illustration, SVG export
- ★ Shooter-skill, position and rifle presets checked against the shot statistics of the 2026 Swiss federal shooting festival (ESF), including a dedicated Swiss ordnance rifle preset
- ★ Full auto: one burst (short, long or suppressive) for assault rifles, light MGs, a general-purpose MG and a mounted MG. The dispersion patterns come from the Soviet small-arms firing tables. It gives the chance of at least one hit, the expected hits per zone and the distribution of hit counts

## Range Solver

- Single-range field tool: elevation/windage/TOF/velocity/energy, live recompute, no Calculate button
- Distraction-free UI built for arm's-length/sunlight reading, keeps the screen awake while open
- ★ Saved shooting locations with a range card (every target at a location, solved at once)
- ★ Targets picked visually off a photo taken from the firing point — tap a pin on the photo instead of dialing range/angle by hand
- ★ Measure the line-of-sight angle with the phone's camera and sensors. With Coriolis on, it also reads the target's azimuth (the compass corrected with the World Magnetic Model)
- ★ Scope view shows the target behind your reticle, at the aiming point and to scale for its range and the magnification, with a shape of its own for each saved target
- ★ Hit probability right in the scope view — first shot and spotter-corrected second shot, from the cartridge's own precision and your typical condition errors — with a zoom onto the target and its 95% dispersion ellipses
- Optional hit probability element on the Fire! pane: target with its 95% ellipses under a grid in your click unit, first shot and spotter-corrected shot
- Installable as its own home-screen icon, separate from the main app

## Online weather (optional, off by default)

Trajectory and Range Solver can fill in temperature, pressure and humidity from nearby official weather stations instead of you typing them in. Free public services, no account or key; nothing is requested unless you press the button, and with the feature off no weather service is contacted.

- ★ Real conditions at your own altitude: several nearby stations combined with weights that account for distance, height difference and how the stations are spread around you (a station that disagrees with its neighbours is left out), moved to your height and brought forward to the present moment, with the temperature correction scaled by the reported cloud cover
- ★ Station details show exactly where the values come from: each station's weight and report, the cloud cover used, and why any station was left out; works offline from the last result

## Truing Session

*Experimental:* tested on many simulated range days, little real-world use yet.

- ★ A dedicated session, not a collection of stray shots: the tool plans which targets to shoot and how many rounds at each, grades the expected result A to D before the first shot, and walks you from the near target to the far one, telling you what to dial before every string of up to three rounds
- ★ Keeps the possible causes of a miss apart — muzzle velocity, BC, zero, scope click value, distance and slope to the target — instead of lumping them into one fudge factor. When two can't be told apart, it says so; a mis-ranged target, an unrecorded slope or a "confirmed" zero the shots contradict is flagged, not blamed on the BC
- ★ Recommends only what physics and the shots positively confirm: every finding comes with its size and confidence, a BC correction is offered only for a grade A or B session with at least five chronographed shots on the day, and an implausibly large result is shown but never saved. Without a chronograph you get corrected scope settings and a zero check, but no BC correction
- Saved as a *BC gain factor* on the cartridge (the bullet's published data stays untouched) and used by Trajectory, Range Solver and Hit Probability; a later session refines it
- Supersonic flight only; the number-crunching runs in the background

## Guns (rifle/bullet/cartridge/scope library)

- One active configuration shared across Trajectory, Hit Probability, Range Solver, Truing Session
- Built-in libraries: Geladen's own; Lapua Cd (radar-measured); Hornady Reverse (with bullet lengths cross-referenced from JBM's published bullet data), Berger Reverse, Sierra Reverse, and Lapua Reverse (all reverse-engineered from Hornady's own 4DOF calculator output); Berger Published BC (weight, diameter, OAL, and G7 — or G1 where Berger publishes no G7 — as published on Berger's own site); Swiss P (reverse-engineered from published tables)
- Bullet pickers (custom entry and Arsenal alike) sorted by real caliber, then library, then manufacturer + name, with your own bullets listed ahead of the built-in libraries
- ★ Side-by-side trajectory comparison of two saved rifle+load configs on one chart — same full column choice as Trajectory's own chart, not just drop
- Local-only storage (nothing ever leaves the browser), JSON backup/restore with per-item conflict resolution
- ★ Zero with one cartridge (practice ammo, say), stay correct with all the others sharing the rifle — each recipient cartridge borrows its elevation solve from a designated donor's ballistics instead of assuming it was zeroed on its own
- ★ Each cartridge can remember a BC correction (the *BC gain factor*) and the weather you zeroed it in, and every tool that uses the cartridge takes both into account
- Scopes with their real optics — field of view at both ends of the zoom (the actual low magnification worked out from it), SFP calibration zoom, turret click unit and values — each offered with one or more reticles.
- Built-in scope library: 50 scopes from 9 makers (S&B, Nightforce, Leupold, Sig Sauer, Steiner, Tangent Theta, Zeiss, Element, Trijicon), each with its matching reticles (41 built-in reticles) drawn from the manufacturers' sheets

## Backup & Sync

- ★ Replicate your Arsenal, Locations, and Rifle Precision libraries between your own devices — no account, and no cloud service of ours: it just reads and writes a small backup file in a folder your existing cloud provider (iCloud Drive, OneDrive, Google Drive, Dropbox, etc.) already keeps in sync
- Chromium: connects to that folder directly, syncing manually on demand or automatically every few minutes and whenever you return to the tab; Firefox/Safari/iOS: a manual file-picker/share-sheet round trip stands in for the same merge, since those browsers can't keep a folder connected
- ★ Revision-based merge resolves what it safely can on its own; genuine conflicts land in a pending-review queue that names the library and device each side came from, so you pick "keep mine" or "take theirs" per item instead of guessing from a bare record name
- ★ Local Change History — every recent edit or deletion across those three libraries, whether made on this device or merged in from another, can be reviewed and reverted independently of sync
- Per-device naming, last-synced status per peer device, and clock-skew warnings when a peer's timestamps look wrong enough to make automatic resolution unsafe
- ★ Retire a device from any browser — even one that can't delete files (Firefox, Safari, iOS): a clock-free tombstone makes every other device ignore its stale backup, and a Chromium device removes it
- Cleans up after itself — unused photo files are pruned after a 30-day grace period (with consistency checks that stop the pass rather than delete on a doubt), duplicate backup files from one device count once, photos are written crash-safely and verified against their content hash, and a durable, rotated sync log survives restarts
- Still experimental — the feature says so up front, and nudges you to export your existing libraries before turning it on

## BC Tools

- **BC Calculation** — back out a BC from measured velocity loss or time of flight over a known distance, instead of trusting a published number
- **BC Conversion** — convert a BC between standard drag models at a chosen reference velocity
- ★ **Multiple BC** — turn 2–5 manufacturer-published BC values (each valid over its own speed band) into a bullet-specific Cd-Mach curve, with draggable segment borders on the chart, plus the "optimal compromise" single BC per model
- ★ **Labrabaco NG** — parses raw Labradar chronograph track exports (.zip of per-shot millisecond-resolution velocity data), auto-fits a BC per shot, with signal-quality and outlier-rejection filters and per-track manual include/exclude; the averaged BC ships with its own 95% confidence interval (± N%, via a small-sample Student-t multiplier), so you can see how much the surviving tracks actually agree

## Cd–Mach Curve

- ★ Builds a bullet's own Cd-vs-Mach drag curve from a pasted distance/velocity table (Doppler or multi-chronograph data), solved segment by segment — not assumed to follow a standard G1/G7 shape
- Handles sparse or dense tables; flags segments the solver couldn't use
- Interpolated + raw per-segment result tables, CSV export
- Chart overlays scaled G1/G7 reference curves for a visual sanity check
- One-click save straight into Arsenal as a bullet's drag data

## Rifle Precision Calculator

- ★ Measures real rifle precision from phone photos of paper targets — no chronograph or rangefinder needed, just a photo and a known-length reference for scale calibration
- Projects → Targets → Groups data model; ★ pools every usable group across every usable target in a project into one combined statistical report (correctly re-centered per group's own point of aim)
- ★ Full precision statistics: confidence interval on σ, R50/R95/R99 radii (with confidence interval on R95), expected 5- and 10-shot group size (ES5x/ES10x), not just a raw extreme-spread number
- ★ "Confidence-o-meter" — rates how trustworthy a given sample size's result actually is, baked into the exported image
- Configurable diagram: grid overlay, true-bore-scale impacts, 1-MOA reference circle, hit-probability circle
- PNG group-overview export, CSV raw-shot export, SVG report export
- Feeds precision data directly into Hit Probability

## Reticle Designer

- ★ Intuitive drag-and-drop reticle drawing in mrad or MOA, for FFP, SFP or fixed-magnification scopes: lines, dots, thinning bars, circles, horseshoes, chevrons, numbers, BDC marks and imported SVG shapes, with a grid, snapping and illumination
- Start from scratch or copy any built-in or saved reticle and edit it
- Saved to the Arsenal, where your scopes can list it and the Range Solver's scope view draws it at any magnification

## Unit Conversion (helper tool)

A secondary, no-frills utility, not one of the main ballistics tools above.

- Seven live-linked converter groups — angle, range, length, speed, mass, temperature, pressure — modern and archaic units side by side, type into any field and every other unit in the group updates at once
