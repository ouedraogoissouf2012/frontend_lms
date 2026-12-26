/**
 * #871-c — les constats purs du parcours E2E « Nouvelle séance commence par la classe ; « Sans classe » n'est qu'un
 * choix explicite » (e2e/classe-d-abord.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; un filtre qui
 * ne retire rien est rouge ; une séance envoyée sans classe choisie est rouge.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CONSTATS, REFUS_CLASSE, constater, matieresDeLaClasse, resumeClasseDAbord, sansClasseChoisi } from '../../e2e/classe-d-abord.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
// Le jeu : 6e A E2E (11) enseigne Mathématiques (5) et Français (6) ; 5e B E2E (12) SVT (7) et Mathématiques.
const CATALOGUE = [
  { id: 5, classes: [{ id: 11 }, { id: 12 }] },
  { id: 6, classes: [{ id: 11 }] },
  { id: 7, classes: [{ id: 12 }] },
]
const RESPONSABLE = 'Enseignant responsable Sans classe, aucun enseignant n’est désigné : la séance restera à la gestion.'
const APRES = {
  ordre: ['Classe', 'Matière', 'Enseignant responsable', 'Titre', 'Type', 'Début', 'Fin (facultative)'],
  classeActive: true,
  classeParDefaut: 'Choisir une classe',
  refus: REFUS_CLASSE,
  matieresDeLaClasse: { classe: 11, offertes: [6, 5], catalogue: CATALOGUE },
  sansClasse: { offertes: [5, 6, 7], catalogue: CATALOGUE, responsable: RESPONSABLE },
  envois: 0,
}
// Ce que dev affiche : la matière d'abord, la classe éteinte et « Sans classe » d'office ; « Créer la séance » envoie
// la séance sans classe jamais choisie (coupée par le parcours) ; la classe ne filtre rien.
const AVANT = {
  ordre: ['Matière', 'Classe', 'Enseignant responsable', 'Titre', 'Type', 'Début', 'Fin (facultative)'],
  classeActive: false,
  classeParDefaut: 'Sans classe (aucun élève ne la verra)',
  refus: null,
  matieresDeLaClasse: { classe: 11, offertes: [5, 6, 7], catalogue: CATALOGUE },
  envois: 1,
}

describe('#871-c — les constats du parcours', () => {
  it('l’écran attendu : tout est vert', () => {
    expect(constater(APRES).every((c) => c.vert)).toBe(true)
    expect(constater(APRES)).toHaveLength(CONSTATS.length)
  })

  it('l’écran de dev : chaque constat est rouge', () => {
    const rouges = constater(AVANT).filter((c) => !c.vert)
    expect(rouges).toHaveLength(CONSTATS.length)
  })

  it('rien de lu n’est jamais vert, et le dit', () => {
    const vide = constater({})
    expect(vide.every((c) => !c.vert)).toBe(true)
    expect(vide.every((c) => c.lu === 'rien de lu')).toBe(true)
  })

  it('les matières de la classe : exactement celles de son programme, et moins que toutes', () => {
    expect(matieresDeLaClasse({ classe: 12, offertes: [7, 5], catalogue: CATALOGUE })).toBe(true)
    expect(matieresDeLaClasse({ classe: 11, offertes: [5], catalogue: CATALOGUE })).toBe(false)
    expect(matieresDeLaClasse({ classe: 11, offertes: [5, 6, 7], catalogue: CATALOGUE })).toBe(false)
    // Une classe que toutes les matières ont : le filtre ne se verrait pas.
    expect(matieresDeLaClasse({ classe: 11, offertes: [5, 6], catalogue: CATALOGUE.slice(0, 2) })).toBe(false)
    expect(matieresDeLaClasse({ classe: 99, offertes: [], catalogue: CATALOGUE })).toBe(false)
    expect(matieresDeLaClasse({ classe: 11, offertes: [5, 6] })).toBe(false)
  })

  it('« Sans classe » : toutes les matières ET le responsable qui le dit', () => {
    expect(sansClasseChoisi({ offertes: [5, 6, 7], catalogue: CATALOGUE, responsable: RESPONSABLE })).toBe(true)
    expect(sansClasseChoisi({ offertes: [5, 6], catalogue: CATALOGUE, responsable: RESPONSABLE })).toBe(false)
    expect(sansClasseChoisi({ offertes: [5, 6, 7], catalogue: CATALOGUE, responsable: 'Choisissez la classe et la matière.' })).toBe(false)
    expect(sansClasseChoisi({ offertes: [], catalogue: [], responsable: RESPONSABLE })).toBe(false)
  })

  it('un refus voisin, ou une séance envoyée, est rouge', () => {
    const lu = constater({ ...APRES, refus: 'Choisissez la matière de la séance.', envois: 1 })
    expect(lu.filter((c) => !c.vert).map((c) => c.lu)).toEqual(['Choisissez la matière de la séance.', '1'])
  })

  it('le résumé : un échec de parcours, ou aucun résultat, est rouge', () => {
    const vert = resumeClasseDAbord([{ taille: 'grand', constats: constater(APRES) }])
    expect(vert.vert).toBe(true)
    expect(vert.markdown).toContain('Verdict : VERT')
    const echec = resumeClasseDAbord([{ taille: 'grand', echec: 'connexion refusée : x', constats: constater(APRES) }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : connexion refusée')
    expect(resumeClasseDAbord([]).vert).toBe(false)
  })
})

describe('#871-c — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Nouvelle seance commence par la classe (#871-c'

  it('joué même si un parcours précédent a rougi, avant le relevé #894', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // #869 : un pas peut suivre avant le relevé, qui reste le dernier ; le pas se lit jusqu'au suivant.
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: Nouvelle seance commence par la classe \(#871-c[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-classe-d-abord.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/classe-d-abord.md')
    expect(flux).toContain('sortie/classe-d-abord.json')
  })
})
