// Tiny ZRH's side panel: stacked cards for filtering the aircraft, listing them, bookmarks, statistics and the
// last-clicked flights, each with its own header (title, help, fold). What is filtered out is neither drawn nor
// listed (app.js applies passes() to what it draws); filter, bookmarks and the last-clicked list are kept in this
// browser (localStorage) and nowhere else.
import { airlineName } from './shared/cards.js'
import { createSpotter, boardHtml } from './spotter.js'

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const store = {
	get(k, d) {
		try {
			return JSON.parse(localStorage.getItem(`tinyzrh.${k}`)) ?? d
		} catch {
			return d
		}
	},
	set(k, v) {
		try {
			localStorage.setItem(`tinyzrh.${k}`, JSON.stringify(v))
		} catch {}
	},
}

/** Widebody types (ICAO designators, by prefix). */
const WIDE = /^(A30|A31|A33|A34|A35|A38|B74|B76|B77|B78|MD11|IL96|A3ST|B2)/
/** Cargo airlines (ICAO callsign prefixes) seen at Zurich. */
const CARGO = /^(FDX|UPS|CLX|BCS|GTI|CKS|ABW|CAO|CSB|SQC|MPH|NCA|TAY|DHK|DHX|QTR.C)/

/** The kind of aircraft, for the filter: 'wide', 'narrow', 'regional', 'light', 'heli'. */
export function kindOf(ac) {
	const t = ac.type ?? ''
	if (ac.cat === 'A7' || /^(EC|AS|H1|H2|H6|A10|A13|A16|A18|B06|B407|B429|R44|R22|S76|AW|EXPL)/.test(t)) return 'heli'
	if (WIDE.test(t) || ac.cat === 'A5' || ac.cat === 'A4') return 'wide'
	if (/^(E1|E2|E7|CRJ|DH8|AT4|AT7|BCS1|SF34|D328|J328|F70|F100|RJ|B46)/.test(t)) return 'regional'
	if (ac.cat === 'A1' || ac.cat === 'A2' || /^(C1|C2|C5|C6|C68|C25|C51|C52|C56|PC12|PC24|GLF|GLEX|GL|CL3|CL6|F2TH|F900|FA|E50|E55|LJ|PA|SR2|DA4|BE)/.test(t)) return 'light'
	return 'narrow'
}

/** What it is doing, for the filter and the list: 'landing', 'takeoff', 'taxi', 'parked'. */
export function stateOf(it) {
	const ph = it.phase ?? ''
	if (it.parked || ph === 'parked') return 'parked'
	if (it.z > 1 || ph === 'final' || ph === 'approach' || ph === 'landing' || ph === 'climb' || ph === 'take-off')
		return it.ac.role === 'dep' || ph === 'take-off' || ph === 'climb' ? 'takeoff' : 'landing'
	return 'taxi'
}
const STATE_LABEL = { landing: 'LANDING', takeoff: 'TAKE-OFF', taxi: 'TAXI', parked: 'PARKED' }
const KIND_LABEL = { narrow: 'Narrowbody', wide: 'Widebody', regional: 'Regional', light: 'Business / GA', heli: 'Helicopter' }

const routeText = (ac) => {
	const r = ac.route
	if (!r) return ''
	const place = (p) => (p ? `${esc(p.city ?? p.name ?? p.code)} <span class="code">${esc(p.code ?? '')}</span>` : '?')
	return `${place(r.from)} – ${place(r.to)}`
}
const nameOf = (ac) => ac.callsign?.trim() || ac.reg || ac.hex || ac.id

/** The help mark of a card's header: its words show when hovered. */
const help = (text) => `<span class="help" title="${esc(text)}">?</span>`

export function createSidebar({ $, select, getItems, getData, getAirport, positionNames }) {
	const spotter = createSpotter({ getItems, getData, getAirport })
	let boardTab = store.get('board', 'arr')
	let filter = store.get('filter', { q: '', states: [], kinds: [], airline: '', marked: false })
	let marks = store.get('marks', { aircraft: [], flights: [] })
	let clicked = store.get('clicked', [])
	let tab = 'all'
	let markTab = 'aircraft'
	let sort = store.get('sort', 'seen')
	let selected

	const host = $('side-cards')
	host.innerHTML = `
	<details class="pcard" id="p-spot" open><summary><b>Spotter</b><span class="live">LIVE</span><i class="sp"></i>${help('What is about to happen: the next landing and take-off, and widebodies and rare visitors on the map. Times are rough, from distance and speed. Click one to open it.')}<span class="pc-chev"></span></summary>
		<div class="pc-body" id="spot-body"></div>
		<label class="f-check spot-notify"><input type="checkbox" id="sp-notify"> Notify me: bookmarked aircraft landing or taking off, rare visitors and special schemes</label></details>
	<details class="pcard" id="p-board" open><summary><b>Arrivals &amp; departures</b><i class="sp"></i>${help('A board like the airport’s, made from the aircraft on the map: when the model saw them land or take off, or roughly when one still in the air will land. Not the airport’s own timetable.')}<span class="pc-chev"></span></summary>
		<div class="pc-tabs" id="bd-tabs"><button data-t="arr">Arrivals</button><button data-t="dep">Departures</button></div>
		<div id="bd-list"></div></details>
	<details class="pcard" id="p-filter"><summary><b>Filter</b><i class="sp"></i><span id="f-count" class="pc-right"></span>${help('Only the aircraft matching every choice here are drawn and listed. Kept in this browser.')}<span class="pc-chev"></span></summary>
		<div class="pc-body">
			<input id="f-q" type="search" placeholder="Callsign, registration, type, airline, city" autocomplete="off">
			<div class="f-label">Doing</div>
			<div class="chips" id="f-states">${Object.entries(STATE_LABEL).map(([k, v]) => `<button data-v="${k}">${v[0] + v.slice(1).toLowerCase()}</button>`).join('')}</div>
			<div class="f-label">Aircraft</div>
			<div class="chips" id="f-kinds">${Object.entries(KIND_LABEL).map(([k, v]) => `<button data-v="${k}">${v}</button>`).join('')}</div>
			<div class="f-label">Airline</div>
			<select id="f-airline"><option value="">All airlines</option></select>
			<label class="f-check"><input type="checkbox" id="f-marked"> Only bookmarked</label>
			<button id="f-reset" class="f-reset">Reset filter</button>
		</div></details>
	<details class="pcard" id="p-flights" open><summary><b>Flights</b><i class="sp"></i><span id="fl-count" class="pc-right"></span>${help('Every aircraft on the map that the filter lets through. Click one to open its card; the star bookmarks it.')}<span class="pc-chev"></span></summary>
		<div class="pc-tabs" id="fl-tabs"><button data-t="all" class="on">All</button><button data-t="arr">Arrivals</button><button data-t="dep">Departures</button><button data-t="ground">Ground</button></div>
		<div class="pc-sort">SORT BY: <select id="fl-sort"><option value="seen">Status</option><option value="call">Callsign</option><option value="type">Aircraft type</option><option value="airline">Airline</option></select></div>
		<div class="pc-list" id="fl-list"></div></details>
	<details class="pcard" id="p-marks"><summary><b>Bookmarks</b><i class="sp"></i>${help('Aircraft (by registration) and flights (by callsign) you keep an eye on. Kept in this browser.')}<span class="pc-chev"></span></summary>
		<div class="pc-tabs" id="bm-tabs"><button data-t="aircraft" class="on">Aircraft</button><button data-t="flights">Flights</button></div>
		<div class="pc-list" id="bm-list"></div>
		<button id="bm-add" class="pc-add">⊕ Add bookmark</button></details>
	<details class="pcard" id="p-stats" open><summary><b>Statistics</b><span class="live">LIVE</span><i class="sp"></i><span id="st-count" class="pc-right"></span>${help('Where the aircraft on the map are heard from, and what the model has seen in the last hour.')}<span class="pc-chev"></span></summary>
		<div class="pc-body" id="st-body"></div></details>
	<details class="pcard" id="p-stands"><summary><b>Stands</b><i class="sp"></i><span id="sd-count" class="pc-right"></span>${help('Which stands are taken, pier by pier: by an aircraft parked there (and since when), or by one taxiing in to it. A stand placed by guesswork is drawn dashed. Click a stand to open its aircraft.')}<span class="pc-chev"></span></summary>
		<div class="pc-body" id="sd-body"></div></details>
	<details class="pcard" id="p-day"><summary><b>Today</b><i class="sp"></i><span id="day-count" class="pc-right"></span>${help('What the model has seen land and take off since midnight: by the hour, by runway, by airline and by type, and the taxi times it has learnt. Only what it heard counts.')}<span class="pc-chev"></span></summary>
		<div class="pc-body" id="day-body"></div></details>
	<details class="pcard" id="p-clicked"><summary><b>Last-clicked flights</b><i class="sp"></i>${help('The last aircraft you opened. Kept in this browser.')}<span class="pc-chev"></span></summary>
		<div class="pc-list" id="lc-list"></div>
		<button id="lc-clear" class="pc-add">🗑 Clear list</button></details>`

	// Which cards are open is kept too (Flights and Statistics at first).
	const folds = store.get('folds', {})
	for (const d of host.parentElement.querySelectorAll('details.pcard')) {
		if (d.id in folds) d.open = folds[d.id]
		// On a phone, at first only the spotter card is open: the panel is short there.
		else if (matchMedia('(max-width: 720px)').matches && d.id.startsWith('p-')) d.open = d.id === 'p-spot'
		d.addEventListener('toggle', () => store.set('folds', { ...store.get('folds', {}), [d.id]: d.open }))
	}
	const save = () => store.set('filter', filter)
	const setChips = () => {
		for (const [id, key] of [['f-states', 'states'], ['f-kinds', 'kinds']]) for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', filter[key].includes(b.dataset.v))
		$('f-q').value = filter.q
		$('f-marked').checked = filter.marked
	}
	setChips()
	$('f-q').oninput = () => {
		filter.q = $('f-q').value
		save()
		render()
	}
	for (const [id, key] of [['f-states', 'states'], ['f-kinds', 'kinds']])
		$(id).onclick = (e) => {
			const v = e.target.closest('button')?.dataset.v
			if (!v) return
			filter[key] = filter[key].includes(v) ? filter[key].filter((x) => x !== v) : [...filter[key], v]
			save()
			setChips()
			render()
		}
	$('f-airline').onchange = () => {
		filter.airline = $('f-airline').value
		save()
		render()
	}
	$('f-marked').onchange = () => {
		filter.marked = $('f-marked').checked
		save()
		render()
	}
	$('f-reset').onclick = () => {
		filter = { q: '', states: [], kinds: [], airline: '', marked: false }
		save()
		setChips()
		$('f-airline').value = ''
		render()
	}
	$('fl-tabs').onclick = (e) => {
		const t = e.target.closest('button')?.dataset.t
		if (!t) return
		tab = t
		for (const b of $('fl-tabs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.t === t)
		render()
	}
	$('fl-sort').value = sort
	$('fl-sort').onchange = () => {
		sort = $('fl-sort').value
		store.set('sort', sort)
		render()
	}
	$('bm-tabs').onclick = (e) => {
		const t = e.target.closest('button')?.dataset.t
		if (!t) return
		markTab = t
		for (const b of $('bm-tabs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.t === t)
		render()
	}
	const isMarked = (ac) => (ac.reg && marks.aircraft.includes(ac.reg)) || (ac.callsign && marks.flights.includes(ac.callsign.trim()))
	const toggleMark = (ac) => {
		const reg = ac.reg
		const call = ac.callsign?.trim()
		if (isMarked(ac)) {
			marks.aircraft = marks.aircraft.filter((x) => x !== reg)
			marks.flights = marks.flights.filter((x) => x !== call)
		} else if (reg) marks.aircraft.push(reg)
		else if (call) marks.flights.push(call)
		store.set('marks', marks)
		render()
	}
	$('bm-add').onclick = () => {
		const it = getItems().find((x) => x.id === selected)
		if (!it) return ($('bm-add').textContent = 'Open an aircraft first, then add it')
		if (markTab === 'flights' && it.ac.callsign) marks.flights = [...new Set([...marks.flights, it.ac.callsign.trim()])]
		else if (it.ac.reg) marks.aircraft = [...new Set([...marks.aircraft, it.ac.reg])]
		store.set('marks', marks)
		render()
	}
	$('lc-clear').onclick = () => {
		clicked = []
		store.set('clicked', clicked)
		render()
	}
	// A row opens its aircraft; its star bookmarks it.
	const rowClick = (e) => {
		const row = e.target.closest('[data-id]')
		if (!row) return
		const it = getItems().find((x) => x.id === row.dataset.id)
		if (e.target.closest('.star')) {
			if (it) toggleMark(it.ac)
			else {
				marks.aircraft = marks.aircraft.filter((x) => x !== row.dataset.id)
				marks.flights = marks.flights.filter((x) => x !== row.dataset.id)
				store.set('marks', marks)
				render()
			}
			return
		}
		if (e.target.closest('.del')) {
			clicked = clicked.filter((c) => c.id !== row.dataset.id)
			store.set('clicked', clicked)
			return render()
		}
		if (it) {
			// On a phone the panel folds away so that the aircraft's card and the map show.
			if (matchMedia('(max-width: 720px)').matches) $('hud').classList.remove('open')
			select(it.id)
		}
	}
	for (const id of ['fl-list', 'bm-list', 'lc-list', 'bd-list', 'spot-body', 'sd-body']) $(id).onclick = rowClick
	// Which piers' lists are open, kept while the page is open (they are redrawn every second).
	const pierOpen = new Set(store.get('piers', ['A', 'E']))
	$('sd-body').addEventListener('toggle', (e) => {
		const p = e.target.dataset?.pier
		if (!p) return
		if (e.target.open) pierOpen.add(p)
		else pierOpen.delete(p)
		store.set('piers', [...pierOpen])
	}, true)
	// Notifications: asked for once, kept in this browser; off where the browser has none.
	let notify = store.get('notify', false) && typeof Notification !== 'undefined' && Notification.permission === 'granted'
	$('sp-notify').checked = notify
	if (typeof Notification === 'undefined') $('sp-notify').closest('label').hidden = true
	$('sp-notify').onchange = async () => {
		if ($('sp-notify').checked && Notification.permission !== 'granted') $('sp-notify').checked = (await Notification.requestPermission()) === 'granted'
		notify = $('sp-notify').checked
		store.set('notify', notify)
	}
	const tell = (e) => {
		if (!notify) return
		const ac = e.it.ac
		const name = `${nameOf(ac)}${ac.type ? ` (${ac.type})` : ''}`
		const marked = isMarked(ac)
		let title
		if (e.kind === 'rare') title = `At Zurich: ${e.what}`
		else if (marked && e.kind === 'landed') title = `Landed: ${name}`
		else if (marked && e.kind === 'departed') title = `Took off: ${name}`
		else return
		const r = ac.route
		try {
			const n = new Notification(title, { body: [name, r && `${r.from?.city ?? r.from?.code ?? '?'} – ${r.to?.city ?? r.to?.code ?? '?'}`].filter(Boolean).join(' · '), tag: `${e.kind}:${e.id}` })
			n.onclick = () => {
				window.focus()
				select(e.id)
			}
		} catch {}
	}
	const setBoardTab = () => {
		for (const b of $('bd-tabs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.t === boardTab)
	}
	setBoardTab()
	$('bd-tabs').onclick = (e) => {
		const t = e.target.closest('button')?.dataset.t
		if (!t) return
		boardTab = t
		store.set('board', t)
		setBoardTab()
		render()
	}

	/** Whether the filter lets aircraft `it` (what app.js draws) through; the one opened always is. */
	function passes(it) {
		if (it.id === selected) return true
		const ac = it.ac
		if (filter.states.length && !filter.states.includes(stateOf(it))) return false
		if (filter.kinds.length && !filter.kinds.includes(kindOf(ac))) return false
		if (filter.airline && airlineName(ac) !== filter.airline) return false
		if (filter.marked && !isMarked(ac)) return false
		const q = filter.q.trim().toLowerCase()
		if (q) {
			const r = ac.route
			const hay = [ac.callsign, ac.reg, ac.type, airlineName(ac), r?.from?.code, r?.from?.city, r?.to?.code, r?.to?.city, ac.aircraft?.model].join(' ').toLowerCase()
			if (!hay.includes(q)) return false
		}
		return true
	}

	const row = (it, opts = {}) => {
		const ac = it.ac
		const st = stateOf(it)
		const flightNo = ac.route?.flight ?? ac.flight?.flight
		return `<div class="pc-row" data-id="${esc(it.id)}">
			<div class="r1"><b>${esc(nameOf(ac))}</b>${ac.type ? `<span class="type">${esc(ac.type)}</span>` : ''}<span class="state s-${st}">${STATE_LABEL[st]}</span>${opts.noStar ? '' : `<button class="star${isMarked(ac) ? ' on' : ''}" title="Bookmark">★</button>`}</div>
			<div class="r2">${routeText(ac) || esc(airlineName(ac) ?? (ac.reg ? `Reg. ${ac.reg}` : ''))}${flightNo ? ` <span class="code">${esc(flightNo)}</span>` : ''}${ac.reg && ac.callsign ? ` <span class="code">${esc(ac.reg)}</span>` : ''}</div></div>`
	}

	function render() {
		const all = getItems().filter((it) => it.ac && it.fade !== 0)
		const shown = all.filter(passes)
		// The airline choice lists the airlines on the map now (and the chosen one even when it is not).
		const airlines = [...new Set(all.map((it) => airlineName(it.ac)).filter(Boolean))].sort()
		if (filter.airline && !airlines.includes(filter.airline)) airlines.unshift(filter.airline)
		const opts = `<option value="">All airlines</option>${airlines.map((a) => `<option${a === filter.airline ? ' selected' : ''}>${esc(a)}</option>`).join('')}`
		if ($('f-airline').dataset.list !== opts && document.activeElement !== $('f-airline')) {
			$('f-airline').innerHTML = opts
			$('f-airline').dataset.list = opts
		}
		const active = filter.q || filter.states.length || filter.kinds.length || filter.airline || filter.marked
		$('f-count').textContent = active ? `${shown.length}/${all.length}` : ''

		// Flights
		const inTab = shown.filter((it) => {
			const st = stateOf(it)
			if (tab === 'arr') return it.ac.role === 'arr' && st !== 'parked'
			if (tab === 'dep') return it.ac.role === 'dep'
			if (tab === 'ground') return st === 'taxi' || st === 'parked'
			return true
		})
		const order = { landing: 0, takeoff: 1, taxi: 2, parked: 3 }
		const key = {
			seen: (it) => `${order[stateOf(it)]}${String(Math.round(it.z ?? 0)).padStart(6, '0')}`,
			call: (it) => nameOf(it.ac),
			type: (it) => it.ac.type ?? '~',
			airline: (it) => airlineName(it.ac) ?? '~',
		}[sort]
		inTab.sort((a, b) => key(a).localeCompare(key(b)))
		$('fl-count').textContent = `${inTab.length}`
		$('fl-list').innerHTML = inTab.map((it) => row(it)).join('') || '<div class="pc-empty">No aircraft here right now.</div>'

		// Bookmarks
		const list = markTab === 'aircraft' ? marks.aircraft : marks.flights
		$('bm-list').innerHTML =
			list
				.map((m) => {
					const it = all.find((x) => (markTab === 'aircraft' ? x.ac.reg === m : x.ac.callsign?.trim() === m))
					if (it) return row(it).replace('<b>', '<span class="live">LIVE</span><b>')
					return `<div class="pc-row" data-id="${esc(m)}"><div class="r1"><b>${esc(m)}</b><button class="star on" title="Remove">★</button></div><div class="r2 soft">Not at Zurich right now</div></div>`
				})
				.join('') || `<div class="pc-empty">No ${markTab === 'aircraft' ? 'aircraft' : 'flights'} bookmarked. Open one and press Add, or use a star in Flights.</div>`

		// Statistics
		const d = getData()
		const by = {}
		for (const it of all) {
			const s = it.parked ? 'remembered' : it.ac.src ?? 'other'
			by[s] = (by[s] ?? 0) + 1
		}
		const feeds = d?.feeds ?? {}
		const rowsSrc = Object.keys(positionNames)
			.filter((k) => feeds[k] && !feeds[k].off)
			.map((k) => `<tr><td><i class="dot ${feeds[k].ok ? 'ok' : 'bad'}"></i>${esc(positionNames[k])}</td><td>${by[k] ?? 0}</td></tr>`)
		if (by.remembered) rowsSrc.push(`<tr><td><i class="dot ok"></i>Parked, seen earlier</td><td>${by.remembered}</td></tr>`)
		const s = d?.stats ?? {}
		$('st-count').textContent = `${shown.length}/${all.length}`
		$('st-body').innerHTML = `<table class="pc-table"><tr><th>DATA SOURCE</th><th>ON MAP</th></tr>${rowsSrc.join('')}<tr class="tot"><td>TOTAL</td><td>${all.length}</td></tr></table>
			<table class="pc-table"><tr><th>LAST HOUR</th><th></th></tr>
			<tr><td>Landed</td><td>${s.landedHour ?? 0}</td></tr><tr><td>Took off</td><td>${s.departedHour ?? 0}</td></tr>
			<tr><td>Moving now</td><td>${all.filter((it) => stateOf(it) !== 'parked').length}</td></tr><tr><td>Parked now</td><td>${all.filter((it) => stateOf(it) === 'parked').length}</td></tr>
			<tr><td>Drawn behind</td><td>${d?.delay ? `${Math.round(d.delay)} s` : '–'}</td></tr></table>`

		// Spotter and the board
		const sp = spotter.get()
		$('spot-body').innerHTML = sp.hints.length ? sp.hints.slice(0, 6).map((h) => `<div class="spot s-${h.kind}" data-id="${esc(h.id)}">${h.text}</div>`).join('') : '<div class="pc-empty">Nothing coming in or going out right now.</div>'
		$('bd-list').innerHTML = boardHtml(boardTab === 'arr' ? sp.arrivals : sp.departures, boardTab)
		for (const e of sp.events) tell(e)
		if ($('p-stands').open) {
			const st = standsHtml(getAirport()?.stands ?? [], getItems(), pierOpen)
			$('sd-body').innerHTML = st.html
			$('sd-count').textContent = st.count
		} else $('sd-count').textContent = standsHtml(getAirport()?.stands ?? [], getItems(), pierOpen, true).count
		$('day-body').innerHTML = dayHtml(d?.stats?.day, d?.stats?.taxiLearned)
		const dd = d?.stats?.day
		$('day-count').textContent = dd ? `${dd.arr.reduce((a, b) => a + b, 0) + dd.dep.reduce((a, b) => a + b, 0)}` : ''
		const top = sp.hints.find((h) => h.kind === 'land') ?? sp.hints[0]
		if ($('spot-line')) {
			$('spot-line').innerHTML = top ? top.text : ''
			$('spot-line').hidden = !top
		}

		// Last clicked
		$('lc-list').innerHTML =
			clicked
				.map((c) => {
					const it = all.find((x) => x.id === c.id)
					return `<div class="pc-row" data-id="${esc(c.id)}"><div class="r1"><b>${esc(c.name)}</b>${c.type ? `<span class="type">${esc(c.type)}</span>` : ''}${it ? '<span class="live">LIVE</span>' : ''}<button class="del" title="Remove">×</button></div><div class="r2">${c.route || esc(c.airline ?? '')}</div></div>`
				})
				.join('') || '<div class="pc-empty">Nothing clicked yet.</div>'
	}

	/** app.js tells which aircraft is open; a new one goes to the top of Last-clicked. */
	function opened(id) {
		selected = id
		const it = id && getItems().find((x) => x.id === id)
		if (!it?.ac) return
		const ac = it.ac
		clicked = [{ id, name: nameOf(ac), type: ac.type, route: routeText(ac), airline: airlineName(ac) }, ...clicked.filter((c) => c.id !== id)].slice(0, 10)
		store.set('clicked', clicked)
	}

	setInterval(render, 1000)
	return { passes, render, opened }
}

/**
 * (Tiny ZRH) The Today card: landings and take-offs by local hour as a small bar chart (landings below the line,
 * take-offs above), then runways, airlines and types, and the taxi times learnt. `day` as World.countDay keeps it.
 */
function dayHtml(day, taxi = []) {
	if (!day) return '<div class="pc-empty">Nothing seen to land or take off yet today.</div>'
	const sum = (a) => a.reduce((x, y) => x + y, 0)
	const most = Math.max(1, ...day.arr, ...day.dep)
	const W = 288
	const H = 92
	const bw = W / 24
	const mid = H / 2
	const k = (mid - 6) / most
	const now = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).find((x) => x.type === 'hour')?.value ?? 0)
	let bars = ''
	for (let h = 0; h < 24; h++) {
		const x = h * bw + 1
		if (day.dep[h]) bars += `<rect x="${x}" y="${mid - day.dep[h] * k}" width="${bw - 2}" height="${day.dep[h] * k}" rx="1.5" fill="#2bb673"><title>${h}:00 · ${day.dep[h]} take-offs</title></rect>`
		if (day.arr[h]) bars += `<rect x="${x}" y="${mid}" width="${bw - 2}" height="${day.arr[h] * k}" rx="1.5" fill="#3a86ff"><title>${h}:00 · ${day.arr[h]} landings</title></rect>`
	}
	const ticks = [0, 6, 12, 18].map((h) => `<text x="${h * bw + 1}" y="${H - 1}" font-size="8" fill="currentColor" opacity="0.55">${h}</text>`).join('')
	const svg = `<svg class="day-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Movements per hour today"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="currentColor" opacity="0.25"/><rect x="${now * bw}" y="2" width="${bw}" height="${H - 12}" fill="currentColor" opacity="0.06"/>${bars}${ticks}</svg>`
	const top = (o, n = 5) => Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).slice(0, n)
	const rws = top(day.rw, 8).map(([k2, n]) => {
		const [kind, rw] = k2.split(':')
		return `<tr><td>${kind === 'arr' ? 'Landing' : 'Take-off'} ${esc(rw)}</td><td>${n}</td></tr>`
	})
	const names = (code) => airlineName({ callsign: `${code}1` }) ?? code
	const taxiRows = taxi.slice(0, 8).map((t) => `<tr><td>${t.way === 'out' ? `Pier ${esc(t.pier)} → ${esc(t.rw)}` : `${esc(t.rw)} → pier ${esc(t.pier)}`}</td><td>${Math.round(t.min)} min <span class="soft">(${t.n}×)</span></td></tr>`)
	return `<div class="day-legend"><span><i style="background:#2bb673"></i>Take-offs ${sum(day.dep)}</span><span><i style="background:#3a86ff"></i>Landings ${sum(day.arr)}</span></div>${svg}
		<table class="pc-table"><tr><th>RUNWAYS</th><th></th></tr>${rws.join('') || '<tr><td class="soft">–</td><td></td></tr>'}</table>
		<table class="pc-table"><tr><th>AIRLINES</th><th></th></tr>${top(day.airlines).map(([c, n]) => `<tr><td>${esc(names(c))}</td><td>${n}</td></tr>`).join('') || '<tr><td class="soft">–</td><td></td></tr>'}</table>
		<table class="pc-table"><tr><th>TYPES</th><th></th></tr>${top(day.types).map(([t, n]) => `<tr><td>${esc(t)}</td><td>${n}</td></tr>`).join('') || '<tr><td class="soft">–</td><td></td></tr>'}</table>
		<table class="pc-table"><tr><th>TAXI TIMES LEARNT</th><th></th></tr>${taxiRows.join('') || '<tr><td class="soft">Learning: needs three of each</td><td></td></tr>'}</table>`
}


/** (Tiny ZRH) Names of the piers and aprons, by the letters their stands start with. */
const PIERS = { A: 'Dock A', B: 'Dock B', C: 'Apron C', D: 'Dock D', E: 'Dock E', F: 'Apron F', G: 'Apron G', H: 'Apron H', I: 'Apron I', J: 'Apron J', K: 'Apron K', T: 'Apron T', W: 'Apron W', Y: 'Apron Y' }
const TIME = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' })

/**
 * (Tiny ZRH) The Stands card: every stand of the map, grouped by pier, each taken (by an aircraft parked there),
 * expected (one taxiing in to it) or free; `count` the summary's "taken / all". With `countOnly`, no HTML.
 */
function standsHtml(stands, items, open, countOnly = false) {
	const real = stands.filter((s) => s.ref && !String(s.ref).startsWith('#'))
	const taken = new Map()
	const coming = new Map()
	for (const it of items) {
		const ref = it.ac?.stand
		if (!ref || it.fade === 0) continue
		if (it.parked || it.phase === 'parked') taken.set(ref, it)
		else if ((it.z ?? 0) < 1 && it.ac.role === 'arr' && !it.ac.standGuessed) coming.set(ref, it)
	}
	const used = real.filter((s) => taken.has(s.ref)).length
	const count = `${used}/${real.length}`
	if (countOnly) return { count }
	const groups = new Map()
	for (const s of real) {
		const key = /^[A-Z]+/.exec(s.ref)?.[0] ?? '#'
		;(groups.get(key) ?? groups.set(key, []).get(key)).push(s)
	}
	const keys = [...groups.keys()].sort((a, b) => (a === '#') - (b === '#') || a.localeCompare(b))
	const num = (r) => Number(/\d+/.exec(r)?.[0] ?? 0)
	const html = keys
		.map((k) => {
			const list = groups.get(k).sort((a, b) => num(a.ref) - num(b.ref) || a.ref.localeCompare(b.ref))
			const n = list.filter((s) => taken.has(s.ref)).length
			const chips = list
				.map((s) => {
					const it = taken.get(s.ref) ?? coming.get(s.ref)
					if (!it) return `<span class="st free" title="${esc(s.ref)}: free">${esc(s.ref)}</span>`
					const ac = it.ac
					const who = ac.callsign?.trim() || ac.reg || ac.hex || ''
					const since = it.parked?.since && !it.parked.assumed ? ` · since ${TIME.format(it.parked.since)}` : ''
					const state = taken.has(s.ref) ? `parked${since}` : 'taxiing in'
					const cls = taken.has(s.ref) ? (it.parked?.assumed || ac.standGuessed ? 'taken guess' : 'taken') : 'coming'
					return `<span class="st ${cls} k-${kindOf(ac)}" data-id="${esc(it.id)}" title="${esc(s.ref)}: ${esc(who)}${ac.type ? ` (${esc(ac.type)})` : ''}, ${esc(state)}">${esc(s.ref)}</span>`
				})
				.join('')
			const name = PIERS[k] ?? (k === '#' ? 'Other stands' : `Apron ${k}`)
			return `<details class="pier" data-pier="${esc(k)}"${open.has(k) ? ' open' : ''}><summary><b>${esc(name)}</b><span class="pier-n">${n} of ${list.length} taken</span><i class="pier-bar"><i style="width:${Math.round((100 * n) / Math.max(1, list.length))}%"></i></i></summary><div class="st-grid">${chips}</div></details>`
		})
		.join('')
	return { html: html || '<div class="pc-empty">No stands on the map.</div>', count }
}
