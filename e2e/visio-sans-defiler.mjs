// #857 (remarque n° 7 du test 2) — les constats du parcours « démarrer la visio sans défiler »
// (e2e/parcours-visio-sans-defiler.mjs), purs pour être testés (tests/unit/e2eVisioSansDefiler857.test.js).
//
// Le parcours lit l'écran (textes, rectangles, hauteur de la fenêtre) ; ce module dit seulement ce qui est attendu.

/** L'état affiché à l'endroit du bouton pendant le démarrage (enseignant) et l'entrée (apprenant). */
export const DEMARRAGE = 'Démarrage de la visio…'
export const OUVERTURE = 'Ouverture de la visio…'

export const DANS_LA_FENETRE = 'dans la fenêtre'
export const SALLE_AU_PREMIER_PLAN = 'salle au premier plan, dans la fenêtre'
export const AUCUNE_SALLE = 'aucune salle ni choix du mode affiché'
export const AUCUN_MOTIF = 'aucun motif à côté du bouton'
export const MOTIF_LU = 'motif lu'

const dansLesBords = (rect, vue) => rect.top >= 0 && rect.left >= 0 && rect.bottom <= vue.hauteur && rect.right <= vue.largeur

/**
 * Un élément est-il VU sans défilement : entièrement dans la fenêtre (`getBoundingClientRect`), et non recouvert à son
 * centre (`couvert` : `elementFromPoint` y rend un autre élément, comme la barre de navigation fixe du téléphone) ?
 * @param {{ top: number, bottom: number, left: number, right: number, width: number, height: number, couvert?: boolean }|null} rect
 * @param {{ largeur: number, hauteur: number }} vue
 */
export function dansLaFenetre(rect, vue) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return false
  return dansLesBords(rect, vue) && rect.couvert !== true
}

/** Où est un élément : « dans la fenêtre », recouvert, ou hors d'elle, avec ses bords (lus, pas supposés). */
export function position(rect, vue) {
  if (!rect) return 'absent'
  if (dansLaFenetre(rect, vue)) return DANS_LA_FENETRE
  const bords = `haut ${Math.round(rect.top)}, bas ${Math.round(rect.bottom)}, fenêtre ${vue.hauteur}`
  return dansLesBords(rect, vue) && rect.width > 0 ? `recouvert par un autre élément (${bords})` : `hors de la fenêtre (${bords})`
}

/** Le texte d'un bouton et sa place : « Démarrage de la visio… | dans la fenêtre ». */
export const lectureEnVue = (texte, rect, vue) => `${String(texte ?? '').replace(/\s+/g, ' ').trim()} | ${position(rect, vue)}`

/** La salle (ou son choix du mode, qui la précède) : au premier plan, entièrement visible, sans défilement. */
export function lectureDeLaSalle(rect, vue) {
  if (!rect) return AUCUNE_SALLE
  return dansLaFenetre(rect, vue) ? SALLE_AU_PREMIER_PLAN : `salle ${position(rect, vue)}`
}

/** Le motif d'un échec, lu à côté du bouton (`role="alert"`) : son texte, et sa place. */
export function lectureDuMotif(texte, rect, vue) {
  const t = String(texte ?? '').replace(/\s+/g, ' ').trim()
  if (!t) return AUCUN_MOTIF
  return `${MOTIF_LU} « ${t} » | ${position(rect, vue)}`
}

/**
 * #889 — les états de la visio qu'affiche la fiche de séance, dans l'ordre où ils paraissent dans son texte. Une visio
 * démarrée avant l'heure ne doit en montrer qu'UN : « COURS EN DIRECT » (et plus « ouvrira 15 minutes avant »).
 */
export const ETATS_DE_LA_FICHE = Object.freeze([
  'La visio ouvrira 15 minutes avant le cours', 'Fenêtre visio active', 'Fenêtre visio fermée', 'COURS EN DIRECT',
])
export const ETAT_EN_DIRECT = 'COURS EN DIRECT'
export const lectureDesEtats = (texte) => {
  const t = String(texte ?? '').replace(/\s+/g, ' ')
  const lus = ETATS_DE_LA_FICHE.filter((e) => t.includes(e))
  return lus.length ? lus.join(' + ') : 'aucun état lu'
}

/** Les appels d'un démarrage : `start 200, join 200` (absent : l'appel n'est jamais parti). */
export const lectureDesAppels = (statuts) => ['start', 'join'].map((n) => `${n} ${statuts[n] ?? 'absent'}`).join(', ')

/**
 * Ce que l'écran doit montrer, à chaque taille (`ou` : quelle lecture du parcours) :
 * - `attente` : le bouton « Démarrer maintenant » pendant que `start-visio` est en vol ;
 * - `appels` : les appels partis après le clic ;
 * - `salle` : ce qui suit le clic, sans que le parcours fasse défiler quoi que ce soit ;
 * - `echec` : l'entrée coupée après un démarrage réussi : le motif, à côté du bouton de la carte ;
 * - `apprenantEchec`, `apprenantAttente`, `apprenantSalle` : « Rejoindre le cours » sur la fiche de séance ;
 * - `apprenantEtat` (#889) : les états de la visio lus sur la fiche, un seul attendu (`exact`).
 */
export const CONSTATS_SANS_DEFILER = Object.freeze([
  { libelle: '« Démarrer maintenant » : l’état de démarrage à l’endroit du bouton, visible', ou: 'attente', attendu: `${DEMARRAGE} | ${DANS_LA_FENETRE}` },
  { libelle: '« Démarrer maintenant » démarre puis entre dans la salle', ou: 'appels', attendu: 'start 200, join 200' },
  { libelle: '« Démarrer maintenant » : la salle au premier plan, sans défiler', ou: 'salle', attendu: SALLE_AU_PREMIER_PLAN },
  { libelle: 'entrée en échec : le motif à côté du bouton de la carte, visible', ou: 'echec', attendu: `| ${DANS_LA_FENETRE}`, motif: true },
  { libelle: 'apprenant, entrée en échec : le motif à côté de « Rejoindre le cours », visible', ou: 'apprenantEchec', attendu: `| ${DANS_LA_FENETRE}`, motif: true },
  { libelle: 'apprenant : l’état d’ouverture à l’endroit du bouton, visible', ou: 'apprenantAttente', attendu: `${OUVERTURE} | ${DANS_LA_FENETRE}` },
  { libelle: 'apprenant : « Rejoindre le cours » mène à la salle au premier plan, sans défiler', ou: 'apprenantSalle', attendu: SALLE_AU_PREMIER_PLAN },
  { libelle: 'apprenant : la fiche d’une visio démarrée n’affiche qu’un état (#889)', ou: 'apprenantEtat', attendu: ETAT_EN_DIRECT, exact: true },
].map(Object.freeze))

/**
 * Chaque constat, VERT si son texte attendu paraît dans sa lecture ; pour un `motif`, il faut AUSSI qu'un motif ait
 * été lu (une lecture « aucun motif » n'est jamais verte).
 * @param {Record<string, string>} lectures
 * @returns {{ libelle: string, attendu: string, vert: boolean, lu?: string }[]}
 */
export function constater(lectures) {
  return CONSTATS_SANS_DEFILER.map(({ libelle, ou, attendu, motif, exact }) => {
    const lu = String(lectures[ou] ?? '')
    const vert = (exact ? lu === attendu : lu.includes(attendu)) && (!motif || lu.startsWith(MOTIF_LU))
    return { libelle, attendu: motif ? `${MOTIF_LU} … ${attendu}` : attendu, vert, ...(vert ? {} : { lu: lu.slice(0, 200) }) }
  })
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison, et aucun constat n'est vert
 * sans avoir été lu.
 * @param {{ taille: string, echec: ?string, constats: { libelle: string, attendu: string, vert: boolean, lu?: string }[] }[]} resultats
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeSansDefiler(resultats) {
  const lignes = ['### Démarrer la visio sans défiler (#857)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    if (r.constats.length === 0) vert = false
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/visio-sans-defiler/{demarrage,salle,echec,apprenant-echec,apprenant-salle}_'
    + '{grand,telephone}_{clair,sombre}.png`. Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
