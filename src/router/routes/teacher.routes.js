// Routes Enseignant (#H12) — extraites verbatim de router/index.js, définitions
// et métadonnées de rôles inchangées. Lazy loading systématique (#27).
export const teacherRoutes = [
  // Dashboard Enseignant
  {
    path: '/teacher',
    redirect: '/teacher/dashboard'
  },
  {
    path: '/teacher/dashboard',
    name: 'TeacherDashboard',
    component: () => import('@/views/dashboards/TeacherDashboard.vue'),
    meta: {
      title: 'Tableau de bord',
      requiresAuth: true,
      roles: ['enseignant', 'teacher']
    }
  },
  // Séances Enseignant
  {
    path: '/teacher/seances',
    name: 'TeacherSeances',
    component: () => import('@/views/TeacherSeances.vue'),
    meta: {
      title: 'Mes Séances',
      requiresAuth: true,
      roles: ['enseignant', 'teacher']
    }
  },
  // Emploi du Temps Enseignant - NOUVEAU (calendrier unifie seances + evaluations)
  {
    path: '/teacher/schedule',
    name: 'TeacherSchedule',
    component: () => import('@/views/teacher/TeacherSchedule.vue'),
    meta: {
      requiresAuth: true,
      roles: ['enseignant', 'teacher'],
      title: 'Emploi du Temps'
    }
  },
  // Hub Enseignant - Mon Espace
  {
    path: '/teacher/hub',
    name: 'TeacherHub',
    component: () => import('@/views/teacher/TeacherHub.vue'),
    meta: {
      requiresAuth: true,
      roles: ['enseignant', 'teacher'],
      title: 'Mon Espace'
    }
  },
  // Classes Enseignant
  {
    path: '/teacher/import',
    name: 'TeacherImport',
    component: () => import('@/views/import/ImportApprenants.vue'),
    meta: {
      requiresAuth: true,
      roles: ['enseignant', 'teacher'],
      // Le rôle dit QUI ; la capacité dit SI l'établissement tient sa propre
      // liste. Cacher la carte (#401) ne ferme pas la route — on y arrive par
      // l'URL. Le serveur répond 403 (#816) ; la garde évite l'écran mort.
      capacite: 'peutInscrireLocalement',
      title: 'Import apprenants'
    }
  },
  {
    path: '/teacher/classes',
    name: 'TeacherClasses',
    component: () => import('@/views/teacher/TeacherClasses.vue'),
    meta: {
      title: 'Mes Classes',
      requiresAuth: true,
      roles: ['enseignant', 'teacher']
    }
  },
  // Statistiques Enseignant
  {
    path: '/teacher/stats',
    name: 'TeacherStats',
    component: () => import('@/views/teacher/TeacherStats.vue'),
    meta: {
      title: 'Mes Statistiques',
      requiresAuth: true,
      roles: ['enseignant', 'teacher']
    }
  },
  // Profil - Enseignant
  {
    path: '/teacher/profile',
    name: 'teacher-profile',
    component: () => import('@/views/teacher/TeacherProfile.vue'),
    meta: {
      requiresAuth: true,
      roles: ['enseignant', 'teacher'],
      title: 'Mon Profil'
    }
  },
  // Visioconférences - Enseignant (ANCIEN, #582) : remplacé par le calendrier, comme pour l'élève
  // (student.routes.js, « remplace séances + visio-list ») ; l'ancienne URL redirige, sans 404.
  {
    path: '/teacher/visio-list',
    redirect: '/teacher/schedule'
  },
  // Paramètres - Enseignant
  {
    path: '/teacher/settings',
    name: 'teacher-settings',
    component: () => import('@/views/teacher/TeacherSettings.vue'),
    meta: {
      requiresAuth: true,
      roles: ['enseignant', 'teacher'],
      title: 'Paramètres'
    }
  },
  // #688 : « Mes heures », tirées de la visio (lms_backend#1682). Même garde que l'import : sans liste locale, les
  // heures se tiennent ailleurs.
  {
    path: '/teacher/heures',
    name: 'TeacherHeures',
    component: () => import('@/views/teacher/TeacherHeures.vue'),
    meta: {
      requiresAuth: true,
      roles: ['enseignant', 'teacher'],
      capacite: 'peutInscrireLocalement',
      title: 'Mes heures'
    }
  },
  // Corrections Évaluations
  {
    path: '/teacher/evaluations/:id/corrections',
    name: 'EvaluationCorrections',
    component: () => import('@/views/teacher/EvaluationCorrections.vue'),
    meta: {
      title: 'Notes et Résultats',
      requiresAuth: true,
      roles: ['enseignant', 'teacher']
    }
  },
  // #673 (lms_backend#1666) : l'enseignant remplit SES disponibilités, sur l'id local de sa session. Aucune capacité :
  // les disponibilités vivent dans les deux volets.
  {
    path: '/teacher/disponibilites',
    name: 'TeacherDisponibilites',
    component: () => import('@/views/teacher/MesDisponibilites.vue'),
    meta: { requiresAuth: true, roles: ['enseignant', 'teacher'], title: 'Mes disponibilités' }
  }
]
