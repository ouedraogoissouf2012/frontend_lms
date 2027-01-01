/**
 * Carte UNIQUE des endpoints d'API (#105, E1).
 *
 * Registre centralisé de TOUS les chemins d'API consommés par les services
 * existants (api.js, klassci.js, lms*.js). On centralise les CHEMINS, pas la
 * logique : aucun `api.get/post/...` ici, aucune dépendance, aucune règle
 * métier. Les services restent les seuls à porter try/catch, transformation
 * de réponse et frontières d'usage.
 *
 * Frontière BRUT vs ENRICHI (#26 — cf. en-tête de src/services/klassci.js) :
 *  - `endpoints.klassci.*` → `/proxy/*` : données KLASSCI BRUTES (passe-plat).
 *  - `endpoints.lms.*`     → `/lms/*`   : données ENRICHIES LMS.
 * Cette séparation est STRUCTURELLE ici : un chemin `/proxy/*` ne doit jamais
 * apparaître sous `endpoints.lms`, ni l'inverse (garde-fou testé, #26).
 *
 * Convention : chemin statique = chaîne ; chemin paramétré = fonction pure
 * (ex. `classeEtudiants: (id) => `/proxy/classes/${id}/etudiants``). Les query strings
 * (?with_details, ?page…) restent à la charge des appelants (orthogonaux).
 */

import { cheminsAssiduite } from './endpointsAssiduite.js'
import { endpointsEcoleLocale } from './endpointsEcoleLocale.js'
import { endpointsCalendrier } from './endpointsCalendrier.js'
import { endpointsEmploiDuTemps } from './endpointsEmploiDuTemps.js'
import { endpointsProfilEnseignant } from './endpointsProfilEnseignant.js'
import { endpointsEleves } from './endpointsEleves.js'
import { endpointsNotifications } from './endpointsNotifications.js'
import { endpointsReglagesDeLEcole } from './endpointsReglagesDeLEcole.js'
import { endpointsFicheDeClasse } from './endpointsFicheDeClasse.js'

// Préfixes de frontière (#26) — source unique, évite la dérive proxy/lms.
const KLASSCI = '/proxy'
const LMS = '/lms'

// Blocs de `lms.*` sortis par domaine (#741), mêmes clés, mêmes chemins, à leur place dans la carte.
import { cheminsImports } from './endpointsImports.js'
import { cheminsMatieres } from './endpointsMatieres.js'
import { cheminsVisio } from './endpointsVisio.js'

export const endpoints = {
  // ── KLASSCI — BRUT (/proxy/*) ───────────────────────────────────────────
  klassci: {
    classes: `${KLASSCI}/classes`,
    classeEtudiants: (id) => `${KLASSCI}/classes/${id}/etudiants`,
    matieres: `${KLASSCI}/matieres`,
    enseignants: `${KLASSCI}/enseignants`,
    emploiTemps: `${KLASSCI}/emploi-temps`,
    structure: `${KLASSCI}/structure`,
    evaluations: `${KLASSCI}/evaluations`,
    studentDashboard: `${KLASSCI}/me/dashboard`,
    teacherDashboard: `${KLASSCI}/me/teacher-dashboard`,
  },

  // ── LMS — ENRICHI (/lms/*) ──────────────────────────────────────────────
  lms: {
    enseignants: `${LMS}/enseignants`,
    // lms_backend#1682 (#688) : les heures de l'enseignant (son mois) et le rapport de la gestion (JSON ou CSV).
    mesHeures: `${LMS}/mes-heures`,
    heuresEnseignants: `${LMS}/heures-enseignants`,

    classes: {
      details: (id) => `${LMS}/classes/${id}`,
      // Porte en espace LOCAL (#760). L'autre `details` parle KLASSCI : elle
      // transmet son identifiant brut au systeme central.
      detailsLocal: (id) => `${LMS}/classes/local/${id}`,
      etudiants: (id) => `${LMS}/classes/${id}/etudiants`,
      // lms_backend#1676 : moyennes, rangs et réussite, par l'id de l'ESPACE SOURCE (comme `etudiants`).
      resultats: (id) => `${LMS}/classes/${id}/resultats`,
      mine: `${LMS}/teacher/classes`,
      // Les classes de l'établissement par leur id LOCAL, dans les deux volets
      // (lms_backend#1709) : le filtre de classe du rapport de présences.
      etablissement: `${LMS}/classes/etablissement`,
    },
    ...cheminsImports(LMS),

    ...cheminsMatieres(LMS),

    seances: {
      // Création locale (école créée depuis le LMS) : POST, 201.
      store: `${LMS}/seances`,
      upcoming: `${LMS}/seances/upcoming`,
      history: `${LMS}/seances/history`,
      myTeaching: `${LMS}/seances/my-teaching`,
      myClasses: `${LMS}/seances/my-classes`,
      details: (id) => `${LMS}/seances/${id}/details`,
      attendances: (id) => `${LMS}/seances/${id}/attendances`,
      // lms_backend#1649 (#719) : l'appel d'une séance, lu (GET) et saisi (PUT).
      appel: (id) => `${LMS}/seances/${id}/appel`,
      validateParticipant: (id) => `${LMS}/seances/${id}/validate-participant`,
      hide: (id) => `${LMS}/seances/${id}/hide`,
      unhide: (id) => `${LMS}/seances/${id}/unhide`,
      // lms_backend#1121 : modification d'une séance locale (PUT, 200, la séance relue).
      update: (id) => `${LMS}/seances/${id}`,
      // #871 (lms_backend#1941, point 3) : les responsables que la gestion peut nommer pour un couple classe + matière.
      responsablesEligibles: `${LMS}/seances/responsables-eligibles`,
      delete: (id) => `${LMS}/seances/${id}`,
      // #623 (lms_backend#1154) : la porte de l'espace LOCAL, pour l'historique (ids locaux).
      deleteLocal: (id) => `${LMS}/seances/local/${id}`,
    },

    // Cycle de vie visio d'une séance (sous /lms/seances/{id}/*), endpointsVisio.js.
    ...cheminsVisio(LMS),

    // L'assiduité (présences, codes d'émargement #335) : sortie dans son module, mêmes clés (endpointsAssiduite.js).
    ...cheminsAssiduite(LMS),
  },

  // ── ADMIN (/admin/*) ────────────────────────────────────────────────────
  // #690 (lms#1650) : annoncer à toute une classe, par l'id de l'espace source de l'école.
  annonces: {
    publier: '/annonces',
  },
  admin: {
    matieres: '/admin/matieres',
    // Comptes LMS du tenant : seule source des coordinateurs et admins,
    // que le proxy KLASSCI ne renvoie pas.
    users: '/admin/users',
    // #648 : créer un compte dans l'établissement de l'acteur (AdminController::createUser). Hors du préfixe /admin.
    creerCompte: '/users',
    // #656 (b) : modifier (PUT) ou désactiver (DELETE) un compte, par son id LOCAL (lms#1728).
    compte: (id) => `/users/${id}`,
    // #656 (b) : définir le mot de passe d'un compte (lms#1275), admin d'une école autonome.
    motDePasse: (id) => `/users/${id}/password`,
    // #788 : renvoyer le lien d'activation d'un compte en attente (lms#1883) ; l'ancien lien cesse de valoir.
    lienDActivation: (id) => `/users/${id}/activation-link`,
    statistics: '/admin/statistics',
    institutions: {
      list: '/admin/institutions',
      details: (id) => `/admin/institutions/${id}`,
      toggle: (id) => `/admin/institutions/${id}/toggle`,
      testConnection: (id) => `/admin/institutions/${id}/test-connection`,
    },
    // Journal d'audit : supradmin strict, lecture seule, toutes écoles (D126).
    auditLog: '/admin/audit-log',
    schoolRequests: {
      list: '/admin/school-requests',
      validate: (id) => `/admin/school-requests/${id}/validate`,
      refuse: (id) => `/admin/school-requests/${id}/refuse`,
    },
    analytics: {
      activityTrends: '/admin/analytics/activity-trends',
      systemMetrics: '/admin/analytics/system-metrics',
      pendingTasks: '/admin/analytics/pending-tasks',
      recentUsers: '/admin/analytics/recent-users',
    },
    notifications: {
      create: '/admin/notifications/create',
      stats: '/admin/notifications/stats',
    },
    // Trois chemins FIXES, ceux que le serveur sert (#876). Une fonction
    // `(type) => …` laissait croire que n'importe quel type existait : la garde
    // de contrat ne pouvait pas le vérifier, et un test validait `/pdf`, absent.
    reports: {
      attendance: '/admin/reports/attendance',
      grades: '/admin/reports/grades',
      activity: '/admin/reports/activity',
    },
    // Suivi et téléchargement d'un rapport ASYNCHRONE (D10, spec #991), bâtis
    // depuis l'id (validé par le service) : les `status_url`/`download_url` du
    // serveur sont relatifs à son ORIGINE (« /api/… »), pas à `VITE_API_URL`.
    // Groupe à part : `reports` reste une carte de chemins FIXES, lisible par la
    // garde de contrat même en accès calculé (`reports[type]`).
    reportsAsync: {
      status: (id) => `/admin/reports/async/${id}`,
      download: (id) => `/admin/reports/async/${id}/download`,
    },
  },

  auth: {
    login: '/auth/login',
    logout: '/auth/logout',
    me: '/auth/me',
    // #674 (lms_backend#1667) : le compte connecté change SON mot de passe. Son profil : PATCH sur `me`.
    monMotDePasse: '/auth/me/password',
    institutionsActive: '/institutions/active',
    forgotPassword: '/auth/forgot-password',
  },

  schoolRequests: '/school-requests',
  activation: '/activation',
  // #788 : l'école et le rôle du compte qu'un lien ouvre (lms#1883). Le jeton part dans le CORPS, jamais dans l'URL.
  activationApercu: '/activation/apercu',
  programs: '/programs',
  trainingSessions: '/training-sessions',
  // L'école locale : catalogue et inscription (endpointsEcoleLocale.js, sortis pour la garde de taille).
  ...endpointsEcoleLocale,
  ...endpointsCalendrier,
  ...endpointsEmploiDuTemps,
  ...endpointsProfilEnseignant,
  // front#664 : le dossier d'un élève (endpointsEleves.js, même raison).
  ...endpointsEleves,
  // Quatre opérations NOMMÉES d'une période (#391, ADR-845-01), chemins fixes pour
  // que la garde de contrat vérifie chacun. Aucune route n'existe pour `purgee`.
  trainingSessionTransitions: {
    publier: (id) => `/training-sessions/${id}/publier`,
    annuler: (id) => `/training-sessions/${id}/annuler`,
    cloturer: (id) => `/training-sessions/${id}/cloturer`,
    archiver: (id) => `/training-sessions/${id}/archiver`,
  },
  // #658 (lms_backend#1651) : modifier ou supprimer une période, et la désigner EN COURS (geste nommé).
  trainingSessionEdition: {
    periode: (id) => `/training-sessions/${id}`,
    enCours: (id) => `/training-sessions/${id}/en-cours`,
  },

  lessons: {
    list: '/lessons',
    details: (id) => `/lessons/${id}`,
    myCourses: '/lessons/my-courses',
    publish: (id) => `/lessons/${id}/publish`,
    unpublish: (id) => `/lessons/${id}/unpublish`,
    progress: (id) => `/lessons/${id}/progress`,
    complete: (id) => `/lessons/${id}/complete`,
    rating: (id) => `/lessons/${id}/rating`,
    chapterProgress: (id) => `/lessons/${id}/chapter-progress`,
  },

  // ── DASHBOARD LMS local (/dashboard/*) — distinct des dashboards KLASSCI
  //    /proxy/me/* ci-dessus, qu'on conserve séparément (#26). ─────────────
  dashboard: {
    student: '/dashboard/student',
    teacher: '/dashboard/teacher',
    stats: '/dashboard/stats',
  },

  // ── FORUM (/forum/*) ────────────────────────────────────────────────────
  forum: {
    topics: '/forum/topics',
    topic: (id) => `/forum/topics/${id}`,
    topicPosts: (id) => `/forum/topics/${id}/posts`,
    closeTopic: (id) => `/forum/topics/${id}/close`,
    pinTopic: (id) => `/forum/topics/${id}/pin`,
    post: (id) => `/forum/posts/${id}`,
    postSolution: (id) => `/forum/posts/${id}/solution`,
  },

  // ── DIVERS ──────────────────────────────────────────────────────────────
  teacher: {
    stats: '/teacher/stats',
  },
  // ── ÉVALUATIONS LMS (/evaluations/*) — enrichi, ≠ /proxy/evaluations brut KLASSCI ──
  evaluations: {
    list: '/evaluations',
    // Évaluations de l'étudiant CONNECTÉ (anti-IDOR #17 Ék-6 : aucun id client, l'identité
    // vient du token ; ne JAMAIS réintroduire /evaluations/student/{id}).
    student: '/evaluations/student',
    details: (id) => `/evaluations/${id}`,
    publish: (id) => `/evaluations/${id}/publish`,
    start: (id) => `/evaluations/${id}/start`,
    submit: (id) => `/evaluations/${id}/submit`,
    syncKlassci: (id) => `/evaluations/${id}/sync-klassci`,
    timeStatus: (id) => `/evaluations/${id}/time-status`,
    resultsByClass: (id) => `/evaluations/${id}/results-by-class`,
    // Lot CORR : noter les dissertations d'une copie (enseignant auteur ou admin, règle serveur).
    grade: (id, submissionId) => `/evaluations/${id}/submissions/${submissionId}/grade`,
    preview: (id) => `/evaluations/${id}/preview`,
    mySubmission: (id) => `/evaluations/${id}/my-submission`,
    // front#693 (back #1773) : publier les notes, régler l'ouverture du corrigé (propriétaire).
    release: (id) => `/evaluations/${id}/release`,
  },

  chapters: {
    ofLesson: (lessonId) => `/lessons/${lessonId}/chapters`,
    reorder: (lessonId) => `/lessons/${lessonId}/chapters/reorder`,
    details: (chapterId) => `/chapters/${chapterId}`,
    progress: (chapterId) => `/chapters/${chapterId}/progress`,
    complete: (chapterId) => `/chapters/${chapterId}/complete`,
    time: (chapterId) => `/chapters/${chapterId}/time`,
    upload: (chapterId) => `/chapters/${chapterId}/upload`,
    // #322 : sortir un chapitre de la corbeille (soft-delete backend #689/#694).
    restore: (chapterId) => `/chapters/${chapterId}/restore`,
  },

  // La cloche et les préférences de notification (endpointsNotifications.js, sortis pour la garde de taille).
  ...endpointsNotifications,
  // lms_backend#1936 : les rappels de séance et le fuseau de l'école (endpointsReglagesDeLEcole.js).
  ...endpointsReglagesDeLEcole,
  // frontend_lms#913 : les classes de l'apprenant et la fiche d'une classe (endpointsFicheDeClasse.js).
  ...endpointsFicheDeClasse,

  knowledgeChecks: {
    list: '/knowledge-checks',
    details: (id) => `/knowledge-checks/${id}`,
    start: (id) => `/knowledge-checks/${id}/start`,
    submit: (id) => `/knowledge-checks/${id}/submit`,
    myAttempts: (id) => `/knowledge-checks/${id}/my-attempts`,
    byChapter: (id) => `/knowledge-checks/chapter/${id}`,
  },

  search: {
    query: '/search',
    suggestions: '/search/suggestions',
    history: '/search/history',
  },

  grades: {
    mine: '/my-grades',
  },
}

export default endpoints
