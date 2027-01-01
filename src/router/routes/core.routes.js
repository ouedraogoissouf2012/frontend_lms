import { auth } from '@/services/api'
import { getDashboardRoute } from '@/constants/roles'

// Routes « racine » : authentification et redirections vers le dashboard
// approprié (source unique getDashboardRoute, rôle normalisé #18). Extraites
// verbatim de router/index.js (#H12, ≤300 lignes/fichier). Définitions inchangées.
export const coreRoutes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { guest: true, title: 'Connexion' }
  },
  {
    path: '/forgot-password',
    name: 'ForgotPassword',
    component: () => import('@/views/ForgotPassword.vue'),
    meta: { guest: true, title: 'Mot de passe oublié' }
  },
  // #864 (C02) : « Activer mon compte », la page « Mot de passe oublié » dans son parcours d'activation. Même demande
  // au serveur, qui envoie un lien d'ACTIVATION à un compte créé par l'école et encore en attente (lms#1883).
  {
    path: '/activer-mon-compte',
    name: 'ActiverMonCompte',
    component: () => import('@/views/ForgotPassword.vue'),
    meta: { guest: true, title: 'Activer mon compte', parcours: 'activation' }
  },
  {
    path: '/ouvrir-une-ecole',
    name: 'SchoolRequest',
    component: () => import('@/views/SchoolRequest.vue'),
    // #865 : le titre de la page (constants/ouvrirEcole.js, TITRE), celui de son entrée sur la connexion.
    meta: { guest: true, title: 'Demander un espace pour mon école' }
  },
  // Volontairement SANS `guest: true` (#409). Ce drapeau dit deux choses à la
  // fois : « aucune authentification requise » ET « réservé aux anonymes, on
  // renvoie les autres » (guards.js:33). La première est vraie ici, la seconde
  // est FAUSSE : le jeton désigne un AUTRE compte que la session en cours.
  // Avec le drapeau, un navigateur portant une session ouverte — typiquement
  // celui du supradmin qui vérifie le lien qu'il vient de remettre — était
  // redirigé sans un mot, et le lien passait pour cassé.
  // Sans `requiresAuth` ni `guest` ni `roles` ni `capacite`, les quatre règles
  // du garde sont inertes et la route s'ouvre à tous. Verrouillé par
  // tests/unit/activationRouteAtteignable.test.js.
  {
    path: '/activation/:token',
    name: 'ActivateAccount',
    component: () => import('@/views/ActivateAccount.vue'),
    meta: { title: 'Choisir un mot de passe' }
  },
  // lms_backend#1936 (P9) : le lien « Ne plus recevoir les rappels de séance » d'un courriel. Publique pour la même
  // raison que l'activation : ni `guest` (une session ouverte doit pouvoir l'ouvrir), ni `requiresAuth` (aucune
  // connexion n'est demandée). La page attend un clic avant d'écrire (front#914).
  {
    path: '/rappels/desabonnement/:compte',
    name: 'RappelsDesabonnement',
    component: () => import('@/views/RappelsDesabonnement.vue'),
    meta: { title: 'Rappels de séance' }
  },
  // Redirection / vers dashboard approprié
  {
    path: '/',
    // Redirection via la source unique getDashboardRoute (rôle normalisé, #18)
    redirect: () => getDashboardRoute(auth.getUser())
  },
  // Redirect /admin → dashboard approprié selon le rôle normalisé
  {
    path: '/admin',
    redirect: () => getDashboardRoute(auth.getUser())
  }
]
