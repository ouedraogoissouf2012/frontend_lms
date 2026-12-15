/**
 * #847 — la demande d'ouverture d'école (/ouvrir-une-ecole), côté client : ses champs, ses règles et ce qui part au
 * serveur. Module PUR (aucune dépendance à Vue ni au réseau), testé dans tests/unit/demandeEcole847.test.js.
 *
 * Les règles RECOPIENT celles du serveur (lms, StoreSchoolRegistrationRequest) : nom, e-mail et école requis, 191
 * caractères au plus ; téléphone 40 au plus ; code d'école /^[a-z0-9-]+$/ de 50 au plus ; formations de 10 à 2000.
 * Le serveur retire les blancs (TrimStrings) puis compte en caractères (mb_strlen) : le client fait de même.
 * Une seule règle est PLUS stricte que le serveur, par la maquette validée par le user : une adresse sans fin
 * (« direction@monecole ») est refusée ici, alors que la règle `email` de Laravel (RFC) l'accepterait.
 * Les textes reprennent ceux de la maquette « Proposition 2 », apostrophe droite comprise.
 */

export const MIN_FORMATIONS = 10
const MAX_TEXTE = 191
const MAX_FORMATIONS = 2000
const MAX_TELEPHONE = 40
const MAX_CODE = 50
const CODE = /^[a-z0-9-]+$/
const ETIQUETTE = /^[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?$/u

const MESSAGES = Object.freeze({
  nomRequis: 'Indiquez votre nom.',
  emailRequis: 'Indiquez votre adresse e-mail.',
  ecoleRequise: "Indiquez le nom de l'école.",
  formationsRequises: 'Décrivez les formations prévues, en 10 caractères au moins.',
  formationsCourtes: 'Décrivez-les en 10 caractères au moins.',
  formationsLongues: '2000 caractères au plus : raccourcissez la description.',
  texteLong: '191 caractères au plus.',
  sansArobase: "Il manque « @ » : l'adresse ressemble à direction@monecole.ci.",
  sansFin: 'Adresse incomplète : il manque la fin, par exemple « .ci » ou « .com ».',
  malFormee: "Cette adresse n'est pas valide : elle doit ressembler à direction@monecole.ci.",
  telephoneLong: '40 caractères au plus.',
  codeLong: '50 caractères au plus.',
  codeFormat: 'Lettres minuscules sans accent, chiffres et tirets seulement, par exemple « mon-ecole ».',
})

/**
 * Les champs, dans l'ordre de la maquette : les 4 exigés, puis les 2 facultatifs (derrière un bouton). `court` nomme le
 * champ dans l'encadré des erreurs.
 */
export const CHAMPS = Object.freeze([
  Object.freeze({ cle: 'nom_demandeur', libelle: 'Votre nom', court: 'Votre nom', facultatif: false, type: 'text', autocomplete: 'name', placeholder: 'Awa Koné' }),
  Object.freeze({
    cle: 'email_demandeur', libelle: 'Adresse e-mail professionnelle', court: 'Adresse e-mail', facultatif: false, type: 'email', autocomplete: 'email',
    placeholder: 'direction@monecole.ci', aide: "Le lien d'activation arrivera ici. Vous serez l'administrateur de l'école.",
  }),
  Object.freeze({ cle: 'nom_ecole', libelle: "Nom de l'école", court: "Nom de l'école", facultatif: false, type: 'text', autocomplete: 'organization', placeholder: "Institut Supérieur d'Abidjan" }),
  Object.freeze({ cle: 'usage_prevu', libelle: 'Formations prévues', court: 'Formations prévues', facultatif: false, multiligne: true, placeholder: 'Par exemple : Licence informatique et BTS gestion, en ligne' }),
  Object.freeze({ cle: 'telephone_demandeur', libelle: 'Téléphone', court: 'Téléphone', facultatif: true, type: 'tel', autocomplete: 'tel', placeholder: '+225 07 00 00 00 00' }),
  Object.freeze({
    cle: 'slug_souhaite', libelle: "Code d'école souhaité", court: "Code d'école", facultatif: true, type: 'text', autocomplete: 'off',
    placeholder: 'mon-ecole', aide: "Ce n'est qu'un souhait : il n'est pas réservé.",
  }),
])

const PAR_CLE = new Map(CHAMPS.map((c) => [c.cle, c]))

/** La longueur que compte le serveur : sans les blancs des deux bouts, en caractères (pas en unités UTF-16). */
export function longueur(valeur) {
  return [...String(valeur ?? '').trim()].length
}

function validerEmail(valeur) {
  if (longueur(valeur) > MAX_TEXTE) return MESSAGES.texteLong
  const parts = valeur.split('@')
  if (parts.length === 1) return MESSAGES.sansArobase
  const [local, domaine] = parts
  if (parts.length > 2 || !local || !domaine || /\s/.test(valeur) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return MESSAGES.malFormee
  }
  const etiquettes = domaine.split('.')
  const fin = etiquettes[etiquettes.length - 1]
  if (etiquettes.length < 2 || [...fin].length < 2) return MESSAGES.sansFin
  return etiquettes.every((e) => ETIQUETTE.test(e)) ? null : MESSAGES.malFormee
}

const REGLES = Object.freeze({
  nom_demandeur: (v) => (!v ? MESSAGES.nomRequis : longueur(v) > MAX_TEXTE ? MESSAGES.texteLong : null),
  email_demandeur: (v) => (!v ? MESSAGES.emailRequis : validerEmail(v)),
  nom_ecole: (v) => (!v ? MESSAGES.ecoleRequise : longueur(v) > MAX_TEXTE ? MESSAGES.texteLong : null),
  usage_prevu: (v) => {
    if (!v) return MESSAGES.formationsRequises
    if (longueur(v) < MIN_FORMATIONS) return MESSAGES.formationsCourtes
    return longueur(v) > MAX_FORMATIONS ? MESSAGES.formationsLongues : null
  },
  telephone_demandeur: (v) => (v && longueur(v) > MAX_TELEPHONE ? MESSAGES.telephoneLong : null),
  slug_souhaite: (v) => {
    if (!v) return null
    if (longueur(v) > MAX_CODE) return MESSAGES.codeLong
    return CODE.test(v) ? null : MESSAGES.codeFormat
  },
})

/**
 * Le message d'erreur d'un champ, ou null s'il est valide. Une clé inconnue est une erreur de programmation : elle
 * lève, plutôt que de passer pour un champ valide.
 */
export function validerChamp(cle, valeur) {
  const regle = REGLES[cle]
  if (!regle) throw new Error(`Champ inconnu de la demande d'ouverture : ${cle}`)
  return regle(String(valeur ?? '').trim())
}

/** Les erreurs de tout le formulaire, par champ, dans l'ordre des champs ; {} s'il est valide. */
export function validerLeFormulaire(valeurs) {
  const erreurs = {}
  for (const { cle } of CHAMPS) {
    const message = validerChamp(cle, valeurs?.[cle])
    if (message) erreurs[cle] = message
  }
  return erreurs
}

/** Ce qui part au serveur : les seuls champs connus, sans blancs ; un champ facultatif vide ne part pas. */
export function chargeUtile(valeurs) {
  const charge = {}
  for (const { cle, facultatif } of CHAMPS) {
    const valeur = String(valeurs?.[cle] ?? '').trim()
    if (facultatif && !valeur) continue
    charge[cle] = valeur
  }
  return charge
}

/**
 * Une 422 du serveur, rattachée : le premier message de chaque champ connu ; les messages des clés inconnues à part.
 * Une forme inattendue ne rattache rien et ne lève jamais.
 */
export function erreursDuServeur(fieldErrors) {
  const resultat = { parChamp: {}, autres: [] }
  if (!fieldErrors || typeof fieldErrors !== 'object' || Array.isArray(fieldErrors)) return resultat
  for (const [cle, messages] of Object.entries(fieldErrors)) {
    const premier = Array.isArray(messages) ? messages[0] : undefined
    if (typeof premier !== 'string' || !premier) continue
    if (PAR_CLE.has(cle)) resultat.parChamp[cle] = premier
    else resultat.autres.push(premier)
  }
  return resultat
}

/** L'en-tête de l'encadré des erreurs, accordé au nombre. */
export function resumeDesErreurs(nombre) {
  return `${nombre} champ${nombre > 1 ? 's' : ''} à corriger avant l'envoi`
}
