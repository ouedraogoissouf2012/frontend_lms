/**
 * #913 (F5a) — fiches de classe lues par le PERSONNEL, à la forme EXACTE du contrat (lms_backend#1975 et #1983,
 * `docs/openapi.yaml`, `FicheDeClasse`, `SeanceDuProgramme.chiffres`, `EvaluationDuProgramme.chiffres`), le mardi
 * 19 janvier 2027 à 10:20 UTC :
 * - `formateur` (école créée depuis le LMS, GMT+1) : chiffres sur SES lignes, `null` sur celles d'une collègue ;
 * - `gestion` : la même classe, chiffres sur toutes les lignes ;
 * - école KLASSCI, `formateur` : `presents` et `absents` à `null`, jamais de présence.
 */
const seance = (id, titre, enseignant, debut, fin, chiffres, surcharges = {}) => ({
  id, titre, matiere: enseignant === 'Koffi Yao' ? 'Mathématiques' : 'SVT', enseignant, debut, fin, fin_estimee: false,
  facultative: false, visio: true, statut: 'terminee', assiduite: null, enregistrement: null, chiffres, ...surcharges,
})
const evaluation = (id, titre, enseignant, ouverture, statut, chiffres) => ({
  id, titre, matiere: 'Mathématiques', enseignant, en_ligne: true, ouverture, fin: null, duree_minutes: 60, coefficient: 2,
  statut, note_sur_20: null, chiffres,
})
const disponible = { etat: 'disponible', lecon_id: 12, chapitre_id: 34, ouvert: null }
const rappels = (destinataires = 0, coupes = 0, envois = []) => ({ destinataires, coupes, envois })

/** Les chiffres des lignes de Koffi Yao (l'enseignant qui lit) ; ceux de la collègue ne sont rendus qu'à la gestion. */
const CHIFFRES = Object.freeze({
  cinetique: {
    effectif: 31, connectes: null, presents: 27, ouvert_par: 9, rappels: rappels(29, 2, [
      { palier_minutes: 1440, envoye_le: '2027-01-03T07:00:00Z' },
      { palier_minutes: 15, envoye_le: '2027-01-04T06:45:00Z' },
    ]),
    absents: [
      { id: 501, nom: 'Mariam Coulibaly', justifiee: false, ouvert_le: null },
      { id: 502, nom: 'Serge Bamba', justifiee: false, ouvert_le: '2027-01-08T09:00:00Z' },
      { id: 503, nom: 'Fatou Diallo', justifiee: true, ouvert_le: null },
      { id: 504, nom: 'Moussa Sanogo', justifiee: false, ouvert_le: '2027-01-05T22:30:00Z' },
    ],
  },
  permanence: { effectif: 31, connectes: null, presents: 5, absents: null, ouvert_par: null, rappels: rappels() },
  meiose: { effectif: 31, connectes: null, presents: 30, absents: [{ id: 505, nom: 'Awa Traoré', justifiee: false, ouvert_le: null }], ouvert_par: null, rappels: rappels() },
  suites: { effectif: 31, connectes: 26, presents: null, absents: null, ouvert_par: null, rappels: rappels(29, 0, [{ palier_minutes: 1440, envoye_le: '2027-01-18T08:00:00Z' }]) },
  brassage: { effectif: 31, connectes: null, presents: null, absents: null, ouvert_par: null, rappels: rappels(0, 2, []) },
  devoir: { effectif: 31, rendus: 24, a_corriger: 6, moyenne_sur_20: 12.5 },
  controle: { effectif: 31, rendus: 0, a_corriger: 0, moyenne_sur_20: null },
})

/** La fiche, lue par `lecteur` : le formateur n'a pas les chiffres des lignes de la collègue (Awa Traoré). */
function fiche(lecteur) {
  const siGestion = (c) => (lecteur === 'gestion' ? c : null)
  return {
    classe: { id: 21, libelle: 'Terminale D2', effectif: 31 },
    lecteur,
    fuseau: 'Africa/Lagos',
    periode: {
      libelle: 'Année 2026-2027', debut: '2026-09-14', fin: '2027-06-30',
      sous_periode: { libelle: 'Trimestre 2', debut: '2027-01-04', fin: '2027-03-26' },
    },
    fenetre: { du: '2027-01-04', au: '2027-01-24' },
    enseignants: [{ id: 5, nom: 'Koffi Yao', matieres: ['Mathématiques'] }, { id: 6, nom: 'Awa Traoré', matieres: ['SVT'] }],
    charge: { seances_minutes: 240, facultatives_minutes: 60, evaluations: { min: 0, max: 1 }, estimee: false, semaines_planifiees: 3 },
    semaines: [
      {
        debut: '2027-01-04', fin: '2027-01-10',
        seances: [
          seance(31, 'Cinétique', 'Koffi Yao', '2027-01-04T07:00:00Z', '2027-01-04T09:00:00Z', CHIFFRES.cinetique, { enregistrement: disponible }),
          seance(32, 'Méiose', 'Awa Traoré', '2027-01-05T09:00:00Z', '2027-01-05T11:00:00Z', siGestion(CHIFFRES.meiose)),
          seance(33, 'Permanence', 'Koffi Yao', '2027-01-06T14:00:00Z', '2027-01-06T15:00:00Z', CHIFFRES.permanence, { facultative: true }),
        ],
        evaluations: [
          evaluation(71, 'Devoir 1', 'Koffi Yao', '2027-01-05T08:00:00Z', 'terminee', CHIFFRES.devoir),
          evaluation(72, 'Devoir SVT', 'Awa Traoré', '2027-01-06T08:00:00Z', 'terminee', siGestion(CHIFFRES.controle)),
        ],
      },
      {
        debut: '2027-01-11', fin: '2027-01-17',
        seances: [],
        evaluations: [evaluation(73, 'Contrôle', 'Koffi Yao', '2027-01-12T08:00:00Z', 'terminee', CHIFFRES.controle)],
      },
      {
        debut: '2027-01-18', fin: '2027-01-24',
        seances: [
          seance(41, 'Suites', 'Koffi Yao', '2027-01-19T09:00:00Z', '2027-01-19T11:00:00Z', CHIFFRES.suites, { statut: 'en_direct' }),
          seance(42, 'Brassage', 'Koffi Yao', '2027-01-20T10:00:00Z', '2027-01-20T12:00:00Z', CHIFFRES.brassage, { statut: 'a_venir' }),
        ],
        evaluations: [],
      },
    ],
  }
}

export const FICHE_FORMATEUR = Object.freeze(fiche('formateur'))
export const FICHE_GESTION = Object.freeze(fiche('gestion'))

export const FICHE_KLASSCI_FORMATEUR = Object.freeze({
  classe: { id: 9101, libelle: '6e A KLASSCI', effectif: 3 },
  lecteur: 'formateur',
  fuseau: 'Africa/Abidjan',
  periode: null,
  fenetre: { du: '2027-01-11', au: '2027-01-24' },
  enseignants: [{ id: 9, nom: 'Enseignant K', matieres: ['Mathématiques'] }],
  charge: null,
  semaines: [
    {
      debut: '2027-01-11', fin: '2027-01-17',
      seances: [seance(880011, 'Séance passée', 'Enseignant K', '2027-01-12T09:00:00Z', '2027-01-12T11:00:00Z', {
        effectif: 3, connectes: null, presents: null, absents: null, ouvert_par: null, rappels: rappels(),
      })],
      evaluations: [],
    },
    {
      debut: '2027-01-18', fin: '2027-01-24',
      seances: [seance(880012, 'Séance à venir', 'Enseignant K', '2027-01-21T09:00:00Z', '2027-01-21T11:00:00Z', {
        effectif: 3, connectes: null, presents: null, absents: null, ouvert_par: null, rappels: rappels(3, 0, [{ palier_minutes: 1440, envoye_le: '2027-01-20T09:00:00Z' }]),
      }, { statut: 'a_venir' })],
      evaluations: [],
    },
  ],
})

/** L'instant de lecture des fiches. */
export const LU_A = '2027-01-19T10:20:00Z'
