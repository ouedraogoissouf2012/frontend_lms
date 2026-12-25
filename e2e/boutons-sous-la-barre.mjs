// #888 — les constats du parcours « au téléphone, la barre du bas ne couvre aucun bouton de page »
// (e2e/parcours-boutons-sous-la-barre.mjs), purs pour être testés (tests/unit/e2eBoutonsSousLaBarre888.test.js).
//
// Pour chaque page lue, le parcours amène chaque bouton au BAS de sa zone de défilement (le pire cas), puis lit ce que
// touche son centre (`elementFromPoint`) : lui-même (`soi`), la barre du bas (`barre`), ou autre chose. Les boutons
// fixes (« Nouvelle discussion ») sont lus où ils sont. Aucun ne doit être sous la barre.

export const FORUM = '/forum'
export const NOUVELLE_DISCUSSION = 'Nouvelle discussion'

/**
 * Les constats d'une page.
 * @param {{ chemin: string, barre: boolean, boutons: { nom: string, touche: string }[] }} page
 */
export function constaterLaPage({ chemin, barre, boutons }) {
  const couverts = boutons.filter((b) => b.touche === 'barre').map((b) => b.nom || '(sans nom)')
  const constats = [
    { libelle: `${chemin} : la barre du bas est affichée (précondition)`, vert: barre === true, lu: barre ? 'affichée' : 'absente' },
    { libelle: `${chemin} : aucun bouton sous la barre du bas`, vert: barre === true && couverts.length === 0, lu: couverts.length ? `couverts : ${couverts.slice(0, 6).join(', ')}` : 'aucun' },
  ]
  if (chemin === FORUM) {
    const nouveau = boutons.find((b) => b.nom.includes(NOUVELLE_DISCUSSION))
    constats.push({ libelle: `${chemin} : « ${NOUVELLE_DISCUSSION} » est atteignable`, vert: nouveau?.touche === 'soi', lu: nouveau ? nouveau.touche : 'absent' })
  }
  return constats
}

/** Une page peut n'avoir aucun bouton ; un rôle, sur toutes ses pages, en a au moins un (sinon rien n'a été mesuré). */
export function constaterLeRole(pages) {
  const total = pages.reduce((n, page) => n + page.boutons.length, 0)
  return [{ libelle: 'au moins un bouton lu sur ses pages (précondition)', vert: total > 0, lu: `${total} bouton(s)` }]
}

/**
 * Le résumé : une section par rôle ; un échec du parcours est ROUGE ; aucun constat vert sans lecture.
 * @param {{ role: string, echec: ?string, constats: { libelle: string, vert: boolean, lu: string }[] }[]} resultats
 */
export function resumer(resultats) {
  const lignes = ['### Au téléphone, la barre du bas ne couvre aucun bouton de page (#888)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.role}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    if (r.constats.length === 0) vert = false
    for (const c of r.constats) {
      if (!c.vert) vert = false
      if (!c.vert || !c.libelle.includes('précondition')) lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} — lu : ${c.lu}`)
    }
    lignes.push('')
  }
  lignes.push(`Captures : \`captures/boutons-sous-la-barre/<rôle>_<page>.png\`. Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
