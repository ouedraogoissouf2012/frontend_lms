// #786 — les constats du parcours « la page des matières » (e2e/parcours-page-matieres.mjs), purs pour être testés.
//
// L'admin de l'école LMS (catalogue local) ouvre /admin/matieres : une page de liste ; « Nouvelle matière » ouvre le
// formulaire en grille ; une création se dit dans le panneau et sa ligne est mise en évidence dans la liste.

export const NOUVELLE = 'Nouvelle matière'
export const AIDE_COEFFICIENT = 'Poids de la matière dans la moyenne générale (1 à 20).'
export const AIDE_CREDIT = 'Crédits ECTS de la matière (1 à 60).'
export const EN_EVIDENCE = 'Elle est mise en évidence dans la liste.'
/** Le bouton d'actualisation est un bouton carré, à côté de « Nouvelle matière », aux deux tailles. */
export const LARGEUR_ACTUALISER_MAX = 48

/** #786 (2e partie) : au téléphone, chaque matière est une carte ; rien ne sort de l'écran. */
const CONSTATS_CARTES = [
  { libelle: 'au téléphone, la page ne défile pas à l’horizontale', ou: 'cartes.debordePage', attendu: false },
  { libelle: 'au téléphone, le tableau tient dans son cadre', ou: 'cartes.debordeTableau', attendu: false },
  { libelle: '« Modifier » de la matière créée est dans l’écran', ou: 'cartes.actionsDansLEcran', attendu: true },
  { libelle: 'les cartes restent un tableau pour un lecteur d’écran (arbre d’accessibilité)', ou: 'cartes.semantique', attendu: true },
]

/**
 * Ce que l'écran doit montrer. Chaque constat lit une valeur mesurée par le parcours (`ou`) et la compare à `attendu`.
 * - `liste` : { formulaireVisible, bouton, largeurActualiser, memeLigne } au chargement ;
 * - `formulaire` : { aides, colonnesCoefCredit } après « Nouvelle matière » ;
 * - `creee` : { annonce, ligneEnEvidence } après la création ;
 * - `tableau` : { entetes } ;
 * - `cartes` : au téléphone, après la création (e2e/cartes-au-telephone.mjs) : { debordePage, debordeTableau,
 *   actionsDansLEcran (« Modifier » de la matière créée), semantique }.
 */
export function constatsPage(taille) {
  return [
    { libelle: 'au chargement, aucun formulaire déplié', ou: 'liste.formulaireVisible', attendu: false },
    { libelle: '« Nouvelle matière » est offert', ou: 'liste.bouton', attendu: true },
    { libelle: 'l’actualisation est un bouton carré, jamais étiré', ou: 'liste.largeurActualiser', auPlus: LARGEUR_ACTUALISER_MAX },
    { libelle: '« Nouvelle matière » et l’actualisation sur une même ligne', ou: 'liste.memeLigne', attendu: true },
    { libelle: 'l’aide dit ce qu’est un coefficient', ou: 'formulaire.aides', contient: AIDE_COEFFICIENT },
    { libelle: 'l’aide dit ce qu’est un crédit', ou: 'formulaire.aides', contient: AIDE_CREDIT },
    taille === 'grand'
      ? { libelle: 'Coefficient et Crédit côte à côte', ou: 'formulaire.coteACote', attendu: true }
      : { libelle: 'au téléphone, une seule colonne', ou: 'formulaire.coteACote', attendu: false },
    { libelle: 'la réussite dite dans le panneau, avec la mise en évidence', ou: 'creee.annonce', contient: EN_EVIDENCE },
    { libelle: 'la ligne créée est mise en évidence dans la liste', ou: 'creee.ligneEnEvidence', attendu: true },
    { libelle: 'des en-têtes en casse normale', ou: 'tableau.capitales', attendu: false },
    ...(taille === 'telephone' ? CONSTATS_CARTES : []),
  ].map(Object.freeze)
}

const lire = (lectures, chemin) => chemin.split('.').reduce((o, k) => (o == null ? undefined : o[k]), lectures)

/** Chaque constat, VERT si la valeur lue est l'attendue (ou contient le texte attendu). */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu, contient, auPlus }) => {
    const lu = lire(lectures, ou)
    let vert
    if (contient !== undefined) vert = String(lu ?? '').includes(contient)
    else if (auPlus !== undefined) vert = typeof lu === 'number' && Number.isFinite(lu) && lu <= auPlus
    else vert = lu === attendu
    const attenduLu = contient ?? (auPlus !== undefined ? `≤ ${auPlus} px` : attendu)
    return { libelle, attendu: attenduLu, vert, ...(vert ? {} : { lu: String(lu).slice(0, 160) }) }
  })
}

/** Vrai si un en-tête est écrit OU rendu tout en capitales (« MATIÈRE »), au moins deux lettres. */
export function enCapitales(entetes) {
  return entetes.some((t) => /\p{L}{2,}/u.test(t) && t === t.toLocaleUpperCase('fr'))
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison.
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumePage(resultats) {
  const lignes = ['### La page des matières (#786)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu !== undefined ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/matieres/{liste,formulaire,creee,liste-cartes}_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
