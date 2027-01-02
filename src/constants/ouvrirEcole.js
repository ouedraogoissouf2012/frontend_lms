/**
 * #847 — les textes de /ouvrir-une-ecole, repris TELS QUELS de la maquette « Proposition 2 » validée par le user (14/12),
 * apostrophe droite comprise. Ils vivent ici, hors des composants : la marque du produit est une donnée affichée, et la
 * garde OCP (scripts/lint-ocp.mjs) refuse le mot dans src/components et src/views, où il signalerait un couplage au
 * mode d'établissement. Ce n'en est pas un : aucun comportement n'en dépend.
 */

export const MARQUE = 'KLASSCI LMS'

/**
 * #865 (recette du 22/12) : le titre de la page est celui de son entrée sur la page de connexion (#864). Le titre de la
 * route (core.routes.js, meta.title) le reprend mot pour mot ; tests/unit/demandeEcole865.test.js les tient alignés.
 */
export const TITRE = 'Demander un espace pour mon école'

export const ACCROCHE = Object.freeze({
  titre: 'Votre école en ligne, prête à enseigner.',
  texte: 'Classes, cours en visio, évaluations et suivi des élèves, au même endroit.',
})

/** #865 E01 : cinq informations exigées depuis le type d'établissement (le téléphone reste facultatif). */
export const INTRODUCTION = "Cinq informations suffisent. Aucun compte n'est créé avant la validation."

/** Les 4 points forts : dans le panneau en grand écran, sous « Ce que votre école aura » au téléphone. */
export const ATOUTS = Object.freeze([
  'Classes, matières et emplois du temps',
  'Séances en visio, sans autre logiciel',
  'Évaluations, copies et corrections',
  'Présences et absences suivies',
])

/** Les 3 étapes, avant l'envoi (« Comment ça se passe ») : elles disent qui valide et par quel canal. */
export const ETAPES = Object.freeze([
  'Vous envoyez la demande',
  "KLASSCI l'examine et la valide",
  'Vous activez votre compte par e-mail',
])

/**
 * Quoi faire si le lien d'activation tarde : sous les étapes, AVANT l'envoi (#865, recette du 22/12, E04), et sur
 * l'écran « Demande envoyée », comme la maquette. Ni délai ni contact n'est annoncé : décision du user du 01/01/2027.
 */
export const SI_RIEN_RECU = 'Rien reçu ? Regardez dans les courriers indésirables avant de refaire une demande.'

/** Les 3 étapes, après l'envoi : leur titre et ce qu'elles disent (la 3e rappelle l'adresse, voir DemandeEnvoyee). */
export const ETAPES_ENVOYEE = Object.freeze([
  Object.freeze({ titre: 'Demande envoyée', texte: "C'est fait." }),
  Object.freeze({ titre: 'Examen par KLASSCI', texte: "Vous n'avez rien à faire pendant ce temps." }),
  Object.freeze({ titre: 'Activation de votre compte', texte: null }),
])
