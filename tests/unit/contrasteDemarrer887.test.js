// @vitest-environment node
/**
 * #887 — le refus de démarrage de `DemarrerLaVisio` se lit sur SON fond, dans les deux thèmes (≥ 4,5:1, WCAG AA).
 *
 * Le composant sert sur des fonds clairs (carte « terminée », fiche de la séance) ET sur la section « programmée » de
 * la carte, dont le fond est sombre dans les deux thèmes (`--card-bg-dark` = gray-800). Il écrit son refus en
 * `--error-text`, rouge foncé en thème clair : 1,77:1 sur gray-800. La correction : la surface sombre redéfinit
 * `--error-text` pour ce qu'elle contient (un rouge clair) ; la couleur suit ainsi le fond, où que le composant soit.
 *
 * jsdom n'applique pas la cascade des feuilles : le test résout les jetons À LA SOURCE (palette, sémantique, thème
 * clair, thème sombre) et les redéfinitions des surfaces hôtes, puis mesure le contraste comme l'E2E
 * (e2e/parcours-contraste-demarrer.mjs) le mesure dans le navigateur.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CONTRASTE_MIN, contraste } from '../../e2e/contraste-demarrer.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const THEMES = 'src/assets/styles/theme/'

/** Les déclarations `--nom: valeur;` d'un texte CSS. */
function jetons(css) {
  const table = {}
  for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) table[m[1]] = m[2].trim()
  return table
}

const BASE = { ...jetons(lire(`${THEMES}_tokens-palette.css`)), ...jetons(lire(`${THEMES}_tokens-semantic.css`)) }
const THEME = {
  clair: { ...BASE, ...jetons(lire(`${THEMES}_theme-light.css`)) },
  sombre: { ...BASE, ...jetons(lire(`${THEMES}_theme-dark.css`)) },
}

/** Une valeur résolue jusqu'à son hexadécimal (`var(--x)` suivi, repli compris). */
function resoudre(valeur, table, profondeur = 0) {
  const v = String(valeur ?? '').trim()
  if (profondeur > 20) throw new Error(`jeton circulaire : ${v}`)
  const m = v.match(/^var\(\s*(--[a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i)
  if (!m) return v
  return table[m[1]] !== undefined ? resoudre(table[m[1]], table, profondeur + 1) : resoudre(m[2], table, profondeur + 1)
}

const rgb = (hex) => {
  const h = hex.replace('#', '')
  const plein = h.length === 3 ? [...h].map((c) => c + c).join('') : h
  return { r: Number.parseInt(plein.slice(0, 2), 16), g: Number.parseInt(plein.slice(2, 4), 16), b: Number.parseInt(plein.slice(4, 6), 16) }
}

/** Les déclarations d'une règle `selecteur {…}` (première règle dont la liste de sélecteurs le contient). */
function regle(source, selecteur) {
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of sansCommentaires.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map((s) => s.trim()).includes(selecteur)) return m[2]
  }
  return null
}

const DEMARRER = lire('src/components/visio/DemarrerLaVisio.vue')
const CARTE = lire('src/components/seances/SeanceCardActions.vue')
const FICHE = lire('src/views/seances/SeanceDetails.vue')

/** La couleur du refus, lue dans la feuille du composant : `color: var(--x)`. */
const couleurDuRefus = () => regle(DEMARRER, '.demarrer-erreur')?.match(/(?:^|[;\s])color:\s*(var\([^;]+\))/)?.[1]

/** Les surfaces où le composant est monté : le fond, et ce que la surface redéfinit pour son contenu. */
const HOTES = [
  { nom: 'carte « programmée » (fond sombre)', source: CARTE, selecteur: '.action-scheduled' },
  { nom: 'carte « terminée »', source: CARTE, selecteur: '.action-finished' },
  { nom: 'fiche de la séance', source: FICHE, selecteur: '.seance-details > div' },
]

function mesure(hote, theme) {
  const corps = regle(hote.source, hote.selecteur)
  if (corps === null) throw new Error(`règle ${hote.selecteur} introuvable`)
  const table = { ...THEME[theme], ...jetons(corps) }
  const fond = resoudre(corps.match(/background(?:-color)?:\s*([^;]+);/)?.[1], table)
  const texte = resoudre(couleurDuRefus(), table)
  return { fond, texte, rapport: contraste(rgb(texte), rgb(fond)) }
}

describe('#887 — le refus de DemarrerLaVisio, lisible sur chaque fond, dans chaque thème', () => {
  it('le refus lit un jeton (aucune couleur en dur)', () => {
    expect(couleurDuRefus()).toMatch(/^var\(--[a-z0-9-]+/)
  })

  for (const hote of HOTES) {
    for (const theme of ['clair', 'sombre']) {
      it(`${hote.nom}, thème ${theme} : ≥ ${CONTRASTE_MIN}:1`, () => {
        const { fond, texte, rapport } = mesure(hote, theme)
        expect(fond, `fond de ${hote.selecteur}`).toMatch(/^#[0-9a-f]{3,6}$/i)
        expect(texte, 'couleur du refus').toMatch(/^#[0-9a-f]{3,6}$/i)
        expect(rapport, `${texte} sur ${fond} = ${rapport.toFixed(2)}:1`).toBeGreaterThanOrEqual(CONTRASTE_MIN)
      })
    }
  }

  it('la section « en direct » (fond sombre) suit la même règle que « programmée »', () => {
    for (const theme of ['clair', 'sombre']) {
      const { rapport } = mesure({ source: CARTE, selecteur: '.action-active' }, theme)
      expect(rapport).toBeGreaterThanOrEqual(CONTRASTE_MIN)
    }
  })
})
