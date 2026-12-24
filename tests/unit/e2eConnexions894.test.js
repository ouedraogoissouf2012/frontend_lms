// @vitest-environment node
/**
 * #894 — le flux E2E dépassait le limiteur de connexion du serveur (10 essais par minute et par IP ; en E2E, une seule
 * IP pour tous les comptes et tous les pas). Ici :
 * 1. le relevé (e2e/connexions-par-minute.mjs) rejoue le limiteur sur le journal du serveur ;
 * 2. `connecter()` (e2e/connexion.mjs) réserve chaque connexion dans un journal partagé par tous les pas, et attend
 *    quand le budget de la fenêtre est pris : aucune suite de connexions ne peut plus être refusée.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  FENETRE_S, SEUIL_CONNEXION, connexionsDuJournal, parMinute, pireFenetre, refusDuLimiteur, releve,
} from '../../e2e/connexions-par-minute.mjs'
import * as connexion from '../../e2e/connexion.mjs'

const t0 = Date.parse('2026-12-24T09:10:00Z') / 1000
const ligne = (s, chemin = '/api/auth/login') => `  ${new Date((t0 + s) * 1000).toISOString().slice(0, 19).replace('T', ' ')} ${chemin} ..... ~ 0.25ms`

describe('le limiteur mesuré', () => {
  it('10 essais par minute, comme `LimitesNommees::TABLE[connexion]`', () => {
    expect(SEUIL_CONNEXION).toBe(10)
    expect(FENETRE_S).toBe(60)
  })
})

describe('connexionsDuJournal — le journal de `php artisan serve`', () => {
  it('lit les connexions, /api et /api/v1, et rien d’autre', () => {
    const texte = [
      ligne(0), ligne(3, '/api/v1/auth/login'), ligne(4, '/api/auth/login-ecole'), ligne(5, '/api/auth/me'),
      ligne(6, '/api/me/inscriptions'), '  [Thu Dec 24 09:10:07 2026] 127.0.0.1:5555 [POST] URI: /api/auth/login',
    ].join('\n')
    expect(connexionsDuJournal(texte)).toEqual([t0, t0 + 3])
  })
  it('un journal vide ou absent : aucune', () => {
    expect(connexionsDuJournal('')).toEqual([])
    expect(connexionsDuJournal(undefined)).toEqual([])
  })
})

describe('refusDuLimiteur — la règle de Laravel', () => {
  const rafale = (n, pas = 1, debut = 0) => Array.from({ length: n }, (_, i) => t0 + debut + i * pas)

  it('10 dans la minute passent, le 11e est refusé', () => {
    expect(refusDuLimiteur(rafale(10))).toEqual([])
    expect(refusDuLimiteur(rafale(11))).toEqual([t0 + 10])
  })
  it('la fenêtre s’ouvre au premier essai compté et dure 60 s ; un refus ne compte pas', () => {
    // 10 à t0..t0+9, refus à t0+30, puis t0+60 ouvre une nouvelle fenêtre.
    const instants = [...rafale(10), t0 + 30, t0 + 60]
    expect(refusDuLimiteur(instants)).toEqual([t0 + 30])
  })
  it('la séquence des pas #856 → #861 de l’AVANT : 2 + 2 + 5 en 50 s, puis #861 → refus', () => {
    const avant = [0, 8, 18, 24, 27, 32, 37, 42, 47, 53, 56]
    expect(refusDuLimiteur(avant.map((s) => t0 + s))).toEqual([t0 + 56])
  })
})

describe('pireFenetre et parMinute', () => {
  it('la pire fenêtre glissante, et son début', () => {
    expect(pireFenetre([t0, t0 + 10, t0 + 59, t0 + 61, t0 + 62])).toEqual({ nombre: 4, debut: t0 + 10 })
    expect(pireFenetre([])).toEqual({ nombre: 0, debut: null })
  })
  it('par minute d’horloge', () => {
    expect(parMinute([t0, t0 + 59, t0 + 60])).toEqual([{ minute: '09:10', nombre: 2 }, { minute: '09:11', nombre: 1 }])
  })
})

describe('releve', () => {
  it('ROUGE sur un refus, avec son heure ; VERT sans ; ROUGE si rien n’est lu', () => {
    const rouge = releve(Array.from({ length: 11 }, (_, i) => t0 + i))
    expect(rouge.vert).toBe(false)
    expect(rouge.markdown).toContain('aurait refusés (429) : 1 — à 09:10:10 UTC')
    expect(releve([t0, t0 + 1]).vert).toBe(true)
    expect(releve([]).vert).toBe(false)
    expect(releve([]).markdown).toContain('ne prouve rien')
  })
})

describe('#894 — connecter() réserve chaque connexion (e2e/connexion.mjs)', () => {
  let dossier
  beforeEach(() => {
    dossier = mkdtempSync(join(tmpdir(), 'e2e-894-'))
  })
  afterEach(() => {
    rmSync(dossier, { recursive: true, force: true })
  })

  it('le budget laisse une marge sous le seuil du serveur, sur une fenêtre plus longue que la sienne', () => {
    expect(connexion.BUDGET_CONNEXIONS).toBeLessThan(SEUIL_CONNEXION)
    expect(connexion.FENETRE_CONNEXIONS_MS).toBeGreaterThan(FENETRE_S * 1000)
  })

  it('delaiAvantConnexion : 0 sous le budget ; sinon, jusqu’à la sortie de la plus ancienne qu’il faut libérer', () => {
    const { delaiAvantConnexion } = connexion
    const regle = { budget: 3, fenetreMs: 10000 }
    expect(delaiAvantConnexion([], 50000, regle)).toBe(0)
    expect(delaiAvantConnexion([45000, 46000], 50000, regle)).toBe(0)
    expect(delaiAvantConnexion([45000, 46000, 47000], 50000, regle)).toBe(5000)
    expect(delaiAvantConnexion([30000, 45000, 46000, 47000], 50000, regle)).toBe(5000)
    expect(delaiAvantConnexion([39000, 45000, 46000], 50000, regle)).toBe(0)
  })

  it('30 connexions demandées en rafale : le limiteur rejoué n’en refuse aucune, et le journal survit d’un pas à l’autre', async () => {
    const journal = join(dossier, 'connexions.json')
    let maintenant = Date.parse('2026-12-24T09:10:00Z')
    const horloge = () => maintenant
    const dormir = async (ms) => { maintenant += ms }
    const demandes = []
    for (let i = 0; i < 30; i += 1) {
      maintenant += 700
      await connexion.reserverUneConnexion({ journal, horloge, dormir })
      demandes.push(Math.floor(maintenant / 1000))
    }
    expect(refusDuLimiteur(demandes)).toEqual([])
    expect(pireFenetre(demandes).nombre).toBeLessThanOrEqual(connexion.BUDGET_CONNEXIONS)
    expect(JSON.parse(readFileSync(journal, 'utf8')).length).toBeGreaterThan(0)
  })

  it('un journal illisible ne bloque pas : il repart de zéro', async () => {
    const journal = join(dossier, 'connexions.json')
    writeFileSync(journal, 'pas du json')
    let attendu = null
    await connexion.reserverUneConnexion({ journal, horloge: () => 1000, dormir: async (ms) => { attendu = ms } })
    expect(attendu).toBe(null)
    expect(JSON.parse(readFileSync(journal, 'utf8'))).toEqual([1000])
  })
})

describe('#894 — le relevé dans le flux E2E', () => {
  const flux = readFileSync(resolve(process.cwd(), '.github/workflows/e2e.yml'), 'utf8')

  it('joué toujours, après tous les parcours, sur le journal du serveur ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(etape).toMatch(/^- name: Connexions par minute contre le limiteur \(#894\)\n\s+if: always\(\)/)
    expect(etape).toContain('node "$PWD/mesure/e2e/releve-connexions.mjs" "$PWD/sortie/serveur.log" "$PWD/sortie"')
    expect(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
      .toBeGreaterThan(flux.indexOf('- name: Fenetre Rejoindre le cours, textes et consentement (#859'))
    expect(flux).toContain('cat sortie/connexions-par-minute.md')
    expect(flux).toContain('sortie/connexions-par-minute.json')
  })
})
