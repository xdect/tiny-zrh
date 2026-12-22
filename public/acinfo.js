// Tiny ZRH: the aircraft card's details in the manner of Flightradar24: a photo (Planespotters.net), then sections
// for the aircraft, its recent visits to Zurich, altitude and speed, weather, and where the data came from. The
// figures are those heard at the moment the map is drawing it (World.infoAt); what a network does not give is "N/A".

import { TYPE_NAMES } from './shared/cards.js'

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const NA = '<span class="na">N/A</span>'
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('de-CH', { maximumFractionDigits: d, minimumFractionDigits: d }) : undefined)
const TIME = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', day: '2-digit', month: '2-digit' })

/** Registration prefixes and their countries (flag, name): the longest matching prefix wins. */
const PREFIX = {
	HB: ['🇨🇭', 'Switzerland'], D: ['🇩🇪', 'Germany'], F: ['🇫🇷', 'France'], G: ['🇬🇧', 'United Kingdom'], I: ['🇮🇹', 'Italy'], OE: ['🇦🇹', 'Austria'],
	EC: ['🇪🇸', 'Spain'], CS: ['🇵🇹', 'Portugal'], PH: ['🇳🇱', 'Netherlands'], OO: ['🇧🇪', 'Belgium'], LX: ['🇱🇺', 'Luxembourg'], EI: ['🇮🇪', 'Ireland'],
	OY: ['🇩🇰', 'Denmark'], SE: ['🇸🇪', 'Sweden'], LN: ['🇳🇴', 'Norway'], OH: ['🇫🇮', 'Finland'], TF: ['🇮🇸', 'Iceland'], SP: ['🇵🇱', 'Poland'],
	OK: ['🇨🇿', 'Czechia'], OM: ['🇸🇰', 'Slovakia'], HA: ['🇭🇺', 'Hungary'], YR: ['🇷🇴', 'Romania'], LZ: ['🇧🇬', 'Bulgaria'], SX: ['🇬🇷', 'Greece'],
	'9H': ['🇲🇹', 'Malta'], '5B': ['🇨🇾', 'Cyprus'], S5: ['🇸🇮', 'Slovenia'], '9A': ['🇭🇷', 'Croatia'], YU: ['🇷🇸', 'Serbia'], YL: ['🇱🇻', 'Latvia'],
	LY: ['🇱🇹', 'Lithuania'], ES: ['🇪🇪', 'Estonia'], TC: ['🇹🇷', 'Türkiye'], UR: ['🇺🇦', 'Ukraine'], '4X': ['🇮🇱', 'Israel'], A6: ['🇦🇪', 'United Arab Emirates'],
	A7: ['🇶🇦', 'Qatar'], A9C: ['🇧🇭', 'Bahrain'], HZ: ['🇸🇦', 'Saudi Arabia'], SU: ['🇪🇬', 'Egypt'], CN: ['🇲🇦', 'Morocco'], TS: ['🇹🇳', 'Tunisia'],
	'7T': ['🇩🇿', 'Algeria'], ET: ['🇪🇹', 'Ethiopia'], ZS: ['🇿🇦', 'South Africa'], N: ['🇺🇸', 'United States'], C: ['🇨🇦', 'Canada'], XA: ['🇲🇽', 'Mexico'],
	PR: ['🇧🇷', 'Brazil'], PP: ['🇧🇷', 'Brazil'], PT: ['🇧🇷', 'Brazil'], LV: ['🇦🇷', 'Argentina'], B: ['🇨🇳', 'China'], 'B-K': ['🇭🇰', 'Hong Kong'],
	'B-H': ['🇭🇰', 'Hong Kong'], JA: ['🇯🇵', 'Japan'], HL: ['🇰🇷', 'South Korea'], '9V': ['🇸🇬', 'Singapore'], HS: ['🇹🇭', 'Thailand'], VT: ['🇮🇳', 'India'],
	VH: ['🇦🇺', 'Australia'], ZK: ['🇳🇿', 'New Zealand'], '9M': ['🇲🇾', 'Malaysia'], PK: ['🇮🇩', 'Indonesia'], RP: ['🇵🇭', 'Philippines'], EP: ['🇮🇷', 'Iran'],
	UK: ['🇺🇿', 'Uzbekistan'], UP: ['🇰🇿', 'Kazakhstan'], '4L': ['🇬🇪', 'Georgia'], EK: ['🇦🇲', 'Armenia'], '4K': ['🇦🇿', 'Azerbaijan'], T7: ['🇸🇲', 'San Marino'],
	'2-': ['🇬🇬', 'Guernsey'], M: ['🇮🇲', 'Isle of Man'], VP: ['🇧🇲', 'Bermuda'], VQ: ['🇧🇲', 'Bermuda'], P4: ['🇦🇼', 'Aruba'],
}

/** The registration written the usual way (HBJHE -> HB-JHE), where its prefix is known. */
export function regDisplay(reg) {
	const r = String(reg ?? '').toUpperCase()
	if (!r || r.includes('-') || r.startsWith('N')) return r || undefined
	for (const n of [3, 2, 1]) if (PREFIX[r.slice(0, n)]) return `${r.slice(0, n)}-${r.slice(n)}`
	return r
}

function countryOf(reg) {
	const r = regDisplay(reg) ?? ''
	const p = r.split('-')[0]
	return PREFIX[`${p}-${r.split('-')[1]?.[0] ?? ''}`] ?? PREFIX[p] ?? (r.startsWith('N') ? PREFIX.N : undefined)
}

/**
 * A flag as a small picture (flagcdn.com), from its emoji: Windows shows a flag emoji as two letters. The ISO code is
 * read from the emoji's two regional-indicator letters.
 */
function flagImg(emoji) {
	const code = [...emoji].map((ch) => String.fromCharCode(ch.codePointAt(0) - 0x1f1e6 + 97)).join('')
	return /^[a-z]{2}$/.test(code) ? `<img class="flag" src="https://flagcdn.com/w40/${code}.png" alt="" width="20" height="15"> ` : ''
}

/** How the position was found, in words. */
function howFound(pos) {
	if (!pos) return undefined
	if (pos.startsWith('adsb')) return 'Terrestrial ADS-B'
	if (pos === 'mlat') return 'MLAT (worked out by several receivers)'
	if (pos.startsWith('tisb')) return 'TIS-B (relayed by radar)'
	if (pos.startsWith('adsr')) return 'ADS-R (rebroadcast)'
	if (pos.startsWith('mode_s')) return 'Mode S (no position of its own)'
	return pos
}

const SOURCE = { adsbLol: 'adsb.lol', adsbFi: 'adsb.fi', flyItaly: 'FlyItalyADSB', airplanesLive: 'airplanes.live' }

/** Photos by transponder address: hex -> { thumb, link, by } | null (none) | a pending promise. */
const photos = new Map()

/**
 * The photo for the aircraft with transponder address `hex`, from Planespotters.net (fetched by the browser itself,
 * as its terms ask; kept only while the page is open). Calls `done` once it has an answer.
 */
export function photoOf(hex, done) {
	if (!hex) return null
	const have = photos.get(hex)
	if (have !== undefined && !(have instanceof Promise)) return have
	if (!have)
		photos.set(
			hex,
			fetch(`https://api.planespotters.net/pub/photos/hex/${encodeURIComponent(hex)}`)
				.then((r) => (r.ok ? r.json() : undefined))
				.then((j) => {
					const p = j?.photos?.[0]
					photos.set(hex, p ? { thumb: (p.thumbnail_large ?? p.thumbnail)?.src, link: p.link, by: p.photographer } : null)
					done?.()
				})
				.catch(() => photos.set(hex, null)),
		)
	return undefined
}

/** The photo block's HTML: the picture linked to its page on Planespotters.net, with its photographer named. */
export function photoHtml(p) {
	if (!p?.thumb) return ''
	return `<a class="ac-photo" href="${esc(p.link)}" target="_blank" rel="noopener"><img src="${esc(p.thumb)}" alt="Photo of the aircraft" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"><span>© ${esc(p.by)} · Planespotters.net</span></a>`
}

const cell = (label, value) => `<div class="ac-cell"><span>${label}</span><b>${value ?? NA}</b></div>`
const section = (title, body, open = true, right = '') => `<details class="pcard ac-sec"${open ? ' open' : ''}><summary><b>${title}</b><i class="sp"></i>${right}<span class="pc-chev"></span></summary><div class="pc-body ac-grid">${body}</div></details>`

/** The details sections for aircraft `ac` (as the server sends it), with `rows` the card's own [name, value] lines. */
export function infoHtml(ac, rows = [], typeName) {
	const i = ac.info ?? {}
	const id = ac.aircraft ?? {}
	const reg = regDisplay(ac.reg ?? id.reg)
	const c = countryOf(ac.reg ?? id.reg)
	const year = new Date().getFullYear()
	const age = id.built ? `${year - id.built} years (${id.built})` : undefined
	const m = (ft) => (typeof ft === 'number' ? `${num(ft * 0.3048)} m <small>(${num(ft)} ft)</small>` : undefined)
	const kmh = (kt) => (typeof kt === 'number' ? `${num(Math.round((kt * 1.852) / 5) * 5)} km/h <small>(${num(kt)} kt)</small>` : undefined)
	const deg = (v) => (typeof v === 'number' ? `${num(v)}°` : undefined)
	const aircraft = [
		`<div class="ac-cell wide"><span>Aircraft type${ac.type ? ` (${esc(ac.type)})` : ''}</span><b>${esc(id.model ?? TYPE_NAMES[ac.type] ?? ac.type ?? '') || NA}</b></div>`,
		cell('Registration', reg && esc(reg)),
		cell('Country of reg.', c && `${flagImg(c[0])}${esc(c[1])}`),
		cell('Operator', id.operator && esc(id.operator)),
		cell('Age', age),
	].join('')
	const visits = (ac.visits ?? []).map((v) => `<div class="ac-visit"><span>${DAY.format(v.at)} ${TIME.format(v.at)}</span><b>${v.kind === 'landed' ? 'Landed' : 'Took off'}${v.rw ? ` · runway ${esc(v.rw)}` : ''}${v.unheard ? ' <small>(not heard, assumed)</small>' : ''}</b></div>`).join('')
	const vs = typeof i.vsFpm === 'number' ? `${num(Math.round(i.vsFpm / 64) * 64)} ft/min` : undefined
	const motion = [
		cell('Barometric alt.', i.ground ? '0 m <small>(on the ground)</small>' : m(i.altFt)),
		cell('Vertical speed', vs),
		cell('GPS altitude', m(i.altGeomFt)),
		cell('Track', deg(i.trk)),
		cell('Ground speed', kmh(i.gsKt)),
		cell('Heading', deg(i.hdg)),
		cell('True airspeed', kmh(i.tas)),
		cell('Indicated airspeed', kmh(i.ias)),
		cell('Mach', typeof i.mach === 'number' ? num(i.mach, 3) : undefined),
	].join('')
	const weather = [cell('Wind', typeof i.ws === 'number' ? `${num(i.wd)}° · ${num(i.ws)} kt` : undefined), cell('Temperature', typeof i.oat === 'number' ? `${num(i.oat)} °C` : undefined)].join('')
	const ago = i.t ? Math.max(0, Math.round((Date.now() - i.t) / 1000)) : undefined
	const data = [
		`<div class="ac-cell wide"><span>Data source</span><b>${esc(howFound(i.pos) ?? 'ADS-B')}${i.src ? ` · ${esc(SOURCE[i.src] ?? i.src)}` : ''}</b></div>`,
		cell('ICAO 24-bit address', ac.hex && esc(String(ac.hex).toUpperCase())),
		cell('Squawk', i.squawk && esc(i.squawk)),
		cell('Latitude', typeof i.lat === 'number' ? num(i.lat, 5) : undefined),
		cell('Longitude', typeof i.lon === 'number' ? num(i.lon, 5) : undefined),
		cell('Position accuracy', typeof i.nacp === 'number' ? `NACp ${i.nacp}` : undefined),
		cell('Heard', ago === undefined ? undefined : ago < 90 ? `${ago} s before the drawing` : `${Math.round(ago / 60)} min ago`),
	].join('')
	const flight = rows.map(([k, v]) => `<div class="ac-cell wide"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')
	return [
		section('Aircraft', aircraft),
		section(`Recent ${esc(reg ?? 'aircraft')} visits to Zurich`, visits || '<div class="ac-cell wide"><b class="na">None seen in the last few days</b></div>', false),
		section('Altitude &amp; speed', motion),
		section('Weather where it flies', weather, false),
		section('Data source', data),
		flight ? section('This flight at Zurich', flight, false) : '',
	].join('')
}
