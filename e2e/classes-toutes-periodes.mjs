// #921-a (décision du user du 25/12, corps de #921) — les constats du parcours « Classes montre toutes les périodes par
// défaut » (e2e/parcours-classes-toutes-periodes.mjs), purs pour être testés. L'admin de l'école LMS, à 1920 puis à 390,
// avec une Période « en cours », une classe qui s'y rattache et une classe SANS période (e2e/classes-toutes-periodes.php) :
// - au chargement, le filtre « Période de formation » propose la période en cours mais dit « Toutes les périodes » ;
// - la classe sans période paraît sans manipulation, à côté de celle de la période ;
// - choisir la période en cours reste possible : sa classe reste, la classe sans période s'efface ;
// - revenir à « Toutes les périodes » rend la classe sans période.

export const TAILLES_921 = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1920, height: 1080 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])

export const ETAPES_921 = Object.freeze(['classes-par-defaut', 'periode-choisie'])

export const TOUTES_LES_PERIODES = 'Toutes les périodes'

/**
 * Ce que chaque taille doit montrer ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `filtre` : { enCoursProposee, parDefaut } ; `liste` : { sansPeriode, dePeriode } ;
 * - `choix` : { dePeriodeGardee, sansPeriodeMasquee } ; `retour` : { sansPeriodeRendue }.
 */
export function constatsToutesPeriodes() {
  return [
    { libelle: 'le filtre « Période de formation » propose la période en cours', ou: 'filtre.enCoursProposee', attendu: true },
    { libelle: `au chargement, le filtre dit « ${TOUTES_LES_PERIODES} »`, ou: 'filtre.parDefaut', attendu: TOUTES_LES_PERIODES },
    { libelle: 'la classe sans période paraît sans manipulation', ou: 'liste.sansPeriode', attendu: true },
    { libelle: 'la classe de la période en cours paraît aussi', ou: 'liste.dePeriode', attendu: true },
    { libelle: 'choisir la période en cours reste possible : sa classe reste', ou: 'choix.dePeriodeGardee', attendu: true },
    { libelle: 'la période en cours choisie, la classe sans période s’efface', ou: 'choix.sansPeriodeMasquee', attendu: true },
    { libelle: `« ${TOUTES_LES_PERIODES} » rend la classe sans période`, ou: 'retour.sansPeriodeRendue', attendu: true },
  ]
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export function resumeToutesPeriodes(resultats) {
  const lignes = ['### Classes : toutes les périodes par défaut (#921-a)', '']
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
  lignes.push(`Captures : \`captures/classes-toutes-periodes/{${ETAPES_921.join(',')}}_{grand,telephone}_{clair,sombre}.png\`. `
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
