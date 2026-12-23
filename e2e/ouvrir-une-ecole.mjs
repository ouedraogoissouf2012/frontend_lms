// #847 — /ouvrir-une-ecole selon la maquette « Proposition 2 » validée par le user (14/12, remarque 2 du test 2) : les
// parties PURES du parcours (testées dans tests/unit/e2eOuvrirEcole847.test.js). Le parcours lui-même est
// parcours-ouvrir-une-ecole.mjs.
//
// Ce qui est jugé, dans chaque état (formulaire, erreurs, envoyée), chaque thème du système et chaque taille :
//   (a) la mise en page : à partir de 1024px, l'écran coupé en deux (panneau bleu fluide, 360 à 600px ; colonne de
//       440px au plus, centrée) ; au téléphone, le bandeau bleu en haut, le formulaire, puis « Comment ça se passe » et
//       « Ce que votre école aura » dessous ; jamais de défilement horizontal ni de texte coupé ;
//   (b) le contraste : chaque texte ≥ 4,5:1 sur son premier fond opaque, chaque bordure de champ ≥ 3:1 sur son fond ;
//   (c) l'accessibilité : 4 champs visibles, la partie facultative derrière aria-expanded ; aria-invalid et
//       aria-describedby sur chaque champ en erreur ; l'encadré role="alert" et ses liens ; l'écran role="status" ;
//   (d) les couleurs relevées sont les MÊMES en clair et en sombre : la page garde ses couleurs propres.
import { CONTRASTE_TEXTE_MIN, SCHEMAS, contrasteDuTexte, controlerLesContrastes } from './pages-acces.mjs'

export { CONTRASTE_TEXTE_MIN, SCHEMAS, controlerLesContrastes }

export const CHEMIN = '/ouvrir-une-ecole'

/** 1024 : le plus petit écran coupé en deux (décision de la superviseure, 14/12). */
export const TAILLES_847 = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1920, height: 1080 }),
  Object.freeze({ nom: 'portable', width: 1024, height: 768 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])
export const COUPE_MIN = 1024

export const ETATS = Object.freeze(['formulaire', 'erreurs', 'envoyee'])

/** Le bleu du panneau et du bandeau de la maquette (#1e3a8a). */
export const PANNEAU = 'rgb(30, 58, 138)'
export const PANNEAU_MIN = 360
export const PANNEAU_MAX = 600
export const PANNEAU_PART = 0.42
/** La colonne du formulaire (440px) ; le bloc de la demande envoyée (480px). */
export const COLONNE_MAX = Object.freeze({ formulaire: 440, erreurs: 440, envoyee: 480 })
export const BORDURE_MIN = 3

export const CHAMPS_VISIBLES = Object.freeze(['nom_demandeur', 'email_demandeur', 'nom_ecole', 'usage_prevu'])
export const CHAMPS_FACULTATIFS = Object.freeze(['telephone_demandeur', 'slug_souhaite'])

/** L'état « erreurs » de la maquette : ce qui est saisi, et ce qui doit être signalé. */
export const SAISIE_ERREURS = Object.freeze({
  nom_demandeur: 'Awa Koné',
  email_demandeur: 'direction@monecole',
  nom_ecole: "Institut Supérieur d'Abidjan",
  usage_prevu: 'Licence',
})
export const ERREURS_ATTENDUES = Object.freeze(['email_demandeur', 'usage_prevu'])
/** Les messages de la maquette, sous leur champ. */
export const MESSAGES_ATTENDUS = Object.freeze({
  email_demandeur: 'Adresse incomplète : il manque la fin, par exemple « .ci » ou « .com ».',
  usage_prevu: 'Décrivez-les en 10 caractères au moins.',
})

/** Une demande valide ; l'adresse est propre au thème (deux vrais envois, sur le serveur E2E seulement). */
export function saisieValide(theme) {
  return {
    nom_demandeur: 'Awa Koné',
    email_demandeur: `e2e-847-${theme}@e2e.test`,
    nom_ecole: "Institut Supérieur d'Abidjan",
    usage_prevu: 'Licence informatique et BTS gestion, en ligne',
  }
}

/** La 422 SIMULÉE (page.route, déclarée) : un client qui recopie les règles du serveur ne peut en provoquer une vraie. */
export const REPONSE_422 = Object.freeze({
  message: 'The given data was invalid.',
  errors: Object.freeze({ slug_souhaite: Object.freeze(['Ce code est déjà demandé : choisissez-en un autre.']) }),
})

export function nomDeCapture(etat, theme, taille) {
  return `ouvrir-une-ecole/${etat}_${theme}_${taille}.png`
}
export const CAPTURE_422 = 'ouvrir-une-ecole/422_clair_grand.png'
export const CAPTURES_ATTENDUES = ETATS.length * SCHEMAS.length * TAILLES_847.length + 1

/** La largeur attendue du panneau : clamp(360px, 42 %, 600px) de la fenêtre. */
export function largeurDuPanneau(fenetre) {
  return Math.min(PANNEAU_MAX, Math.max(PANNEAU_MIN, fenetre * PANNEAU_PART))
}

/**
 * (a) La mise en page.
 * @param {{ fenetre: number, debordement: boolean, coupes: string[],
 *   panneau: null|{ fond: string, largeur: number, gauche: number },
 *   bandeau: null|{ fond: string, haut: number },
 *   colonne: null|{ largeur: number, gauche: number, droite: number },
 *   zone: null|{ gauche: number, droite: number },
 *   sections: null|{ etapes: boolean, atouts: boolean } }} mesure
 * @param {'formulaire'|'erreurs'|'envoyee'} etat
 */
export function controlerLaMiseEnPage(mesure, etat) {
  const defauts = []
  const coupe = mesure.fenetre >= COUPE_MIN
  if (coupe) {
    if (!mesure.panneau) defauts.push('écran non coupé en deux : aucun panneau visible à gauche')
    else {
      if (mesure.panneau.fond !== PANNEAU) defauts.push(`panneau de fond ${mesure.panneau.fond}, attendu ${PANNEAU}`)
      const attendue = largeurDuPanneau(mesure.fenetre)
      if (Math.abs(mesure.panneau.largeur - attendue) > 1) defauts.push(`panneau large de ${Math.round(mesure.panneau.largeur)}px, attendu ${Math.round(attendue)}px`)
      if (mesure.panneau.gauche > 1) defauts.push(`panneau décollé du bord gauche (${Math.round(mesure.panneau.gauche)}px)`)
    }
    if (mesure.bandeau) defauts.push('un bandeau de téléphone visible sur un écran coupé en deux')
  } else {
    if (mesure.panneau) defauts.push('un panneau latéral visible au téléphone')
    if (!mesure.bandeau) defauts.push('aucun bandeau bleu en haut')
    else {
      if (mesure.bandeau.fond !== PANNEAU) defauts.push(`bandeau de fond ${mesure.bandeau.fond}, attendu ${PANNEAU}`)
      if (mesure.bandeau.haut > 1) defauts.push(`bandeau à ${Math.round(mesure.bandeau.haut)}px du haut`)
    }
    if (etat !== 'envoyee' && !(mesure.sections?.etapes && mesure.sections?.atouts)) {
      defauts.push('« Comment ça se passe » et « Ce que votre école aura » absents sous le formulaire')
    }
  }
  if (!mesure.colonne) defauts.push(etat === 'envoyee' ? 'aucun bloc role="status"' : 'aucun formulaire')
  else {
    const max = COLONNE_MAX[etat]
    if (mesure.colonne.largeur > max + 0.5) defauts.push(`colonne large de ${Math.round(mesure.colonne.largeur)}px (${max}px au plus)`)
    if (mesure.zone && Math.abs((mesure.colonne.gauche - mesure.zone.gauche) - (mesure.zone.droite - mesure.colonne.droite)) > 2) {
      defauts.push(`colonne non centrée (${Math.round(mesure.colonne.gauche - mesure.zone.gauche)}px à gauche, ${Math.round(mesure.zone.droite - mesure.colonne.droite)}px à droite)`)
    }
  }
  if (mesure.debordement) defauts.push('défilement horizontal')
  if (mesure.coupes?.length) defauts.push(`${mesure.coupes.length} texte(s) coupé(s) : ${mesure.coupes.slice(0, 3).map((t) => `« ${t.slice(0, 30)} »`).join(', ')}`)
  return defauts.join(' ; ') || null
}

/**
 * (b) Chaque bordure de champ visible ≥ 3:1 sur le fond qui l'entoure (WCAG 1.4.11).
 * @param {{ id: string, bordure: string, fond: string|null }[]} bordures
 */
export function controlerLesBordures(bordures) {
  if (!bordures.length) return { defaut: 'aucun champ mesuré', pire: null }
  const lues = bordures.map((b) => ({ ...b, rapport: contrasteDuTexte({ couleur: b.bordure, fond: b.fond }) }))
  const pire = [...lues].filter((b) => b.rapport !== null).sort((x, y) => x.rapport - y.rapport)[0] ?? null
  const faibles = lues.filter((b) => b.rapport === null || b.rapport < BORDURE_MIN)
  const defaut = faibles.length
    ? `${faibles.length} bordure(s) sous 3:1 : ${faibles.map((b) => `#${b.id} ${b.rapport ?? 'non mesurable'}:1 (${b.bordure} sur ${b.fond})`).join(' ; ')}`
    : null
  return { defaut, pire: pire && { id: pire.id, rapport: pire.rapport } }
}

/**
 * (c) Les champs de l'état « formulaire » : les 4 exigés visibles, les facultatifs cachés derrière un bouton fermé.
 * @param {{ visibles: string[], facultatifs: null|{ expanded: string|null, zoneCachee: boolean } }} mesure
 */
export function controlerLesChamps(mesure) {
  const defauts = []
  const visibles = [...mesure.visibles].sort()
  if (JSON.stringify(visibles) !== JSON.stringify([...CHAMPS_VISIBLES].sort())) {
    defauts.push(`champs visibles : ${visibles.join(', ') || 'aucun'} ; attendus : ${CHAMPS_VISIBLES.join(', ')}`)
  }
  if (!mesure.facultatifs) defauts.push('aucun bouton aria-expanded pour le téléphone et le code d’école')
  else {
    if (mesure.facultatifs.expanded !== 'false') defauts.push(`bouton des facultatifs : aria-expanded = « ${mesure.facultatifs.expanded} »`)
    if (!mesure.facultatifs.zoneCachee) defauts.push('la zone des facultatifs (aria-controls) n’est pas cachée')
  }
  return defauts.join(' ; ') || null
}

/**
 * (c) Les erreurs : chaque champ attendu porte aria-invalid="true" et son aria-describedby désigne un message ; aucun
 * autre champ n'est accusé ; l'encadré role="alert" compte les champs et pointe vers chacun.
 * @param {{ invalides: string[], descriptions: Record<string, string>, alerte: null|{ texte: string, liens: string[] } }} mesure
 * @param {readonly string[]} attendus
 * @param {Record<string, string>} [messages] message exact attendu, par champ
 */
export function controlerLesErreurs(mesure, attendus, messages = {}) {
  const defauts = []
  const invalides = [...mesure.invalides].sort()
  if (JSON.stringify(invalides) !== JSON.stringify([...attendus].sort())) {
    defauts.push(`aria-invalid sur : ${invalides.join(', ') || 'aucun champ'} ; attendu sur : ${attendus.join(', ')}`)
  }
  for (const id of attendus) {
    const texte = mesure.descriptions[id]
    if (!texte) defauts.push(`#${id} : aria-describedby ne désigne aucun message`)
    else if (messages[id] && !texte.includes(messages[id])) defauts.push(`#${id} : « ${texte} » au lieu de « ${messages[id]} »`)
  }
  if (!mesure.alerte) defauts.push('aucun encadré role="alert"')
  else {
    const n = attendus.length
    const compte = `${n} champ${n > 1 ? 's' : ''} à corriger`
    if (!mesure.alerte.texte.includes(compte)) defauts.push(`l’encadré ne dit pas « ${compte} » : « ${mesure.alerte.texte.slice(0, 80)} »`)
    const liens = attendus.map((id) => `#${id}`)
    if (JSON.stringify(mesure.alerte.liens) !== JSON.stringify(liens)) defauts.push(`liens de l’encadré : ${mesure.alerte.liens.join(', ') || 'aucun'} ; attendus : ${liens.join(', ')}`)
  }
  return defauts.join(' ; ') || null
}

/**
 * (c) La demande envoyée : un écran role="status" qui nomme l'école et l'adresse, l'étape 1 terminée, le retour.
 * @param {null|{ texte: string, etape1: string, retour: boolean }} statut
 * @param {{ nom_ecole: string, email_demandeur: string }} saisie
 */
export function controlerLEnvoi(statut, saisie) {
  if (!statut) return 'aucun écran role="status" après l’envoi'
  const defauts = []
  if (!statut.texte.includes(saisie.nom_ecole)) defauts.push(`l’école « ${saisie.nom_ecole} » n’est pas nommée`)
  if (!statut.texte.includes(saisie.email_demandeur)) defauts.push(`l’adresse ${saisie.email_demandeur} n’est pas rappelée`)
  if (!/Étape terminée/.test(statut.etape1)) defauts.push(`l’étape 1 n’est pas dite terminée : « ${statut.etape1.slice(0, 60)} »`)
  if (!/courriers indésirables/.test(statut.texte)) defauts.push('pas de conseil sur les courriers indésirables')
  if (!statut.retour) defauts.push('pas de lien « Retour à la connexion »')
  return defauts.join(' ; ') || null
}

/**
 * (d) La signature des couleurs d'une situation : textes (couleur sur fond), bordures de champ, panneau et bandeau.
 * @param {{ textes: { texte: string, couleur: string, fond: string|null }[], bordures: { id: string, bordure: string, fond: string|null }[],
 *   panneau: null|{ fond: string }, bandeau: null|{ fond: string } }} mesure
 */
export function signatureDesCouleurs(mesure) {
  return [
    `panneau ${mesure.panneau?.fond ?? '-'}`,
    `bandeau ${mesure.bandeau?.fond ?? '-'}`,
    // L'adresse saisie est propre au thème (deux vrais envois) : elle est neutralisée, seules les couleurs comptent.
    ...mesure.textes.map((t) => `texte « ${t.texte.replace(/e2e-847-(clair|sombre)/g, 'e2e-847-*').slice(0, 40)} » ${t.couleur} sur ${t.fond ?? '-'}`),
    ...mesure.bordures.map((b) => `champ #${b.id} ${b.bordure} sur ${b.fond ?? '-'}`),
  ]
}

/** (d) Les deux thèmes donnent-ils la même page ? Les premières différences, sinon null. */
export function comparerLesThemes(clair, sombre) {
  if (!clair || !sombre) return 'une des deux situations n’a pas été mesurée'
  const differences = []
  const n = Math.max(clair.length, sombre.length)
  for (let i = 0; i < n; i++) if (clair[i] !== sombre[i]) differences.push(`clair « ${clair[i] ?? '(rien)'} » / sombre « ${sombre[i] ?? '(rien)'} »`)
  return differences.length ? `${differences.length} différence(s) entre clair et sombre : ${differences.slice(0, 3).join(' ; ')}` : null
}

/** Le résumé lisible du parcours. */
export function resumeMarkdown(controles, captures) {
  const rouges = controles.filter((c) => c.verdict === 'ROUGE').length
  return [
    `### #847 — /ouvrir-une-ecole, maquette « Proposition 2 » : ${controles.length} contrôles, ${rouges} ROUGE`,
    '',
    '| Contrôle | Verdict | Défaut | Mesure |',
    '|---|---|---|---|',
    ...controles.map((c) => `| ${c.controle} | ${c.verdict} | ${c.defaut ?? ''} | ${c.mesure ?? ''} |`),
    '',
    `## Captures (${captures.length})`,
    '',
    ...captures.map((c) => `- ${c}`),
    '',
  ].join('\n')
}
