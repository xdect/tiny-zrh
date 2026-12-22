// Jet bridges where OpenStreetMap maps none (Zurich has no aeroway=jet_bridge ways): one for each contact stand
// (X-Plane's kind 'gate'), from the nearest terminal wall to the aircraft's forward left door, in the form osm.mjs
// gives a mapped bridge: a line from just off the facade to where the cab meets the door. The page's bridge model
// (public/aircraft3d.js splitBridge) swings its last 20 m to the door of whatever aircraft stands there.
import { dist, unit } from '../public/shared/geo.js'

/** The forward left door of a parked narrowbody: this far behind the nose wheel's stop (m), this far left of the axis (m). */
const DOOR_BACK_M = 7
const DOOR_LEFT_M = 4.5
/** A bridge reaches at most this far from the facade (m), and starts this far off it (m), as mapped bridges do. */
const REACH_M = 55
const OFF_FACADE_M = 4
/** Doors closer than this (m) share one bridge. */
const SHARED_M = 14

/** The nearest point to `p` on the segment a to b. */
function nearestOn(p, a, b) {
	const v = [b[0] - a[0], b[1] - a[1]]
	const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / (v[0] * v[0] + v[1] * v[1] || 1)))
	return [a[0] + v[0] * t, a[1] + v[1] * t]
}

/** Adds the bridges to `airport` (changing it) where it has none. Returns how many were added. */
export function addBridges(airport) {
	if (airport.jetBridges?.length) return 0
	const terminals = airport.buildings.filter((b) => b.kind === 'terminal')
	const out = []
	for (const s of airport.stands) {
		if (s.kind !== 'gate' || s.hdg === undefined) continue
		const f = unit(s.hdg)
		const left = [-f[1], f[0]]
		const door = [s.pos[0] - f[0] * DOOR_BACK_M + left[0] * DOOR_LEFT_M, s.pos[1] - f[1] * DOOR_BACK_M + left[1] * DOOR_LEFT_M]
		let best
		let least = REACH_M
		for (const b of terminals)
			for (let i = 1; i < b.poly.length; i++) {
				const q = nearestOn(door, b.poly[i - 1], b.poly[i])
				const d = dist(q, door)
				// The wall must be on the aircraft's left or ahead of it, as a bridge never crosses under the fuselage.
				const side = (q[0] - door[0]) * left[0] + (q[1] - door[1]) * left[1]
				const ahead = (q[0] - door[0]) * f[0] + (q[1] - door[1]) * f[1]
				if (d < least && (side > 2 || ahead > 6)) [least, best] = [d, q]
			}
		if (!best || least < OFF_FACADE_M + 6) continue
		// Stands drawn over one another (a widebody's line between two narrowbodies' lines) share a bridge.
		if (out.some((l) => dist(l[1], door) < SHARED_M)) continue
		const u = [(door[0] - best[0]) / least, (door[1] - best[1]) / least]
		const start = [best[0] + u[0] * OFF_FACADE_M, best[1] + u[1] * OFF_FACADE_M]
		const r1 = (v) => Math.round(v * 10) / 10
		out.push([start, door].map((p) => p.map(r1)))
	}
	airport.jetBridges = out
	return out.length
}
