// #882 — les constats du parcours « la fiche relit l'état de la séance après la fin de la visio »
// (e2e/parcours-fiche-apres-fin.mjs), purs pour être testés (tests/unit/e2eFicheApresFin882.test.js).
//
// La salle se ferme sur le VRAI 404 `visio_ended` ; l'élève est de retour sur la fiche de la séance. Elle doit dire
// l'état réel : plus de « COURS EN DIRECT », plus de « Rejoindre le cours », et le bandeau de la visio terminée (#889).
// Les textes sont RECOPIÉS de src/components/seances/SeanceDetailsVisio.vue : l'outil est copié seul en CI.

export const EN_DIRECT = 'COURS EN DIRECT'
export const REJOINDRE = 'Rejoindre le cours'
export const TERMINEE = 'Fenêtre visio fermée'

const net = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

/**
 * Les constats d'une taille, à partir de ce que le parcours a lu sur la fiche, la salle fermée.
 * @param {{ salleFermee: boolean, texteFiche: string, boutons: string[] }} lu
 */
export function constater({ salleFermee, texteFiche, boutons }) {
  const texte = net(texteFiche)
  const libelles = (boutons ?? []).map(net)
  return [
    { libelle: 'la salle s’est fermée sur visio_ended (précondition)', vert: salleFermee === true, lu: salleFermee ? 'fermée' : 'encore ouverte' },
    { libelle: 'la fiche est lue', vert: texte !== '', lu: texte ? `${texte.length} caractères` : '(vide)' },
    { libelle: `plus de « ${EN_DIRECT} »`, vert: texte !== '' && !texte.includes(EN_DIRECT), lu: texte.includes(EN_DIRECT) ? 'encore affiché' : 'absent' },
    { libelle: `plus de bouton « ${REJOINDRE} »`, vert: texte !== '' && !libelles.includes(REJOINDRE), lu: libelles.includes(REJOINDRE) ? 'encore affiché' : 'absent' },
    { libelle: `le bandeau « ${TERMINEE} »`, vert: texte.includes(TERMINEE), lu: texte.includes(TERMINEE) ? 'affiché' : 'absent' },
  ]
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE ; aucun constat vert sans lecture.
 * @param {{ taille: string, echec: ?string, constats: { libelle: string, vert: boolean, lu: string }[] }[]} resultats
 */
export function resumer(resultats) {
  const lignes = ['### La fiche relit l’état de la séance après la fin de la visio (#882)', '']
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
  lignes.push('Captures : `captures/fiche-apres-fin/fiche-apres-fin_{grand,telephone}_{clair,sombre}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
