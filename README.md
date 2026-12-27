# JAT Time Clock

A GPS time clock for field crews, built first for an electrical contractor. Crew clock in and out on their phones, the app records where the phone is at each punch, and the office gets timesheets that are ready for payroll.

**Live demo:** https://cptnope.github.io/JAT-Time-Clock/

Open it on a phone to see the crew side, or on a computer to see the office side. The "Demo view" switch in the menu moves between the two.

## What the demo does

**Crew (phone)**

- Clock in and clock out with one button.
- Location is required. If the phone will not share its location, the punch is refused and the person can send the office a note instead. There is no switch to turn it off.
- A plain-language notice the first time someone clocks in: location is recorded at clock in and clock out, and not in between.
- A note on any punch, and "Request a change" on any day (wrong time, forgot to clock out, missed punch).
- My hours for the pay week.

**Office (computer or phone)**

- Today: who is on the clock, a map of where each person punched around the job site, and which punches were off site.
- Timesheets: weekly (hours per day, total, regular, overtime, flags) and daily (in, out, hours, location, notes), with CSV export for payroll.
- One person's week: every punch with its distance from the site, GPS accuracy and a map link.
- Requests: approve or deny time changes. Approving updates the timesheet and keeps the original time on record.
- Job sites: add a site where you are standing. A punch counts as on site within the site's radius.
- Settings: pay week start, overtime threshold, unpaid lunch, on-site radius.

It installs to the home screen (Add to Home Screen) and opens without signal.

## How the demo data works

There is no server yet. The 20-person crew and their punches are generated in the browser from the calendar, so the demo always has current data. Anything you do yourself (your own punches, requests, approvals, settings, added sites) is saved in that browser only, in `localStorage`. "Reset this device's demo data" in Settings clears it.

## What is not built yet

- Accounts and sign-in (the demo lets you pick who you are).
- A server and database, so the office sees crew punches from other phones.
- Payroll integrations (QuickBooks, Gusto, ADP). CSV export is the stand-in.
- Native apps. A web app can require location at each punch; it cannot track in the background between punches.

## Files

```
index.html              page shell
css/app.css             all styles
js/data.js              sample data, saved state, pay maths
js/views.js             screens
js/app.js               routing, location, dialogs, export
sw.js                   offline cache
manifest.webmanifest    install metadata
fonts/                  DM Sans (SIL Open Font License, see fonts/OFL.txt)
vendor/leaflet/         Leaflet map library (BSD 2-Clause, see vendor/leaflet/LICENSE)
vendor/maplibre/        MapLibre GL and its Leaflet plugin (BSD 3-Clause and ISC, licenses alongside)
map-style.json          dark map style
icons/                  app icons
```

No build step. Serve the folder over HTTPS (location only works on HTTPS or localhost):

```
python3 -m http.server 8000
```

## Maps

Leaflet draws the job-site circles and punch pins. The dark street map under them is our own style (`map-style.json`) over [OpenFreeMap](https://openfreemap.org) vector tiles, rendered with MapLibre GL. OpenFreeMap is free, needs no API key and allows commercial use; it has no uptime guarantee, so a paid product may later want a provider with one, or its own tile server. MapLibre is loaded only when a map is on screen. With no signal, or on a device without WebGL, the circles and pins still draw on a plain background.

Open the app with `?debug=1` to see map errors on screen.

## Demo data

The sample job sites are around Canyon Lake, Texas (Startzville, Sattler, Fischer, Spring Branch, and a shop in New Braunfels). The job names and the crew are made up. If you clock in from more than about 25 miles away, the app adds a "Demo site near you" so your punch reads sensibly.

## Releasing

GitHub Pages lets browsers cache files for about ten minutes. Bump the `?v=` number on the CSS and JS links in `index.html` (and on `map-style.json` in `js/app.js`) with each release so a new build shows up right away.

## Notes on location and privacy

Rules on tracking employee location vary by state. The app is built around the safer pattern: location is collected only at the moment of a punch, the person is told so in writing before their first punch, and nothing is collected off the clock. A company using this should still put its policy in writing and check its own state's notice and consent rules.

## License

No license has been chosen yet, so all rights are reserved. DM Sans is distributed under the SIL Open Font License.
