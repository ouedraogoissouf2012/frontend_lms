// #783, #784, #817 — les verdicts du parcours « créer une formation, puis une période » (parcours-sessions-creation.mjs),
// purs : chacun reçoit ce que la page a montré et rend le défaut (une phrase) ou null. Testés à part
// (tests/unit/e2eSessionsCreation783.test.js) : un verdict qui ne mord pas ne prouve rien.

/** Les dates du 12/12 qui ont valu trois 422 en production : la clôture des inscriptions après le début. */
export const DATES_DESORDONNEES = Object.freeze({ enrollment_closes_at: '2027-01-31', starts_on: '2026-12-12' })
export const DEBUT_DANS_L_ORDRE = '2027-02-01'
export const TARIF = '150000'

/** L'écart maximal (px) entre le bouton cliqué et le message qui dit sa réussite : au-delà, il est hors de vue. */
export const ECART_MAX = 400

export const nomDeCapture = (etat, theme, taille) => `sessions/${etat}_${theme}_${taille}.png`

/**
 * R3 : la réussite se dit PRÈS du bouton, en nommant ce qui a été créé, avec l'étape suivante.
 * @param {{ message: string, nom: string, ecart: number|null }} lu le message lu près du bouton, l'écart mesuré (px)
 */
export function controlerLaReussite({ message, nom, ecart }) {
  if (!message) return 'aucun message de réussite dans la section'
  const defauts = []
  if (!message.includes(`« ${nom} »`)) defauts.push(`le message ne nomme pas « ${nom} » : « ${message} »`)
  if (!message.includes('Étape suivante')) defauts.push('aucune étape suivante')
  if (ecart === null) defauts.push('écart au bouton non mesuré')
  else if (Math.abs(ecart) > ECART_MAX) defauts.push(`message à ${Math.abs(ecart)} px du bouton (max ${ECART_MAX})`)
  return defauts.join(' ; ') || null
}

/** D2 : la formation créée figure dans « Formations de l'école », marquée « Nouvelle ». */
export function controlerLaListeDesFormations({ lignes, titre }) {
  const ligne = lignes.find((l) => l.includes(titre))
  if (!ligne) return `« ${titre} » absente de « Formations de l'école » (${lignes.length} ligne(s))`
  return ligne.includes('Nouvelle') ? null : `« ${titre} » listée sans la marque « Nouvelle »`
}

/**
 * R1 : des dates désordonnées ne partent pas. `atteint` : le clic a bien été reçu par le bouton (sinon « 0 appel » ne
 * prouve rien) ; `defaut` : le texte sous « Début ».
 */
export function controlerLesDatesBloquees({ atteint, inactif, appels, defaut }) {
  if (!atteint) return 'le clic n’a pas atteint « Créer la période » : la mesure ne prouve rien'
  const defauts = []
  if (appels > 0) defauts.push(`${appels} POST /training-sessions envoyé(s) avec des dates désordonnées`)
  if (!inactif) defauts.push('« Créer la période » n’est pas inactif')
  if (!/ne peut pas précéder/.test(defaut ?? '')) defauts.push('aucun défaut dit sous « Début »')
  return defauts.join(' ; ') || null
}

/**
 * #817 : la bordure de la saisie en erreur est au jeton --error-text, dans chaque thème.
 * @param {{ theme: string, bordure: string, attendue: string, invalide: boolean }[]} lectures
 */
export function controlerLaBordure(lectures) {
  const defauts = lectures.map(({ theme, bordure, attendue, invalide }) => {
    if (!invalide) return `${theme} : la saisie fautive n’est pas aria-invalid`
    return bordure === attendue ? null : `${theme} : bordure ${bordure}, attendue ${attendue} (--error-text)`
  }).filter(Boolean)
  return defauts.join(' ; ') || null
}

/** R3 : la période créée est EN TÊTE de la liste, marquée « Nouvelle », avec son tarif. */
export function controlerLaPeriodeCreee({ idCree, premiere }) {
  if (!idCree) return 'aucune période rendue par POST /training-sessions'
  if (!premiere) return 'aucune carte de période'
  const defauts = []
  if (premiere.id !== String(idCree)) defauts.push(`la première carte est la période ${premiere.id}, pas ${idCree}`)
  if (!premiere.nouvelle) defauts.push('sans la marque « Nouvelle »')
  if (!/150\s000 FCFA \(XOF\)/.test(premiere.tarif ?? '')) defauts.push(`tarif absent ou illisible : « ${premiere.tarif ?? ''} »`)
  return defauts.join(' ; ') || null
}

// ── #785 (remarque n° 7) : la carte dit de quoi parlent ses dates, son état sans contradiction, ce que fait chaque
// action ; « Période en cours » est un état ; Clôturer se confirme.

/** Le début des cours posé par le parcours (DEBUT_DANS_L_ORDRE), tel que la carte doit le dire. */
export const COURS_ATTENDU = 'Cours : à partir du 1er février 2027'
export const ETAT_BROUILLON = 'Brouillon : pas encore publiée'
export const CONSEQUENCE_CLOTURE = 'ne pourra plus qu\'être archivée'

/** D2 : des dates libellées et lisibles ; aucune au format technique. */
export function controlerLesDatesDeLaCarte(texte) {
  const defauts = []
  if (!texte.includes(COURS_ATTENDU)) defauts.push(`la carte ne dit pas « ${COURS_ATTENDU} »`)
  const technique = /\d{4}-\d{2}-\d{2}/.exec(texte)
  if (technique) defauts.push(`date au format technique sur la carte : « ${technique[0]} »`)
  return defauts.join(' ; ') || null
}

/** D3 : un brouillon dit qu'il n'est pas publié, sans phase (elle vient des dates seules). */
export function controlerLEtatDuBrouillon(texte) {
  if (!texte.includes(ETAT_BROUILLON)) {
    const ligne = texte.split('\n').find((l) => l.startsWith('Brouillon')) ?? ''
    return `un brouillon dit « ${ligne || '—'} », pas « ${ETAT_BROUILLON} »`
  }
  return /Brouillon · /.test(texte) ? 'le brouillon dit encore une phase' : null
}

/** D5 : chaque action de la carte est lue avec sa phrase d'aide. */
export function controlerLAideDesActions(lectures) {
  if (lectures.length === 0) return 'aucune action sur la carte'
  const sans = lectures.filter((l) => !l.aide).map((l) => `« ${l.bouton} »`)
  return sans.length ? `sans phrase d’aide : ${sans.join(', ')}` : null
}

/** D4 : « Période en cours » est une pastille, pas dessinée comme un bouton de la carte. */
export function controlerLaPastille({ texte, rayon, bordure, bordureDesBoutons }) {
  if (texte !== 'Période en cours') return `pastille absente ou autre texte : « ${texte ?? ''} »`
  const defauts = []
  if (!(parseFloat(rayon) >= 999)) defauts.push(`bord arrondi ${rayon}, pas une pastille`)
  if (bordure === bordureDesBoutons) defauts.push(`même bordure que les boutons (${bordure})`)
  return defauts.join(' ; ') || null
}

/** D5 : Clôturer demande confirmation, dit sa conséquence ; « Garder la période » n'envoie rien. */
export function controlerLaConfirmationDeCloture({ dialogue, appels }) {
  if (dialogue === null) return `aucune confirmation : ${appels} POST /cloturer envoyé(s) au premier clic`
  const defauts = []
  if (!dialogue.includes(CONSEQUENCE_CLOTURE)) defauts.push(`la confirmation ne dit pas « ${CONSEQUENCE_CLOTURE} » : « ${dialogue.slice(0, 160)} »`)
  if (appels > 0) defauts.push(`${appels} POST /cloturer malgré « Garder la période »`)
  return defauts.join(' ; ') || null
}

/** Le résumé lisible du parcours. */
export function resumeMarkdown(controles, captures, mesures) {
  const lignes = ['# #783, #784, #817 — créer une formation, puis une période', '', '| Contrôle | Verdict | Défaut |', '|---|---|---|']
  for (const c of controles) lignes.push(`| ${c.controle} | ${c.verdict} | ${c.defaut ?? ''} |`)
  lignes.push('', '## Mesures', '')
  for (const [cle, valeur] of Object.entries(mesures)) lignes.push(`- ${cle} : ${valeur}`)
  lignes.push('', `## Captures (${captures.length})`, '', ...captures.map((c) => `- ${c}`))
  return `${lignes.join('\n')}\n`
}
