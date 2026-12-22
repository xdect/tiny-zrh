// Tiny ZRH: mends the taxi graph where OpenStreetMap draws Zurich's taxiways touching but not joined. Two kinds of
// gap: two taxiway lines that cross with no shared node (29 at Zurich, Dec 2026), and a taxiway's loose end lying on
// or right beside another line (an aircraft routed there had to go round, or the join to its line failed and it was
// faded out). Each crossing gets a node of its own on both lines; each loose end within END_SNAP_M is joined to the
// nearest point of the nearest line. Stand lead-ins (kind 2) are left alone. Idempotent: run on a mended graph, it
// finds nothing more to do.

/** A loose taxiway end this close (m) to another taxiway or runway line is joined to it. */
const END_SNAP_M = 8
/** Grid cell (m) for finding lines near one another. */
const CELL = 60
const STAND = 2

/** Mends `airport.graph` in place, until nothing is left to mend (a few passes); returns a line for the log. */
export function knitGraph(airport) {
	let crossings = 0
	let ends = 0
	for (let pass = 0; pass < 4; pass++) {
		const r = knitOnce(airport)
		if (!r) return 'taxi graph: none'
		crossings += r.crossings
		ends += r.ends
		if (!r.crossings && !r.ends) break
	}
	return `taxi graph: ${crossings} crossings joined, ${ends} loose ends joined`
}

function knitOnce(airport) {
	const g = airport.graph
	if (!g?.nodes?.length) return undefined
	const { nodes, edges } = g
	const r1 = (v) => Math.round(v * 10) / 10
	const addNode = (p) => nodes.push([r1(p[0]), r1(p[1])]) - 1

	// Crossings: each pair of non-stand edges that cross away from their ends.
	const grid = new Map()
	const cells = (e) => {
		const [p, q] = edges[e]
		const out = []
		for (let x = Math.floor(Math.min(nodes[p][0], nodes[q][0]) / CELL); x <= Math.floor(Math.max(nodes[p][0], nodes[q][0]) / CELL); x++)
			for (let y = Math.floor(Math.min(nodes[p][1], nodes[q][1]) / CELL); y <= Math.floor(Math.max(nodes[p][1], nodes[q][1]) / CELL); y++) out.push(`${x},${y}`)
		return out
	}
	edges.forEach((e, i) => {
		if (e[2] === STAND) return
		for (const c of cells(i)) (grid.get(c) ?? grid.set(c, []).get(c)).push(i)
	})
	const cut = (a, b, c, d) => {
		const r = [b[0] - a[0], b[1] - a[1]]
		const s = [d[0] - c[0], d[1] - c[1]]
		const den = r[0] * s[1] - r[1] * s[0]
		if (Math.abs(den) < 1e-9) return undefined
		const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
		const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
		return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98 ? { t, u } : undefined
	}
	// Splits to make: edge -> [[t, node]], applied once all are known.
	const splits = new Map()
	const split = (e, t, n) => (splits.get(e) ?? splits.set(e, []).get(e)).push([t, n])
	const seen = new Set()
	let crossings = 0
	for (const list of grid.values())
		for (let i = 0; i < list.length; i++)
			for (let j = i + 1; j < list.length; j++) {
				const [e, f] = list[i] < list[j] ? [list[i], list[j]] : [list[j], list[i]]
				const k = `${e} ${f}`
				if (seen.has(k)) continue
				seen.add(k)
				const [p, q] = edges[e]
				const [c, d] = edges[f]
				if (p === c || p === d || q === c || q === d) continue
				// Only where a taxiway is involved: two runways cross on purpose with no taxiing between them.
				if (edges[e][2] !== 0 && edges[f][2] !== 0) continue
				const x = cut(nodes[p], nodes[q], nodes[c], nodes[d])
				if (!x) continue
				const n = addNode([nodes[p][0] + x.t * (nodes[q][0] - nodes[p][0]), nodes[p][1] + x.t * (nodes[q][1] - nodes[p][1])])
				split(e, x.t, n)
				split(f, x.u, n)
				crossings++
			}

	// Loose ends: a taxiway node with one edge, beside a line it is not on.
	const deg = new Array(nodes.length).fill(0)
	const standNode = new Set()
	for (const [p, q, k] of edges) {
		deg[p]++
		deg[q]++
		if (k === STAND) standNode.add(p).add(q)
	}
	const joins = []
	for (let i = 0; i < deg.length; i++) {
		if (deg[i] !== 1 || standNode.has(i)) continue
		const p = nodes[i]
		let best
		for (let dx = -1; dx <= 1; dx++)
			for (let dy = -1; dy <= 1; dy++)
				for (const e of grid.get(`${Math.floor(p[0] / CELL) + dx},${Math.floor(p[1] / CELL) + dy}`) ?? []) {
					const [a, b] = edges[e]
					if (a === i || b === i) continue
					const A = nodes[a]
					const B = nodes[b]
					const v = [B[0] - A[0], B[1] - A[1]]
					const l = v[0] * v[0] + v[1] * v[1] || 1
					const t = Math.max(0, Math.min(1, ((p[0] - A[0]) * v[0] + (p[1] - A[1]) * v[1]) / l))
					const d = Math.hypot(p[0] - A[0] - t * v[0], p[1] - A[1] - t * v[1])
					if (d < END_SNAP_M && (!best || d < best.d)) best = { e, t, d }
				}
		if (best) joins.push({ i, ...best })
	}
	for (const j of joins) {
		const [a, b, kind] = edges[j.e]
		// At an end of the line: join to that node; else split the line there.
		const to = j.t < 0.05 ? a : j.t > 0.95 ? b : undefined
		const n = to ?? addNode([nodes[a][0] + j.t * (nodes[b][0] - nodes[a][0]), nodes[a][1] + j.t * (nodes[b][1] - nodes[a][1])])
		if (to === undefined) split(j.e, j.t, n)
		if (n !== j.i) edges.push([j.i, n, kind === STAND ? 0 : kind === 1 ? 0 : kind, edges.find((e) => e[0] === j.i || e[1] === j.i)?.[3] ?? -1])
	}

	// Apply the splits: each split edge becomes its pieces, in order along it.
	const out = []
	edges.forEach((e, i) => {
		const s = splits.get(i)
		if (!s) return out.push(e)
		const [a, b, kind, ref] = e
		let from = a
		for (const [, n] of s.sort((x, y) => x[0] - y[0])) {
			if (n !== from) out.push([from, n, kind, ref])
			from = n
		}
		if (from !== b) out.push([from, b, kind, ref])
	})
	g.edges = out
	return { crossings, ends: joins.length }
}
