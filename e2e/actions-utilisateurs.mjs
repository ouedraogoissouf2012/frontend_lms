// #873 (recette du 22/12, T60) — les constats du parcours « les actions du tableau Utilisateurs »
// (e2e/parcours-actions-utilisateurs.mjs), purs pour être testés. Le compte FICTIF au nom et à l'adresse longs est monté
// par e2e/actions-utilisateurs.php.
// - À 1 280 px, menu latéral ouvert : les actions de sa ligne sont visibles sans défilement horizontal ; le nom et
//   l'adresse passent à la ligne au lieu de pousser la colonne « Actions » hors du cadre.
// - Au clavier : le bouton du menu de ligne nomme le compte ; Entrée l'ouvre, Échap le ferme, le focus revient au bouton.
// - À 390 px : le menu de ligne reste dans l'écran (la ligne du compte et la DERNIÈRE ligne) et ouvre la fiche du bon
//   compte.

export const TAILLES_873 = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1280, height: 800 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])

const CLAVIER = [
  { libelle: 'le bouton du menu de la ligne nomme le compte concerné', ou: 'clavier.boutonNommeLeCompte', attendu: true },
  { libelle: 'Entrée ouvre le menu et y porte le focus', ou: 'clavier.ouvreEtFocus', attendu: true },
  { libelle: 'Échap ferme le menu', ou: 'clavier.echapFerme', attendu: true },
  { libelle: 'après Échap, le focus revient au bouton', ou: 'clavier.focusRevenu', attendu: true },
]

/**
 * Ce que l'écran doit montrer, par taille ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `table` : { menuLateralOuvert, debordePage, debordeTableau, actionsVisibles, nomEtAdresseEntiers } ;
 * - `clavier` : { boutonNommeLeCompte, ouvreEtFocus, echapFerme, focusRevenu } ;
 * - `menu` (téléphone) : { dansLEcran, derniereDansLEcran, ficheDuBonCompte }.
 * @param {'grand'|'telephone'} taille
 */
export function constatsActions(taille) {
  if (taille === 'grand') {
    return [
      { libelle: 'à 1 280 px, le menu latéral est ouvert', ou: 'table.menuLateralOuvert', attendu: true },
      { libelle: 'la page ne défile pas à l’horizontale', ou: 'table.debordePage', attendu: false },
      { libelle: 'le tableau tient dans son cadre', ou: 'table.debordeTableau', attendu: false },
      { libelle: 'les actions de la ligne au nom long sont visibles, sans défilement', ou: 'table.actionsVisibles', attendu: true },
      { libelle: 'le nom et l’adresse se lisent en entier (à la ligne si besoin)', ou: 'table.nomEtAdresseEntiers', attendu: true },
      ...CLAVIER,
    ]
  }
  return [
    { libelle: 'au téléphone, la page ne défile pas à l’horizontale', ou: 'table.debordePage', attendu: false },
    { libelle: 'le bouton du menu de la ligne nomme le compte concerné', ou: 'clavier.boutonNommeLeCompte', attendu: true },
    { libelle: 'le menu de la ligne reste dans l’écran', ou: 'menu.dansLEcran', attendu: true },
    { libelle: 'le menu de la dernière ligne reste dans l’écran', ou: 'menu.derniereDansLEcran', attendu: true },
    { libelle: 'le menu ouvre la fiche du bon compte', ou: 'menu.ficheDuBonCompte', attendu: true },
  ]
}

/**
 * Vrai si la boîte existe, a une taille, et tient entière dans la fenêtre (une demi-unité de tolérance pour l'arrondi).
 * @param {{x:number,y:number,width:number,height:number}|null} b
 * @param {{width:number,height:number}} fenetre
 */
export function boiteDansLaFenetre(b, fenetre) {
  return Boolean(b) && b.width > 0 && b.height > 0
    && b.x >= -0.5 && b.y >= -0.5 && b.x + b.width <= fenetre.width + 0.5 && b.y + b.height <= fenetre.height + 0.5
}

/**
 * Vrai si la boîte `dedans` tient entière dans la boîte `cadre` (une demi-unité de tolérance). Une boîte absente ou
 * vide n'est pas « dedans » : rien n'a été trouvé.
 */
export function boiteDansLeCadre(dedans, cadre) {
  return Boolean(dedans && cadre) && dedans.width > 0 && dedans.height > 0
    && dedans.x >= cadre.x - 0.5 && dedans.x + dedans.width <= cadre.x + cadre.width + 0.5
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export function resumeActions(resultats) {
  const lignes = ['### Les actions du tableau Utilisateurs (#873)', '']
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
  lignes.push('Captures : `captures/actions-utilisateurs/{tableau,menu-ouvert,fiche}_{grand,telephone}_{clair,sombre}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
