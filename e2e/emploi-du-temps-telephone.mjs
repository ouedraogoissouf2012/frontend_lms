// #861 (remarque n° 10 du test 2) — les constats du parcours « emploi du temps au téléphone »
// (e2e/parcours-emploi-du-temps-telephone.mjs), purs pour être testés (tests/unit/e2eEmploiDuTemps861.test.js).
//
// Le parcours lit l'écran (visibilité, rectangles, largeur du document, adresse) ; ce module dit ce qui est attendu.
import { dansLaFenetre, lectureEnVue } from './visio-sans-defiler.mjs'

export { lectureEnVue }

/**
 * Les tailles jouées : le téléphone et une largeur « entre-deux » (600 px, où la grille de 640 px était coupée), en
 * émulation mobile RÉELLE (viewport méta, tactile, densité 3) ; le grand écran, pour vérifier qu'il n'est pas dégradé.
 */
export const TAILLES_861 = Object.freeze([
  Object.freeze({ nom: 'telephone', width: 390, height: 844, mobile: true }),
  Object.freeze({ nom: 'etroit', width: 600, height: 960, mobile: true }),
  Object.freeze({ nom: 'grand', width: 1920, height: 1080, mobile: false }),
])

export const VUE_LISTE = 'liste seule, sans débordement'
export const VUE_GRILLE = 'grille du mois, sans débordement'
export const FICHE_OUVERTE = 'fiche de la séance ouverte'
export const FENETRE_OUVERTE = 'fenêtre de la séance ouverte'
export const CHOIX_ENTIER = 'choix entier dans la largeur, « Rejoindre le cours » visible sans défiler'
export const CALENDRIER_LISTE = 'liste, « Mois » non proposé'
export const CALENDRIER_GRILLE = 'grille du mois, « Mois » proposé'
export const DANS_LA_FENETRE = 'dans la fenêtre'

/**
 * Ce que montre l'emploi du temps : la grille du mois, la liste, ou les deux, et si le document déborde en largeur
 * (il faudrait faire défiler la page de côté).
 * @param {{ grille: boolean, liste: boolean, largeurDocument: number, largeurVue: number }} m
 */
export function lectureDeLaVue({ grille, liste, largeurDocument, largeurVue }) {
  const debord = largeurDocument > largeurVue ? `, débordement ${largeurDocument} > ${largeurVue}` : ', sans débordement'
  if (liste && !grille) return `liste seule${debord}`
  if (grille && !liste) return `grille du mois${debord}`
  return `grille ${grille ? 'visible' : 'cachée'}, liste ${liste ? 'visible' : 'cachée'}${debord}`
}

/** Où mène le toucher d'une séance : sa fiche (`/seances/:id`), ou l'adresse restée affichée. */
export function lectureDeLaFiche(chemin, id) {
  return chemin === `/seances/${id}` ? FICHE_OUVERTE : `pas de fiche : adresse ${chemin}`
}

const dansLaLargeur = (r, vue) => Boolean(r) && r.width > 0 && r.left >= 0 && r.right <= vue.largeur
const bords = (r) => (r ? `gauche ${Math.round(r.left)}, droite ${Math.round(r.right)}` : 'absent')

/**
 * La fenêtre « Rejoindre le cours » (choix du mode) : la carte et le titre « Enregistrement de la séance » dans la
 * largeur de l'écran (aucune coupure à gauche ni à droite), et son bouton « Rejoindre le cours » entièrement visible
 * sans défilement, non recouvert.
 * @param {{ carte: object|null, titre: object|null, bouton: object|null }} rects
 * @param {{ largeur: number, hauteur: number }} vue
 */
export function lectureDuChoix({ carte, titre, bouton }, vue) {
  const defauts = []
  if (!dansLaLargeur(carte, vue)) defauts.push(`carte coupée (${bords(carte)}, largeur ${vue.largeur})`)
  if (!dansLaLargeur(titre, vue)) defauts.push(`« Enregistrement de la séance » coupé (${bords(titre)})`)
  if (!dansLaFenetre(bouton, vue)) {
    defauts.push(bouton ? `« Rejoindre le cours » hors de vue (haut ${Math.round(bouton.top)}, bas ${Math.round(bouton.bottom)}, `
      + `fenêtre ${vue.hauteur}${bouton.couvert ? ', recouvert' : ''})` : '« Rejoindre le cours » absent')
  }
  return defauts.length ? defauts.join(' ; ') : CHOIX_ENTIER
}

/** Le Calendrier de l'année : la grille ou la liste, et si le bouton « Mois » est proposé. */
export function lectureDuCalendrier({ grille, liste, boutonMois }) {
  if (liste && !grille && !boutonMois) return CALENDRIER_LISTE
  if (grille && !liste && boutonMois) return CALENDRIER_GRILLE
  return `grille ${grille ? 'visible' : 'cachée'}, liste ${liste ? 'visible' : 'cachée'}, « Mois » ${boutonMois ? 'proposé' : 'absent'}`
}

/** Grand écran : toucher la séance dans la grille ouvre toujours sa fenêtre (non-régression). */
export const lectureDeLaFenetre = (ouverte) => (ouverte ? FENETRE_OUVERTE : 'aucune fenêtre ouverte')

/**
 * Les constats, par taille (`ou` : quelle lecture du parcours).
 */
export const CONSTATS_861 = Object.freeze([
  { taille: 'telephone', ou: 'enseignantVue', libelle: 'enseignant : la liste, pas de mois coupé', attendu: VUE_LISTE },
  { taille: 'telephone', ou: 'enseignantFiche', libelle: 'enseignant : toucher la séance ouvre sa fiche', attendu: FICHE_OUVERTE },
  { taille: 'telephone', ou: 'enseignantBouton', libelle: 'enseignant : « Démarrer le cours » visible à l’arrivée', attendu: `Démarrer le cours | ${DANS_LA_FENETRE}` },
  { taille: 'telephone', ou: 'vue', libelle: 'apprenant : la liste, pas de mois coupé', attendu: VUE_LISTE },
  { taille: 'telephone', ou: 'fiche', libelle: 'apprenant : toucher la séance du jour ouvre sa fiche', attendu: FICHE_OUVERTE },
  { taille: 'telephone', ou: 'bouton', libelle: 'apprenant : « Rejoindre le cours » visible à l’arrivée, sans défiler', attendu: `Rejoindre le cours | ${DANS_LA_FENETRE}` },
  { taille: 'telephone', ou: 'choix', libelle: 'apprenant : la fenêtre « Rejoindre le cours » tient dans 390 px', attendu: CHOIX_ENTIER },
  { taille: 'telephone', ou: 'calendrier', libelle: 'Calendrier de l’année : la liste, « Mois » non proposé', attendu: CALENDRIER_LISTE },
  { taille: 'etroit', ou: 'vue', libelle: 'apprenant à 600 px : la liste, pas de mois coupé', attendu: VUE_LISTE },
  { taille: 'etroit', ou: 'fiche', libelle: 'apprenant à 600 px : toucher la séance ouvre sa fiche', attendu: FICHE_OUVERTE },
  { taille: 'etroit', ou: 'bouton', libelle: 'apprenant à 600 px : « Rejoindre le cours » visible à l’arrivée', attendu: `Rejoindre le cours | ${DANS_LA_FENETRE}` },
  { taille: 'etroit', ou: 'calendrier', libelle: 'Calendrier de l’année à 600 px : la liste, « Mois » non proposé', attendu: CALENDRIER_LISTE },
  { taille: 'grand', ou: 'vue', libelle: 'grand écran : la grille du mois, inchangée', attendu: VUE_GRILLE },
  { taille: 'grand', ou: 'selecteur', libelle: 'grand écran : le sélecteur Mois / Semaine / Jour proposé', attendu: 'sélecteur visible' },
  { taille: 'grand', ou: 'fenetre', libelle: 'grand écran : cliquer la séance ouvre sa fenêtre, inchangé', attendu: FENETRE_OUVERTE },
  { taille: 'grand', ou: 'calendrier', libelle: 'Calendrier de l’année en grand : la grille du mois, inchangée', attendu: CALENDRIER_GRILLE },
].map(Object.freeze))

/**
 * Les constats d'une taille, VERTS si leur lecture commence par le texte attendu (une lecture absente est rouge).
 * @param {string} taille
 * @param {Record<string, string>} lectures
 */
export function constater(taille, lectures) {
  return CONSTATS_861.filter((c) => c.taille === taille).map(({ libelle, ou, attendu }) => {
    const lu = String(lectures[ou] ?? '')
    const vert = lu.startsWith(attendu)
    return { libelle, attendu, vert, ...(vert ? {} : { lu: lu.slice(0, 240) || '(non lu)' }) }
  })
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison ; aucune taille sans constat.
 * @param {{ taille: string, echec: ?string, constats: object[] }[]} resultats
 */
export function resume861(resultats) {
  const lignes = ['### Emploi du temps au téléphone (#861)', '']
  let vert = resultats.length === TAILLES_861.length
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
  lignes.push('Captures : `captures/emploi-du-temps-telephone/<étape>_<taille>_<thème>.png`. Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
