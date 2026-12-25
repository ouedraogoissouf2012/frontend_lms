// #903 — les constats du parcours « le coordinateur modère sans enregistrer » (e2e/parcours-moderateur-explicite.mjs),
// purs pour être testés (tests/unit/e2eModerateurExplicite903.test.js). La salle simulée, les commandes attendues et les
// phrases sont celles de #897 (e2e/parler-en-salle.mjs) : la même salle, vue par un autre modérateur.
import {
  CONSIGNES_APPLIQUEES, PHRASE_MICROS, PHRASE_SUIVI, constater, lectureDesBoutons, resumeDesTailles,
} from './parler-en-salle.mjs'

export { constater }

/** Ce que le serveur a dit du coordinateur dans la réponse de `join`, en une ligne. */
export const lectureDuJoin = (data) => `is_moderator=${data?.is_moderator}, can_manage_recording=${data?.can_manage_recording}`
export const JOIN_ATTENDU = 'is_moderator=true, can_manage_recording=false'

/** Le bouton d'enregistrement de la barre : « absent », ou son libellé s'il paraît. */
export const lectureDuBoutonEnregistrer = (libelles) => ((libelles ?? []).length ? `présent : ${libelles.join(' | ')}` : 'absent')

/** L'attendu : le bouton pour A (Captation et Diffusion), aucun pour B (Captation seule). */
export const boutonsAttendus = (noms) => lectureDesBoutons([
  { nom: noms.A, bouton: true }, { nom: noms.B, bouton: false },
].sort((x, y) => x.nom.localeCompare(y.nom)))

/**
 * Chaque constat d'une taille : `ou` est la clé de la lecture, `attendu` le texte qui doit y paraître ; `exact` exige
 * l'égalité (une commande ou un bouton de trop rougit).
 */
export function constatsModerateur(noms) {
  return [
    { libelle: 'le serveur dit le coordinateur modérateur, sans droit d’enregistrer', ou: 'join', attendu: JOIN_ATTENDU, exact: true },
    { libelle: 'démarrage : le coordinateur applique la politique servie', ou: 'appliquees', attendu: CONSIGNES_APPLIQUEES, exact: true },
    { libelle: 'le coordinateur lit les consignes', ou: 'panneau', attendu: PHRASE_MICROS },
    { libelle: 'le coordinateur lit le suivi de l’enregistreur', ou: 'panneau', attendu: PHRASE_SUIVI },
    { libelle: '« Donner la parole » pour l’apprenant qui a consenti, et lui seul', ou: 'boutons', attendu: boutonsAttendus(noms), exact: true },
    { libelle: 'aucun bouton « Enregistrer le cours » pour le coordinateur', ou: 'enregistrer', attendu: 'absent', exact: true },
  ]
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export const resumeModerateur = (resultats) => resumeDesTailles(
  '### Le coordinateur modère sans enregistrer : statut de modérateur explicite (#903)',
  '`captures/moderateur/salle_{grand,telephone}_{clair,sombre}.png`',
  resultats,
)
