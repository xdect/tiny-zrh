// Zurich's operating concepts (Betriebskonzepte): which runway ends take landings and which take-offs. Unlike
// Bengaluru's two parallel runways, Zurich's three cross, and the concept in use follows the time of day, the day of
// the week and the wind (Flughafen Zürich's published operating rules, simplified):
// - Nord, by day: landing 14, taking off from 16 (and 28 for some routes and heavies).
// - Ost, in the evening from 21:00 and with westerly wind: landing 28, taking off from 32 (and 34).
// - Süd, early in the morning (to 07:00 on weekdays, 09:00 at weekends): landing 34, taking off from 32 (and 28).
// What the model has seen land and take off lately always comes first (src/world.mjs activeDir).
import { localHour, tzOffset } from './geo.js'

export const CONCEPTS = {
	nord: { name: 'north', arr: ['14'], dep: ['16', '28'] },
	ost: { name: 'east', arr: ['28'], dep: ['32', '34'] },
	sued: { name: 'south', arr: ['34'], dep: ['32', '28'] },
}

/** The concept a runway end seen in use points to: by a landing (`kind` 'arr') or a take-off ('dep'). */
export function conceptOf(id, kind) {
	if (kind === 'arr') return { 14: 'nord', 28: 'ost', 34: 'sued', 16: 'nord', 32: 'ost', 10: 'ost' }[id]
	return { 16: 'nord', 28: 'nord', 32: 'ost', 34: 'ost', 14: 'nord', 10: 'ost' }[id]
}

/** The concept by the clock and the wind, when nothing has been seen to use a runway lately. */
export function conceptByClock(now, wind) {
	// A westerly of some strength puts the tailwind on 14: landings turn to 28.
	if (wind?.dir !== undefined && wind.kt >= 10 && wind.dir >= 210 && wind.dir <= 320) return 'ost'
	const h = localHour(now)
	const day = new Date(now + tzOffset(now)).getUTCDay()
	const weekend = day === 0 || day === 6
	if (h >= 21 || h < 5) return 'ost'
	if (h < (weekend ? 9 : 7)) return 'sued'
	return 'nord'
}
