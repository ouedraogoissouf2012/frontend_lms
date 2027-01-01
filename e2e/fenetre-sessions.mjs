// #867-b (recette du 22/12 : UX01, CL05 appliqué à Sessions ; décision du user du 23/12) — les constats du parcours
// « créer une session sans quitter la liste » (e2e/parcours-fenetre-sessions.mjs), purs pour être testés. L'admin de
// l'école LMS, à 1920 puis à 390, sur « Sessions de formation » :
// - « Nouvelle session » et « Nouvelle formation » au-dessus de la liste, aucun formulaire ouvert au chargement ;
// - « Nouvelle formation » ouvre un DIALOGUE nommé ; le succès le ferme, le dit sur la page, la formation paraît dans
//   « Formations de l'école », et « Créer une session pour cette formation » ouvre « Nouvelle session » sur elle ;
// - « Nouvelle session » ouvre un DIALOGUE nommé, le focus y entre, la liste reste derrière ; Échap le ferme et rend le
//   focus au bouton ; un refus du serveur (réponse SIMULÉE : 422 sur le libellé) garde la saisie ; un double clic sur
//   « Créer la période » n'envoie qu'UN POST ; le succès ferme, dit « Session « … » créée », propose « Voir la
//   session », et la session est en tête de la liste ;
// - trois états distincts (réponses SIMULÉES sur la seule lecture de la liste) : aucune session, même archivée, avec
//   « Créer ma première session » ; des archivées seulement (#611) ; une panne (503) avec « Réessayer », qui relit la
//   VRAIE liste.
import { resumeDeFenetre } from './fenetre-classes.mjs'

export { TAILLES_867 } from './fenetre-classes.mjs'

export const ETAPES_867_B = Object.freeze([
  'sessions-liste', 'formation-ouverte', 'formation-creee', 'session-ouverte', 'refus-garde-la-saisie', 'session-creee',
  'etat-sans-session', 'etat-archivees-masquees', 'etat-erreur',
])

/**
 * Ce que chaque taille doit montrer ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `liste` : { boutonsAuDessus, aucunFormulaire } ;
 * - `formation` : { dialogueNomme, fermee, annonce, dansLaListe, sessionPreselectionnee } ;
 * - `fenetre` : { dialogueNomme, focusDedans, listeDerriere } ; `echap` : { ferme, focusRendu } ;
 * - `refus` : { fenetreOuverte, saisieGardee, messageSousLeLibelle } ;
 * - `envoi` : { posts, fermee, annonce, voirLaSession, enTete } ;
 * - `etats` : { sansSession, creerPremiere, archiveesMasquees, erreur, reessayerRelit }.
 */
export function constatsFenetreSessions() {
  return [
    { libelle: '« Nouvelle session » et « Nouvelle formation » sont au-dessus de la liste', ou: 'liste.boutonsAuDessus', attendu: true },
    { libelle: 'aucun formulaire n’est ouvert au chargement', ou: 'liste.aucunFormulaire', attendu: true },
    { libelle: '« Nouvelle formation » ouvre un dialogue nommé « Nouvelle formation »', ou: 'formation.dialogueNomme', attendu: true },
    { libelle: 'le succès de la formation ferme la fenêtre', ou: 'formation.fermee', attendu: true },
    { libelle: 'le succès est dit : « Formation « … » créée. », avec l’étape suivante', ou: 'formation.annonce', attendu: true },
    { libelle: 'la formation créée paraît dans « Formations de l’école »', ou: 'formation.dansLaListe', attendu: true },
    { libelle: '« Créer une session pour cette formation » ouvre « Nouvelle session » sur elle', ou: 'formation.sessionPreselectionnee', attendu: true },
    { libelle: '« Nouvelle session » ouvre un dialogue nommé « Nouvelle session »', ou: 'fenetre.dialogueNomme', attendu: true },
    { libelle: 'le focus entre dans la fenêtre', ou: 'fenetre.focusDedans', attendu: true },
    { libelle: 'la liste reste derrière la fenêtre', ou: 'fenetre.listeDerriere', attendu: true },
    { libelle: 'Échap ferme la fenêtre', ou: 'echap.ferme', attendu: true },
    { libelle: 'après Échap, le focus revient à « Nouvelle session »', ou: 'echap.focusRendu', attendu: true },
    { libelle: 'un refus du serveur (réponse simulée) laisse la fenêtre ouverte', ou: 'refus.fenetreOuverte', attendu: true },
    { libelle: 'le refus garde la saisie du libellé', ou: 'refus.saisieGardee', attendu: true },
    { libelle: 'le refus est dit sous le champ du libellé', ou: 'refus.messageSousLeLibelle', attendu: true },
    { libelle: 'un double clic sur « Créer la période » n’envoie qu’un POST', ou: 'envoi.posts', attendu: 1 },
    { libelle: 'le succès ferme la fenêtre', ou: 'envoi.fermee', attendu: true },
    { libelle: 'le succès est dit : « Session « … » créée », avec l’étape suivante', ou: 'envoi.annonce', attendu: true },
    { libelle: 'l’écran propose « Voir la session »', ou: 'envoi.voirLaSession', attendu: true },
    { libelle: 'la session créée est en tête de la liste', ou: 'envoi.enTete', attendu: true },
    { libelle: 'aucune session, même archivée : dit comme tel (réponse simulée)', ou: 'etats.sansSession', attendu: true },
    { libelle: '« Créer ma première session » ouvre la fenêtre', ou: 'etats.creerPremiere', attendu: true },
    { libelle: 'des archivées seulement : dit comme tel, sans « aucune session » (réponse simulée)', ou: 'etats.archiveesMasquees', attendu: true },
    { libelle: 'erreur de chargement : dite, sans état vide (réponse simulée)', ou: 'etats.erreur', attendu: true },
    { libelle: 'erreur de chargement : « Réessayer » relit la vraie liste', ou: 'etats.reessayerRelit', attendu: true },
  ]
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison (resumeDeFenetre de #867-a). */
export function resumeFenetreSessions(resultats) {
  return resumeDeFenetre(resultats, { titre: 'Créer une session sans quitter la liste (#867-b)', dossier: 'fenetre-sessions', etapes: ETAPES_867_B })
}
