// #796 — les constats du parcours « Quitter le cours propose de terminer la séance » (e2e/parcours-depart-visio.mjs),
// purs pour être testés.
//
// Les séances montées par e2e/depart-visio.php : visio EN COURS, une par taille. Au grand écran, « Terminer la séance
// pour tous » ; au téléphone, « Quitter seulement ».

export const FENETRE = 'Voulez-vous terminer la séance pour tous les participants ?'
export const EXPLICATION = 'Si vous quittez seulement, la séance continue sans vous.'
export const TERMINEE = 'Visio terminée pour tous les participants.'
export const FAIRE_L_APPEL = 'Faire l’appel'

/**
 * Ce que l'écran doit montrer, par taille (`ou` : quelle lecture ; `absent` : le texte ne doit PAS paraître).
 * - `fenetre` : ce qui paraît après « Quitter le cours », avant tout choix ;
 * - `issue` : grand écran, la fin (appels et visio relue) ; téléphone, le départ seul (appels et visio relue) ;
 * - `apres` : grand écran, la fenêtre après la fin.
 */
export function constatsDepart(taille) {
  const communs = [
    { libelle: '« Quitter le cours » ouvre la fenêtre de départ, avant toute sortie', ou: 'fenetre', attendu: FENETRE },
    { libelle: '« Terminer la séance pour tous » est offert', ou: 'fenetre', attendu: 'Terminer la séance pour tous' },
    { libelle: '« Quitter seulement » dit ce qui suit', ou: 'fenetre', attendu: EXPLICATION },
  ]
  const propres = taille === 'grand'
    ? [
      { libelle: '« Terminer pour tous » : end-visio 200, la visio relue terminée', ou: 'issue', attendu: 'end 200, visio relue terminee' },
      { libelle: 'après la fin, la fenêtre le dit', ou: 'apres', attendu: TERMINEE },
      { libelle: 'après la fin, « Faire l’appel » (l’appel servi à l’enseignant de l’école LMS)', ou: 'apres', attendu: FAIRE_L_APPEL },
    ]
    : [
      { libelle: '« Quitter seulement » : sortie, sans end-visio ; la visio relue toujours active', ou: 'issue', attendu: 'end absent, visio relue active' },
    ]
  return [...communs, ...propres].map(Object.freeze)
}

/** Chaque constat, VERT si son texte paraît dans sa lecture (ou, pour `absent`, s'il n'y paraît pas). */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu, absent }) => {
    const lu = String(lectures[ou] ?? '')
    const parait = lu.includes(attendu)
    const vert = absent ? !parait : parait
    return { libelle, attendu: absent ? `sans « ${attendu} »` : attendu, vert, ...(vert ? {} : { lu: lu.slice(0, 160) }) }
  })
}

/** La lecture de l'issue : le statut de `end-visio` (ou son absence), et la visio relue au serveur. */
export function lectureDeLIssue(statutFin, statutRelu) {
  return `end ${statutFin ?? 'absent'}, visio relue ${statutRelu ?? 'illisible'}`
}

/**
 * Le faux `JitsiMeetExternalAPI`, injecté avant le chargement de l'application : aucun serveur Jitsi en CI (LIMITE
 * DÉCLARÉE). Il occupe le cadre de la salle, sans vidéo, et ne renvoie aucun événement.
 */
export const FAUX_JITSI = `window.JitsiMeetExternalAPI = class {
  constructor(domaine, options) {
    const cadre = document.createElement('div')
    cadre.textContent = 'Salle Jitsi simulée (E2E, aucun serveur Jitsi)'
    cadre.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;opacity:.6'
    options.parentNode.appendChild(cadre)
    this.cadre = cadre
  }
  addListener() {}
  removeListener() {}
  executeCommand() {}
  dispose() { this.cadre.remove() }
}`

/**
 * Le résumé : une section par taille, un échec du parcours est ROUGE avec sa raison.
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeDepart(resultats) {
  const lignes = ['### Quitter le cours propose de terminer la séance (#796)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/depart/{fenetre}_{grand,telephone}_{clair,sombre}.png`, '
    + '`captures/depart/terminee_grand_{clair,sombre}.png`. Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
