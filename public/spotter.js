// Tiny ZRH: the departures and arrivals board and the spotter hints, worked out in the page from what is on the map
// (app.js items) and what the server says of the runways in use. Nothing here is from the airport's own displays:
// times are when the model saw it happen, or a rough estimate from distance and speed for one still in the air.
import { CONCEPTS } from './shared/concepts.js'
import { kindOf } from './sidebar.js'
import { specialOf } from './shared/specials.js'

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const TIME = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' })
const hhmm = (ms) => TIME.format(new Date(ms))
/** Rows kept on the board after landing or take-off (ms). */
const KEEP_MS = 25 * 60_000
/** An arrival this far (m) or more from its runway is not yet given a time. */
const FAR_M = 60_000
/** Rare or big visitors, by ICAO type designator. */
const RARE = { A388: 'Airbus A380', B748: 'Boeing 747-8', B744: 'Boeing 747-400', B74F: 'Boeing 747 freighter', AN12: 'Antonov An-12', A124: 'Antonov An-124', B77L: 'Boeing 777 freighter', MD11: 'MD-11', A3ST: 'Beluga', A400: 'Airbus A400M', C17: 'C-17', CONC: 'Concorde' }

const stateWord = (it) => ((it.z ?? 0) > 1 ? (it.ac.role === 'dep' ? 'climbing out' : 'in the air') : it.parked || it.phase === 'parked' ? (it.ac.stand ? `parked at ${it.ac.stand}` : 'parked') : 'taxiing')
const flightOf = (ac) => ac.route?.flight ?? ac.callsign?.trim() ?? ac.reg ?? ac.hex
const placeOf = (p) => p?.city ?? p?.name ?? p?.code ?? ''

/** The board and hints for the page: `get()` gives { arrivals, departures, hints } from the items now on the map. */
export function createSpotter({ getItems, getData, getAirport }) {
	/** id -> { at, kind: 'landed' | 'departed', row } for what has landed or left, kept KEEP_MS. */
	const log = new Map()
	/** id -> the state last seen, to note when it lands or takes off. */
	const was = new Map()
	/** What has happened since the last get(), for notifications: [{ id, kind: 'landed' | 'departed' | 'rare', it }]. */
	let fresh = []
	const rareSeen = new Set()
	let started = false

	const endsInUse = () => {
		const d = getData()
		const c = CONCEPTS[d?.runways?.dir] ?? CONCEPTS.nord
		const ends = (getAirport()?.runways ?? []).flatMap((r) => r.ends)
		return { arr: ends.filter((e) => c.arr.includes(e.id)), dep: ends.filter((e) => c.dep.includes(e.id)), all: ends }
	}

	/** For an aircraft in the air coming in: the landing end it is heading for and seconds to touchdown, roughly. */
	const eta = (it, ends) => {
		if (!ends.arr.length) return undefined
		let best
		for (const e of ends.arr) {
			const d = Math.hypot(it.x - e.pos[0], it.y - e.pos[1])
			if (!best || d < best.d) best = { e, d }
		}
		if (!best || best.d > FAR_M) return undefined
		// Flown a little further than straight in, and slowing to land.
		const v = Math.max(65, Math.min(it.ac.gs ?? 120, 160))
		return { end: best.e.id, s: (best.d * 1.15) / v }
	}

	function get(now = Date.now()) {
		const items = getItems().filter((it) => it.ac && it.fade !== 0)
		const ends = endsInUse()
		const arrivals = []
		const departures = []
		for (const it of items) {
			const ac = it.ac
			const ph = it.phase ?? ''
			const air = (it.z ?? 0) > 1
			const role = ac.role
			const prev = was.get(it.id)
			const state = air ? 'air' : it.parked || ph === 'parked' ? 'parked' : 'ground'
			was.set(it.id, state)
			const toZrh = ac.route?.to?.code === 'ZRH'
			const fromZrh = ac.route?.from?.code === 'ZRH'
			if (role === 'arr' || (toZrh && !fromZrh)) {
				const base = { id: it.id, flight: flightOf(ac), type: ac.type, place: ac.route?.to?.code === 'ZRH' || !ac.route?.to ? placeOf(ac.route?.from) : '', wide: kindOf(ac) === 'wide', rare: RARE[ac.type] }
				if (air) {
					const e = eta(it, ends)
					arrivals.push({ ...base, sort: now + (e?.s ?? 3600) * 1000, time: e ? `~${hhmm(now + e.s * 1000)}` : '', status: ph === 'landing' ? `Landing ${e?.end ?? ''}` : e ? `Approach ${e.end}` : 'Inbound', eta: e })
				} else {
					if (prev === 'air' && !log.has(it.id)) {
						log.set(it.id, { at: now, kind: 'landed' })
						fresh.push({ id: it.id, kind: 'landed', it })
					}
					const at = log.get(it.id)?.at
					arrivals.push({ ...base, sort: at ?? now, time: at ? hhmm(at) : '', status: state === 'parked' ? (ac.stand ? `At stand ${ac.stand}` : 'Parked') : ph === 'landing' ? 'Landed' : 'Taxiing in' })
				}
				const row = arrivals.at(-1)
				const kept = log.get(it.id)
				if (kept) kept.row = row
			} else if (role === 'dep' || fromZrh) {
				const base = { id: it.id, flight: flightOf(ac), type: ac.type, place: ac.route?.from?.code === 'ZRH' || !ac.route?.from ? placeOf(ac.route?.to) : '', wide: kindOf(ac) === 'wide', rare: RARE[ac.type] }
				if (air) {
					if (!log.has(it.id)) {
						log.set(it.id, { at: now, kind: 'departed' })
						if (prev && prev !== 'air') fresh.push({ id: it.id, kind: 'departed', it })
					}
					const at = log.get(it.id).at
					departures.push({ ...base, sort: at, time: hhmm(at), status: 'Departed' })
					log.get(it.id).row = departures.at(-1)
				} else {
					const status = ac.deicing ? 'De-icing' : ph === 'take-off' ? 'Taking off' : ph === 'lined up' ? 'Lined up' : ph === 'holding' ? 'Holding' : ph === 'pushback' ? 'Pushback' : state === 'parked' ? (ac.stand ? `At stand ${ac.stand}` : 'At stand') : 'Taxiing out'
					departures.push({ ...base, sort: now + (state === 'parked' ? 3600_000 : 0), time: state === 'parked' ? '' : 'now', status, moving: state !== 'parked' })
				}
			}
		}
		// What has landed or left and is no longer on the map stays a while.
		const here = new Set(items.map((it) => it.id))
		for (const [id, k] of log) {
			if (now - k.at > KEEP_MS) {
				log.delete(id)
				continue
			}
			if (here.has(id) || !k.row) continue
			;(k.kind === 'landed' ? arrivals : departures).push({ ...k.row, status: k.kind === 'landed' ? 'Landed' : 'Departed', time: hhmm(k.at), sort: k.at })
		}
		for (const id of was.keys()) if (!here.has(id)) was.delete(id)
		// Arrivals: landed (newest first) above those still coming (soonest first); departures likewise.
		const order = (list, done) => [...list.filter(done).sort((a, b) => b.sort - a.sort), ...list.filter((r) => !done(r)).sort((a, b) => a.sort - b.sort)]
		const arr = order(arrivals, (r) => !r.eta && r.status !== 'Inbound')
		const dep = order(departures, (r) => r.status === 'Departed')

		// Hints
		const hints = []
		const coming = arrivals.filter((r) => r.eta).sort((a, b) => a.eta.s - b.eta.s)
		const mins = (s) => Math.max(1, Math.round(s / 60))
		if (coming[0]) {
			const r = coming[0]
			hints.push({ kind: 'land', id: r.id, text: `Next landing on ${r.eta.end}: <b>${esc(r.flight)}</b>${r.type ? ` (${esc(r.type)})` : ''}${r.place ? ` from ${esc(r.place)}` : ''} in about ${mins(r.eta.s)} min` })
		}
		const ORDER = ['Taking off', 'Lined up', 'Holding', 'Taxiing out', 'De-icing', 'Pushback']
		const leaving = departures.filter((r) => r.moving).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
		if (leaving[0]) {
			const r = leaving[0]
			hints.push({ kind: 'dep', id: r.id, text: `Next take-off: <b>${esc(r.flight)}</b>${r.type ? ` (${esc(r.type)})` : ''}${r.place ? ` to ${esc(r.place)}` : ''}, ${esc(r.status.toLowerCase())}` })
		}
		for (const it of items) {
			const sp = specialOf(it.ac.reg)
			if (sp) hints.push({ kind: 'special', id: it.id, text: `Special scheme ${esc(sp.name)}: <b>${esc(flightOf(it.ac))}</b>${it.ac.type ? ` (${esc(it.ac.type)})` : ''}, ${esc(stateWord(it))}` })
		}
		for (const r of [...arrivals, ...departures]) {
			if (!(r.rare || r.wide) || r.status === 'Departed' || r.status === 'Landed') continue
			const what = r.rare ? `Rare visitor: ${esc(r.rare)}` : `Widebody: ${esc(r.type ?? '')}`
			const doing = r.eta ? `landing in about ${mins(r.eta.s)} min` : esc(r.status.toLowerCase())
			hints.push({ kind: r.rare ? 'rare' : 'wide', id: r.id, text: `${what} <b>${esc(r.flight)}</b>${r.place ? ` ${arrivals.includes(r) ? 'from' : 'to'} ${esc(r.place)}` : ''}, ${doing}` })
		}
		for (const it of items) {
			if (!(RARE[it.ac.type] || specialOf(it.ac.reg)) || rareSeen.has(it.id)) continue
			rareSeen.add(it.id)
			// (Not for what is already on the map when the page opens.)
			if (was.size && started) fresh.push({ id: it.id, kind: 'rare', it, what: RARE[it.ac.type] ?? `special scheme ${specialOf(it.ac.reg).name}` })
		}
		started = true
		const events = fresh
		fresh = []
		return { arrivals: arr, departures: dep, hints, events }
	}
	return { get }
}

/** The board's rows as HTML (a split-flap look: index.html .fids). */
export function boardHtml(rows, kind) {
	if (!rows.length) return `<div class="pc-empty">No ${kind === 'arr' ? 'arrivals' : 'departures'} on the map right now.</div>`
	return `<table class="fids"><tr><th>TIME</th><th>FLIGHT</th><th>${kind === 'arr' ? 'FROM' : 'TO'}</th><th>STATUS</th></tr>${rows
		.slice(0, 14)
		.map((r) => `<tr data-id="${esc(r.id)}" class="${r.status === 'Departed' || r.status === 'Landed' ? 'done' : ''}${r.rare || r.wide ? ' big' : ''}"><td>${esc(r.time)}</td><td>${esc(r.flight)}</td><td>${esc(r.place || '–')}</td><td>${esc(r.status)}</td></tr>`)
		.join('')}</table>`
}
