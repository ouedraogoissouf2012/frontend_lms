/**
 * #880 — les constats purs du parcours E2E « inscription déjà en attente » (e2e/motifs-rejoindre.mjs), et son pas dans
 * le flux. Un constat n'est vert que sur ce qui a été LU ; sans la réponse 409 `enrolment_pending` du serveur, rien
 * n'est vert.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import {
  EN_ATTENTE, GENERIQUE_DU_CONFLIT, TAILLES_880, THEMES_880, constater, constaterLaReponse, resumer,
} from '../../e2e/motifs-rejoindre.mjs'

const BON = { alerte: `  ${EN_ATTENTE}\n`, champInvalide: 'false', statut: '' }
const lectures = (lu) => TAILLES_880.flatMap((t) => THEMES_880.map((th) => ({ taille: t.nom, theme: th.nom, constats: constater(lu) })))
const REPONSE = constaterLaReponse({ statut: 409, reason: 'enrolment_pending' })

describe('les textes recopiés sont ceux du front', () => {
  it('EN_ATTENTE et le générique du conflit', () => {
    expect(ERROR_MESSAGES.inscriptionEnAttente).toBe(EN_ATTENTE)
    expect(ERROR_MESSAGES.conflict).toBe(GENERIQUE_DU_CONFLIT)
  })
})

describe('constaterLaReponse', () => {
  it('vert sur 409 enrolment_pending seulement', () => {
    expect(REPONSE.vert).toBe(true)
    expect(constaterLaReponse({ statut: 409, reason: 'enrolment_not_active' }).vert).toBe(false)
    expect(constaterLaReponse({ statut: 201, reason: null }).vert).toBe(false)
    expect(constaterLaReponse({ statut: null, reason: null }).lu).toBe('HTTP absent, reason absent')
  })
})

describe('constater — l’écran', () => {
  it('la raison sous le champ, champ non accusé, aucune issue : tout vert', () => {
    expect(constater(BON).every((c) => c.vert)).toBe(true)
  })
  it('l’écran d’avant #880 (générique du conflit) : rouge', () => {
    const c = constater({ ...BON, alerte: GENERIQUE_DU_CONFLIT })
    expect(c[0].vert).toBe(false)
    expect(c[1].vert).toBe(false)
  })
  it('le champ accusé : rouge', () => {
    expect(constater({ ...BON, champInvalide: 'true' })[2].vert).toBe(false)
  })
  it('une carte d’issue affichée : rouge', () => {
    expect(constater({ ...BON, statut: 'Demande envoyée' })[3].vert).toBe(false)
  })
  it('rien de lu : rouge, jamais vert par défaut', () => {
    expect(constater({ alerte: '', champInvalide: null, statut: '' }).slice(0, 3).every((c) => !c.vert)).toBe(true)
  })
})

describe('resumer', () => {
  it('vert seulement avec la réponse, toutes les lectures, et tout vert', () => {
    expect(resumer(lectures(BON), { echec: null, reponse: REPONSE }).vert).toBe(true)
    expect(resumer(lectures(BON), { echec: null, reponse: null }).vert).toBe(false)
    expect(resumer(lectures(BON), { echec: 'connexion refusée', reponse: REPONSE }).vert).toBe(false)
    expect(resumer(lectures(BON).slice(1), { echec: null, reponse: REPONSE }).vert).toBe(false)
    expect(resumer(lectures({ ...BON, alerte: GENERIQUE_DU_CONFLIT }), { echec: null, reponse: REPONSE }).vert).toBe(false)
  })
})

describe('#880 — le pas du flux E2E', () => {
  const flux = readFileSync(resolve(process.cwd(), '.github/workflows/e2e.yml'), 'utf8')

  it('joué même si un parcours précédent a rougi, avec l’outil de la mesure ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf('- name: Rejoindre une classe, inscription deja en attente (#880'))
    expect(etape).toMatch(/^- name: Rejoindre une classe, inscription deja en attente \(#880[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-motifs-rejoindre.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
    expect(flux).toContain('cat sortie/motifs-rejoindre.md')
    expect(flux).toContain('sortie/motifs-rejoindre.json')
  })
})
