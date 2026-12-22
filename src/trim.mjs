// Zurich's map box takes in Kloten, Rümlang and Oberglatt: some 4,500 buildings and 1,700 service roads, ten times
// Bengaluru's. Painting them all (and their shadows) on every repaint of the map made panning stutter. The towns are
// in the ground picture (SWISSIMAGE) anyway, so the map keeps only what lies near the airside: buildings, small roads
// and small green patches within NEAR_M of a runway, taxiway or apron. Main roads, woods, water and fields stay.
const NEAR_M = 400
const CELL_M = 50
const MINOR = new Set(['service', 'residential', 'unclassified', 'living_street', 'track', 'footway', 'path'])

export function trimFar(airport) {
	const cells = new Set()
	const add = (x, y) => cells.add(`${Math.floor(x / CELL_M)},${Math.floor(y / CELL_M)}`)
	const along = (l) => {
		for (let i = 1; i < l.length; i++) {
			const [a, b] = [l[i - 1], l[i]]
			const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 20))
			for (let t = 0; t <= n; t++) add(a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n)
		}
	}
	for (const r of airport.runways) along(r.line)
	for (const t of airport.taxiways) along(t.line)
	for (const p of airport.aprons) along([...p.poly, p.poly[0]])
	const r = Math.ceil(NEAR_M / CELL_M)
	const near = ([x, y]) => {
		const i = Math.floor(x / CELL_M)
		const j = Math.floor(y / CELL_M)
		for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (a * a + b * b <= r * r && cells.has(`${i + a},${j + b}`)) return true
		return false
	}
	const before = [airport.buildings.length, airport.roads.length, airport.cover.length]
	airport.buildings = airport.buildings.filter((b) => b.kind === 'terminal' || b.poly.some(near))
	airport.roads = airport.roads.filter((rd) => !MINOR.has(rd.cls) || rd.line.some(near))
	airport.cover = airport.cover.filter((c) => c.kind !== 'green' || c.poly.some(near))
	return `${before[0] - airport.buildings.length} buildings, ${before[1] - airport.roads.length} small roads and ${before[2] - airport.cover.length} green patches far from the airside left out`
}
