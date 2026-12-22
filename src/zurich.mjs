// What Tiny ZRH does to the map after the X-Plane layout is applied, the same on this machine (server.mjs) and on
// Cloudflare (tools/deploy/map.mjs): stands only OpenStreetMap knows taken as small, the towns left to the ground
// picture, and jet bridges laid at the contact stands. Returns lines for the log.
import { trimFar } from './trim.mjs'
import { addBridges } from './bridges.mjs'
import { knitGraph } from './knit.mjs'

export function prepareZurich(airport) {
	// Stands only OpenStreetMap has (X-Plane's LSZH layout gives every airline stand its size; the rest are general
	// aviation, helicopter, maintenance and cargo positions): no airliner is expected to one of them, though one seen
	// parking there is still drawn there.
	for (const s of airport.stands) if (!s.kind && !s.size) s.size = 'B'
	// Bengaluru's authored stand rules and docking guidance belong to its stand numbers, not Zurich's: none here.
	airport.dockingGuidance = []
	return [knitGraph(airport), trimFar(airport), `${addBridges(airport)} jet bridges laid at contact stands`]
}
