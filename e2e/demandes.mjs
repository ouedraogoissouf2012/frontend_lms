// #779 et #780 — la page « Demandes d'ouverture » au rendu : les parties PURES du parcours (testées dans
// tests/unit/e2eDemandes779.test.js). Le parcours lui-même est parcours-demandes.mjs.

/** Les deux thèmes de l'application : `data-theme` sur <html>, et la classe `dark` pour Tailwind (useTheme.js). */
export const THEMES = Object.freeze([
  Object.freeze({ nom: 'clair', valeur: 'light' }),
  Object.freeze({ nom: 'sombre', valeur: 'dark' }),
])

/**
 * Les états capturés, dans l'ordre du parcours : avant et après portent les mêmes noms. `refus` : la fenêtre avec un
 * motif trop court ; `refus_reussi` (#780) : la page après un refus, son message près du titre.
 */
export const ETATS = Object.freeze(['liste', 'refus', 'lien', 'refus_reussi'])

/**
 * Deux demandes FICTIVES, déposées par l'API publique du serveur E2E. B est validée à l'écran (l'encadré du lien) ;
 * A est refusée, d'abord avec un motif trop court (rien ne part), puis avec un motif valide (#780). Les adresses sont
 * en `.test` : aucune n'existe.
 */
export const DEMANDES = Object.freeze({
  A: Object.freeze({
    nom_demandeur: 'Aïcha Koné',
    email_demandeur: 'aicha.kone@e2e.test',
    telephone_demandeur: '+225 07 00 00 00 01',
    nom_ecole: 'Institut Horizon E2E',
    slug_souhaite: 'institut-horizon-e2e',
    usage_prevu: 'Licence professionnelle en informatique de gestion, BTS comptabilité (données fictives).',
  }),
  B: Object.freeze({
    nom_demandeur: 'Moussa Traoré',
    email_demandeur: 'moussa.traore@e2e.test',
    nom_ecole: 'École Lumière E2E',
    usage_prevu: 'Formations courtes en présentiel (données fictives).',
  }),
})

/**
 * Les chargeurs de l'application : le voile de démarrage (App.vue → PageLoader, qui s'efface en fondu) et celui
 * d'une liste (ContentLoader). Une capture prise sous l'un d'eux montre une page voilée : elle ne prouve rien.
 */
export const CHARGEURS = Object.freeze(['.page-loader-overlay', '.content-loader'])

/** Le temps laissé à la page pour se stabiliser une fois les chargeurs partis (ms). */
export const STABILISATION_MS = 400

/**
 * @param {string} nom la capture
 * @param {string[]} visibles les chargeurs encore visibles au moment de la prise
 * @returns {string|null} le défaut, ou null
 */
export function controlerLaCapture(nom, visibles) {
  return visibles.length ? `${nom} prise sous un chargeur (${visibles.join(', ')})` : null
}

/** Le fil d'Ariane attendu sur la page, tiré des titres de routes (#779). */
export const FIL_ATTENDU = Object.freeze(['Accueil', "Demandes d'ouverture"])

/** Un motif trop court (`min:10` au serveur) : #780 (R1), le bouton reste inactif et RIEN ne part. */
export const MOTIF_TROP_COURT = 'Court'

/** Un motif valide, pour le refus réussi. */
export const MOTIF_VALIDE = 'Dossier incomplet : pièces justificatives manquantes (données fictives).'

/** La règle du motif, affichée dans la fenêtre (#780, R1). */
export const REGLE_AFFICHEE = '10 caractères au moins'

/** L'écart maximal, en pixels, entre le haut du titre de la page et le message d'un refus réussi (#780, R3). */
export const ECART_MAX_DU_TITRE = 300

/**
 * #780 (R1) : avec un motif trop court, « Refuser la demande » est inactif et un clic n'envoie AUCUN refus.
 * @param {{ inactif: boolean, appels: number }} constat
 * @returns {string|null} le défaut, ou null
 */
export function controlerLeRefusBloque({ inactif, appels }) {
  const defauts = []
  if (!inactif) defauts.push('« Refuser la demande » reste actif')
  if (appels > 0) defauts.push(`${appels} refus envoyé(s) au serveur`)

  return defauts.join(' ; ') || null
}

/**
 * #780 (R3) : un refus réussi retire la carte et se dit près du titre, en nommant l'école.
 * @param {{ partie: boolean, message: string, ecole: string, ecart: number|null }} constat `ecart` : du haut du titre
 *   au haut du message, en pixels ; null si l'un manque
 * @returns {string|null} le défaut, ou null
 */
export function controlerLeSucces({ partie, message, ecole, ecart }) {
  const defauts = []
  if (!partie) defauts.push(`la carte de « ${ecole} » est restée`)
  const attendu = `Demande de « ${ecole} » refusée.`
  if (message.trim() !== attendu) defauts.push(message.trim() ? `message « ${message.trim()} », attendu « ${attendu} »` : 'aucun message de refus')
  else if (ecart === null || ecart < 0 || ecart > ECART_MAX_DU_TITRE) defauts.push(`message loin du titre (${ecart ?? '?'} px)`)

  return defauts.join(' ; ') || null
}

/**
 * Vrai seulement pour une API LOCALE (le serveur de la CI E2E). L'outil dépose des demandes : il refuse de le faire
 * ailleurs, jamais en production.
 * @param {string} adresse
 */
export function apiLocale(adresse) {
  let url
  try {
    url = new URL(adresse)
  } catch {
    return false
  }

  return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
}

/** @returns {string} le chemin de la capture, relatif au dossier captures/ de la sortie */
export const nomDeCapture = (etat, theme, taille) => `demandes/${etat}_${theme}_${taille}.png`

/**
 * Le fil d'Ariane lu à l'écran (le texte de chaque miette) contre le fil attendu.
 * @param {string[]} miettes
 * @returns {string|null} le défaut, ou null
 */
export function controlerLeFil(miettes) {
  const lues = miettes.map((m) => m.replace(/\s+/g, ' ').trim()).filter(Boolean)
  if (lues.length === FIL_ATTENDU.length && lues.every((m, i) => m === FIL_ATTENDU[i])) return null

  return `fil d’Ariane « ${lues.join(' / ') || '(vide)'} », attendu « ${FIL_ATTENDU.join(' / ')} »`
}

/**
 * Les défauts de lecture de la page : une date technique du serveur, ou le jargon « slug » / « souhait ».
 * @param {string} texte le texte visible de la page
 * @returns {string[]}
 */
export function controlerLeTexte(texte) {
  const defauts = []
  const iso = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[^\s]*/.exec(texte)
  if (iso) defauts.push(`date technique affichée : ${iso[0]}`)
  const jargon = /\b(slug|souhait)\b/i.exec(texte)
  if (jargon) defauts.push(`jargon affiché : « ${jargon[0]} »`)

  return defauts
}

/** Le résumé du parcours, pour le résumé de la CI. */
export function resumeMarkdown(controles, captures) {
  const rouges = controles.filter((c) => c.verdict === 'ROUGE').length
  return [
    `### #779 et #780 — page des demandes d'ouverture : ${controles.length - rouges} VERT, ${rouges} ROUGE`,
    '',
    '| Contrôle | Verdict | Défaut |',
    '|---|---|---|',
    ...controles.map((c) => `| ${c.controle} | ${c.verdict} | ${c.defaut ?? '—'} |`),
    '',
    `Captures (${captures.length}) : ${captures.join(', ') || 'aucune'}`,
    '',
  ].join('\n')
}
