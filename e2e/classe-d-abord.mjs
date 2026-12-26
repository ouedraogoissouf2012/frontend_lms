// #871-c — les constats du parcours « Nouvelle séance commence par la classe ; « Sans classe » n'est qu'un choix
// explicite » (e2e/parcours-classe-d-abord.mjs), purs pour être testés (tests/unit/e2eClasseDAbord871c.test.js). Le
// parcours lit l'écran et le catalogue que le serveur a rendu (`GET /proxy/matieres`) ; ce module dit ce qui est
// attendu, et pourquoi.

/** Le refus dit sous la classe quand rien n'est choisi. */
export const REFUS_CLASSE = 'Choisissez une classe, ou « Sans classe ».'
/** Ce que « Enseignant responsable » dit quand « Sans classe » est choisi. */
export const RESPONSABLE_SANS_CLASSE = 'Sans classe, aucun enseignant n’est désigné'

const ids = (liste) => (Array.isArray(liste) ? [...new Set(liste.map(Number))].sort((a, b) => a - b) : null)
const memes = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Les matières offertes après le choix d'une classe sont EXACTEMENT celles du catalogue qui l'ont à leur programme,
 * et le filtre se voit : il en reste moins que toutes les matières.
 * @param {{ classe?: number, offertes?: number[], catalogue?: { id: number, classes?: { id: number }[] }[] }} lu
 */
export function matieresDeLaClasse(lu) {
  if (!Number.isInteger(lu?.classe) || !Array.isArray(lu?.catalogue)) return false
  const attendues = ids(lu.catalogue.filter((m) => (m.classes ?? []).some((c) => c?.id === lu.classe)).map((m) => m.id))
  const toutes = ids(lu.catalogue.map((m) => m.id))
  return attendues.length > 0 && attendues.length < toutes.length && memes(ids(lu.offertes), attendues)
}

/**
 * « Sans classe » choisi : toutes les matières du catalogue sont offertes, et le responsable le dit.
 * @param {{ offertes?: number[], catalogue?: { id: number }[], responsable?: string }} lu
 */
export function sansClasseChoisi(lu) {
  if (!Array.isArray(lu?.catalogue) || lu.catalogue.length === 0 || typeof lu?.responsable !== 'string') return false
  return memes(ids(lu.offertes), ids(lu.catalogue.map((m) => m.id))) && lu.responsable.includes(RESPONSABLE_SANS_CLASSE)
}

/**
 * Chaque constat : où il se lit (`ou`), ce qui est attendu (dit en clair) et son juge (pur). Les lectures absentes
 * sont ROUGES : rien n'est supposé.
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'ordre',
    libelle: 'Nouvelle séance : la classe est le premier champ, avant la matière (SEA06)',
    attendu: '« Classe », puis « Matière »',
    juger: (lu) => Array.isArray(lu) && lu[0] === 'Classe' && lu[1] === 'Matière',
  },
  {
    ou: 'classeActive',
    libelle: 'Nouvelle séance : la classe se choisit dès l’ouverture, sans matière (SEA06)',
    attendu: 'la liste des classes active',
    juger: (lu) => lu === true,
  },
  {
    ou: 'classeParDefaut',
    libelle: 'Nouvelle séance : rien n’est choisi d’office, « Sans classe » non plus (SEA06)',
    attendu: '« Choisir une classe »',
    juger: (lu) => lu === 'Choisir une classe',
  },
  {
    ou: 'refus',
    libelle: 'Créer sans choisir de classe : refusé, et dit sous la classe (SEA06)',
    attendu: `« ${REFUS_CLASSE} »`,
    juger: (lu) => lu === REFUS_CLASSE,
  },
  {
    ou: 'matieresDeLaClasse',
    libelle: 'La classe d’abord : seules les matières de son programme restent (SEA06)',
    attendu: 'les matières du catalogue qui ont cette classe, moins que toutes',
    juger: matieresDeLaClasse,
  },
  {
    ou: 'sansClasse',
    libelle: '« Sans classe » se choisit : toutes les matières, et aucun responsable désigné (SEA06)',
    attendu: 'toutes les matières du catalogue, et le responsable qui le dit',
    juger: sansClasseChoisi,
  },
  {
    ou: 'envois',
    libelle: 'Rien n’est créé par le parcours',
    attendu: 'aucune requête POST de séance',
    juger: (lu) => lu === 0,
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
export function resumeClasseDAbord(resultats) {
  const lignes = ['### Nouvelle séance commence par la classe ; « Sans classe » est un choix explicite (#871-c)', '']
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
  lignes.push('Captures : `captures/classe-d-abord/{ouverture,refus,classe-choisie,sans-classe}_{grand,telephone}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
