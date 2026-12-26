// lms_backend#1926 — les constats du parcours « la gestion entre avec le jeton de son choix »
// (e2e/parcours-gestion-jeton-choisi.mjs), purs pour être testés (tests/unit/e2eGestionJetonChoisi1926.test.js). La
// phrase attendue est recopiée ici à dessein : l'oracle ne lit pas les constantes du produit qu'il mesure.
import { constater, resumeDesTailles } from './parler-en-salle.mjs'

export { constater }

/** La phrase validée, sous la case Captation de la fenêtre de la gestion. */
export const PHRASE_GESTION = "Sans la Captation, votre micro est coupé pendant l'enregistrement et vous ne pouvez pas modérer la salle."

/**
 * Le rôle que porte le jeton MONTÉ dans la salle (le dernier reçu par l'IFrame API) : `moderator=<claim>`, ou
 * « aucun jeton monté ». Le segment du milieu est décodé, la signature n'est pas en jeu ici (le serveur la vérifie).
 * @param {string[]} jetons les jetons reçus par l'espion, dans l'ordre
 */
export function lectureDuJeton(jetons) {
  const jeton = (jetons ?? []).filter((j) => typeof j === 'string' && j !== '').at(-1)
  if (!jeton) return 'aucun jeton monté'
  try {
    const claims = JSON.parse(Buffer.from(jeton.split('.')[1] ?? '', 'base64url').toString('utf8'))
    return `moderator=${claims?.context?.user?.moderator}`
  } catch {
    return 'jeton illisible'
  }
}

/** Les outils de modération pendant l'enregistrement : le panneau, ou aucun. */
export const lectureDesOutils = (panneaux) => (panneaux > 0 ? 'panneau de modération' : 'aucun outil de modération')

/**
 * Chaque constat d'une taille. Au grand écran, le coordinateur COCHE sa Captation : le jeton monté le fait modérateur.
 * Au téléphone, il la DÉCOCHE : le jeton monté le fait simple participant.
 * @param {'grand'|'telephone'} taille
 */
export function constatsGestion(taille) {
  const coche = taille === 'grand'
  return [
    { libelle: 'la fenêtre de la gestion dit ce que fait sa Captation', ou: 'phrase', attendu: PHRASE_GESTION },
    {
      libelle: coche
        ? 'Captation cochée dans la fenêtre : le jeton monté fait modérateur'
        : 'Captation décochée dans la fenêtre : le jeton monté fait simple participant',
      ou: 'jeton',
      attendu: `moderator=${coche}`,
      exact: true,
    },
    {
      libelle: coche
        ? 'pendant l’enregistrement, la gestion avec Captation a le panneau de modération'
        : 'pendant l’enregistrement, la gestion sans Captation n’a aucun outil de modération',
      ou: 'outils',
      attendu: coche ? 'panneau de modération' : 'aucun outil de modération',
      exact: true,
    },
  ]
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export const resumeGestion = (resultats) => resumeDesTailles(
  '### La gestion entre avec le jeton de son choix (lms_backend#1926)',
  '`captures/gestion-jeton/salle_{grand,telephone}_{clair,sombre}.png`',
  resultats,
)
