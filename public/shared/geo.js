// Shared by the server and the page: a flat local frame in metres, x east and y north of the airfield's middle.
export const ORIGIN = { lat: 47.4625, lon: 8.5505 }
/** Field elevation, metres. */
export const ELEV_M = 432
/** The airport's time zone, for clocks and the hours of the day (Zurich keeps summer time). */
export const TZ = 'Europe/Zurich'
const tzParts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
/** How far (ms) Zurich's clock is ahead of UTC at moment `ms`: one hour in winter, two in summer. */
export function tzOffset(ms) {
	const p = Object.fromEntries(tzParts.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]))
	return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60_000) * 60_000
}
/** The hour of the day at Zurich (0 to 24, with its fraction) at moment `ms`. */
export const localHour = (ms) => ((((ms + tzOffset(ms)) / 3_600_000) % 24) + 24) % 24
export const FT = 0.3048
export const KT = 0.514444

const D = Math.PI / 180
const KY = 6378137 * D
const KX = KY * Math.cos(ORIGIN.lat * D)

export const toXY = (lat, lon) => [(lon - ORIGIN.lon) * KX, (lat - ORIGIN.lat) * KY]
export const toLatLon = (x, y) => [ORIGIN.lat + y / KY, ORIGIN.lon + x / KX]
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** Compass bearing from a to b, degrees clockwise from north. */
export const bearing = (a, b) => ((Math.atan2(b[0] - a[0], b[1] - a[1]) / D) + 360) % 360
/** Unit vector for a compass bearing. */
export const unit = (deg) => [Math.sin(deg * D), Math.cos(deg * D)]
/** a - b, wrapped to -180..180. */
export const angDiff = (a, b) => ((((a - b) % 360) + 540) % 360) - 180
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export const lerp = (a, b, t) => a + (b - a) * t
