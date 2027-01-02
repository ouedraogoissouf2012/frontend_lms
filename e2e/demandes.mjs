// #779, #780 et #781 — la page « Demandes d'ouverture » au rendu : les parties PURES du parcours (testées dans
// tests/unit/e2eDemandes779.test.js et e2eDemandes781.test.js). Le parcours lui-même est parcours-demandes.mjs.

/** Les deux thèmes de l'application : `data-theme` sur <html>, et la classe `dark` pour Tailwind (useTheme.js). */
export const THEMES = Object.freeze([
  Object.freeze({ nom: 'clair', valeur: 'light' }),
  Object.freeze({ nom: 'sombre', valeur: 'dark' }),
])

/**
 * Les états capturés, dans l'ordre du parcours : avant et après portent les mêmes noms. `refus` : la fenêtre avec un
 * motif trop court ; `identifiant` (#781) : une carte dont l'identifiant est hors règle ; `lien` : l'encadré après
 * « Valider » ; `refus_reussi` (#780) : la page après un refus, son message près du titre, et les demandes validées ;
 * `traitees_refusees` (#781) : la section « Demandes traitées » sur les refusées.
 */
export const ETATS = Object.freeze(['liste', 'refus', 'identifiant', 'lien', 'refus_reussi', 'traitees_refusees'])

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
    type_etablissement: 'superieur_prive',
  }),
  B: Object.freeze({
    nom_demandeur: 'Moussa Traoré',
    email_demandeur: 'moussa.traore@e2e.test',
    nom_ecole: 'École Lumière E2E',
    usage_prevu: 'Formations courtes en présentiel (données fictives).',
  }),
})

/**
 * #865 E01 : le type d'établissement lu sur chaque carte (le serveur le rend depuis lms_backend#1981). A en porte un ; B,
 * déposée sans type comme par le formulaire d'avant, dit « Non renseigné », comme le téléphone. Écrit EN CLAIR.
 */
export const TYPE_ATTENDU = Object.freeze({
  A: "Établissement d'enseignement supérieur privé (BTS, licence)",
  B: 'Non renseigné',
})

/**
 * #865 E01 : chaque carte dit le type d'établissement de sa demande, sous l'intitulé « Type d'établissement ».
 * @param {Record<string, string>} lus le texte lu sous l'intitulé, par demande ('' si l'intitulé est absent)
 */
export function controlerLeType(lus) {
  const defauts = Object.entries(TYPE_ATTENDU)
    .filter(([cle, attendu]) => (lus[cle] ?? '').trim() !== attendu)
    .map(([cle, attendu]) => `demande ${cle} : « ${(lus[cle] ?? '').trim() || 'aucun type affiché'} » au lieu de « ${attendu} »`)
  return defauts.join(' ; ') || null
}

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

/** #781 (D5) : un identifiant hors règle (majuscules, espace) : « Valider » reste inactif et RIEN ne part. */
export const IDENTIFIANT_HORS_REGLE = 'Ecole Lumiere'

/** La règle de l'identifiant, affichée sous le champ (#781, R1). */
export const REGLE_IDENTIFIANT_AFFICHEE = 'Lettres minuscules, chiffres et tirets'

/** Le défaut précis d'IDENTIFIANT_HORS_REGLE, écrit sous le champ dès la saisie (#781, (b) de la supervision). */
export const DEFAUT_IDENTIFIANT_AFFICHE = 'ne prend que des lettres minuscules'

/**
 * #781 (D5, R1) : avec un identifiant hors règle, « Valider » est inactif, un clic n'envoie AUCUNE validation, et la
 * règle ET le défaut précis sont affichés sous le champ. Un clic qui n'a pas atteint le bouton (pris par un voile) ne
 * prouve rien : « aucun appel » n'est alors qu'un clic perdu.
 * @param {{ atteint: boolean, inactif: boolean, appels: number, regle: boolean, defaut: boolean }} constat
 *   `atteint` : le bouton a reçu le clic
 * @returns {string|null} le défaut, ou null
 */
export function controlerLIdentifiantBloque({ atteint, inactif, appels, regle, defaut }) {
  if (!atteint) return 'le clic n’a pas atteint « Valider » : rien n’est prouvé'
  const defauts = []
  if (!inactif) defauts.push('« Valider » reste actif')
  if (appels > 0) defauts.push(`${appels} validation(s) envoyée(s) au serveur`)
  if (!regle) defauts.push(`aucune règle sous l'identifiant (« ${REGLE_IDENTIFIANT_AFFICHEE} »)`)
  if (!defaut) defauts.push(`le défaut n'est pas dit (« ${DEFAUT_IDENTIFIANT_AFFICHE} »)`)

  return defauts.join(' ; ') || null
}

/**
 * #781 (D1, D4) : l'encadré après « Valider », SANS canal de courriel (le serveur E2E tourne en `MAIL_MAILER=log`) :
 * l'école ouverte en titre, aucun courriel annoncé, le demandeur à qui transmettre le lien, « J'ai transmis le lien »,
 * ni alarme ni « réémis ».
 * @param {{ titre: string, statut: string, texte: string, boutons: string[], demande: { nom_ecole: string,
 *   nom_demandeur: string, email_demandeur: string } }} constat `statut` : la région status de l'encadré ; `texte` :
 *   tout l'encadré
 * @returns {string|null} le défaut, ou null
 */
export function controlerLEncadre({ titre, statut, texte, boutons, demande }) {
  const defauts = []
  const titreAttendu = `École « ${demande.nom_ecole} » ouverte.`
  if (titre.trim() !== titreAttendu) defauts.push(titre.trim() ? `titre « ${titre.trim()} », attendu « ${titreAttendu} »` : 'aucun titre')
  const attendu = `Aucun courriel n'est envoyé. Transmettez vous-même le lien ci-dessous à ${demande.nom_demandeur} (${demande.email_demandeur}).`
  if (statut.trim() !== attendu) defauts.push(`statut « ${statut.trim()} », attendu « ${attendu} »`)
  if (texte.includes('Copiez-le maintenant')) defauts.push('alarme « Copiez-le maintenant »')
  if (/réémis/i.test(texte)) defauts.push('« réémis » est dit')
  if (!boutons.map((b) => b.trim()).includes("J'ai transmis le lien")) defauts.push("aucun bouton « J'ai transmis le lien »")

  return defauts.join(' ; ') || null
}

/**
 * #781 (D3) : la ligne d'une demande dans « Demandes traitées » dit la décision et sa date, et le détail attendu
 * (l'état de l'envoi d'une validée, le motif d'une refusée) — sans adresse.
 * @param {{ lignes: string[], ecole: string, decision: string, detail: string }} constat `lignes` : le texte de chaque
 *   ligne de la section
 * @returns {string|null} le défaut, ou null
 */
export function controlerUneTraitee({ lignes, ecole, decision, detail }) {
  const ligne = lignes.find((l) => l.includes(ecole))
  if (!ligne) return `« ${ecole} » absente des demandes traitées`
  const defauts = []
  if (!ligne.includes(`${decision} le `)) defauts.push(`« ${decision} le … » absent`)
  if (!ligne.includes(detail)) defauts.push(`« ${detail} » absent`)
  if (ligne.includes('@')) defauts.push('adresse affichée sur la ligne')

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
    `### #779, #780 et #781 — page des demandes d'ouverture : ${controles.length - rouges} VERT, ${rouges} ROUGE`,
    '',
    '| Contrôle | Verdict | Défaut |',
    '|---|---|---|',
    ...controles.map((c) => `| ${c.controle} | ${c.verdict} | ${c.defaut ?? '—'} |`),
    '',
    `Captures (${captures.length}) : ${captures.join(', ') || 'aucune'}`,
    '',
  ].join('\n')
}
