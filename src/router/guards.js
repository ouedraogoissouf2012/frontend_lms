import { auth } from '@/services/api'
import { canActivate, getDashboardRoute, logRoleDecision } from '@/constants/roles'
import { useAuthStore } from '@/stores/auth'

/**
 * Guard de navigation global (G9 — extraction du `beforeEach` de router/index.js
 * pour isoler le code métier des définitions de routes).
 *
 * Comportement STRICTEMENT identique à l'origine :
 *  1. route protégée sans authentification → /login ;
 *  2. utilisateur authentifié sur une route guest → son dashboard (source unique) ;
 *  3. route authentifiée → décision unique, normalisée, fail-secure via
 *     `canActivate` (même fonction que celle testée). Le supradmin n'y ouvre
 *     que les routes `meta.plateforme` (D126).
 *
 * ... à une exception près : les règles 2 et 3 ne se redirigent plus vers la
 * destination courante (cf. `redirectUnlessCurrent`), ce qui faisait boucler
 * vue-router pour un rôle non normalisable.
 *
 * @param {import('vue-router').RouteLocationNormalized} to
 * @param {import('vue-router').RouteLocationNormalized} from
 * @param {import('vue-router').NavigationGuardNext} next
 */
export function navigationGuard(to, from, next) {
  const isAuthenticated = auth.isAuthenticated()
  const user = auth.getUser()

  // 1. Route protégée sans authentification → login
  if (to.meta.requiresAuth && !isAuthenticated) {
    return next('/login')
  }

  // 2. Utilisateur authentifié sur une route guest → son dashboard (source unique).
  //    #864 (C04) : un jeton SANS compte est une session cassée (stockage partiel). La renvoyer vers /login retenait la
  //    page publique demandée (« Ouvrir une école » restait sur la connexion) : elle est purgée, la page s'ouvre.
  if (to.meta.guest && isAuthenticated) {
    if (!user) {
      auth.logout()
      return next()
    }
    return redirectUnlessCurrent(to, getDashboardRoute(user), next)
  }

  // 3. Route authentifiée : décision unique, normalisée, fail-secure.
  //    canActivate est la MÊME fonction que celle testée (pas de logique dupliquée).
  //    Elle juge aussi les routes SANS rôles (ex. /dashboard) : le supradmin n'y a pas
  //    sa place, seules les routes `meta.plateforme` lui sont ouvertes (D126).
  //    'superAdmin' (admin d'établissement) normalise vers 'admin' (#659).
  if ((to.meta.requiresAuth || to.meta.roles) && user) {
    const decision = canActivate(user, to.meta.roles, to.meta.plateforme === true)
    if (!decision.allowed) {
      logRoleDecision('access_denied', { route: to.name ?? to.path })
      return redirectUnlessCurrent(to, decision.redirectTo, next)
    }
  }

  // 4. Route exigeant une CAPACITÉ accordée par le serveur.
  //    Le rôle dit QUI ; la capacité dit SI l'établissement a le droit. Cacher
  //    un bouton ne ferme pas une route — on y arrive par l'URL, et le serveur
  //    répond 403. Sans cette garde, l'utilisateur ouvre un écran mort.
  //    La capacité est LUE, jamais calculée ici : aucune notion de mode
  //    d'établissement n'entre dans le routeur.
  if (to.meta.capacite && !useAuthStore()[to.meta.capacite]) {
    logRoleDecision('capacite_absente', { route: to.name ?? to.path, capacite: to.meta.capacite })

    return redirectUnlessCurrent(to, user ? getDashboardRoute(user) : '/login', next)
  }

  next()
}

/**
 * Redirige vers `target`, SAUF si c'est déjà la destination demandée — auquel
 * cas on laisse passer.
 *
 * Sans ce garde-fou, un utilisateur authentifié dont le rôle n'est pas
 * normalisable (absent de la table d'alias de constants/roles.js) boucle :
 * `getDashboardRoute` renvoie '/login' (roles.js:141-144), `canActivate` le
 * reprend comme `redirectTo` (roles.js:168), la règle 3 fait `next('/login')`,
 * puis la règle 2 rejoue sur /login (`guest: true`) et redirige vers... '/login'.
 * vue-router lève alors une erreur de redirection infinie.
 *
 * On compare `to.path` et NON `to.fullPath` : une query string (ex.
 * `/login?next=...`) ne doit pas faire échouer la détection.
 *
 * Compromis assumé : si la cible calculée est la route même qui vient d'être
 * refusée, l'utilisateur y accède au lieu d'être bloqué. Ce cas suppose une
 * incohérence de configuration (DASHBOARD_ROUTES pointant vers une route
 * interdite au rôle) ; laisser voir SON PROPRE dashboard reste préférable à un
 * crash de navigation. La décision est journalisée.
 *
 * @param {import('vue-router').RouteLocationNormalized} to
 * @param {string|null} target
 * @param {import('vue-router').NavigationGuardNext} next
 */
function redirectUnlessCurrent(to, target, next) {
  if (target && to.path === target) {
    logRoleDecision('redirect_loop_avoided', { route: to.path })
    return next()
  }
  return next(target)
}
