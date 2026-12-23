/**
 * Ce que l'écran dit quand une valeur manque (#855, remarque n° 5 du test 2). Une seule source pour tous les replis.
 *
 * Jamais un sigle anglais ni un tiret seul : la valeur absente se dit en français, champ par champ, et dit ce qui
 * manque (« Salle non précisée »), ce qui n'est pas encore fixé (« Date non fixée ») ou ce qui n'existe pas encore
 * (« Pas encore de moyenne »). La garde `npm run lint:na` (scripts/lib/sansNA.mjs) refuse ce sigle partout sous src/.
 *
 * Règle de choix : « non précisé(e) » quand la donnée manque dans la réponse ; « non fixé(e) » pour une date ou une
 * heure à venir ; « inconnue » pour une date passée que l'on n'a pas (création, dernier accès).
 */
export const VALEUR_ABSENTE = Object.freeze({
  /** Champ précédé de son libellé (profil de l'apprenant : classe, filière, niveau ; type d'une évaluation). */
  nonRenseigne: 'Non renseigné',
  classe: 'Classe non précisée',
  matiere: 'Matière non précisée',
  enseignant: 'Enseignant non précisé',
  niveau: 'Niveau non précisé',
  salle: 'Salle non précisée',
  duree: 'Durée non précisée',
  /** Une date à venir (séance, évaluation, visio). */
  dateNonFixee: 'Date non fixée',
  /** Une date passée qui manque (création d'une leçon, dernier accès). */
  dateInconnue: 'Date inconnue',
  heureNonFixee: 'Heure non fixée',
  horaireNonFixe: 'Horaire non fixé',
  jourNonFixe: 'Jour non fixé',
  /** Suit « Démarré à » : une visio en cours dont l'heure de démarrage n'a pas été relevée. */
  heureNonRelevee: 'une heure non relevée',
  /** `moyenne_generale` nulle : aucune note encore comptée. Un vrai 0 reste « 0 ». */
  moyenne: 'Pas encore de moyenne',
  /** `taux_presence` nul : le serveur ne l'a pas mesuré (il ne le fabrique pas à 0). Un vrai 0 reste « 0% ». */
  presence: 'Pas encore mesuré',
})
