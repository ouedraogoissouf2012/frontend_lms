/**
 * #779 — le fil d'Ariane vient du TITRE des routes, jamais de l'adresse (remarque n° 2 du test du 12/12).
 *
 * Le défaut : `useNavbar` découpait `route.path` et mettait une majuscule à chaque segment. La page des demandes
 * d'ouverture affichait « Admin / School-requests », et toute page qu'une table de libellés n'avait pas prévue
 * affichait un morceau d'adresse en anglais.
 *
 * Ce test pilote le VRAI tableau de routes (les mêmes fichiers que src/router/index.js), dans un routeur en
 * mémoire : il parcourt CHAQUE page, pour chaque rôle, et rougit si un libellé du fil n'est ni « Accueil » ni le
 * titre d'une route, ou si un lien mène à une page qui ne porte pas ce titre. Une page ajoutée sans `meta.title`
 * le fait rougir aussi.
 */
import { describe, it, expect, vi } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'

// core.routes importe `auth` pour ses redirections (appelées à la navigation, jamais ici).
vi.mock('@/services/api', () => ({ auth: { getUser: () => null, isAuthenticated: () => false } }))

import { coreRoutes } from '@/router/routes/core.routes'
import { adminRoutes } from '@/router/routes/admin.routes'
import { teacherRoutes } from '@/router/routes/teacher.routes'
import { studentRoutes } from '@/router/routes/student.routes'
import { sharedRoutes } from '@/router/routes/shared.routes'
import { fallbackRoutes } from '@/router/routes/fallback.routes'
import { filDAriane, ACCUEIL } from '@/router/filDAriane'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [...coreRoutes, ...adminRoutes, ...teacherRoutes, ...studentRoutes, ...sharedRoutes, ...fallbackRoutes],
})

/** Les pages : toute route qui affiche un écran (une redirection n'en affiche aucun). */
const pages = router.getRoutes().filter((r) => !r.redirect)
const titres = new Set(pages.map((r) => r.meta?.title).filter(Boolean))

const ROLES = ['supradmin', 'admin', 'coordinateur', 'enseignant', 'etudiant']
const utilisateur = (role) => ({ id: 1, role })

/** Une adresse concrète de la route : chaque paramètre reçoit une valeur (`:id` → `7`). */
const adresse = (chemin) => chemin.replace(/:\w+(\([^)]*\))?[*+?]?/g, '7')

const fil = (chemin, role) => filDAriane(router.resolve(chemin), router, utilisateur(role))

describe('#779 — toute page porte un titre', () => {
  it('chaque route à écran a un meta.title (le fil et la barre de titre en dépendent)', () => {
    const sansTitre = pages.filter((r) => !r.meta?.title?.trim()).map((r) => r.path)

    expect(sansTitre).toEqual([])
  })

  it('aucun titre en anglais', () => {
    const anglais = /\b(dashboard|settings|profile|home|schools?|requests?|lessons?|users?|teachers?|students?)\b/i

    expect([...titres].filter((t) => anglais.test(t))).toEqual([])
  })
})

describe('#779 — le fil d’Ariane ne montre jamais un morceau d’adresse', () => {
  it('sur chaque page et pour chaque rôle, chaque libellé est « Accueil » ou le titre d’une route', () => {
    const ecarts = []
    for (const page of pages) {
      const chemin = adresse(page.path)
      for (const role of ROLES) {
        for (const miette of fil(chemin, role)) {
          if (miette.label !== ACCUEIL && !titres.has(miette.label)) ecarts.push(`${role} ${chemin} : « ${miette.label} »`)
        }
      }
    }

    expect(ecarts).toEqual([])
  })

  it('chaque lien mène à une page qui porte le titre affiché', () => {
    const ecarts = []
    for (const page of pages) {
      const chemin = adresse(page.path)
      for (const role of ROLES) {
        for (const { label, to } of fil(chemin, role)) {
          if (!to || label === ACCUEIL) continue
          const cible = router.resolve(to).matched.at(-1)
          if (cible?.path !== to || cible.meta?.title !== label) ecarts.push(`${role} ${chemin} : « ${label} » → ${to}`)
        }
      }
    }

    expect(ecarts).toEqual([])
  })

  it('la page se termine par son propre titre, sans lien', () => {
    expect(fil('/admin/school-requests', 'supradmin').at(-1)).toEqual({ label: "Demandes d'ouverture", to: null })
  })
})

describe('#779 — la forme du fil', () => {
  it('Demandes d’ouverture : « Accueil » vers l’espace du supradmin, puis le titre — plus « Admin / School-requests »', () => {
    expect(fil('/admin/school-requests', 'supradmin')).toEqual([
      { label: ACCUEIL, to: '/admin/institutions' },
      { label: "Demandes d'ouverture", to: null },
    ])
  })

  it('un ancêtre titré apparaît, avec son lien', () => {
    expect(fil('/teacher/evaluations/7/edit-questions', 'enseignant')).toEqual([
      { label: ACCUEIL, to: '/teacher/dashboard' },
      { label: 'Évaluations', to: '/teacher/evaluations' },
      { label: 'Modifier les questions QCM', to: null },
    ])
  })

  it('un segment qui n’est pas une page est omis : `/classes/local` n’est pas `/classes/:id`', () => {
    expect(fil('/classes/local/5', 'admin')).toEqual([
      { label: ACCUEIL, to: '/admin/dashboard' },
      { label: 'Classe', to: null },
    ])
  })

  it('le tableau de bord du rôle se réduit à « Accueil », sans lien vers lui-même', () => {
    expect(fil('/admin/dashboard', 'admin')).toEqual([{ label: ACCUEIL, to: null }])
  })

  it('un ancêtre fermé au rôle n’est pas offert en lien (même règle que le garde du routeur)', () => {
    const ancetre = { label: 'Emplois du temps', to: '/admin/emplois-du-temps' }

    expect(fil('/admin/emplois-du-temps/7', 'admin')).toContainEqual(ancetre)
    expect(fil('/admin/emplois-du-temps/7', 'supradmin')).not.toContainEqual(ancetre)
  })

  it('sans rôle reconnu, « Accueil » n’est pas un lien vers la connexion', () => {
    expect(filDAriane(router.resolve('/forum'), router, null)[0]).toEqual({ label: ACCUEIL, to: null })
  })
})
