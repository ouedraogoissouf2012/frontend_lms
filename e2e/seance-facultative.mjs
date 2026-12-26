// #913 (R5', lms_backend#1958) — les constats du parcours « la séance facultative » (e2e/parcours-seance-facultative.mjs),
// purs pour être testés (tests/unit/e2eSeanceFacultative913.test.js). Le parcours lit l'écran, la requête de création
// et la réponse du serveur ; ce module dit ce qui est attendu, et pourquoi. Rien de lu n'est jamais vert.

/** Le libellé de la case du formulaire « Nouvelle séance ». */
export const LIBELLE_CASE = 'Séance facultative'
/** Le badge d'une séance facultative, sur les cartes et les fiches. */
export const BADGE = 'Facultatif'

const estId = (id) => Number.isInteger(id) && id > 0

/**
 * La séance créée case cochée : la requête dit `facultative: true`, et le serveur la rend facultative.
 * @param {{ id?: number, envoye?: unknown, rendu?: unknown }} lu
 */
export function creeeFacultative(lu) {
  return estId(lu?.id) && lu.envoye === true && lu.rendu === true
}

/**
 * La séance créée case NON cochée : la requête ne la dit pas facultative, et le serveur la rend obligatoire.
 * @param {{ id?: number, envoye?: unknown, rendu?: unknown }} lu
 */
export function creeeOrdinaire(lu) {
  return estId(lu?.id) && lu.envoye !== true && lu.rendu === false
}

/**
 * Le badge, compté là où la séance se lit : exactement un sur la séance facultative, aucun sur l'ordinaire. Un lieu
 * non lu (compte nul) est rouge.
 * @param {{ facultative?: ?number, ordinaire?: ?number }} lu
 */
export function badgeSeulSurLaFacultative(lu) {
  return lu?.facultative === 1 && lu?.ordinaire === 0
}

/**
 * Chaque constat : où il se lit (`ou`), ce qui est attendu (dit en clair) et son juge (pur). Les lectures absentes
 * sont ROUGES : rien n'est supposé.
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'caseOfferte',
    libelle: `Nouvelle séance (enseignant d’une école autonome) : la case « ${LIBELLE_CASE} » est offerte`,
    attendu: 'la case visible, non cochée à l’ouverture',
    juger: (lu) => lu === 'visible, non cochée',
  },
  {
    ou: 'facultative',
    libelle: 'Case cochée : la séance part facultative, et le serveur la rend facultative',
    attendu: '`facultative: true` envoyé, `data.facultative` vrai',
    juger: creeeFacultative,
  },
  {
    ou: 'ordinaire',
    libelle: 'Case non cochée : la séance reste obligatoire',
    attendu: '`facultative` ni vrai ni envoyé à vrai, `data.facultative` faux',
    juger: creeeOrdinaire,
  },
  {
    ou: 'carteEnseignant',
    libelle: `Liste de l’enseignant : « ${BADGE} » sur la carte de la séance facultative, rien sur l’ordinaire`,
    attendu: 'un badge sur la facultative, aucun sur l’ordinaire',
    juger: badgeSeulSurLaFacultative,
  },
  {
    ou: 'apprenant',
    libelle: `Emploi du temps de l’apprenant : « ${BADGE} » sur la séance facultative, rien sur l’ordinaire`,
    attendu: 'un badge sur la facultative, aucun sur l’ordinaire (fenêtre au grand écran, fiche au téléphone)',
    juger: badgeSeulSurLaFacultative,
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
export function resumeSeanceFacultative(resultats) {
  const lignes = ['### La séance facultative : la case de l’enseignant, le badge de l’apprenant (#913)', '']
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
  lignes.push('Captures : `captures/seance-facultative/{formulaire,liste-enseignant,apprenant-facultative,'
    + 'apprenant-ordinaire}_{grand,telephone}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
