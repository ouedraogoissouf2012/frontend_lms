// #881 — les constats du parcours « un toast ne cache aucune commande de la salle » (e2e/parcours-toast-salle.mjs),
// purs pour être testés (tests/unit/e2eToastSalle881.test.js).
//
// Le parcours lit les rectangles (`getBoundingClientRect`) des toasts affichés et des commandes de la salle (le
// bandeau « Votre présence n'est plus suivie. », son bouton « Revenir dans le cours », le bouton « Quitter le cours »).
// Ce module dit seulement ce qui est attendu : aucun toast ne recouvre aucune commande.

/** Les commandes de la salle qu'aucun toast ne doit cacher, dans l'ordre de lecture. */
export const COMMANDES = Object.freeze(['Quitter le cours', 'bandeau « présence non suivie »', 'Revenir dans le cours'])

/**
 * La surface commune (px²) de deux rectangles ; 0 s'ils ne se touchent pas ou si l'un manque.
 * @param {{ top: number, bottom: number, left: number, right: number }|null} a
 * @param {{ top: number, bottom: number, left: number, right: number }|null} b
 */
export function surfaceCommune(a, b) {
  if (!a || !b) return 0
  const largeur = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const hauteur = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return largeur > 0 && hauteur > 0 ? Math.round(largeur * hauteur) : 0
}

/**
 * Les constats d'une taille.
 * - un toast est affiché : sans lui, le reste ne prouverait rien (précondition) ;
 * - chaque commande est affichée, et aucun toast ne la recouvre.
 * @param {{ toasts: object[], commandes: Record<string, object|null> }} lu
 */
export function constater({ toasts, commandes }) {
  const constats = [{
    libelle: 'un toast est affiché en même temps que le bandeau (précondition)',
    vert: toasts.length > 0,
    lu: `${toasts.length} toast(s)`,
  }]
  for (const nom of COMMANDES) {
    const rect = commandes[nom] ?? null
    if (!rect) {
      constats.push({ libelle: `« ${nom} » est affiché`, vert: false, lu: 'absent' })
      continue
    }
    const surfaces = toasts.map((t) => surfaceCommune(t, rect)).filter((s) => s > 0)
    constats.push({
      libelle: `aucun toast ne recouvre « ${nom} »`,
      vert: surfaces.length === 0,
      lu: surfaces.length ? `recouvert sur ${surfaces.join(', ')} px²` : 'dégagé',
    })
  }
  return constats
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE ; aucun constat vert sans lecture.
 * @param {{ taille: string, echec: ?string, constats: { libelle: string, vert: boolean, lu?: string }[] }[]} resultats
 */
export function resumer(resultats) {
  const lignes = ['### Un toast ne cache aucune commande de la salle (#881)', '']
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
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} — lu : ${c.lu}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/toast-salle/toast-et-bandeau_{grand,telephone}_{clair,sombre}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
