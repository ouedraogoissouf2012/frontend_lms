// #816 — les constats de l'étape « coupure de la visio » : purs, testés (tests/unit/e2eCoupureVisio816.test.js).
// Le parcours (parcours-coupure-visio.mjs) lit l'écran et le serveur ; ce module dit seulement ce qui est attendu.

/** L'information d'un retour réussi, telle que l'élève la lit (src/composables/useRetourDePresence.js). */
export const RETOUR_REUSSI = 'Votre connexion a été interrompue : votre présence est de nouveau suivie.'
/** Le bandeau d'un 404 sans motif (src/components/visio/PresenceNonSuivie.vue). */
export const NON_SUIVIE = 'Votre présence n’est plus suivie.'
/** Le motif d'une visio terminée (catalogue `visioEnded`). */
export const VISIO_TERMINEE = 'La visioconférence est terminée.'

export const SALLE_OUVERTE = 'salle ouverte'
export const SALLE_FERMEE = 'salle fermée'
export const NOUVELLE_SESSION = 'une nouvelle session ouverte'
export const RETABLIE = 'salle ouverte, sans bandeau'

/** L'état de la salle, lu au rendu (`.visio-room` visible ou non). */
export const etatDeLaSalle = (visible) => (visible ? SALLE_OUVERTE : SALLE_FERMEE)

/**
 * Le serveur, avant et après la coupure : le retour ouvre UNE nouvelle session, et une seule reste ouverte.
 * @param {{ sessions: number, ouvertes: number }|null} avant
 * @param {{ sessions: number, ouvertes: number }|null} apres
 */
export function nouvelleSession(avant, apres) {
  if (!avant || !apres) return 'serveur non lu'
  return apres.sessions === avant.sessions + 1 && apres.ouvertes === 1
    ? NOUVELLE_SESSION
    : `${avant.sessions} → ${apres.sessions} session(s), ${apres.ouvertes} ouverte(s)`
}

/** Après « Revenir dans le cours » : la salle est là, le bandeau parti. */
export const apresLeRetour = (salleVisible, bandeauVisible) =>
  (salleVisible && !bandeauVisible ? RETABLIE : `${etatDeLaSalle(salleVisible)}, ${bandeauVisible ? 'bandeau encore là' : 'sans bandeau'}`)

/**
 * Chaque lecture du parcours :
 * - `retourSalle`, `retourInfo`, `retourSessions` : le serveur a coupé la participation, visio EN COURS ;
 * - `sansMotifSalle`, `sansMotifBandeau`, `sansMotifApres` : un 404 sans motif (un serveur d'avant lms_backend#1903) ;
 * - `termineeSalle`, `termineeInfo` : la visio s'est terminée côté serveur.
 */
export const CONSTATS_COUPURE = Object.freeze([
  Object.freeze({ libelle: 'coupé pendant le cours : la salle reste ouverte', ou: 'retourSalle', attendu: SALLE_OUVERTE }),
  Object.freeze({ libelle: 'coupé pendant le cours : le retour est dit', ou: 'retourInfo', attendu: RETOUR_REUSSI }),
  Object.freeze({ libelle: 'coupé pendant le cours : le serveur suit de nouveau la présence', ou: 'retourSessions', attendu: NOUVELLE_SESSION }),
  Object.freeze({ libelle: 'sans motif : la salle reste ouverte', ou: 'sansMotifSalle', attendu: SALLE_OUVERTE }),
  Object.freeze({ libelle: 'sans motif : le bandeau le dit', ou: 'sansMotifBandeau', attendu: NON_SUIVIE }),
  Object.freeze({ libelle: '« Revenir dans le cours » rétablit la présence', ou: 'sansMotifApres', attendu: RETABLIE }),
  Object.freeze({ libelle: 'visio terminée : la salle se ferme', ou: 'termineeSalle', attendu: SALLE_FERMEE }),
  Object.freeze({ libelle: 'visio terminée : le motif est dit', ou: 'termineeInfo', attendu: VISIO_TERMINEE }),
])

/**
 * Chaque constat, VERT si son texte attendu paraît dans sa lecture.
 * @param {Record<string, string>} lectures
 * @returns {{ libelle: string, attendu: string, vert: boolean, lu?: string }[]}
 */
export function constater(lectures) {
  return CONSTATS_COUPURE.map(({ libelle, ou, attendu }) => {
    const lu = String(lectures[ou] ?? '')
    const vert = lu.includes(attendu)
    return { libelle, attendu, vert, ...(vert ? {} : { lu: lu.slice(0, 160) }) }
  })
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison.
 * @param {{ taille: string, echec: ?string, constats: { libelle: string, attendu: string, vert: boolean, lu?: string }[] }[]} resultats
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeCoupure(resultats) {
  const lignes = ['### Coupure de la visio : le 404 du heartbeat (#816)', '']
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
  lignes.push(`Captures : \`captures/coupure/{retour,sans-motif,terminee}_{grand,telephone}_{clair,sombre}.png\`. Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
