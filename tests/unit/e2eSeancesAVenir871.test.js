/**
 * #871 — les constats purs du parcours E2E « les séances et les visios à venir se retrouvent »
 * (e2e/seances-a-venir.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; « derniers » est toujours rouge,
 * puisque le serveur lit d'aujourd'hui à aujourd'hui + N jours.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CONSTATS, bornesAffichees, constater, optionsJustes, resumeSeancesAVenir } from '../../e2e/seances-a-venir.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const CONTEXTE = { visio: 42, creee: 77 }
const APRES = {
  seancesCarte: 'visible',
  seancesChoix: 'À venir : 30 prochains jours',
  seancesOptions: ['Aujourd’hui', 'À venir : 7 prochains jours', 'À venir : 30 prochains jours'],
  seancesBornes: { attendus: ['25 décembre 2026', '24 janvier 2027'], texte: 'Séances du 25 décembre 2026 au 24 janvier 2027' },
  seancesNoms: ['Dates des séances', 'Enseignant', 'Période de formation'],
  creeeMasquee: '/seances/77',
  visioCarte: 'visible',
  visioOptions: ['Aujourd’hui', 'À venir : 7 prochains jours'],
  visioBornes: { attendus: ['25 décembre 2026', '1 janvier 2027'], texte: 'Visios du 25 décembre 2026 au 1 janvier 2027' },
  visioVide: '/admin/seances',
  detailsSouris: '/seances/42',
  detailsClavier: '/seances/42',
}
// Ce que dev affiche le 22/12 : la liste vidée par la période, « N derniers jours », « Détails » sans effet.
const AVANT = {
  seancesCarte: 'absente : Aucune séance trouvée Aucune séance ne correspond aux critères sélectionnés',
  seancesChoix: '30 derniers jours',
  seancesOptions: ['7 derniers jours', '30 derniers jours'],
  seancesBornes: { attendus: ['25 décembre 2026', '24 janvier 2027'], texte: 'Période 30 derniers jours' },
  seancesNoms: ['Période', 'Enseignant', 'Période'],
  creeeMasquee: 'aucun lien « Ouvrir la séance »',
  visioCarte: 'visible',
  visioOptions: ['Aujourd\'hui', '7 derniers jours'],
  visioBornes: { attendus: ['25 décembre 2026', '1 janvier 2027'], texte: 'Période Aujourd\'hui' },
  visioVide: 'aucun lien',
  detailsSouris: '/admin/visioconferences',
  detailsClavier: '/admin/visioconferences',
}

describe('#871 — les constats du parcours', () => {
  it('l’écran corrigé est vert partout', () => {
    expect(constater(APRES, CONTEXTE).filter((c) => !c.vert)).toEqual([])
  })

  it('l’écran de dev est rouge là où la recette l’a vu, et seulement là', () => {
    const rouges = constater(AVANT, CONTEXTE).filter((c) => !c.vert).map((c) => c.libelle)
    expect(rouges).toHaveLength(CONSTATS.length - 1)
    expect(rouges.some((l) => l.includes('la visio de demain paraît'))).toBe(false)
    expect(rouges[0]).toContain('le TP de demain paraît')
  })

  it('rien de lu n’est jamais vert, et le rouge dit ce qui a été lu', () => {
    const constats = constater({}, CONTEXTE)
    expect(constats.every((c) => !c.vert && c.lu === 'rien de lu')).toBe(true)
    expect(constater(AVANT, CONTEXTE)[1].lu).toBe('30 derniers jours')
  })

  it('« derniers » est rouge même à côté de « prochains jours » ; « Aujourd’hui » est exigé', () => {
    expect(optionsJustes(['Aujourd’hui', '7 prochains jours'])).toBe(true)
    expect(optionsJustes(['Aujourd\'hui', '7 prochains jours'])).toBe(true)
    expect(optionsJustes(['Aujourd’hui', '7 prochains jours', '30 derniers jours'])).toBe(false)
    expect(optionsJustes(['7 prochains jours'])).toBe(false)
    expect(optionsJustes([])).toBe(false)
  })

  it('les bornes : les deux dates du serveur, lues dans la barre ; une date sans l’autre est rouge', () => {
    expect(bornesAffichees({ attendus: ['1 mars 2027', '8 mars 2027'], texte: 'du 1 mars 2027 au 8 mars 2027' })).toBe(true)
    expect(bornesAffichees({ attendus: ['1 mars 2027', '8 mars 2027'], texte: 'du 1 mars 2027' })).toBe(false)
    expect(bornesAffichees({ attendus: [null, null], texte: 'null' })).toBe(false)
    expect(bornesAffichees({ attendus: [], texte: '' })).toBe(false)
  })

  it('« Détails » et le lien de la séance créée visent CETTE séance', () => {
    const autre = constater({ ...APRES, detailsSouris: '/seances/43', creeeMasquee: '/seances/78' }, CONTEXTE).filter((c) => !c.vert)
    expect(autre.map((c) => c.libelle)).toEqual([CONSTATS[5].libelle, CONSTATS[10].libelle])
  })

  it('le résumé : un échec du parcours est rouge avec sa raison ; sans résultat, rien n’est vert', () => {
    expect(resumeSeancesAVenir([{ taille: 'grand', echec: null, constats: constater(APRES, CONTEXTE) }]).vert).toBe(true)
    const echec = resumeSeancesAVenir([{ taille: 'grand', echec: 'connexion refusée', constats: constater(APRES, CONTEXTE) }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : connexion refusée')
    expect(resumeSeancesAVenir([]).vert).toBe(false)
  })
})

describe('#871 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Les seances et les visios a venir se retrouvent (#871'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; la marque retirée même rouge', () => {
    const etape = flux.slice(flux.indexOf(NOM), flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux.indexOf(NOM)).toBeGreaterThan(-1)
    expect(etape).toMatch(/^- name: Les seances et les visios a venir se retrouvent \(#871[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-seances-a-venir.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/seances-a-venir-prepare.json" "$PWD/sortie" || rc=$?')
    expect(etape).toMatch(/seances-a-venir-prepare\.json" defaire\n\s+exit "\$rc"/)
    expect(flux).toContain('cat sortie/seances-a-venir.md')
    expect(flux).toContain('sortie/seances-a-venir.json')
    expect(flux).toContain('sortie/seances-a-venir-prepare.json')
  })
})
