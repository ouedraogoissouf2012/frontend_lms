/**
 * #913 (D1) — les constats purs du parcours E2E « l'ouverture d'un chapitre ne se perd jamais »
 * (e2e/ouverture-chapitre.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; une ouverture non écrite, un
 * temps écrit deux fois ou un temps absent du serveur sont rouges.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  BORNES_TEMPS, CONSTATS, LECTURE_SECONDES, constater, ouvertureSeule, resumeOuvertureChapitre, tempsRelu,
  tempsReluEgalAEcrit, uneSeuleEcritureDuTemps,
} from '../../e2e/ouverture-chapitre.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const OUVERTURE = [{ secondes: 0, statut: 200 }]
const APRES = {
  ouvertureBreve: OUVERTURE,
  ouvertureSuivante: OUVERTURE,
  masquage: { auMasquage: [{ secondes: 8, statut: 200 }], auPagehide: [] },
  tempsMasquage: { statut: 200, secondes: 8, ecrit: 8 },
  tempsFermeture: { statut: 200, secondes: 9 },
}
// Ce que dev fait le 26/12 : aucune écriture à l'affichage, rien au masquage ni à la fermeture de l'onglet.
const AVANT = {
  ouvertureBreve: [],
  ouvertureSuivante: [],
  masquage: { auMasquage: [], auPagehide: [] },
  // L'AVANT du 26/12 (run 51971106784) : les 6 s de A écrites sur B, rien au masquage.
  tempsMasquage: { statut: 200, secondes: 6, ecrit: null },
  tempsFermeture: { statut: 200, secondes: 0 },
}

describe('#913 (D1) — les juges', () => {
  it('ouverture : exactement une écriture de 0 s acceptée', () => {
    expect(ouvertureSeule(OUVERTURE)).toBe(true)
    expect(ouvertureSeule([])).toBe(false)
    expect(ouvertureSeule(undefined)).toBe(false)
    expect(ouvertureSeule([{ secondes: 0, statut: 200 }, { secondes: 0, statut: 200 }])).toBe(false)
    expect(ouvertureSeule([{ secondes: 0, statut: 422 }])).toBe(false)
    expect(ouvertureSeule([{ secondes: 0, statut: null }])).toBe(false)
    // Le temps du chapitre quitté compté au nouveau (défaut de dev) : rouge.
    expect(ouvertureSeule([{ secondes: 7, statut: 200 }])).toBe(false)
  })

  it('masquage : une seule écriture du temps lu, rien au pagehide ; aucune écriture est rouge', () => {
    expect(uneSeuleEcritureDuTemps(APRES.masquage)).toBe(true)
    expect(uneSeuleEcritureDuTemps(AVANT.masquage)).toBe(false)
    expect(uneSeuleEcritureDuTemps({ auMasquage: [{ secondes: 8, statut: 200 }], auPagehide: [{ secondes: 8, statut: 200 }] })).toBe(false)
    expect(uneSeuleEcritureDuTemps({ auMasquage: [{ secondes: 8, statut: 200 }, { secondes: 8, statut: 200 }], auPagehide: [] })).toBe(false)
    expect(uneSeuleEcritureDuTemps({ auMasquage: [{ secondes: 2, statut: 200 }], auPagehide: [] })).toBe(false)
    expect(uneSeuleEcritureDuTemps({ auMasquage: [{ secondes: 8, statut: 500 }], auPagehide: [] })).toBe(false)
    expect(uneSeuleEcritureDuTemps({ auMasquage: [{ secondes: 8, statut: 200 }] })).toBe(false)
    expect(uneSeuleEcritureDuTemps(undefined)).toBe(false)
  })

  it('temps relu : 200 et dans les bornes de la lecture', () => {
    expect(BORNES_TEMPS).toEqual({ min: LECTURE_SECONDES - 2, max: 30 })
    expect(tempsRelu({ statut: 200, secondes: BORNES_TEMPS.min })).toBe(true)
    expect(tempsRelu({ statut: 200, secondes: BORNES_TEMPS.max })).toBe(true)
    expect(tempsRelu({ statut: 200, secondes: 0 })).toBe(false)
    expect(tempsRelu({ statut: 200, secondes: BORNES_TEMPS.max + 1 })).toBe(false)
    expect(tempsRelu({ statut: 403, secondes: 8 })).toBe(false)
    expect(tempsRelu({ statut: 200 })).toBe(false)
    expect(tempsRelu(undefined)).toBe(false)
  })

  it('temps du chapitre masqué : celui écrit au masquage, pas un temps compté ailleurs', () => {
    expect(tempsReluEgalAEcrit({ statut: 200, secondes: 8, ecrit: 8 })).toBe(true)
    // Le défaut de dev : le temps de A compté à B, aucune écriture au masquage.
    expect(tempsReluEgalAEcrit({ statut: 200, secondes: 6, ecrit: null })).toBe(false)
    expect(tempsReluEgalAEcrit({ statut: 200, secondes: 14, ecrit: 8 })).toBe(false)
    expect(tempsReluEgalAEcrit({ statut: 200, secondes: 8 })).toBe(false)
    expect(tempsReluEgalAEcrit({ statut: 200, secondes: 2, ecrit: 2 })).toBe(false)
  })
})

describe('#913 (D1) — les constats et le résumé', () => {
  it('après : tout est vert', () => {
    const constats = constater(APRES)
    expect(constats).toHaveLength(CONSTATS.length)
    expect(constats.every((c) => c.vert)).toBe(true)
    expect(resumeOuvertureChapitre([{ taille: 'grand', echec: null, constats }]).vert).toBe(true)
  })

  it('avant (dev du 26/12) : chaque constat est rouge', () => {
    const constats = constater(AVANT)
    expect(constats.map((c) => c.vert)).toEqual(CONSTATS.map(() => false))
  })

  it('rien de lu n’est jamais vert, et le dit', () => {
    const constats = constater({})
    expect(constats.every((c) => !c.vert && c.lu === 'rien de lu')).toBe(true)
    expect(resumeOuvertureChapitre([]).vert).toBe(false)
    expect(resumeOuvertureChapitre([{ taille: 'grand', echec: null, constats: [] }]).vert).toBe(false)
  })

  it('un échec du parcours est rouge, et dit', () => {
    const echec = resumeOuvertureChapitre([{ taille: 'grand', echec: 'le chapitre A n’est pas affiché', constats: constater(APRES) }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : le chapitre A n’est pas affiché')
  })
})

describe('#913 (D1) — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: L ouverture d un chapitre ne se perd jamais (#913 D1'

  it('joué même si un parcours précédent a rougi, avant le relevé #894', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // Un pas peut suivre avant le relevé ; le pas se lit jusqu'au suivant (modèle de #871-b).
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: L ouverture d un chapitre ne se perd jamais \(#913 D1[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-ouverture-chapitre.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/ouverture-chapitre.md')
    expect(flux).toContain('sortie/ouverture-chapitre.json')
  })
})
