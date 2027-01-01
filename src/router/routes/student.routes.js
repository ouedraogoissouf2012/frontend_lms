// Routes Étudiant (#H12) — extraites verbatim de router/index.js, définitions et
// métadonnées de rôles inchangées. Lazy loading systématique (#27).
export const studentRoutes = [
  // Dashboard Étudiant (AVEC LAYOUT MODERNE)
  {
    path: '/student',
    redirect: '/student/dashboard'
  },
  {
    path: '/student/dashboard',
    name: 'StudentDashboard',
    component: () => import('@/views/dashboards/StudentDashboard.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      title: 'Tableau de bord'
    }
  },
  // Mes Cours - Étudiant
  {
    path: '/student/courses',
    name: 'student-courses',
    component: () => import('@/views/student/StudentCourses.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      title: 'Mes Cours'
    }
  },
  // #913 (F3) : la fiche d'une classe de l'apprenant, par l'id de l'espace source de l'école (lms_backend#1975).
  // « Mes classes » (Mes Cours) y mène. Le serveur décide de l'accès (inscrit et actif, sinon 403 `not_in_class`).
  {
    path: '/student/classes/:id',
    name: 'student-classe-fiche',
    component: () => import('@/views/student/StudentClasseFiche.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      title: 'Fiche de classe'
    }
  },
  // Détails d'un cours (leçon) - Étudiant (vue apprenant dédiée)
  {
    path: '/student/lessons/:id',
    name: 'lesson-details',
    component: () => import('@/views/student/StudentLessonView.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      title: 'Contenu du cours',
      hideLayout: true
    }
  },
  // Évaluations - Étudiant (liste centralisée)
  {
    path: '/student/evaluations-list',
    name: 'student-evaluations-list',
    component: () => import('@/views/student/StudentEvaluationsList.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      title: 'Mes Évaluations'
    }
  },
  // Notes - Étudiant (toutes les notes groupées par matière)
  {
    path: '/student/grades',
    name: 'student-grades',
    component: () => import('@/views/student/StudentGrades.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      title: 'Mes Notes'
    }
  },
  // Visioconférences - Étudiant (ANCIEN - redirige vers /student/schedule?filter=visio)
  {
    path: '/student/visio-list',
    redirect: _to => {
      return { path: '/student/schedule', query: { filter: 'visio' } }
    }
  },
  // Paramètres - Étudiant
  {
    path: '/student/settings',
    name: 'student-settings',
    component: () => import('@/views/student/StudentSettings.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      title: 'Paramètres'
    }
  },
  // Emploi du temps unifié - NOUVEAU (remplace séances + visio-list)
  {
    path: '/student/schedule',
    name: 'student-schedule',
    component: () => import('@/views/student/StudentSchedule.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      title: 'Mon Emploi du Temps'
    }
  },
  // Séances étudiant - Emploi du temps (ANCIEN - redirige vers /student/schedule)
  {
    path: '/student/seances',
    redirect: _to => {
      return { path: '/student/schedule', query: { filter: 'all' } }
    }
  },
  // Rejoindre une classe par son code (#391). Même garde de capacité que l'écran du
  // personnel : sans liste locale, aucun code n'existe à saisir.
  {
    path: '/student/rejoindre',
    name: 'StudentJoinClass',
    component: () => import('@/views/student/StudentJoinClass.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      capacite: 'peutInscrireLocalement',
      title: 'Rejoindre une classe'
    }
  },
  // #335 : signer sa présence par le code d'émargement de la séance (lms_backend#1680). Le QR du code y mène, code
  // pré-rempli (`?code=`). Même garde que « Rejoindre une classe » : sans liste locale, l'émargement se fait ailleurs.
  {
    path: '/student/emargement',
    name: 'StudentEmargement',
    component: () => import('@/views/student/StudentEmargement.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      capacite: 'peutInscrireLocalement',
      title: 'Signer ma présence'
    }
  },
  // #687 : « Mes absences », justifier une absence (lms_backend#1681). La notification de décision y mène.
  {
    path: '/student/absences',
    name: 'StudentAbsences',
    component: () => import('@/views/student/StudentAbsences.vue'),
    meta: {
      requiresAuth: true,
      roles: ['etudiant'],
      capacite: 'peutInscrireLocalement',
      title: 'Mes absences'
    }
  }
]
