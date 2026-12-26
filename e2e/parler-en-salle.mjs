// #897 — les constats du parcours « parler en salle » (e2e/parcours-parler-en-salle.mjs), purs pour être testés
// (tests/unit/e2eParlerEnSalle897.test.js). Les phrases attendues sont recopiées ici à dessein : l'oracle ne lit pas les
// constantes du produit qu'il mesure.

/**
 * Le faux `JitsiMeetExternalAPI` ESPION, injecté avant le chargement de l'application : aucun serveur Jitsi en CI
 * (LIMITE DÉCLARÉE). Il consigne chaque `executeCommand` dans `window.__appelsJitsi`, et laisse le parcours émettre un
 * événement de la salle par `window.__emettreJitsi(evenement, charge)` — ce que ferait Jicofo. #912 : `getRoomsInfo()`
 * rend `window.__salleJitsi`, que le parcours pose (`salleSimulee`).
 */
export const FAUX_JITSI_ESPION = `window.__appelsJitsi = []
window.JitsiMeetExternalAPI = class {
  constructor(domaine, options) {
    // lms_backend#1926 : chaque jeton monté, pour lire le rôle que la salle a reçu.
    ;(window.__jetonsJitsi = window.__jetonsJitsi || []).push(options.jwt)
    const cadre = document.createElement('div')
    cadre.textContent = 'Salle Jitsi simulée (E2E, aucun serveur Jitsi)'
    cadre.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;opacity:.6'
    options.parentNode.appendChild(cadre)
    this.cadre = cadre
    this.ecouteurs = {}
    window.__emettreJitsi = (evenement, charge) => (this.ecouteurs[evenement] || []).slice().forEach((f) => f(charge))
  }
  addListener(evenement, f) { (this.ecouteurs[evenement] = this.ecouteurs[evenement] || []).push(f) }
  removeListener(evenement, f) { this.ecouteurs[evenement] = (this.ecouteurs[evenement] || []).filter((g) => g !== f) }
  executeCommand(nom, ...args) { window.__appelsJitsi.push({ nom, args }) }
  getRoomsInfo() { return Promise.resolve(window.__salleJitsi ?? { rooms: [] }) }
  dispose() { this.cadre.remove() }
}`

/** Les commandes de modération, lues dans le journal de l'espion, en une ligne : « nom(arg,arg) | … ». */
export function lectureDesCommandes(appels) {
  return (appels ?? [])
    .filter((a) => a.nom === 'toggleModeration' || a.nom === 'setFollowMe')
    .map((a) => `${a.nom}(${(a.args ?? []).join(',')})`)
    .join(' | ')
}

export const CONSIGNES_APPLIQUEES = 'toggleModeration(true,audio) | toggleModeration(true,video) | setFollowMe(true,true)'
export const CONSIGNES_DEFAITES = 'toggleModeration(false,audio) | toggleModeration(false,video) | setFollowMe(false,true)'
export const PHRASE_MICROS = "Micros et caméras des apprenants coupés pendant l'enregistrement."
export const PHRASE_SUIVI = "L'enregistrement suit votre vue et votre partage d'écran."
// #912 : le participant de l'apprenant est retrouvé dans la salle, son micro lui est demandé (`askToUnmute`).
export const PAROLE_DONNEE = "Parole donnée. La salle lui demande d'ouvrir son micro."
export const REFUS_DIFFUSION = "Cet apprenant n'a pas accordé la Diffusion : il ne peut pas recevoir la parole."

/**
 * #912 — la salle telle que `getRoomsInfo()` la rend (`stable/jitsi-meet_11146`) : le participant local d'abord, puis un
 * participant par apprenant, d'identifiant Jitsi `jitsi-<clé>`, son compte dans `userContext.id` (une chaîne, comme
 * `presence_identity` l'écrit).
 * @param {Record<string, { id: number, nom: string }>} apprenants
 */
export const salleSimulee = (apprenants) => ({
  rooms: [{
    isMainRoom: true,
    participants: [
      { id: 'jitsi-local', role: 'moderator', userContext: { id: '0', name: 'Modérateur E2E' } },
      ...Object.entries(apprenants ?? {}).map(([cle, a]) => ({
        id: `jitsi-${cle}`, role: 'participant', displayName: a.nom, userContext: { id: String(a.id), name: a.nom },
      })),
    ],
  }],
})

/** #912 — les demandes de micro (`askToUnmute`), lues dans le journal de l'espion, en une ligne. */
export const lectureDesDemandesDeMicro = (appels) => (appels ?? [])
  .filter((a) => a.nom === 'askToUnmute')
  .map((a) => `askToUnmute(${(a.args ?? []).join(',')})`)
  .join(' | ')

/**
 * Qui a le bouton « Donner la parole », lu ligne à ligne : « Nom : bouton » ou « Nom : sans bouton ».
 * @param {{ nom: string, bouton: boolean }[]} lignes
 */
export const lectureDesBoutons = (lignes) => (lignes ?? []).map((l) => `${l.nom} : ${l.bouton ? 'bouton' : 'sans bouton'}`).join(' ; ')

/** L'attendu : le bouton pour A et C, qui ont accordé Captation et Diffusion ; aucun pour B (Captation seule). */
export const boutonsAttendus = (noms) => lectureDesBoutons([
  { nom: noms.A, bouton: true }, { nom: noms.B, bouton: false }, { nom: noms.C, bouton: true },
].sort((x, y) => x.nom.localeCompare(y.nom)))

/**
 * Chaque constat d'une taille : `ou` est la clé de la lecture, `attendu` le texte qui doit y paraître ; `exact` exige
 * l'égalité (une commande de trop rougit).
 */
export function constatsParler(noms) {
  return [
    { libelle: 'démarrage : la politique servie est appliquée par l’API de la salle', ou: 'appliquees', attendu: CONSIGNES_APPLIQUEES, exact: true },
    { libelle: 'démarrage : le modérateur lit les consignes', ou: 'panneau', attendu: PHRASE_MICROS },
    { libelle: 'démarrage : l’enregistreur suit l’enseignant', ou: 'panneau', attendu: PHRASE_SUIVI },
    { libelle: 'le bouton seulement pour les apprenants qui ont consenti', ou: 'boutons', attendu: boutonsAttendus(noms), exact: true },
    { libelle: 'la parole donnée est consignée, la salle demande à l’apprenant d’ouvrir son micro', ou: 'donnee', attendu: PAROLE_DONNEE },
    { libelle: 'le micro de C, et de lui seul, est demandé à son participant (#912)', ou: 'micro', attendu: 'askToUnmute(jitsi-C)', exact: true },
    { libelle: 'un refus 422 est lu à l’écran', ou: 'refus', attendu: REFUS_DIFFUSION },
    { libelle: 'arrêt : les consignes sont défaites, et elles seules', ou: 'defaites', attendu: CONSIGNES_DEFAITES, exact: true },
  ]
}

/**
 * @param {{ libelle: string, ou: string, attendu: string, exact?: boolean }[]} constats
 * @param {Record<string, string>} lectures
 */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu, exact }) => {
    const lu = String(lectures[ou] ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim()
    const vert = lu !== '' && (exact ? lu === attendu : lu.includes(attendu))
    return vert ? { libelle, attendu, vert } : { libelle, attendu, vert, lu }
  })
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison.
 * @returns {{ markdown: string, vert: boolean }}
 */
export const resumeParler = (resultats) => resumeDesTailles(
  '### Parler en salle : la politique appliquée, « Donner la parole » (#897)',
  '`captures/parler/{salle,refus}_{grand,telephone}_{clair,sombre}.png`',
  resultats,
)

/**
 * Le résumé d'un parcours joué taille par taille (#897, #903) : son titre, ses captures, puis chaque constat.
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeDesTailles(titre, captures, resultats) {
  const lignes = [titre, '']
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
  lignes.push(`Captures : ${captures}. Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
