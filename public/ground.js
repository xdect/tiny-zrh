// Start these independently of the airport map. Missing imagery should never hide the village houses or mapped trees.
const json = async (name) => {
	try {
		const r = await fetch('/ground/' + name + '.json')
		if (r.ok) return await r.json()
	} catch {}
}

// On a phone (short side under 700 CSS px) the picture at half its size: whole, it is 54 MB once decoded, and with the
// rest of the page iOS closed and reloaded it. It is drawn to the same ground either way (sentinel.json's extent).
const small = Math.min(screen.width, screen.height) < 700

async function satellite() {
	for (const name of [...(small ? ['sentinel-s.webp'] : []), 'sentinel.webp', 'sentinel.png']) {
		const img = new Image()
		img.src = '/ground/' + name
		try {
			await img.decode()
			return img
		} catch {}
	}
}

export async function loadGround() {
	const [meta, img, plots, mapped] = await Promise.all([json('sentinel'), satellite(), json('plots'), json('trees')])
	return { ...meta, img, plots, trees: mapped?.trees }
}
