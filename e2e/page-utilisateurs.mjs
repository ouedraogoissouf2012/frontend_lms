// #787 — les constats du parcours « la page des utilisateurs » (e2e/parcours-page-utilisateurs.mjs), purs pour être
// testés. L'admin de l'école LMS ouvre /admin/users : une page de liste ; « Nouvel utilisateur » ouvre le formulaire
// en grille (sans mot de passe) ; un enseignant FICTIF créé est dit dans le panneau, mis en évidence, avec l'étape
// suivante ; le total des comptes concorde avec la liste.

export const OUVRIR = 'Nouvel utilisateur'
export const AIDE_ENSEIGNANT = 'Rédige ses leçons et ses évaluations, programme et anime ses séances en visio, fait l’appel de ses séances, saisit les notes.'
export const EN_EVIDENCE = 'Il est mis en évidence dans la liste.'
// #869 (ENS03) : la suite d'un enseignant créé n'est plus un lien vers les classes, mais ce choix.
export const SUITE = 'Affecter des matières et des classes'

/** #787 (2e partie) : au téléphone, chaque compte est une carte ; rien ne sort de l'écran, le tri reste offert. */
const CONSTATS_CARTES = [
  { libelle: 'au téléphone, la page ne défile pas à l’horizontale', ou: 'cartes.debordePage', attendu: false },
  { libelle: 'au téléphone, le tableau tient dans son cadre', ou: 'cartes.debordeTableau', attendu: false },
  { libelle: 'le rôle, le statut et l’action du compte créé sont dans l’écran', ou: 'cartes.actionsDansLEcran', attendu: true },
  { libelle: 'le tri par nom reste offert au téléphone', ou: 'cartes.triVisible', attendu: true },
  { libelle: 'les cartes restent un tableau pour un lecteur d’écran (arbre d’accessibilité)', ou: 'cartes.semantique', attendu: true },
]

/**
 * Ce que l'écran doit montrer ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `liste` : { formulaireVisible, bouton, memeLigne, totalConcorde } au chargement (total affiché == lignes de l'API) ;
 * - `formulaire` : { motDePasse, aideRole, coteACote } après « Nouvel utilisateur » et le choix « Enseignant » ;
 * - `cree` : { annonce, ligneEnEvidence, suite } après la création ;
 * - `cartes` : au téléphone, après la création (e2e/cartes-au-telephone.mjs) : { debordePage, debordeTableau,
 *   actionsDansLEcran (le rôle, le statut et l'action du compte créé), triVisible, semantique }.
 */
export function constatsPage(taille) {
  return [
    { libelle: 'au chargement, aucun formulaire déplié', ou: 'liste.formulaireVisible', attendu: false },
    { libelle: '« Nouvel utilisateur » est offert', ou: 'liste.bouton', attendu: true },
    { libelle: '« Nouvel utilisateur » et « Actualiser » sur une même ligne', ou: 'liste.memeLigne', attendu: true },
    { libelle: 'le total des comptes concorde avec la liste servie', ou: 'liste.totalConcorde', attendu: true },
    { libelle: 'aucun champ mot de passe (activation par lien, #788)', ou: 'formulaire.motDePasse', attendu: false },
    { libelle: 'le rôle choisi dit ce qu’il permet', ou: 'formulaire.aideRole', contient: AIDE_ENSEIGNANT },
    taille === 'grand'
      ? { libelle: 'Nom complet et Adresse e-mail côte à côte', ou: 'formulaire.coteACote', attendu: true }
      : { libelle: 'au téléphone, une seule colonne', ou: 'formulaire.coteACote', attendu: false },
    { libelle: 'la réussite dite dans le panneau, avec la mise en évidence', ou: 'cree.annonce', contient: EN_EVIDENCE },
    { libelle: 'la ligne du compte créé est mise en évidence', ou: 'cree.ligneEnEvidence', attendu: true },
    { libelle: 'l’étape suivante d’un enseignant est proposée', ou: 'cree.suite', contient: SUITE },
    ...(taille === 'telephone' ? CONSTATS_CARTES : []),
  ].map(Object.freeze)
}

const lire = (lectures, chemin) => chemin.split('.').reduce((o, k) => (o == null ? undefined : o[k]), lectures)

/** Chaque constat, VERT si la valeur lue est l'attendue (ou contient le texte attendu). */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu, contient }) => {
    const lu = lire(lectures, ou)
    const vert = contient !== undefined ? String(lu ?? '').includes(contient) : lu === attendu
    return { libelle, attendu: contient ?? attendu, vert, ...(vert ? {} : { lu: String(lu).slice(0, 160) }) }
  })
}

/** Le total affiché (« 12 », « — ») concorde-t-il avec le nombre de lignes de la liste ? « — » ne concorde pas. */
export function totalConcorde(texteAffiche, nombreDeLignes) {
  const n = Number(String(texteAffiche ?? '').replace(/\s/g, ''))
  return Number.isInteger(n) && n === nombreDeLignes
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export function resumePage(resultats) {
  const lignes = ['### La page des utilisateurs (#787)', '']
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
  lignes.push('Captures : `captures/utilisateurs/{liste,formulaire,cree,liste-cartes}_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
