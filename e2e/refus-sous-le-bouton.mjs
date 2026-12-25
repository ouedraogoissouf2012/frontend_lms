// #883 — les constats du parcours « refus d'entrée sous le bouton » (e2e/parcours-refus-sous-le-bouton.mjs), purs pour
// être testés (tests/unit/e2eRefusSousLeBouton883.test.js). Le parcours lit l'écran ; ce module dit ce qui est attendu.

export const FENETRE_OUVERTE = 'fenêtre ouverte'
export const FENETRE_FERMEE = 'fenêtre fermée'
export const FICHE_OUVERTE = 'fiche de la séance ouverte'
export const AUCUN_TOAST = 'aucun toast'
export const MOTIF_LU = 'motif lu'
export const AUCUN_MOTIF = 'aucun motif sous le bouton'

const propre = (texte) => String(texte ?? '').replace(/\s+/g, ' ').trim()

/** La fenêtre de l'événement, après le geste : ouverte ou fermée. */
export const lectureDeLaFenetre = (visible) => (visible ? FENETRE_OUVERTE : FENETRE_FERMEE)

/** Au téléphone, la séance touchée dans la liste : sa fiche, ou l'adresse où l'on est resté. */
export const lectureDeLaFiche = (chemin, id) => (chemin === `/seances/${id}` ? FICHE_OUVERTE : `resté sur ${chemin}`)

/** Le motif lu sous le bouton (`role="alert"`), ou son absence. */
export function lectureDuMotif(texte) {
  const t = propre(texte)
  return t ? `${MOTIF_LU} « ${t} »` : AUCUN_MOTIF
}

/** Les toasts affichés après le geste : aucun, ou leurs textes. */
export function lectureDesToasts(textes) {
  const lus = (textes ?? []).map(propre).filter(Boolean)
  return lus.length ? `toast : ${lus.join(' | ')}` : AUCUN_TOAST
}

/**
 * Ce que l'écran doit montrer, par taille.
 * - grand : le calendrier (FullCalendar), la fenêtre de l'événement, « Démarrer la visio » coupé à l'entrée (`join`) ;
 * - téléphone : la liste du calendrier ouvre la fiche de la séance (#861), « Démarrer le cours » coupé à l'entrée.
 */
export function constatsRefus(taille) {
  const motif = { ou: 'motif', attendu: MOTIF_LU, debut: true }
  const toast = { ou: 'toast', attendu: AUCUN_TOAST, exact: true }
  return taille === 'grand'
    ? [
      { libelle: 'calendrier : l’entrée coupée laisse la fenêtre de l’événement ouverte', ou: 'fenetre', attendu: FENETRE_OUVERTE, exact: true },
      { libelle: 'calendrier : le motif sous le bouton de démarrage, dans la fenêtre', ...motif },
      { libelle: 'calendrier : aucun toast', ...toast },
    ]
    : [
      { libelle: 'calendrier au téléphone : la séance touchée ouvre sa fiche', ou: 'fiche', attendu: FICHE_OUVERTE, exact: true },
      { libelle: 'calendrier au téléphone : le motif sous « Démarrer le cours »', ...motif },
      { libelle: 'calendrier au téléphone : aucun toast', ...toast },
    ]
}

/**
 * @param {{ libelle: string, ou: string, attendu: string, exact?: boolean, debut?: boolean }[]} constats
 * @param {Record<string, string>} lectures
 */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu, exact, debut }) => {
    const lu = propre(lectures[ou])
    const vert = lu !== '' && (exact ? lu === attendu : debut ? lu.startsWith(attendu) : lu.includes(attendu))
    return vert ? { libelle, attendu, vert } : { libelle, attendu, vert, lu }
  })
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison.
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeRefus(resultats) {
  const lignes = ['### Refus d’entrée en visio sous le bouton (#883)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    if (!r.constats?.length) vert = false
    for (const c of r.constats ?? []) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/refus-sous-le-bouton/refus_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
