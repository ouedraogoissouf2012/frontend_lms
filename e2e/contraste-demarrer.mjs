// #887 — les constats du parcours « le refus de démarrage lisible sur son fond » (e2e/parcours-contraste-demarrer.mjs),
// purs pour être testés (tests/unit/e2eContrasteDemarrer887.test.js). Le parcours lit les couleurs CALCULÉES par le
// navigateur (`getComputedStyle`) ; ce module en tire le rapport de contraste WCAG 2.x et dit ce qui est attendu.

export const CONTRASTE_MIN = 4.5
export const LISIBLE = `lisible (≥ ${CONTRASTE_MIN}:1)`

/** « rgb(1, 2, 3) » ou « rgba(1, 2, 3, 0.5) » → { r, g, b, a }, ou null. */
export function lireCouleur(texte) {
  const m = String(texte ?? '').match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/)
  if (!m) return null
  const alpha = m[4] === undefined ? 1 : (m[4].endsWith('%') ? Number.parseFloat(m[4]) / 100 : Number(m[4]))
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: alpha }
}

/** Une couleur posée sur une autre (alpha) : la couleur vue. */
export const superposer = (dessus, dessous) => ({
  r: dessus.r * dessus.a + dessous.r * (1 - dessus.a),
  g: dessus.g * dessus.a + dessous.g * (1 - dessus.a),
  b: dessus.b * dessus.a + dessous.b * (1 - dessus.a),
  a: 1,
})

/**
 * Le fond VU sous un élément : ses fonds et ceux de ses ancêtres, du plus proche au plus lointain, superposés jusqu'au
 * premier opaque (sur blanc si aucun ne l'est).
 * @param {string[]} fonds les `background-color` calculés, de l'élément vers la racine
 */
export function fondVu(fonds) {
  const couches = []
  for (const f of fonds ?? []) {
    const c = lireCouleur(f)
    if (!c || c.a === 0) continue
    couches.push(c)
    if (c.a >= 1) break
  }
  return couches.reverse().reduce((dessous, dessus) => superposer(dessus, dessous), { r: 255, g: 255, b: 255, a: 1 })
}

const lineaire = (canal) => {
  const c = canal / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
export const luminance = ({ r, g, b }) => 0.2126 * lineaire(r) + 0.7152 * lineaire(g) + 0.0722 * lineaire(b)

/** Le rapport de contraste WCAG 2.x de deux couleurs opaques. */
export function contraste(a, b) {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (clair + 0.05) / (sombre + 0.05)
}

const hex = ({ r, g, b }) => `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`

/**
 * Le refus lu : sa couleur et les fonds sous lui. LISIBLE au-delà de 4,5:1 ; sinon le rapport et les couleurs.
 * @param {{ couleur: string, fonds: string[] }|null} lu
 */
export function lectureDuContraste(lu) {
  const texte = lireCouleur(lu?.couleur)
  if (!texte) return 'refus non lu'
  const fond = fondVu(lu.fonds)
  const vu = texte.a < 1 ? superposer(texte, fond) : texte
  const rapport = contraste(vu, fond)
  return rapport >= CONTRASTE_MIN ? LISIBLE : `illisible : ${rapport.toFixed(2)}:1 (${hex(vu)} sur ${hex(fond)})`
}

/** Les quatre lectures d'une taille : la carte et la fiche, en clair et en sombre. */
export const LIEUX = Object.freeze([
  { cle: 'carteClair', libelle: 'carte « programmée », thème clair' },
  { cle: 'carteSombre', libelle: 'carte « programmée », thème sombre' },
  { cle: 'ficheClair', libelle: 'fiche de la séance, thème clair' },
  { cle: 'ficheSombre', libelle: 'fiche de la séance, thème sombre' },
])

export const constatsContraste = () => LIEUX.map(({ cle, libelle }) => ({ libelle: `${libelle} : le refus lisible sur son fond`, ou: cle, attendu: LISIBLE }))

/**
 * #887 (ajout de la coordinatrice, découverte de #900) : les boutons pleins de la barre de la salle, « Arrêter
 * l'enregistrement » (enregistrement en cours) et « Quitter le cours », lus dans les deux thèmes par le parcours de
 * la barre (e2e/parcours-barre-de-la-salle.mjs) : leur texte sur leur propre fond.
 */
export const BOUTONS_DE_LA_SALLE = Object.freeze([
  { cle: 'salleArreterClair', libelle: 'salle : « Arrêter l’enregistrement », thème clair' },
  { cle: 'salleArreterSombre', libelle: 'salle : « Arrêter l’enregistrement », thème sombre' },
  { cle: 'salleQuitterClair', libelle: 'salle : « Quitter le cours », thème clair' },
  { cle: 'salleQuitterSombre', libelle: 'salle : « Quitter le cours », thème sombre' },
])

export const constatsContrasteSalle = () => BOUTONS_DE_LA_SALLE.map(({ cle, libelle }) => ({
  libelle: `${libelle} : le texte lisible sur le bouton (#887)`, ou: cle, attendu: LISIBLE,
}))

export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu }) => {
    const lu = String(lectures[ou] ?? '').trim()
    const vert = lu === attendu
    return vert ? { libelle, attendu, vert } : { libelle, attendu, vert, lu: lu || 'rien de lu' }
  })
}

/** @returns {{ markdown: string, vert: boolean }} */
export function resumeContraste(resultats) {
  const lignes = ['### Le refus de démarrage lisible sur son fond (#887)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    if (!r.constats?.length) vert = false
    for (const c of r.constats ?? []) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/contraste-demarrer/{carte,fiche}_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
