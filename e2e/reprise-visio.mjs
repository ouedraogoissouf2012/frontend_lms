// #814 — les constats du parcours de la reprise de la visio (e2e/parcours-reprise-visio.mjs), purs pour être testés.
//
// Les séances montées par e2e/reprise-visio.php : « reprise » (visio terminée, présences non arrêtées) et « arrêtée »
// (présences arrêtées), toutes deux dans la fenêtre de démarrage.

export const PRESENCES_ARRETEES = 'Présences arrêtées. Créez une nouvelle séance pour reprendre le cours.'
export const REFUS_CONSIGNEE = 'Les présences de cette séance sont déjà arrêtées. Créez une nouvelle séance pour reprendre le cours.'
/** La lecture d'apparence quand « Reprendre la visio » a un fond plein (pas un texte nu : vu en E2E sur efc5e963). */
export const BOUTON_PLEIN = 'bouton au fond plein'

/** La lecture de largeur quand le bouton garde sa taille sous le refus (il s'étirait à sa largeur : vu sur dba99b8c). */
export const BOUTON_A_SA_TAILLE = 'bouton à sa taille'

/** Sous le refus, le bouton reste plus étroit que le texte du refus ; sinon il s'est étiré à sa largeur. */
export function largeur(bouton, refus) {
  return bouton > 0 && refus > 0 && bouton < refus ? BOUTON_A_SA_TAILLE : `bouton étiré (${bouton ?? 0} px sous un refus de ${refus ?? 0} px)`
}

/** L'apparence lue au rendu : le texte du DOM ne dit pas si un bouton ressemble à un bouton. */
export function apparence(fondCalcule) {
  const fond = String(fondCalcule ?? '').replace(/\s+/g, '')
  return fond && fond !== 'rgba(0,0,0,0)' && fond !== 'transparent' ? BOUTON_PLEIN : `texte nu (fond « ${fondCalcule ?? ''} »)`
}

/**
 * Ce que l'écran doit montrer (`ou` : quelle lecture ; `absent` : le texte ne doit PAS paraître).
 * - `reprise` : le texte de la carte « reprise » ;
 * - `arretee` : le texte de la carte « arrêtée » ;
 * - `refus` : le texte de l'alerte DANS la carte, après « Reprendre la visio » sur un écran chargé avant l'arrêt ;
 * - `bandeau` : le texte des bandeaux d'erreur de la page (le refus n'y va plus) ;
 * - `apparence` : le fond calculé de « Reprendre la visio », lu au rendu ;
 * - `largeur` : le bouton face au refus affiché dessous, en pixels rendus.
 */
export const CONSTATS_REPRISE = Object.freeze([
  Object.freeze({ libelle: 'visio terminée, présences non arrêtées : « Reprendre la visio »', ou: 'reprise', attendu: 'Reprendre la visio' }),
  Object.freeze({ libelle: '« Reprendre la visio » a l’apparence d’un bouton', ou: 'apparence', attendu: BOUTON_PLEIN }),
  Object.freeze({ libelle: 'présences arrêtées : la mention dit quoi faire', ou: 'arretee', attendu: PRESENCES_ARRETEES }),
  Object.freeze({ libelle: 'présences arrêtées : aucun bouton de reprise', ou: 'arretee', attendu: 'Reprendre la visio', absent: true }),
  Object.freeze({ libelle: 'le 409 visio_consignee se lit sous le bouton de la séance', ou: 'refus', attendu: REFUS_CONSIGNEE }),
  Object.freeze({ libelle: 'sous le refus, le bouton garde sa taille', ou: 'largeur', attendu: BOUTON_A_SA_TAILLE }),
  Object.freeze({ libelle: 'le refus ne part pas dans le bandeau de la page', ou: 'bandeau', attendu: REFUS_CONSIGNEE, absent: true }),
])

/**
 * Chaque constat, VERT si son texte paraît dans sa lecture (ou, pour `absent`, s'il n'y paraît pas).
 * @param {{ reprise: string, apparence: string, arretee: string, refus: string, largeur: string, bandeau: string }} lectures
 * @returns {{ libelle: string, attendu: string, vert: boolean }[]}
 */
export function constater(lectures) {
  return CONSTATS_REPRISE.map(({ libelle, ou, attendu, absent }) => {
    const lu = String(lectures[ou] ?? '')
    const parait = lu.includes(attendu)
    const vert = absent ? !parait : parait
    return { libelle, attendu: absent ? `sans « ${attendu} »` : attendu, vert, ...(vert ? {} : { lu: lu.slice(0, 160) }) }
  })
}

/**
 * Le corps de GET my-teaching tel qu'un écran chargé AVANT l'arrêt l'aurait reçu : la seule séance `id`, présences
 * non arrêtées (formes imbriquée et plate). Le serveur, lui, sait qu'elles le sont : le clic reçoit le vrai 409.
 * Toutes les enveloppes lues par `extractList` (tableau, `data`, `data.seances`, `seances`) sont suivies.
 */
export function ecranChargeAvantLArret(corps, id) {
  const reecrire = (liste) => liste.filter((s) => String(s?.id) === String(id)).map((s) => ({
    ...s,
    visio_presences_arretees: false,
    ...(s.visio && typeof s.visio === 'object' ? { visio: { ...s.visio, presences_arretees: false } } : {}),
  }))
  if (Array.isArray(corps)) return reecrire(corps)
  if (!corps || typeof corps !== 'object') return corps
  if (Array.isArray(corps.seances)) return { ...corps, seances: reecrire(corps.seances) }
  if (corps.data !== undefined) return { ...corps, data: ecranChargeAvantLArret(corps.data, id) }
  return corps
}

/**
 * Le résumé : une section par taille, un échec du parcours est ROUGE avec sa raison.
 * @param {{ taille: string, echec: ?string, constats: { libelle: string, attendu: string, vert: boolean }[] }[]} resultats
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeReprise(resultats) {
  const lignes = ['### Reprendre la visio, présences arrêtées (#814)', '']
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
  lignes.push(`Captures : \`captures/reprise/{reprendre,arretees,refus}_{grand,telephone}_{clair,sombre}.png\`. Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
