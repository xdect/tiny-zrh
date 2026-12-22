// The map the Cloudflare worker ships (docs/HOSTING.md §4.1), built once here instead of each time it wakes: the
// OpenStreetMap map (data/airport.json) with the X-Plane layout over it, the stands moved to where aircraft stop
// (data/stand-fixes.json), and the stands with docking guidance. Written to worker/build/airport.json (not committed).
// usage: node tools/deploy/map.mjs
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { owner, verifier } from '../insights/key.mjs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const { calibrateStands, VOBL_DOCKING } = await import(pathToFileURL(path.join(root, 'src/world.mjs')).href)
const { readXplane, applyXplane } = await import(pathToFileURL(path.join(root, 'src/xplane.mjs')).href)
const airport = JSON.parse(readFileSync(path.join(root, 'data/airport.json'), 'utf8'))
const x = applyXplane(airport, readXplane())
let fixes = {}
try { fixes = JSON.parse(readFileSync(path.join(root, 'data/stand-fixes.json'), 'utf8')) } catch {}
const { prepareZurich } = await import(pathToFileURL(path.join(root, 'src/zurich.mjs')).href)
for (const line of prepareZurich(airport)) console.log(line)
const moved = calibrateStands(airport, fixes)
const seed = path.join(root, 'data/learned-routes.json')
if (existsSync(seed)) airport.taxiHistory = JSON.parse(readFileSync(seed, 'utf8'))
mkdirSync(path.join(root, 'worker/build'), { recursive: true })
writeFileSync(path.join(root, 'worker/build/owner.json'), JSON.stringify({ verifier: verifier(owner()) }))
const out = JSON.stringify(airport)
writeFileSync(path.join(root, 'worker/build/airport.json'), out)
console.log(`worker/build/airport.json: ${(out.length / 1024).toFixed(0)} KB; X-Plane: ${x.named} stands named, ${x.moved} moved; ${moved} calibrated`)
