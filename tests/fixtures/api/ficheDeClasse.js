/**
 * #913 (F3) — deux fiches de classe à la forme EXACTE du contrat (lms_backend#1975, `docs/openapi.yaml`,
 * `FicheDeClasse`, `SeanceDuProgramme`, `EvaluationDuProgramme`), lues par un apprenant le mardi 19 janvier 2027 à
 * 10:20 UTC :
 * - école créée depuis le LMS, à GMT+1 (Africa/Lagos) : période, assiduité, enregistrements ;
 * - école KLASSCI : ni période, ni assiduité (`null`), comme le serveur le rend.
 */
const seance = (id, titre, debut, fin, surcharges = {}) => ({
  id, titre, matiere: 'Mathématiques', enseignant: 'Koffi Yao', debut, fin, fin_estimee: false, facultative: false, visio: true,
  statut: 'terminee', assiduite: 'suivie', enregistrement: null, ...surcharges,
})
const evaluation = (id, titre, ouverture, statut, surcharges = {}) => ({
  id, titre, matiere: 'Mathématiques', enseignant: 'Koffi Yao', en_ligne: true, ouverture, fin: null, duree_minutes: 60,
  coefficient: 2, statut, note_sur_20: null, ...surcharges,
})
const disponible = (lecon, chapitre, ouvert) => ({ etat: 'disponible', lecon_id: lecon, chapitre_id: chapitre, ouvert })
const masque = (etat) => ({ etat, lecon_id: null, chapitre_id: null, ouvert: null })

export const FICHE_AUTONOME = Object.freeze({
  classe: { id: 21, libelle: 'Terminale D2', effectif: 31 },
  lecteur: 'apprenant',
  fuseau: 'Africa/Lagos',
  periode: {
    libelle: 'Année 2026-2027', debut: '2026-09-14', fin: '2027-06-30',
    sous_periode: { libelle: 'Trimestre 2', debut: '2027-01-04', fin: '2027-03-26' },
  },
  fenetre: { du: '2027-01-04', au: '2027-02-07' },
  enseignants: [{ id: 5, nom: 'Koffi Yao', matieres: ['Mathématiques'] }, { id: 6, nom: 'Awa Traoré', matieres: ['SVT', 'Physique'] }],
  charge: { seances_minutes: 660, facultatives_minutes: 60, evaluations: { min: 1, max: 2 }, estimee: false, semaines_planifiees: 3 },
  semaines: [
    {
      debut: '2027-01-04', fin: '2027-01-10',
      seances: [
        seance(31, 'Cinétique', '2027-01-04T07:00:00Z', '2027-01-04T09:00:00Z', { enregistrement: disponible(12, 34, true) }),
        seance(32, 'Méiose', '2027-01-05T09:00:00Z', '2027-01-05T11:00:00Z', { assiduite: 'manquee', enregistrement: masque('non_diffuse') }),
        seance(33, 'Permanence', '2027-01-06T14:00:00Z', '2027-01-06T15:00:00Z', { facultative: true, assiduite: 'non_suivie' }),
      ],
      evaluations: [evaluation(71, 'Corrigée visible', '2027-01-05T08:00:00Z', 'corrige', { note_sur_20: 15.5 })],
    },
    {
      debut: '2027-01-11', fin: '2027-01-17',
      seances: [seance(34, 'Philosophie', '2027-01-11T09:00:00Z', '2027-01-11T10:00:00Z', { assiduite: 'manquee', enregistrement: disponible(13, 35, false) })],
      evaluations: [evaluation(72, 'Manquée', '2027-01-12T08:00:00Z', 'manquee')],
    },
    {
      debut: '2027-01-18', fin: '2027-01-24',
      seances: [
        seance(41, 'Suites', '2027-01-19T09:00:00Z', '2027-01-19T11:00:00Z', { statut: 'en_direct', assiduite: null }),
        seance(42, 'Brassage', '2027-01-20T10:00:00Z', '2027-01-20T12:00:00Z', { statut: 'a_venir', assiduite: null, fin_estimee: true }),
      ],
      evaluations: [evaluation(73, 'À faire', '2027-01-18T08:00:00Z', 'a_faire', { fin: '2027-01-22T23:00:00Z' })],
    },
    { debut: '2027-01-25', fin: '2027-01-31', seances: [], evaluations: [] },
    { debut: '2027-02-01', fin: '2027-02-07', seances: [], evaluations: [] },
  ],
})

export const FICHE_KLASSCI = Object.freeze({
  classe: { id: 9101, libelle: '6e A KLASSCI', effectif: 3 },
  lecteur: 'apprenant',
  fuseau: 'Africa/Abidjan',
  periode: null,
  fenetre: { du: '2027-01-11', au: '2027-01-24' },
  enseignants: [{ id: 9, nom: 'Enseignant K', matieres: ['Mathématiques'] }],
  charge: null,
  semaines: [
    {
      debut: '2027-01-11', fin: '2027-01-17',
      seances: [seance(880011, 'Séance passée', '2027-01-12T09:00:00Z', '2027-01-12T11:00:00Z', { assiduite: null })],
      evaluations: [evaluation(81, 'Évaluation manquée', '2027-01-13T08:00:00Z', 'manquee')],
    },
    {
      debut: '2027-01-18', fin: '2027-01-24',
      seances: [seance(880012, 'Séance à venir', '2027-01-21T09:00:00Z', '2027-01-21T11:00:00Z', { statut: 'a_venir', assiduite: null })],
      evaluations: [],
    },
  ],
})

/** L'instant de lecture des deux fiches. */
export const LU_A = '2027-01-19T10:20:00Z'
