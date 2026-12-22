import { specialOf } from './specials.js'
// Aircraft sizes and airline colours, shared by the server (for stand spacing) and the page (for drawing).
import { AIRFRAMES } from './airframes.js'

/**
 * [wingspan, length] in metres by ICAO type, for the types not measured in airframes.js (which holds the rest: a type
 * is in one table or the other, never both). Read them through `size()`.
 */
export const DIMS = {
	A19N: [35.8, 33.8], A319: [35.8, 33.8],
	B39M: [35.9, 42.2],
	B78X: [60.1, 68.3], A306: [44.8, 54.1],
	A339: [64, 63.7], A343: [60.3, 63.7], A388: [79.8, 72.7],
	AT72: [27.05, 27.17], AT75: [27.05, 27.17], DH8D: [28.4, 32.8],
	E190: [28.7, 36.2], E195: [28.7, 38.7], E290: [33.7, 36.2], E295: [35.1, 41.5],
	CRJ7: [23.2, 32.5], CRJ9: [24.9, 36.4], BCS1: [35.1, 35], BCS3: [35.1, 38.7],
	C208: [15.9, 11.5], B350: [17.7, 14.2], PC12: [16.3, 14.4], E35L: [21.2, 26.3], GLF6: [30.4, 30.4], GL7T: [31.7, 33.9],
	CL60: [19.6, 20.9], C56X: [17, 16], C68A: [22, 19], F2TH: [19.3, 20.2], F900: [19.3, 20.2], IL76: [50.5, 46.6],
	// Dimensions from the ICAO Doc 8643 listings (doc8643.com); the HTT-40 from HAL's product page.
	AN32: [29.2, 23.8], D228: [17, 16.6], A748: [30, 20.4], GA5C: [26.7, 28.2], HT40: [11, 10.06],
	// An unmanned aircraft of no stated type: drawn small, not to any real size.
	DRON: [14, 8],
}
/** The same by ADS-B emitter category, for types not listed. */
export const CATEGORY_DIMS = { A1: [11, 9], A2: [20, 20], A3: [35.8, 38], A4: [38, 47], A5: [62, 65], A7: [12, 13] }
export const QUADS = new Set(['A388', 'B744', 'B748', 'A343', 'IL76'])
export const PROPS = new Set(['AT72', 'AT75', 'AT76', 'DH8D', 'C208', 'B350', 'PC12', 'AN32', 'D228', 'A748', 'HT40'])
/**
 * Propeller aircraft laid out unlike the ATR (high wing, T-tail, a propeller on each wing): a low wing, a tailplane on
 * the fuselage, one propeller in the nose, and how many blades each propeller has.
 */
export const LAYOUT = {
	AN32: { lowTail: true, blades: 4 },
	D228: { lowTail: true, blades: 4 },
	A748: { lowWing: true, lowTail: true, blades: 4 },
	HT40: { lowWing: true, lowTail: true, noseProp: true, blades: 4 },
	C208: { noseProp: true, lowTail: true, blades: 3 },
	PC12: { lowWing: true, noseProp: true, blades: 4 },
}
/** Types with upturned wingtips: sharklets, blended and split winglets, and the A350's curved tips. */
export const WINGLETS = new Set(['GA5C', 'A19N', 'A20N', 'A21N', 'B738', 'B739', 'B38M', 'B39M', 'B752', 'B763', 'A359', 'A35K', 'A332', 'A333', 'A339', 'A343', 'E290', 'E295', 'CRJ7', 'CRJ9', 'E35L', 'GLF6', 'GL7T', 'CL60', 'C56X', 'C68A'])

/**
 * An aircraft's size: the one place the server (stands, footprints, queues), the replay and the page (the drawn model,
 * its wheels) read it from. Measured in airframes.js where the type is there, else from DIMS, else by its ADS-B
 * category. { span, length, noseGear: nose tip to nose wheel, wheelbase: nose wheel to main wheels, measured }, metres;
 * where airframes.js gives no gear, by class proportions (a turboprop's nose wheel 10 % of its length back and its main
 * wheels 40 % behind that; a jet's 12 %, and 34 %, or 38 % on a widebody).
 */
export function size(type, category) {
	const a = AIRFRAMES[type]
	const [span, length] = a?.S ? [a.S, a.L] : DIMS[type] ?? CATEGORY_DIMS[category] ?? CATEGORY_DIMS.A3
	const prop = PROPS.has(type)
	return {
		span, length, measured: !!a?.S,
		noseGear: a?.noseGear ?? (prop ? 0.1 : 0.12) * length,
		wheelbase: a?.base ?? (prop ? 0.4 : span > 44 ? 0.38 : 0.34) * length,
	}
}
/** Whether a type's size is known (in either table), not taken from its category. */
export const known = (type) => !!(AIRFRAMES[type]?.S || DIMS[type])
/** [wingspan, length], metres, as `size()` has them. */
export const dims = (type, category) => {
	const s = size(type, category)
	return [s.span, s.length]
}

/**
 * Airlines by ICAO callsign prefix: IATA code, name and paint. `tail` is the airline's colour (the fin's, and the
 * stripe on its flights' cards); `fin` the fin's own where that is another (a white fin), `finBands` bands across it.
 * `body`, `belly` (and `bellyAt`, how high it comes as a share of the cabin's height, and `line`, the colour of the
 * line along its top), `engine` and `lip` (the cowls and their intake lips), `winglet`. `cheat` lines along the
 * fuselage, each [height as a share of the cabin's, width in metres, colour]. `sweeps` colours carried across the rear
 * fuselage, each [where its front edge crosses the crown, the keel (shares of the length), colour]. `title` the name
 * as painted, `over` a smaller line above it, `text` and `overText` their colours, `titleAt` its middle (a share of
 * the length back from the nose), `titleZ` its foot and head (shares of the cabin's height), `titleWide` how much
 * wider than a plain bold face its letters are. `flag` where the Indian flag is painted, [share of the length back from
 * the nose, height as a share of the cabin's]; `wingletLow` the lower blade of a split wingtip, `wingletIn` the face of a winglet towards the fuselage where it is
 * another colour than the outboard face (`winglet`). `scheme`: one of aircraft3d.js's own (the four airlines that are
 * 85 % of BLR's traffic).
 * Where each colour sits was taken from photographs of the real aircraft (docs/AIRFRAMES.md §7); the colours
 * themselves from the airlines' published brand colours where there are any, else from sunlit photographs.
 * Fly91's ICAO code is GOA (it was listed as FLG, so its aircraft went unpainted).
 */
export const AIRLINES = {
	IGO: { iata: '6E', name: 'IndiGo', scheme: 'indigo', tail: '#1b2a8a', belly: '#1b2a8a', accent: '#86b9e2', engine: '#1b2a8a', winglet: '#1b2a8a', titleAt: 0.3, titleZ: [0.43, 0.82], titleWide: 1.4, flag: [0.76, 0.5] },
	AIC: { iata: 'AI', name: 'Air India', scheme: 'airindia', tail: '#c8102e', body: '#fbfaf6', belly: '#c8102e', accent: '#c0914d', accent2: '#5d2d8a', engine: '#c8102e', lip: '#c0914d', winglet: '#c0914d', wingletIn: '#c8102e', flag: [0.765, 0.66], title: 'AIR INDIA', titleAt: 0.39, titleZ: [0.42, 0.86], titleWide: 1.3 },
	AXB: { iata: 'IX', name: 'Air India Express', scheme: 'express', tail: '#ff6423', accent: '#4fb3b8', engine: '#ff6423', winglet: '#ff6423', title: 'express', over: 'AIR INDIA', overText: '#d8233d', titleAt: 0.3, titleZ: [0.4, 0.74], titleWide: 1.25, flag: [0.1, 0.6] },
	AKJ: { iata: 'QP', name: 'Akasa Air', scheme: 'akasa', tail: '#ff6300', text: '#4b2e91', engine: '#ff6300', winglet: '#ff6300', wingletLow: '#4b2e91', titleAt: 0.28, titleZ: [0.45, 0.82], titleWide: 1.45, flag: [0.6, 0.8] },
	SEJ: { iata: 'SG', name: 'SpiceJet', tail: '#d7212e', engine: '#d7212e', winglet: '#d7212e', sweeps: [[0.88, 0.74, '#d7212e']], titleAt: 0.3, titleZ: [0.5, 0.82] },
	LLR: { iata: '9I', name: 'Alliance Air', tail: '#e2231a', fin: '#ffffff', finBands: ['#e2231a', '#f28c28'], cheat: [[0.42, 0.18, '#e2231a']] },
	SDG: { iata: 'S5', name: 'Star Air', tail: '#1d3c8f', text: '#e2452b', sweeps: [[0.82, 0.66, '#f26522'], [0.87, 0.76, '#1d3c8f']] },
	GOA: { iata: 'IC', name: 'Fly91', title: 'FLY91', tail: '#1b6fa8', engine: '#1b6fa8', sweeps: [[0.9, 0.7, '#1b6fa8']], titleAt: 0.3, titleZ: [0.42, 0.84], titleWide: 1.2 },
	BDA: { iata: 'BZ', name: 'Blue Dart', title: 'BLUE DART', tail: '#0b3a8f', fin: '#ffffff', finBands: ['#0b3a8f', '#3aa935'], cheat: [[0.59, 0.26, '#0b3a8f'], [0.52, 0.13, '#3aa935']] },
	UPS: { iata: '5X', name: 'UPS', tail: '#351c15', sweeps: [[0.885, 0.575, '#ffb500'], [0.9, 0.6, '#351c15']] },
	UAE: { iata: 'EK', name: 'Emirates', tail: '#ffffff', text: '#b8985a', art: 'flag', titleAt: 0.3, titleZ: [0.66, 0.94], titleWide: 1.15 },
	QTR: { iata: 'QR', name: 'Qatar Airways', tail: '#5c0632', body: '#dcdde0', title: 'QATAR', titleAt: 0.3, titleZ: [0.55, 0.86] },
	ETD: { iata: 'EY', name: 'Etihad', title: 'ETIHAD', tail: '#a8894f', body: '#e4dac6', belly: '#e4dac6', text: '#8a6d3b' },
	SIA: { iata: 'SQ', name: 'Singapore Airlines', title: 'SINGAPORE AIRLINES', tail: '#0f2d62', art: 'bird', cheat: [[0.46, 0.3, '#0f2d62'], [0.4, 0.1, '#d6a637']], titleZ: [0.72, 0.88] },
	THA: { iata: 'TG', name: 'Thai Airways', title: 'THAI', tail: '#4b2a7c', sweeps: [[0.8, 0.5, '#b5338a'], [0.835, 0.57, '#c9a24a'], [0.855, 0.62, '#4b2a7c']] },
	DLH: { iata: 'LH', name: 'Lufthansa', tail: '#0b1f4f', sweeps: [[0.875, 0.83, '#0b1f4f']] },
	BAW: { iata: 'BA', name: 'British Airways', title: 'BRITISH AIRWAYS', tail: '#0b2b6b', belly: '#0b2b6b', line: '#c8102e', bellyAt: 0.3 },
	CPA: { iata: 'CX', name: 'Cathay Pacific', title: 'CATHAY PACIFIC', tail: '#006564', belly: '#c9cfce', line: '#006564', bellyAt: 0.3 },
	KLM: { iata: 'KL', name: 'KLM', tail: '#00a1de', body: '#00a1de', fin: '#ffffff', belly: '#ffffff', line: '#0b2b6b', bellyAt: 0.45, text: '#ffffff' },
	AFR: { iata: 'AF', name: 'Air France', title: 'AIRFRANCE', tail: '#0a2a66' },
	MAS: { iata: 'MH', name: 'Malaysia Airlines', tail: '#0b2e6f', fin: '#ffffff', finBands: ['#0b2e6f', '#c8102e'], cheat: [[0.31, 0.2, '#0b2e6f'], [0.22, 0.16, '#c8102e']] },
	SVA: { iata: 'SV', name: 'Saudia', tail: '#0d6b3c', body: '#f1ead9' },
	GFA: { iata: 'GF', name: 'Gulf Air', title: 'GULF AIR', tail: '#b08d57', engine: '#b08d57', text: '#2a2a2a' },
	OMA: { iata: 'WY', name: 'Oman Air', title: 'OMAN AIR', tail: '#0a84d6', text: '#0a84d6' },
	KAC: { iata: 'KU', name: 'Kuwait Airways', title: 'KUWAIT', tail: '#1b4aa8', sweeps: [[0.84, 0.74, '#1b4aa8']] },
	ALK: { iata: 'UL', name: 'SriLankan', tail: '#b4122b', text: '#0b4f8a' },
	ABY: { iata: 'G9', name: 'Air Arabia', tail: '#d7262d', sweeps: [[0.88, 0.8, '#d7262d']] },
	FDB: { iata: 'FZ', name: 'flydubai', tail: '#0b63b6', finBands: ['#f58220'], text: '#0b63b6' },
	TGW: { iata: 'TR', name: 'Scoot', title: 'scoot', tail: '#ffd400', body: '#ffd400', belly: '#ffffff', line: '#ffffff', bellyAt: 0.42, text: '#1a1a1a', titleZ: [0.55, 0.88] },
	MXD: { iata: 'OD', name: 'Batik Air Malaysia', title: 'Batik Air', tail: '#a51c30', sweeps: [[0.83, 0.7, '#a51c30']] },
	VJC: { iata: 'VJ', name: 'VietJet', tail: '#e31e25', engine: '#e31e25', sweeps: [[0.78, 0.4, '#ffd400'], [0.8, 0.44, '#e31e25']] },
	AIQ: { iata: 'FD', name: 'Thai AirAsia', title: 'AirAsia', tail: '#e31e25', body: '#e31e25', belly: '#ffffff', line: '#ffffff', bellyAt: 0.3, engine: '#e31e25', text: '#ffffff', titleZ: [0.5, 0.86] },
	JAL: { iata: 'JL', name: 'Japan Airlines', title: 'JAPAN AIRLINES', tail: '#c8102e', fin: '#ffffff', text: '#1a1a1a' },
	ETH: { iata: 'ET', name: 'Ethiopian', tail: '#0f8a3c', fin: '#ffffff', finBands: ['#078930', '#fcdd09', '#da121a'], text: '#b5121b' },
	QFA: { iata: 'QF', name: 'Qantas', title: 'QANTAS', tail: '#e0001b', text: '#2b2b2b', sweeps: [[0.8, 0.93, '#e0001b']] },
	VIR: { iata: 'VS', name: 'Virgin Atlantic', tail: '#c8102e', engine: '#c8102e', text: '#5a2a6e' },
	THY: { iata: 'TK', name: 'Turkish Airlines', title: 'TURKISH AIRLINES', tail: '#c8102e', belly: '#c8102e', bellyAt: 0.2, text: '#1e2a44' },
	FDX: { iata: 'FX', name: 'FedEx', tail: '#4d148c', sweeps: [[0.9, 0.855, '#4d148c']], titleAt: 0.22, titleZ: [0.5, 0.9] },
	// Seen most at Zurich (Tiny ZRH). Colours from the airlines' published brand colours where there are any.
	SWR: { iata: 'LX', name: 'Swiss', title: 'SWISS', tail: '#e1001a', text: '#1a1a1a', engine: '#e1001a', titleAt: 0.3, titleZ: [0.5, 0.86], titleWide: 1.3 },
	EDW: { iata: 'WK', name: 'Edelweiss', title: 'edelweiss', tail: '#d3001f', text: '#d3001f', engine: '#d3001f', titleAt: 0.3, titleZ: [0.48, 0.84] },
	OAW: { iata: '2L', name: 'Helvetic Airways', title: 'HELVETIC', tail: '#8b1d2c', text: '#8b1d2c', engine: '#8b1d2c' },
	EZS: { iata: 'DS', name: 'easyJet Switzerland', title: 'easyJet', tail: '#ff6600', engine: '#ff6600', text: '#ff6600', titleAt: 0.32, titleZ: [0.5, 0.86] },
	EZY: { iata: 'U2', name: 'easyJet', title: 'easyJet', tail: '#ff6600', engine: '#ff6600', text: '#ff6600', titleAt: 0.32, titleZ: [0.5, 0.86] },
	EJU: { iata: 'EC', name: 'easyJet Europe', title: 'easyJet', tail: '#ff6600', engine: '#ff6600', text: '#ff6600', titleAt: 0.32, titleZ: [0.5, 0.86] },
	GSW: { iata: 'GM', name: 'Chair Airlines', title: 'Chair', tail: '#9ea3a8', text: '#4a4f55' },
	AUA: { iata: 'OS', name: 'Austrian', title: 'Austrian', tail: '#e30613', belly: '#e30613', bellyAt: 0.25, text: '#e30613' },
	EWG: { iata: 'EW', name: 'Eurowings', title: 'eurowings', tail: '#a5027d', engine: '#a5027d', text: '#a5027d' },
	BEL: { iata: 'SN', name: 'Brussels Airlines', title: 'brussels airlines', tail: '#002b5c', text: '#002b5c' },
	SAS: { iata: 'SK', name: 'SAS', title: 'SAS', tail: '#000a3c', engine: '#000a3c', text: '#000a3c' },
	FIN: { iata: 'AY', name: 'Finnair', title: 'FINNAIR', tail: '#0b1560', text: '#0b1560' },
	TAP: { iata: 'TP', name: 'TAP Air Portugal', title: 'TAP', tail: '#d4002a', engine: '#d4002a', text: '#00a650' },
	IBE: { iata: 'IB', name: 'Iberia', title: 'IBERIA', tail: '#d7192d', sweeps: [[0.86, 0.8, '#ffcc00']], text: '#d7192d' },
	VLG: { iata: 'VY', name: 'Vueling', title: 'vueling', tail: '#ffcc00', text: '#4d4d4d', engine: '#ffcc00' },
	AEE: { iata: 'A3', name: 'Aegean', title: 'AEGEAN', tail: '#0b2d6b', text: '#0b2d6b' },
	ITY: { iata: 'AZ', name: 'ITA Airways', title: 'ITA', tail: '#0b2c74', body: '#ffffff', text: '#0b2c74' },
	LOT: { iata: 'LO', name: 'LOT Polish Airlines', title: 'LOT', tail: '#0b3b7a', text: '#0b3b7a' },
	BTI: { iata: 'BT', name: 'airBaltic', title: 'airBaltic', tail: '#b7d300', text: '#b7d300', engine: '#b7d300' },
	CTN: { iata: 'OU', name: 'Croatia Airlines', title: 'CROATIA', tail: '#0b3b8f', text: '#0b3b8f' },
	SXS: { iata: 'XQ', name: 'SunExpress', title: 'SunExpress', tail: '#f9b000', text: '#0b2b6b' },
	PGT: { iata: 'PC', name: 'Pegasus', title: 'flypgs.com', tail: '#fdc300', text: '#c8102e' },
	WZZ: { iata: 'W6', name: 'Wizz Air', title: 'WIZZ', tail: '#c6007e', engine: '#c6007e', text: '#c6007e' },
	ACA: { iata: 'AC', name: 'Air Canada', title: 'AIR CANADA', tail: '#1a1a1a', text: '#1a1a1a' },
	UAL: { iata: 'UA', name: 'United', title: 'UNITED', tail: '#002244', belly: '#0b3d91', bellyAt: 0.3, text: '#002244' },
	DAL: { iata: 'DL', name: 'Delta', title: 'DELTA', tail: '#c01933', belly: '#0b2b6b', bellyAt: 0.3, text: '#0b2b6b' },
	AAL: { iata: 'AA', name: 'American Airlines', title: 'American', tail: '#c8102e', body: '#d7dade', text: '#0078d2' },
	ELY: { iata: 'LY', name: 'El Al', title: 'EL AL', tail: '#0b2b6b', text: '#0b2b6b' },
	MSR: { iata: 'MS', name: 'EgyptAir', title: 'EGYPTAIR', tail: '#0b2b6b', text: '#0b2b6b' },
	CCA: { iata: 'CA', name: 'Air China', title: 'AIR CHINA', tail: '#c8102e', text: '#1a1a1a' },
	KAL: { iata: 'KE', name: 'Korean Air', title: 'KOREAN AIR', tail: '#00256c', body: '#a7cce6', belly: '#c9cdd2', text: '#00256c' },
	ROT: { iata: 'RO', name: 'TAROM', title: 'TAROM', tail: '#0b2b6b', text: '#0b2b6b' },
	AFL: { iata: 'SU', name: 'Aeroflot', tail: '#0b2b6b' },
	BCS: { iata: 'QY', name: 'European Air Transport', tail: '#1a1a1a' },
	CLX: { iata: 'CV', name: 'Cargolux', title: 'CARGOLUX', tail: '#c8102e', text: '#0b2b6b' },
}
const BY_IATA = Object.fromEntries(Object.entries(AIRLINES).map(([icao, a]) => [a.iata, { icao, ...a }]))
const PLAIN = { tail: '#6f7f95', body: '#ffffff' }

/** Paint for an aircraft, from its callsign (IGO478) or its flight number's airline code (6E). */
export function livery(callsign, iata, reg) {
	const a = AIRLINES[(callsign ?? '').slice(0, 3)] ?? BY_IATA[iata] ?? PLAIN
	// Everything the airline's entry says of its paint (aircraft3d.js reads it), over the plain colours.
	const { iata: _code, icao: _prefix, ...paint } = a
	// (Tiny ZRH) A special scheme known by registration (shared/specials.js) over that.
	return { body: '#ffffff', belly: '#d9dde3', engine: '#c9d0d9', ...paint, ...(specialOf(reg)?.paint ?? {}) }
}
/** IGO478 -> 6E478, or undefined when the airline is not known or the callsign is not a plain number. */
export function flightNumber(callsign) {
	const m = /^([A-Z]{3})0*(\d{1,4})$/.exec(callsign ?? '')
	const a = m && AIRLINES[m[1]]
	return a ? a.iata + m[2] : undefined
}
