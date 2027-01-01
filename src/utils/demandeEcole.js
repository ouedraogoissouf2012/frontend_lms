/**
 * #847 — la demande d'ouverture d'école (/ouvrir-une-ecole), côté client : ses champs, ses règles et ce qui part au
 * serveur. Module PUR (aucune dépendance à Vue ni au réseau), testé dans tests/unit/demandeEcole847.test.js et
 * demandeEcole865.test.js.
 *
 * Les règles RECOPIENT celles du serveur (lms, StoreSchoolRegistrationRequest) : nom, e-mail et école requis, 191
 * caractères au plus ; téléphone 40 au plus ; formations de 10 à 2000.
 * #865 T53 : le téléphone part précédé de l'indicatif du pays choisi (utils/indicatifsPays.js, « +225 » par défaut) ;
 * ses 40 caractères comptent donc l'indicatif. Le pays choisi (`pays_telephone`) reste dans le client.
 * Le serveur retire les blancs (TrimStrings) puis compte en caractères (mb_strlen) : le client fait de même.
 * Une seule règle est PLUS stricte que le serveur, par la maquette validée par le user : une adresse sans fin
 * (« direction@monecole ») est refusée ici, alors que la règle `email` de Laravel (RFC) l'accepterait.
 * Les textes reprennent ceux de la maquette « Proposition 2 », apostrophe droite comprise.
 *
 * #865 (recette du 22/12, E02) : le « Code d'école souhaité » n'est plus demandé. Décision du responsable produit
 * (23/12) : le serveur fabrique le code à partir du nom de l'école, et le supradmin peut en imposer un autre à la
 * validation. Le serveur accepte toujours `slug_souhaite`, facultatif : le client ne l'envoie plus, et une 422 qui
 * l'accuserait encore est dite à part (erreursDuServeur), jamais tue. E03 : l'exemple des formations est celui de la
 * recette.
 *
 * #865 E01 (décision du user du 01/01/2027) : le type d'établissement, EXIGÉ ici (le serveur, encore tolérant, l'exigera
 * après le déploiement de ce front), parmi les valeurs de constants/typesEtablissement.js ; sa précision n'existe
 * qu'avec « Autre » (`condition`) : exigée alors, 191 caractères au plus, et jamais envoyée hors « Autre » ni vide, car le
 * serveur la refuserait. Les champs sont rangés en deux blocs (BLOCS), dans l'ordre de la page.
 */

import { PAYS_PAR_DEFAUT, composerTelephone } from './indicatifsPays'
import { TYPES_ETABLISSEMENT, TYPE_AUTRE, estUnType } from '@/constants/typesEtablissement'

export const MIN_FORMATIONS = 10
const MAX_TEXTE = 191
const MAX_FORMATIONS = 2000
const MAX_TELEPHONE = 40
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
  telephoneLong: '40 caractères au plus, indicatif compris.',
  typeRequis: 'Choisissez le type de votre établissement.',
  typeHorsListe: 'Choisissez le type de votre établissement dans la liste.',
  precisionRequise: 'Précisez le type de votre établissement.',
})

/** #865 E01 : les deux blocs du formulaire, dans l'ordre de la page. */
export const BLOCS = Object.freeze([
  Object.freeze({ cle: 'coordonnees', titre: 'Vos coordonnées' }),
  Object.freeze({ cle: 'ecole', titre: 'Votre école' }),
])

/**
 * Les champs, dans l'ordre de la page (#865 E01) : « Vos coordonnées » (le téléphone, seul facultatif, derrière un
 * bouton), puis « Votre école ». `court` nomme le champ dans l'encadré des erreurs ; `bloc` le range ; `choix` en fait un
 * groupe de boutons radio ; `condition` le réserve à une valeur d'un autre champ.
 */
export const CHAMPS = Object.freeze([
  Object.freeze({ cle: 'nom_demandeur', bloc: 'coordonnees', libelle: 'Votre nom', court: 'Votre nom', facultatif: false, type: 'text', autocomplete: 'name', placeholder: 'Awa Koné' }),
  Object.freeze({
    cle: 'email_demandeur', bloc: 'coordonnees', libelle: 'Adresse e-mail professionnelle', court: 'Adresse e-mail', facultatif: false, type: 'email',
    autocomplete: 'email', placeholder: 'direction@monecole.ci', aide: "Le lien d'activation arrivera ici. Vous serez l'administrateur de l'école.",
  }),
  Object.freeze({ cle: 'telephone_demandeur', bloc: 'coordonnees', libelle: 'Téléphone', court: 'Téléphone', facultatif: true, type: 'tel', autocomplete: 'tel', placeholder: '07 00 00 00 00' }),
  Object.freeze({ cle: 'nom_ecole', bloc: 'ecole', libelle: "Nom de l'école", court: "Nom de l'école", facultatif: false, type: 'text', autocomplete: 'organization', placeholder: "Institut Supérieur d'Abidjan" }),
  Object.freeze({ cle: 'type_etablissement', bloc: 'ecole', libelle: "Type d'établissement", court: "Type d'établissement", facultatif: false, choix: TYPES_ETABLISSEMENT }),
  Object.freeze({
    cle: 'type_etablissement_precision', bloc: 'ecole', libelle: "Précisez le type d'établissement", court: 'Précision du type', facultatif: false, type: 'text',
    autocomplete: 'off', placeholder: 'Par exemple : école de langues', condition: Object.freeze({ cle: 'type_etablissement', valeur: TYPE_AUTRE }),
  }),
  Object.freeze({ cle: 'usage_prevu', bloc: 'ecole', libelle: 'Formations prévues', court: 'Formations prévues', facultatif: false, multiligne: true, placeholder: 'Par exemple : BTS informatique, deux classes de première année…' }),
])

const PAR_CLE = new Map(CHAMPS.map((c) => [c.cle, c]))

/** Un champ existe-t-il pour ces valeurs ? Seule la précision dépend d'un autre champ (« Autre »). */
export function champActif(champ, valeurs) {
  return !champ.condition || String(valeurs?.[champ.condition.cle] ?? '').trim() === champ.condition.valeur
}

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
  telephone_demandeur: (v, valeurs) => (v && longueur(telephoneEnvoye(v, valeurs)) > MAX_TELEPHONE ? MESSAGES.telephoneLong : null),
  type_etablissement: (v) => (!v ? MESSAGES.typeRequis : estUnType(v) ? null : MESSAGES.typeHorsListe),
  type_etablissement_precision: (v) => (!v ? MESSAGES.precisionRequise : longueur(v) > MAX_TEXTE ? MESSAGES.texteLong : null),
})

/** Le téléphone tel qu'il part : l'indicatif du pays choisi devant, jamais doublé (#865 T53). */
function telephoneEnvoye(saisie, valeurs) {
  return composerTelephone(valeurs?.pays_telephone ?? PAYS_PAR_DEFAUT, saisie)
}

/**
 * Le message d'erreur d'un champ, ou null s'il est valide. Une clé inconnue est une erreur de programmation : elle
 * lève, plutôt que de passer pour un champ valide. `valeurs` : le reste du formulaire (le pays du téléphone, le type
 * d'établissement) ; un champ inactif (la précision hors « Autre ») n'a jamais d'erreur.
 */
export function validerChamp(cle, valeur, valeurs = {}) {
  const regle = REGLES[cle]
  if (!regle) throw new Error(`Champ inconnu de la demande d'ouverture : ${cle}`)
  if (!champActif(PAR_CLE.get(cle), valeurs)) return null
  return regle(String(valeur ?? '').trim(), valeurs)
}

/** Les erreurs de tout le formulaire, par champ, dans l'ordre des champs ; {} s'il est valide. */
export function validerLeFormulaire(valeurs) {
  const erreurs = {}
  for (const { cle } of CHAMPS) {
    const message = validerChamp(cle, valeurs?.[cle], valeurs)
    if (message) erreurs[cle] = message
  }
  return erreurs
}

/**
 * Ce qui part au serveur : les seuls champs connus, sans blancs ; un champ facultatif vide ne part pas ; un champ
 * inactif (la précision hors « Autre ») ne part jamais, un champ conditionnel vide non plus ; le téléphone précédé de
 * son indicatif.
 */
export function chargeUtile(valeurs) {
  const charge = {}
  for (const champ of CHAMPS) {
    const { cle, facultatif, condition } = champ
    const valeur = String(valeurs?.[cle] ?? '').trim()
    if (!champActif(champ, valeurs) || ((facultatif || condition) && !valeur)) continue
    charge[cle] = cle === 'telephone_demandeur' ? telephoneEnvoye(valeur, valeurs) : valeur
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
