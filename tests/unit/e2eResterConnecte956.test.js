/**
 * front#956 (lms_backend#1913, recette T56) — les parties PURES du parcours « Rester connecté » (e2e/rester-connecte.mjs),
 * l'option de l'outil de connexion, et le pas du flux E2E. VERT sur le bon écran, ROUGE sur celui d'avant.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  controlerApresDeconnexion, controlerAvecLaCase, controlerSansLaCase, resumeMarkdown,
} from '../../e2e/rester-connecte.mjs'

const lire = (chemin) => readFileSync(resolve(process.cwd(), chemin), 'utf8')

describe('#956 — sans la case', () => {
  it('VERT : le nouvel onglet retombe sur /login, rien dans localStorage', () => {
    expect(controlerSansLaCase({ nouvelOngletSurLogin: true, jetonLocal: null, marque: null })).toBeNull()
  })
  it('ROUGE : un nouvel onglet connecté, ou un jeton gardé sans la case', () => {
    expect(controlerSansLaCase({ nouvelOngletSurLogin: false, jetonLocal: null, marque: null })).toMatch(/nouvel onglet est connecté/)
    expect(controlerSansLaCase({ nouvelOngletSurLogin: true, jetonLocal: 'tok', marque: '1' })).toMatch(/jeton est gardé.*marque/)
  })
})

describe('#956 — avec la case', () => {
  it('VERT : le nouvel onglet est connecté, jeton gardé et marqué', () => {
    expect(controlerAvecLaCase({ nouvelOngletSurLogin: false, jetonLocal: 'tok', marque: '1' })).toBeNull()
  })
  it('ROUGE : l’écran d’avant (session dans l’onglet seul) — le nouvel onglet retombe sur /login', () => {
    expect(controlerAvecLaCase({ nouvelOngletSurLogin: true, jetonLocal: null, marque: null }))
      .toMatch(/retombe sur la connexion.*aucun jeton.*« rien »/)
  })
})

describe('#956 — après la déconnexion', () => {
  it('VERT : plus rien nulle part', () => {
    expect(controlerApresDeconnexion({ nouvelOngletSurLogin: true, jetonLocal: null, marque: null, jetonSession: null })).toBeNull()
  })
  it('ROUGE : une déconnexion qui oublie localStorage', () => {
    expect(controlerApresDeconnexion({ nouvelOngletSurLogin: false, jetonLocal: 'tok', marque: '1', jetonSession: null }))
      .toMatch(/encore connecté.*localStorage.*marque/)
  })
})

describe('#956 — résumé', () => {
  it('ROUGE sans contrôle, VERT quand tous passent', () => {
    expect(resumeMarkdown([])).toMatch(/Verdict : ROUGE/)
    expect(resumeMarkdown([{ controle: 'c', verdict: 'VERT', defaut: null }])).toMatch(/Verdict : VERT/)
  })
})

describe('#956 — l’outil de connexion et le pas E2E', () => {
  it('connecter() coche « Rester connecté » sur demande seulement (décochée par défaut)', () => {
    const outil = lire('e2e/connexion.mjs')
    expect(outil).toMatch(/export async function connecter\(page, base, email, motDePasse, \{ resterConnecte = false \} = \{\}\)/)
    expect(outil).toMatch(/if \(resterConnecte\) await page\.check\('#rester-connecte'\)/)
  })

  it('le pas suit celui de #864, avant le relevé #894 ; résumé et sorties gardés', () => {
    const flux = lire('.github/workflows/e2e.yml')
    const NOM = '- name: Rester connecte (#956'
    const debut = flux.indexOf(NOM)
    expect(debut).toBeGreaterThan(flux.indexOf('- name: La connexion et l activation du compte (#864'))
    expect(debut).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    const etape = flux.slice(debut, flux.indexOf('- name: ', debut + NOM.length))
    expect(etape).toMatch(/^- name: Rester connecte \(#956[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-rester-connecte.mjs" "$PWD/sortie"')
    expect(flux).toContain('cat sortie/rester-connecte.md')
    expect(flux).toContain('sortie/rester-connecte.json')
  })
})
