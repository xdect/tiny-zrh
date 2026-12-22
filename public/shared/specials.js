// Tiny ZRH: aircraft in special paint, by registration (written without the dash). `name` is what the card and the
// spotter hints call it; `paint`, where given, is laid over the airline's own colours (shared/types.js livery) and is
// only a likeness. Where how a scheme looks is not known well enough to draw, it has no paint: the aircraft is drawn
// in its airline's colours and only named as special. Add new ones here.
// Source: the German Wikipedia's list of Swiss's current special schemes (seen December 2026).
export const SPECIALS = {
	HBIJN: { name: 'Star Alliance', paint: { tail: '#1d1d1f', engine: '#1d1d1f', title: 'STAR ALLIANCE', text: '#1d1d1f', titleWide: 1.6 } },
	HBIJO: { name: 'Star Alliance', paint: { tail: '#1d1d1f', engine: '#1d1d1f', title: 'STAR ALLIANCE', text: '#1d1d1f', titleWide: 1.6 } },
	HBIFA: { name: '«Wanderlust»' },
}

/** The special scheme of the aircraft registered `reg` ('HB-IJN' or 'HBIJN'), or undefined. */
export const specialOf = (reg) => SPECIALS[String(reg ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase()]
