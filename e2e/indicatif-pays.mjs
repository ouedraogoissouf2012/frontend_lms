// #865 T53 (recette du 22/12, décision du user du 01/01/2027) — les verdicts PURS du sélecteur d'indicatif du téléphone
// sur /ouvrir-une-ecole. Le parcours (parcours-indicatif-pays.mjs) mesure la page ; ce module juge :
//   (a) le bouton : « +225 » par défaut, nommé par son pays (Côte d'Ivoire), fermé, annoncé comme une liste ;
//   (b) la liste ouverte : TOUS les pays (240 au moins), la recherche au focus, reliée à la liste (combobox) ;
//   (c) la recherche : « burk » ne laisse que le Burkina Faso, +226 ;
//   (d) le choix : Entrée ferme la liste, le bouton dit « +226 », le focus revient au bouton ; Échap ferme aussi ;
//   (e) le corps envoyé : l'indicatif choisi précède le numéro ; un préfixe saisi (« +225 », « 00225 ») n'est pas
//       doublé ; un autre indicatif saisi (« +33 ») est gardé et le bouton le suit ;
//   (f) 40 caractères au plus, indicatif compris : au-delà, le champ est accusé.
// Aucun envoi réel : chaque POST est intercepté (page.route) et reçoit une 422 simulée, déclarée.

export const CHEMIN = '/ouvrir-une-ecole'

export const ATTENDU_T53 = Object.freeze({
  defaut: '+225',
  nomDefaut: 'Côte d’Ivoire',
  minPays: 240,
  recherche: 'burk',
  trouve: 'Burkina Faso',
  indicatifTrouve: '+226',
  messageLongueur: '40 caractères au plus, indicatif compris.',
})

/** Ce que la personne saisit, et ce qui doit partir dans `telephone_demandeur`. */
export const SAISIES_T53 = Object.freeze([
  Object.freeze({ cas: 'pays choisi dans la liste', recherche: 'burk', saisie: '70 00 00 00', attendu: '+226 70 00 00 00', bouton: '+226' }),
  Object.freeze({ cas: '« +225 » déjà saisi', recherche: null, saisie: '+225 07 00 00 00 00', attendu: '+225 07 00 00 00 00', bouton: '+225' }),
  Object.freeze({ cas: '« 00225 » déjà saisi', recherche: null, saisie: '00225 07 00 00 00 00', attendu: '+225 07 00 00 00 00', bouton: '+225' }),
  Object.freeze({ cas: 'un autre indicatif saisi', recherche: null, saisie: '+33 6 12 34 56 78', attendu: '+33 6 12 34 56 78', bouton: '+33' }),
])

/** 36 chiffres : avec « +225 » et son espace, 41 caractères, un de trop. */
export const SAISIE_TROP_LONGUE = '0'.repeat(36)

export const TAILLES_T53 = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1920, height: 1080 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])

export const CAPTURES_T53 = 4

export function nomDeCaptureT53(theme, taille) {
  return `indicatif-pays/liste-ouverte_${theme}_${taille}.png`
}

/**
 * (a) Le bouton, liste fermée.
 * @param {null|{ texte: string, nom: string, expanded: string|null, popup: string|null }} bouton
 * @param {string} attendu l'indicatif que le bouton doit dire
 */
export function controlerLeBouton(bouton, attendu = ATTENDU_T53.defaut) {
  if (!bouton) return 'aucun bouton d’indicatif dans la partie facultative'
  const defauts = []
  if (bouton.texte !== attendu) defauts.push(`bouton : « ${bouton.texte} » au lieu de « ${attendu} »`)
  if (attendu === ATTENDU_T53.defaut && !bouton.nom.includes(ATTENDU_T53.nomDefaut)) defauts.push(`nom accessible : « ${bouton.nom} », sans « ${ATTENDU_T53.nomDefaut} »`)
  if (!bouton.nom.includes(attendu)) defauts.push(`nom accessible : « ${bouton.nom} », sans « ${attendu} »`)
  if (bouton.expanded !== 'false') defauts.push(`aria-expanded = « ${bouton.expanded} » liste fermée`)
  if (bouton.popup !== 'listbox') defauts.push(`aria-haspopup = « ${bouton.popup} »`)
  return defauts.join(' ; ') || null
}

/**
 * (b) La liste ouverte.
 * @param {null|{ expanded: string|null, options: { nom: string, indicatif: string }[], rechercheAuFocus: boolean,
 *   role: string|null, relie: boolean, activeValide: boolean, dansLaFenetre: boolean, pageImmobile: boolean }} liste
 */
export function controlerLaListe(liste) {
  if (!liste) return 'aucune liste ouverte'
  const defauts = []
  if (liste.expanded !== 'true') defauts.push(`aria-expanded = « ${liste.expanded} » liste ouverte`)
  if (liste.options.length < ATTENDU_T53.minPays) defauts.push(`${liste.options.length} pays proposés ; attendu : ${ATTENDU_T53.minPays} au moins`)
  const ci = liste.options.find((o) => o.nom === ATTENDU_T53.nomDefaut)
  if (!ci || ci.indicatif !== ATTENDU_T53.defaut) defauts.push(`« ${ATTENDU_T53.nomDefaut} » : ${ci ? ci.indicatif : 'absente'}`)
  if (!liste.rechercheAuFocus) defauts.push('la recherche n’a pas le focus à l’ouverture')
  if (liste.role !== 'combobox' || !liste.relie) defauts.push('la recherche n’est pas un combobox relié à la liste (aria-controls)')
  if (!liste.activeValide) defauts.push('aria-activedescendant ne désigne pas une option de la liste')
  if (!liste.dansLaFenetre) defauts.push('la liste déborde de la fenêtre (largeur ou hauteur)')
  // Une liste qui ne tient pas sous le bouton fait défiler la page (l'option active est ramenée à l'écran) : c'est
  // ce défilement qui se mesure, la position finale de la liste étant alors toujours dans la fenêtre.
  if (!liste.pageImmobile) defauts.push('la page défile à l’ouverture de la liste : elle ne tient pas sous le bouton')
  return defauts.join(' ; ') || null
}

/** (c) La recherche « burk » : le seul Burkina Faso, +226. @param {{ nom: string, indicatif: string }[]} options */
export function controlerLaRecherche(options) {
  const lu = options.map((o) => `${o.nom} ${o.indicatif}`)
  const attendu = `${ATTENDU_T53.trouve} ${ATTENDU_T53.indicatifTrouve}`
  return JSON.stringify(lu) === JSON.stringify([attendu]) ? null : `« ${ATTENDU_T53.recherche} » donne : ${lu.join(', ') || 'aucun pays'} ; attendu : ${attendu}`
}

/**
 * (d) Après Entrée ou Échap : liste fermée, focus rendu au bouton, qui dit l'indicatif attendu.
 * @param {{ bouton: null|{ texte: string, expanded: string|null }, listeVisible: boolean, focusSurLeBouton: boolean }} apres
 */
export function controlerLaFermeture(apres, attendu) {
  const defauts = []
  if (apres.listeVisible) defauts.push('la liste reste ouverte')
  if (!apres.bouton) defauts.push('aucun bouton d’indicatif')
  else {
    if (apres.bouton.texte !== attendu) defauts.push(`bouton : « ${apres.bouton.texte} » au lieu de « ${attendu} »`)
    if (apres.bouton.expanded !== 'false') defauts.push(`aria-expanded = « ${apres.bouton.expanded} »`)
  }
  if (!apres.focusSurLeBouton) defauts.push('le focus n’est pas rendu au bouton')
  return defauts.join(' ; ') || null
}

/**
 * (e) Le téléphone du corps intercepté, et l'indicatif que le bouton dit alors.
 * @param {null|Record<string, unknown>} corps
 * @param {{ attendu: string, bouton: string }} saisie
 * @param {null|string} bouton
 */
export function controlerLeTelephone(corps, saisie, bouton) {
  if (!corps || typeof corps !== 'object' || Array.isArray(corps)) return 'aucune demande POST lue'
  const defauts = []
  if (corps.telephone_demandeur !== saisie.attendu) defauts.push(`telephone_demandeur : « ${corps.telephone_demandeur ?? 'absent'} » au lieu de « ${saisie.attendu} »`)
  if ('pays_telephone' in corps) defauts.push('le pays choisi part au serveur, qui ne le connaît pas')
  if (bouton !== saisie.bouton) defauts.push(`bouton : « ${bouton ?? 'aucun'} » au lieu de « ${saisie.bouton} »`)
  return defauts.join(' ; ') || null
}

/** (f) Le champ trop long est accusé, par le message qui compte l'indicatif. @param {{ invalide: boolean, message: string|null }} mesure */
export function controlerLaLongueur(mesure) {
  if (!mesure.invalide) return 'le téléphone trop long n’est pas accusé (aria-invalid)'
  return mesure.message === ATTENDU_T53.messageLongueur ? null : `message : « ${mesure.message ?? 'aucun'} » au lieu de « ${ATTENDU_T53.messageLongueur} »`
}

export function resumeMarkdownT53(controles, captures) {
  const rouges = controles.filter((c) => c.verdict === 'ROUGE').length
  return [
    `### #865 T53 — indicatif du téléphone sur /ouvrir-une-ecole : ${controles.length} contrôles, ${rouges} ROUGE`,
    '',
    '| Contrôle | Verdict | Défaut | Mesure |',
    '|---|---|---|---|',
    ...controles.map((c) => `| ${c.controle} | ${c.verdict} | ${c.defaut ?? ''} | ${c.mesure ?? ''} |`),
    '',
    `Captures : ${captures.length}/${CAPTURES_T53} (${captures.join(', ') || 'aucune'}). POST interceptés : 422 simulée, aucun envoi réel.`,
    '',
  ].join('\n')
}
