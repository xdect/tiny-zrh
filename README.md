# Tiny ZRH

A small live model of Zurich airport (LSZH): real aircraft landing, taxiing to their stands and leaving again, drawn
on a 3D map of the airfield. Tiny ZRH is [Tiny BLR](https://github.com/notacp/tiny-blr) by Pradyumn Khanchandani,
moved from Bengaluru to Zurich, in the same style.

It runs on Cloudflare (Workers and a Durable Object), collecting positions day and night, whether or not anyone is
watching. Each push to `main` is built and published by Cloudflare's Workers Builds.

## What it shows

- Aircraft on the ground, landing and taking off at Zurich (no overflights), drawn about 30 to 75 seconds behind,
  and only between places where they were really heard.
- Parked aircraft stay where they were left until they are heard again: none is lost.
- A Flightradar24-like side panel: spotter hints, an arrivals and departures board, filter, flights, bookmarks,
  statistics and the day's movements; an aircraft card with a photo (Planespotters.net) and its data.
- It learns as it goes: where each flight and each airline's type parks, which way aircraft are pushed back, and
  how long they take to taxi.

## Data

| What | Source |
|---|---|
| Aircraft positions | FlyItalyADSB (free key, a Cloudflare secret) and adsb.lol (no key, 480 asks a day) |
| Where each callsign flies | Virtual Radar Server standing data (CC0) via adsb.lol, and adsbdb |
| Airfield | OpenStreetMap (ODbL), the X-Plane Scenery Gateway layout of LSZH, swisstopo SWISSIMAGE for the ground |
| Weather | METAR LSZH |
| Photos | Planespotters.net, loaded by the browser, credited and linked |

## Build and deploy

    npm ci
    npm run cf:build     # the map and the page into worker/
    npm run cf:deploy    # build and publish by hand (Workers Builds does this on each push)

The FlyItalyADSB key is set once, as a secret: `npm run cf:key`. It is never in the repository.

`npm start` runs the same page on your own computer, for trying changes before they are pushed.

Instructions in German: [LIESMICH.md](LIESMICH.md).

## Licence

GPL-2.0-or-later, as Tiny BLR. Tiny ZRH © 2026 Mischa Obrist; Tiny BLR © 2026 Pradyumn Khanchandani. See
[LICENSE](LICENSE) and [NOTICE](NOTICE). The documents in `docs/` are Tiny BLR's and describe Bengaluru; the
original README is in `docs/tiny-blr/`.
