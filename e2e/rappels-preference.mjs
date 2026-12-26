// front#914, lms_backend#1936 — les constats du parcours « les rappels de séance s'enregistrent sur le serveur, et le
// lien du courriel attend un clic » (e2e/parcours-rappels-preference.mjs), purs pour être testés
// (tests/unit/e2eRappelsPreference914.test.js).
//
// Les Paramètres : l'interrupteur montre la valeur du SERVEUR (corps de GET mes-preferences), le geste part en PUT, le
// toast dit la valeur relue, et après RECHARGEMENT le serveur relu et l'interrupteur disent le choix. Rien n'est gardé
// dans le navigateur. La page du lien : son ouverture n'écrit RIEN (aucune requête vers la porte signée) ; le clic
// poste, la réponse du serveur est lue, et la page le dit.
// Les textes sont RECOPIÉS du produit (SettingsNotifications.vue, useRappelsDeSeance.js, RappelsDesabonnement.vue) :
// l'outil est copié seul.

/** Le libellé de l'interrupteur, par rôle (les Paramètres de chacun). */
export const LIBELLES = Object.freeze({
  etudiant: 'Rappels de séance par courriel',
  enseignant: 'Rappels de séances',
  coordinateur: 'Rappels de séances',
})

/** Les Paramètres de chaque rôle (navigation.js). */
export const PARAMETRES = Object.freeze({
  etudiant: '/student/settings',
  enseignant: '/teacher/settings',
  coordinateur: '/admin/settings',
})

/** Le toast qui suit la réponse du serveur, selon la valeur qu'il a relue. */
export const TOASTS = Object.freeze({ actives: 'Rappels de séance activés.', desactives: 'Rappels de séance désactivés.' })
export const texteDuToast = (actifs) => (actifs ? TOASTS.actives : TOASTS.desactives)

/** La page du lien : ses deux boutons et le titre de chaque état atteint. */
export const LIEN = Object.freeze({
  desactiver: 'Désactiver les rappels de séance',
  reactiver: 'Réactiver les rappels',
  titreCoupes: 'Rappels de séance désactivés',
  titreReactives: 'Rappels de séance réactivés',
})

/** Les portes du serveur (chemins sous /api). */
export const CHEMIN_PREFERENCE = '/lms/notifications/mes-preferences'
export const CHEMIN_LIEN = '/rappels/desabonnement/'

const dire = (v) => (v === true ? 'actifs' : v === false ? 'coupés' : '(non lu)')
const net = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

/**
 * Les constats des Paramètres d'un compte, à une taille.
 * @param {{ interrupteur: boolean, depart: boolean, origine?: string,
 *   ouverture?: { serveur: ?boolean, coche: ?boolean },
 *   geste?: { voulu: boolean, statut: ?number, serveur: ?boolean, toast: ?string },
 *   relu?: { serveur: ?boolean, coche: ?boolean }, navigateur?: ?string[] }} lu
 * @param {string} libelle le libellé attendu de l'interrupteur
 */
export function constaterLesParametres(lu, libelle) {
  const constats = [{
    libelle: `l'interrupteur « ${libelle} » est dans les Paramètres`,
    vert: lu.interrupteur === true,
    lu: lu.interrupteur ? 'présent' : 'absent',
  }]
  if (!lu.interrupteur) return constats
  const { depart, origine, ouverture = {}, geste = {}, relu = {} } = lu
  const voulu = geste.voulu
  constats.push(
    {
      libelle: `à l'ouverture, le serveur dit ${dire(depart)}${origine ? ` (${origine})` : ''}, et l'interrupteur aussi`,
      vert: ouverture.serveur === depart && ouverture.coche === depart,
      lu: `serveur ${dire(ouverture.serveur)}, interrupteur ${dire(ouverture.coche)}`,
    },
    {
      libelle: `le geste part au serveur : PUT ${CHEMIN_PREFERENCE} en 200, qui relit ${dire(voulu)}`,
      vert: geste.statut === 200 && geste.serveur === voulu,
      lu: geste.statut ? `HTTP ${geste.statut}, relu ${dire(geste.serveur)}` : '(aucun PUT)',
    },
    {
      libelle: `le toast dit « ${texteDuToast(voulu)} »`,
      vert: net(geste.toast) === texteDuToast(voulu),
      lu: geste.toast ? `« ${net(geste.toast)} »` : '(aucun toast)',
    },
    {
      libelle: `après rechargement, le serveur relu dit ${dire(voulu)}, et l'interrupteur aussi`,
      vert: relu.serveur === voulu && relu.coche === voulu,
      lu: `serveur ${dire(relu.serveur)}, interrupteur ${dire(relu.coche)}`,
    },
    {
      libelle: 'aucun rappel n’est gardé dans le navigateur (préférences locales)',
      vert: Array.isArray(lu.navigateur) && lu.navigateur.length === 0,
      lu: Array.isArray(lu.navigateur) ? (lu.navigateur.length ? lu.navigateur.join(' | ') : 'rien') : '(non relevé)',
    },
  )
  return constats
}

/**
 * Les constats de la page du lien, à une taille : elle s'affiche, son ouverture n'écrit rien, et chaque clic est relu
 * dans la réponse du serveur et sur la page.
 * @param {{ pageLue: boolean, ecrituresALOuverture?: ?string[],
 *   clics?: { bouton: string, methode: string, statut: ?number, serveur: ?boolean, attendu: boolean, titre: ?string,
 *     titreAttendu: string }[] }} lu
 */
export function constaterLeLien(lu) {
  const ecritures = lu.ecrituresALOuverture
  const constats = [
    {
      libelle: `la page du lien s'affiche et propose « ${LIEN.desactiver} »`,
      vert: lu.pageLue === true,
      lu: lu.pageLue ? 'affichée' : 'bouton absent',
    },
    {
      libelle: 'son ouverture n’écrit rien : aucune requête vers la porte signée',
      vert: lu.pageLue === true && Array.isArray(ecritures) && ecritures.length === 0,
      lu: Array.isArray(ecritures) ? (ecritures.length ? ecritures.join(' | ') : 'aucune') : '(non relevé)',
    },
  ]
  if (!lu.pageLue) return constats
  for (const c of lu.clics ?? []) {
    constats.push({
      libelle: `« ${c.bouton} » : ${c.methode} en 200, le serveur relit ${dire(c.attendu)}, la page dit « ${c.titreAttendu} »`,
      vert: c.statut === 200 && c.serveur === c.attendu && net(c.titre) === c.titreAttendu,
      lu: c.statut ? `HTTP ${c.statut}, relu ${dire(c.serveur)}, titre « ${net(c.titre)} »` : `(aucun ${c.methode})`,
    })
  }
  if ((lu.clics ?? []).length === 0) constats.push({ libelle: 'au moins un clic joué', vert: false, lu: 'aucun' })
  return constats
}

/**
 * Le résumé : une section par compte et par taille ; un échec du parcours est ROUGE ; aucun constat vert sans lecture.
 * @param {{ qui: string, echec: ?string, constats: { libelle: string, vert: boolean, lu: string }[] }[]} resultats
 */
export function resumer(resultats) {
  const lignes = ['### Les rappels de séance s’enregistrent sur le serveur, le lien attend un clic (front#914)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.qui}`)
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
  lignes.push('Captures : `captures/rappels-preference/{lien,lms-etudiant,lms-enseignant,lms-coordinateur,klassci-etudiant}'
    + '-*_{grand,telephone}_{clair,sombre}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
