import { canActivate, getDashboardRoute } from '@/constants/roles'

/** La racine du fil : le tableau de bord du rôle connecté. */
export const ACCUEIL = 'Accueil'

/**
 * #779 — le fil d'Ariane, tiré du TITRE des routes (`meta.title`), jamais de l'adresse.
 *
 * L'ancien fil découpait `route.path` et affichait chaque segment avec une majuscule : « Admin / School-requests »,
 * un morceau d'adresse en anglais, sur TOUTES les pages qu'une table de libellés n'avait pas prévues. Ici, aucun
 * libellé ne vient de l'adresse :
 *
 * - « Accueil », qui mène au tableau de bord du rôle (`getDashboardRoute`) ;
 * - puis chaque ANCÊTRE : un préfixe du chemin qui est lui-même une page réelle, titrée, ouverte à l'utilisateur ;
 * - puis la page elle-même, par son titre, sans lien.
 *
 * Un segment qui n'est pas une page (`/classes`, un identifiant, une redirection) est OMIS, jamais affiché brut.
 * Le test tests/unit/filDAriane779.test.js parcourt toutes les routes du VRAI routeur et rougit si un libellé
 * n'est ni « Accueil » ni le titre d'une route.
 *
 * @param {{path: string, meta?: {title?: string}}} route la route courante
 * @param {{resolve: (chemin: string) => {matched: object[]}}} router le routeur de l'application
 * @param {object|null} user l'utilisateur connecté (pour l'accueil et l'accès aux ancêtres)
 * @returns {{label: string, to: string|null}[]}
 */
export function filDAriane(route, router, user) {
  const accueil = lienDAccueil(user)
  if (route.path === accueil) return [{ label: ACCUEIL, to: null }]

  const fil = [{ label: ACCUEIL, to: accueil }]
  const segments = route.path.split('/').filter(Boolean)
  let prefixe = ''
  for (const segment of segments.slice(0, -1)) {
    prefixe += `/${segment}`
    const titre = prefixe === accueil ? null : titreDeLAncetre(router, prefixe, user)
    if (titre) fil.push({ label: titre, to: prefixe })
  }

  const titre = route.meta?.title
  if (titre) fil.push({ label: segments.at(-1) ?? titre, to: null })

  return fil
}

/** Le tableau de bord du rôle ; `null` sans rôle reconnu (jamais un lien « Accueil » vers la connexion). */
function lienDAccueil(user) {
  const cible = getDashboardRoute(user)

  return cible === '/login' ? null : cible
}

/**
 * Le titre d'un ancêtre, ou `null` s'il n'en est pas un. Trois refus, chacun un faux lien évité :
 * - le chemin doit être celui de la route ELLE-MÊME : `/classes/local` résolu par `/classes/:id`, ou une adresse
 *   inconnue avalée par le repli 404, ne sont pas des pages ;
 * - une redirection n'est pas une page ;
 * - une page refusée au rôle par le garde du routeur ne s'offre pas en lien (même règle, `canActivate`).
 */
function titreDeLAncetre(router, chemin, user) {
  const record = router.resolve(chemin).matched.at(-1)
  if (!record || record.path !== chemin || record.redirect) return null
  if (!canActivate(user, record.meta?.roles, record.meta?.plateforme === true).allowed) return null

  return record.meta?.title || null
}
