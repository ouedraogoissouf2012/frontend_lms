// #867-a (recette du 22/12 : UX01, CL01, CL12, CL05) — les constats du parcours « créer une classe sans quitter la
// liste » (e2e/parcours-fenetre-classes.mjs), purs pour être testés. L'admin de l'école LMS (autonome), à 1920 puis à 390 :
// - « Classes » : « Nouvelle classe » au-dessus de la liste ouvre un DIALOGUE nommé « Nouvelle classe », le focus y
//   entre, la liste reste derrière ; Échap le ferme et rend le focus au bouton ; un refus du serveur (code déjà pris)
//   garde la saisie ; un double clic sur « Créer la classe » n'envoie qu'UN POST ; le succès ferme la fenêtre, dit
//   « Classe « … » créée. » avec « Voir la classe », et la classe paraît dans la liste.
// - « Classes et codes d'inscription » : titre, nombre de classes et « Nouvelle classe » AVANT les filtres, les filtres
//   avant la liste, aucun formulaire ouvert ; trois états distincts : aucun résultat pour ces filtres (réel : « Archivées »)
//   avec « Effacer les filtres » ; école sans classe (réponse SIMULÉE : liste vide) avec « Créer ma première classe » ;
//   erreur de chargement (réponse SIMULÉE : 503) avec « Réessayer », qui relit la vraie liste.

export const TAILLES_867 = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1920, height: 1080 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])

export const ETAPES_867 = Object.freeze([
  'classes-liste', 'fenetre-ouverte', 'refus-garde-la-saisie', 'classe-creee',
  'codes-liste', 'etat-aucun-resultat', 'etat-sans-classe', 'etat-erreur',
])

/**
 * Ce que chaque taille doit montrer ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `liste` : { boutonAuDessus } ; `fenetre` : { dialogueNomme, focusDedans, listeDerriere } ;
 * - `echap` : { ferme, focusRendu } ; `refus` : { fenetreOuverte, saisieGardee, messageSousLeCode } ;
 * - `envoi` : { posts, fermee, annonce, voirLaClasse, dansLaListe } ;
 * - `codes` : { ordre, aucunFormulaire } ; `etats` : { aucunResultat, effacer, sansClasse, creerPremiere, erreur,
 *   reessayerRelit }.
 */
export function constatsFenetre() {
  return [
    { libelle: '« Nouvelle classe » est au-dessus de la liste des classes', ou: 'liste.boutonAuDessus', attendu: true },
    { libelle: 'le clic ouvre un dialogue nommé « Nouvelle classe »', ou: 'fenetre.dialogueNomme', attendu: true },
    { libelle: 'le focus entre dans la fenêtre', ou: 'fenetre.focusDedans', attendu: true },
    { libelle: 'la liste reste derrière la fenêtre', ou: 'fenetre.listeDerriere', attendu: true },
    { libelle: 'Échap ferme la fenêtre', ou: 'echap.ferme', attendu: true },
    { libelle: 'après Échap, le focus revient à « Nouvelle classe »', ou: 'echap.focusRendu', attendu: true },
    { libelle: 'un refus du serveur (code déjà pris) laisse la fenêtre ouverte', ou: 'refus.fenetreOuverte', attendu: true },
    { libelle: 'le refus garde la saisie du libellé', ou: 'refus.saisieGardee', attendu: true },
    { libelle: 'le refus est dit sous le champ du code', ou: 'refus.messageSousLeCode', attendu: true },
    { libelle: 'un double clic sur « Créer la classe » n’envoie qu’un POST', ou: 'envoi.posts', attendu: 1 },
    { libelle: 'le succès ferme la fenêtre', ou: 'envoi.fermee', attendu: true },
    { libelle: 'le succès est dit : « Classe « … » créée. »', ou: 'envoi.annonce', attendu: true },
    { libelle: 'l’écran propose « Voir la classe »', ou: 'envoi.voirLaClasse', attendu: true },
    { libelle: 'la classe créée paraît dans la liste', ou: 'envoi.dansLaListe', attendu: true },
    { libelle: 'codes d’inscription : titre, nombre, « Nouvelle classe », puis filtres, puis liste', ou: 'codes.ordre', attendu: true },
    { libelle: 'codes d’inscription : aucun formulaire n’est ouvert au chargement', ou: 'codes.aucunFormulaire', attendu: true },
    { libelle: 'aucun résultat pour ces filtres : dit comme tel', ou: 'etats.aucunResultat', attendu: true },
    { libelle: '« Effacer les filtres » rend la liste', ou: 'etats.effacer', attendu: true },
    { libelle: 'école sans classe : dit comme tel (réponse simulée)', ou: 'etats.sansClasse', attendu: true },
    { libelle: 'école sans classe : « Créer ma première classe » ouvre la fenêtre', ou: 'etats.creerPremiere', attendu: true },
    { libelle: 'erreur de chargement : dite, sans état vide (réponse simulée)', ou: 'etats.erreur', attendu: true },
    { libelle: 'erreur de chargement : « Réessayer » relit la vraie liste', ou: 'etats.reessayerRelit', attendu: true },
  ]
}

/**
 * Des GROUPES de boîtes rangés de haut en bas : chaque boîte d'un groupe finit au-dessus du début de chaque boîte du
 * groupe suivant (une demi-unité de tolérance). Dans un groupe, l'ordre n'est pas jugé : un en-tête peut mettre son
 * bouton à droite du titre. Une boîte absente ou vide rend faux : rien n'a été trouvé.
 * @param {Array<Array<{x:number,y:number,width:number,height:number}|null>>} groupes
 */
export function groupesDansLOrdre(groupes) {
  const present = (b) => Boolean(b) && b.width > 0 && b.height > 0
  if (groupes.length < 2 || !groupes.every((g) => g.length > 0 && g.every(present))) return false
  return groupes.every((g, i) => i === 0 || groupes[i - 1].every((a) => g.every((b) => a.y + a.height <= b.y + 0.5)))
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export function resumeFenetre(resultats) {
  return resumeDeFenetre(resultats, { titre: 'Créer une classe sans quitter la liste (#867-a)', dossier: 'fenetre-classes', etapes: ETAPES_867 })
}

/**
 * Le résumé d'un parcours de fenêtre de création (#867-a, #867-b) : une section par taille, un échec du parcours ROUGE
 * avec sa raison, puis le motif des captures (`captures/<dossier>/<étape>_<taille>_<thème>.png`) et le verdict.
 */
export function resumeDeFenetre(resultats, { titre, dossier, etapes }) {
  const lignes = [`### ${titre}`, '']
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
  lignes.push(`Captures : \`captures/${dossier}/{${etapes.join(',')}}_{grand,telephone}_{clair,sombre}.png\`. `
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
