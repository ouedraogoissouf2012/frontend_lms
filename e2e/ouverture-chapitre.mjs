// #913 (D1) — les constats du parcours « l'ouverture d'un chapitre ne se perd jamais » (e2e/parcours-ouverture-chapitre.mjs),
// purs pour être testés (tests/unit/e2eOuvertureChapitre913.test.js). Le parcours lit les écritures `POST
// /chapters/{id}/time` émises par la page de l'apprenant (corps et réponse du serveur), puis relit le temps sur le
// serveur ; ce module dit ce qui est attendu, et pourquoi. Rien de lu n'est jamais vert.

/** Le temps passé sur le chapitre avant de masquer la page ou de fermer l'onglet, en secondes. */
export const LECTURE_SECONDES = 8
/** Le temps écrit doit être celui de la lecture, à l'arrondi et au rendu près : ni moins de 6 s, ni plus de 30 s. */
export const BORNES_TEMPS = Object.freeze({ min: LECTURE_SECONDES - 2, max: 30 })

const dansLesBornes = (s) => Number.isInteger(s) && s >= BORNES_TEMPS.min && s <= BORNES_TEMPS.max

/**
 * Exactement une écriture d'ouverture : 0 s envoyée, acceptée par le serveur (200).
 * @param {{ secondes?: unknown, statut?: unknown }[]} ecritures
 */
export function ouvertureSeule(ecritures) {
  return Array.isArray(ecritures) && ecritures.length === 1
    && ecritures[0]?.secondes === 0 && ecritures[0]?.statut === 200
}

/**
 * Page masquée après la lecture : exactement UNE écriture du temps lu, acceptée par le serveur ; le `pagehide` qui
 * suit n'écrit plus rien. Aucune écriture au masquage est rouge, même si le `pagehide` n'écrit rien.
 * @param {{ auMasquage?: { secondes?: unknown, statut?: unknown }[], auPagehide?: unknown[] }} lu
 */
export function uneSeuleEcritureDuTemps(lu) {
  const auMasquage = lu?.auMasquage
  return Array.isArray(auMasquage) && auMasquage.length === 1
    && dansLesBornes(auMasquage[0]?.secondes) && auMasquage[0]?.statut === 200
    && Array.isArray(lu?.auPagehide) && lu.auPagehide.length === 0
}

/**
 * Le temps relu sur le serveur (`GET /chapters/{id}/progress`, `data.time_spent_seconds`) : celui de la lecture.
 * @param {{ statut?: unknown, secondes?: unknown }} lu
 */
export function tempsRelu(lu) {
  return lu?.statut === 200 && dansLesBornes(lu?.secondes)
}

/**
 * Le temps du chapitre masqué relu sur le serveur est CELUI écrit au masquage : un temps venu d'ailleurs (celui d'un
 * autre chapitre, compté au mauvais) ne suffit pas. Aucune écriture au masquage est rouge.
 * @param {{ statut?: unknown, secondes?: unknown, ecrit?: unknown }} lu
 */
export function tempsReluEgalAEcrit(lu) {
  return tempsRelu(lu) && Number.isInteger(lu?.ecrit) && lu.secondes === lu.ecrit
}

/**
 * Chaque constat : où il se lit (`ou`), ce qui est attendu (dit en clair) et son juge (pur). Les lectures absentes
 * sont ROUGES : rien n'est supposé.
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'ouvertureBreve',
    libelle: 'Chapitre affiché puis quitté en moins de 5 s : son ouverture est écrite, une fois',
    attendu: 'une écriture de 0 s, acceptée (200), et rien d’autre sur ce chapitre',
    juger: ouvertureSeule,
  },
  {
    ou: 'ouvertureSuivante',
    libelle: 'Le chapitre suivant affiché : son ouverture est écrite, sans le temps du chapitre quitté',
    attendu: 'une écriture de 0 s, acceptée (200)',
    juger: ouvertureSeule,
  },
  {
    ou: 'masquage',
    libelle: `Page masquée après ${LECTURE_SECONDES} s de lecture : le temps part une seule fois`,
    attendu: `une écriture de ${BORNES_TEMPS.min} à ${BORNES_TEMPS.max} s au masquage, acceptée (200) ; rien au pagehide qui suit`,
    juger: uneSeuleEcritureDuTemps,
  },
  {
    ou: 'tempsMasquage',
    libelle: 'Relu sur le serveur : le temps du chapitre masqué, celui écrit au masquage',
    attendu: `\`time_spent_seconds\` de ${BORNES_TEMPS.min} à ${BORNES_TEMPS.max}, égal au temps écrit au masquage`,
    juger: tempsReluEgalAEcrit,
  },
  {
    ou: 'tempsFermeture',
    libelle: `Onglet fermé après ${LECTURE_SECONDES} s de lecture, sans masquage : le temps est relu sur le serveur`,
    attendu: `\`time_spent_seconds\` de ${BORNES_TEMPS.min} à ${BORNES_TEMPS.max}`,
    juger: tempsRelu,
  },
])

const dire = (lu) => {
  if (lu === undefined || lu === null || lu === '') return 'rien de lu'
  return typeof lu === 'string' ? lu : JSON.stringify(lu)
}

/** @returns {{ libelle: string, attendu: string, vert: boolean, lu?: string }[]} */
export function constater(lectures) {
  return CONSTATS.map(({ ou, libelle, attendu, juger }) => {
    const vert = juger(lectures?.[ou]) === true
    return vert ? { libelle, attendu, vert } : { libelle, attendu, vert, lu: dire(lectures?.[ou]) }
  })
}

/** @returns {{ markdown: string, vert: boolean }} */
export function resumeOuvertureChapitre(resultats) {
  const lignes = ['### L’ouverture d’un chapitre ne se perd jamais, son temps survit à l’onglet fermé (#913 D1)', '']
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
  lignes.push('Captures : `captures/ouverture-chapitre/{chapitre-suivant,page-masquee,onglet-avant-fermeture}_grand.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
