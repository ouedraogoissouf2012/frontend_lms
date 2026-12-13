// #797 — les constats du parcours de l'appel pré-rempli (e2e/parcours-appel-prerempli.mjs), purs pour être testés.
//
// La séance montée par e2e/appel-prerempli.php : visio de 60 min, seuil par défaut 50 %. Eleve 1 toute la visio,
// Eleve 2 entré à +12 min, Eleve 3 20 min, Eleve 4 jamais connecté et marqué « Excusé » à la main.

/** Ce que l'écran doit montrer, lu dans le texte de la fenêtre de l'appel (`ou` : quelle lecture). */
export const CONSTATS_APPEL = Object.freeze([
  Object.freeze({ libelle: 'seuil de l’école rappelé', ou: 'seuil', attendu: 'Seuil de présence de l’école : 50 %' }),
  Object.freeze({ libelle: 'Eleve 1 : temps et pourcentage', ou: 'ouvert', attendu: '60 min sur 60, 100 %' }),
  Object.freeze({ libelle: 'Eleve 2 (retard) : temps et pourcentage', ou: 'ouvert', attendu: '48 min sur 60, 80 %' }),
  Object.freeze({ libelle: 'Eleve 3 (sous le seuil) : temps et pourcentage', ou: 'ouvert', attendu: '20 min sur 60, 33 %' }),
  Object.freeze({ libelle: 'origine d’une marque pré-remplie', ou: 'ouvert', attendu: 'calculé depuis la visio' }),
  Object.freeze({ libelle: 'origine d’une marque enregistrée à la main', ou: 'ouvert', attendu: 'marqué à la main' }),
  Object.freeze({ libelle: 'bouton « Tout valider »', ou: 'pied', attendu: 'Tout valider' }),
  Object.freeze({ libelle: 'une marque changée se dit corrigée', ou: 'corrige', attendu: 'corrigé à la main' }),
])

/**
 * Chaque constat, VERT si son texte paraît dans sa lecture.
 * @param {{ ouvert: string, pied: string, seuil: string, corrige: string }} lectures
 * @returns {{ libelle: string, attendu: string, vert: boolean }[]}
 */
export function constater(lectures) {
  return CONSTATS_APPEL.map(({ libelle, ou, attendu }) => ({ libelle, attendu, vert: String(lectures[ou] ?? '').includes(attendu) }))
}

/**
 * Le résumé : une section par taille, un échec du parcours est ROUGE avec sa raison.
 * @param {{ taille: string, echec: ?string, constats: { libelle: string, attendu: string, vert: boolean }[] }[]} resultats
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeAppel(resultats) {
  const lignes = ['### Appel pré-rempli par la visio (#797)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (« ${c.attendu} »)`)
    }
    lignes.push('')
  }
  lignes.push(`Captures : \`captures/appel/{ouvert,corrige}_{grand,telephone}_{clair,sombre}.png\`. Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
