/**
 * #913 (R5', lms_backend#1958) — les constats purs du parcours E2E « la séance facultative »
 * (e2e/seance-facultative.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; un badge sur la séance
 * ordinaire, ou une séance ordinaire partie facultative, est rouge.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  BADGE, CONSTATS, LIBELLE_CASE, badgeSeulSurLaFacultative, constater, creeeFacultative, creeeOrdinaire, resumeSeanceFacultative,
} from '../../e2e/seance-facultative.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const APRES = {
  caseOfferte: 'visible, non cochée',
  facultative: { id: 41, envoye: true, rendu: true, statut: 201 },
  ordinaire: { id: 42, envoye: 'absent', rendu: false, statut: 201 },
  carteEnseignant: { facultative: 1, ordinaire: 0 },
  apprenant: { facultative: 1, ordinaire: 0 },
}
// Ce que dev affiche : aucune case ; la séance « facultative » part sans le champ, et le serveur la rend obligatoire ;
// aucun badge nulle part. La séance ordinaire, elle, est déjà juste.
const AVANT = {
  caseOfferte: 'case absente du formulaire',
  facultative: { id: 41, envoye: 'absent', rendu: false, statut: 201 },
  ordinaire: { id: 42, envoye: 'absent', rendu: false, statut: 201 },
  carteEnseignant: { facultative: 0, ordinaire: 0 },
  apprenant: { facultative: 0, ordinaire: 0 },
}

describe('#913 — les constats du parcours', () => {
  it('l’écran attendu : tout est vert', () => {
    expect(constater(APRES)).toHaveLength(CONSTATS.length)
    expect(constater(APRES).every((c) => c.vert)).toBe(true)
  })

  it('l’écran de dev : chaque constat de la séance facultative est rouge, l’ordinaire reste vert', () => {
    const lu = constater(AVANT)
    expect(lu.filter((c) => !c.vert).map((c) => c.libelle)).toEqual(CONSTATS.filter((c) => c.ou !== 'ordinaire').map((c) => c.libelle))
  })

  it('rien de lu n’est jamais vert, et le dit', () => {
    const vide = constater({})
    expect(vide.every((c) => !c.vert)).toBe(true)
    expect(vide.every((c) => c.lu === 'rien de lu')).toBe(true)
  })

  it('la case : visible et non cochée à l’ouverture, rien d’autre', () => {
    const juger = CONSTATS.find((c) => c.ou === 'caseOfferte').juger
    expect(juger('visible, non cochée')).toBe(true)
    expect(juger('visible, cochée')).toBe(false)
    expect(juger('case absente du formulaire')).toBe(false)
  })

  it('la séance facultative : envoyée vraie ET rendue vraie, avec un id', () => {
    expect(creeeFacultative({ id: 1, envoye: true, rendu: true })).toBe(true)
    expect(creeeFacultative({ id: 1, envoye: true, rendu: false })).toBe(false)
    expect(creeeFacultative({ id: 1, envoye: 'absent', rendu: true })).toBe(false)
    expect(creeeFacultative({ id: 1, envoye: 'true', rendu: true })).toBe(false)
    expect(creeeFacultative({ id: null, envoye: true, rendu: true })).toBe(false)
  })

  it('la séance ordinaire : jamais envoyée vraie, rendue fausse (une réponse muette est rouge)', () => {
    expect(creeeOrdinaire({ id: 2, envoye: 'absent', rendu: false })).toBe(true)
    expect(creeeOrdinaire({ id: 2, envoye: false, rendu: false })).toBe(true)
    expect(creeeOrdinaire({ id: 2, envoye: true, rendu: false })).toBe(false)
    expect(creeeOrdinaire({ id: 2, envoye: 'absent', rendu: true })).toBe(false)
    expect(creeeOrdinaire({ id: 2, envoye: 'absent' })).toBe(false)
    expect(creeeOrdinaire({ envoye: 'absent', rendu: false })).toBe(false)
  })

  it('le badge : un sur la facultative, aucun sur l’ordinaire ; un lieu non lu est rouge', () => {
    expect(badgeSeulSurLaFacultative({ facultative: 1, ordinaire: 0 })).toBe(true)
    expect(badgeSeulSurLaFacultative({ facultative: 1, ordinaire: 1 })).toBe(false)
    expect(badgeSeulSurLaFacultative({ facultative: 2, ordinaire: 0 })).toBe(false)
    expect(badgeSeulSurLaFacultative({ facultative: 1, ordinaire: null })).toBe(false)
    expect(badgeSeulSurLaFacultative({ facultative: null, ordinaire: 0 })).toBe(false)
  })

  it('le libellé de la case et le badge, les textes de l’écran', () => {
    expect(LIBELLE_CASE).toBe('Séance facultative')
    expect(BADGE).toBe('Facultatif')
  })

  it('le résumé : un échec de parcours, ou aucun résultat, est rouge', () => {
    const vert = resumeSeanceFacultative([{ taille: 'grand', constats: constater(APRES) }])
    expect(vert.vert).toBe(true)
    expect(vert.markdown).toContain('Verdict : VERT')
    const echec = resumeSeanceFacultative([{ taille: 'grand', echec: 'une création a échoué (HTTP 409)', constats: constater(APRES) }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : une création a échoué (HTTP 409)')
    expect(resumeSeanceFacultative([]).vert).toBe(false)
  })
})

describe('#913 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: La seance facultative, sa case et son badge (#913'

  it('joué même si un parcours précédent a rougi, avant le relevé #894', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // Un pas peut suivre avant le relevé ; le pas se lit jusqu'au suivant (modèle de #871-b).
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: La seance facultative, sa case et son badge \(#913[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-seance-facultative.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/seance-facultative.md')
    expect(flux).toContain('sortie/seance-facultative.json')
  })
})
