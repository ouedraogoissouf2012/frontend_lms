// lms_backend#1936 (R4) — les constats du parcours « la carte des rappels de l'école » (e2e/parcours-rappels-ecole.mjs),
// purs pour être testés (tests/unit/e2eRappelsEcole1936.test.js).
//
// L'admin de chaque école lit le DÉFAUT du serveur (corps des deux GET), choisit « 12 h avant » et GMT+1, enregistre :
// les deux PUT sont lus (statut et corps relu), le toast aussi ; l'aperçu dit l'heure d'envoi ; la page RECHARGÉE relit
// le serveur et les listes disent son choix. Le coordinateur de l'école lit le choix de son admin, champs désactivés,
// sans bouton, sans aucune écriture. Les textes sont RECOPIÉS du produit (SettingsRappelsDeLEcole.vue,
// useReglagesDeLEcole.js, apercuDesRappels.js) : l'outil est copié seul.

export const PARAMETRES = '/admin/settings'
export const CHEMIN_RAPPELS = '/lms/rappels/reglages'
export const CHEMIN_FUSEAU = '/lms/ecole/fuseau'
export const TOAST_ENREGISTRES = 'Réglages des rappels enregistrés.'
export const BOUTON = 'Enregistrer'

/** Le départ (défaut de la maquette) et le choix de l'admin : « 12 h avant » et GMT+1. */
export const DEPART = Object.freeze({ premier: 1440, second: 15, zone: 'Africa/Abidjan' })
export const CHOIX = Object.freeze({ premier: 720, second: 15, zone: 'Africa/Lagos' })
/** La séance d'exemple de l'aperçu (jeudi 21 janvier à 10:00) : 12 h avant, en heure de l'école à GMT+1. */
export const ENVOI_ATTENDU = 'Le mercredi 20 janvier à 22:00, heure de Cotonou (GMT+1)'

const net = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()
const dire = (v) => (v ? `${v.premier ?? '?'} min, ${v.second ?? '?'} min, ${v.zone ?? '?'}` : '(non lu)')
const memes = (lu, attendu) => !!lu && lu.premier === attendu.premier && lu.second === attendu.second
  && lu.zone === attendu.zone

/**
 * @typedef {{ premier: ?number, second: ?number, zone: ?string }} Valeurs
 * @typedef {{ carte: boolean, serveur?: ?Valeurs, ecran?: ?Valeurs, desactives?: ?boolean, bouton?: ?boolean,
 *   debordement?: ?number }} Ouverture
 */

/** Les constats d'une ouverture : la carte, le serveur, l'écran ; à 390 px, rien ne déborde. */
function constaterLOuverture(quand, ouverture, attendu) {
  const constats = [{ libelle: `${quand} : la carte « Rappels de séance » est affichée`, vert: ouverture.carte === true, lu: ouverture.carte ? 'présente' : 'absente' }]
  if (!ouverture.carte) return constats
  constats.push(
    {
      libelle: `${quand} : le serveur (GET) rend ${dire(attendu)}`,
      vert: memes(ouverture.serveur, attendu),
      lu: dire(ouverture.serveur),
    },
    {
      libelle: `${quand} : les listes affichent la même chose`,
      vert: memes(ouverture.ecran, attendu),
      lu: dire(ouverture.ecran),
    },
  )
  if (typeof ouverture.debordement === 'number') {
    constats.push({ libelle: `${quand} : rien ne déborde de l'écran`, vert: ouverture.debordement <= 0, lu: `${ouverture.debordement} px` })
  }
  return constats
}

/**
 * L'admin, à une taille. À la première : ouverture au départ, geste, rechargement. Aux suivantes : relecture du choix.
 * @param {{ ouverture: Ouverture, attendu: Valeurs, geste?: { rappels: { statut: ?number, relu: ?Valeurs },
 *   fuseau: { statut: ?number, relu: ?string }, toast: ?string, apercu: ?string }, relu?: Ouverture }} lu
 */
export function constaterLAdmin(lu) {
  const constats = constaterLOuverture('à l’ouverture', lu.ouverture, lu.attendu)
  if (!lu.ouverture.carte) return constats
  constats.push({
    libelle: `à l’ouverture : les champs sont réglables et « ${BOUTON} » est offert`,
    vert: lu.ouverture.desactives === false && lu.ouverture.bouton === true,
    lu: `champs ${lu.ouverture.desactives ? 'désactivés' : 'réglables'}, bouton ${lu.ouverture.bouton ? 'présent' : 'absent'}`,
  })
  if (!lu.geste) return constats
  const { rappels = {}, fuseau = {}, toast, apercu } = lu.geste
  constats.push(
    {
      libelle: `l’aperçu annonce « ${ENVOI_ATTENDU} »`,
      vert: net(apercu).includes(ENVOI_ATTENDU),
      lu: apercu ? `« ${net(apercu).slice(0, 160)} »` : '(aperçu absent)',
    },
    {
      libelle: `PUT ${CHEMIN_RAPPELS} en 200, qui relit le premier rappel à ${CHOIX.premier} min`,
      vert: rappels.statut === 200 && rappels.relu?.premier === CHOIX.premier && rappels.relu?.second === CHOIX.second,
      lu: rappels.statut ? `HTTP ${rappels.statut}, relu ${rappels.relu?.premier ?? '?'} et ${rappels.relu?.second ?? '?'} min` : '(aucun PUT)',
    },
    {
      libelle: `PUT ${CHEMIN_FUSEAU} en 200, qui relit ${CHOIX.zone}`,
      vert: fuseau.statut === 200 && fuseau.relu === CHOIX.zone,
      lu: fuseau.statut ? `HTTP ${fuseau.statut}, relu ${fuseau.relu ?? '?'}` : '(aucun PUT)',
    },
    { libelle: `le toast dit « ${TOAST_ENREGISTRES} »`, vert: net(toast) === TOAST_ENREGISTRES, lu: toast ? `« ${net(toast)} »` : '(aucun toast)' },
    ...constaterLOuverture('après rechargement', lu.relu ?? { carte: false }, CHOIX),
  )
  return constats
}

/**
 * Le coordinateur, à une taille : il lit le choix de son admin, champs désactivés, sans bouton, et n'écrit rien.
 * @param {{ ouverture: Ouverture, attendu: Valeurs, ecritures: ?string[] }} lu
 */
export function constaterLaConsultation(lu) {
  const constats = constaterLOuverture('à l’ouverture', lu.ouverture, lu.attendu)
  if (!lu.ouverture.carte) return constats
  constats.push(
    {
      libelle: `les champs sont désactivés et « ${BOUTON} » est absent`,
      vert: lu.ouverture.desactives === true && lu.ouverture.bouton === false,
      lu: `champs ${lu.ouverture.desactives ? 'désactivés' : 'réglables'}, bouton ${lu.ouverture.bouton ? 'présent' : 'absent'}`,
    },
    {
      libelle: 'aucune écriture vers les réglages de l’école',
      vert: Array.isArray(lu.ecritures) && lu.ecritures.length === 0,
      lu: Array.isArray(lu.ecritures) ? (lu.ecritures.length ? lu.ecritures.join(' | ') : 'aucune') : '(non relevé)',
    },
  )
  return constats
}

/**
 * Le résumé : une section par compte et par taille ; un échec du parcours est ROUGE ; aucun constat vert sans lecture.
 * @param {{ qui: string, echec: ?string, constats: { libelle: string, vert: boolean, lu: string }[] }[]} resultats
 */
export function resumer(resultats) {
  const lignes = ['### La carte des rappels de l’école : l’admin règle, le coordinateur consulte (lms_backend#1936, R4)', '']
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
  lignes.push('Captures : `captures/rappels-ecole/{lms,klassci}-{admin,coordinateur}-*_{grand,telephone}_{clair,sombre}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}
