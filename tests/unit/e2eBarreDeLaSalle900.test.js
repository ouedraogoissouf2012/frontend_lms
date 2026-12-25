/**
 * #900 — les constats purs du parcours E2E « la barre de la salle au téléphone » (e2e/barre-de-la-salle.mjs).
 * Un constat n'est vert que sur ce qui a été MESURÉ : un bouton hors de l'écran, au texte coupé, recouvert, trop petit
 * au téléphone, ou chevauchant l'autre, est rouge.
 */
import { describe, it, expect } from 'vitest'
import {
  AUCUN_CHEVAUCHEMENT, CIBLE_MIN_PX, LIBELLE_ARRETER, LISIBLE,
  constater, constatsBarre, lectureDuBouton, lectureDuChevauchement, lectureDuLibelle, resumeBarre,
} from '../../e2e/barre-de-la-salle.mjs'

const VUE = { largeur: 390, hauteur: 844 }
const rect = (left, right, top = 60, bottom = 108) => ({ left, right, top, bottom, width: right - left, height: bottom - top })
const mesure = (r, contenu = { largeur: 100, hauteur: 20 }, boite = { largeur: 120, hauteur: 30 }, couvert = false) => ({ rect: r, contenu, boite, couvert })
const TEL = { cible: CIBLE_MIN_PX }

describe('lectureDuBouton', () => {
  it('dans l’écran, texte entier, non recouvert, 48 px de haut : lisible', () => {
    expect(lectureDuBouton(mesure(rect(16, 190)), VUE, TEL)).toBe(LISIBLE)
  })
  it('sorti à droite de l’écran (le défaut de #900) : hors de l’écran', () => {
    expect(lectureDuBouton(mesure(rect(360, 400)), VUE, TEL)).toContain('hors de l’écran (gauche 360, droite 400, écran 390)')
  })
  it('texte plus large que sa boîte : texte coupé', () => {
    const m = mesure(rect(300, 345), { largeur: 140, hauteur: 40 }, { largeur: 45, hauteur: 48 })
    expect(lectureDuBouton(m, VUE, TEL)).toContain('texte coupé (contenu 140×40, boîte 45×48)')
  })
  it('texte plus haut que sa boîte : texte coupé', () => {
    const m = mesure(rect(16, 190), { largeur: 100, hauteur: 60 }, { largeur: 174, hauteur: 48 })
    expect(lectureDuBouton(m, VUE, TEL)).toContain('texte coupé')
  })
  it('recouvert en son centre : rouge', () => {
    expect(lectureDuBouton(mesure(rect(16, 190), undefined, undefined, true), VUE, TEL)).toBe('recouvert par un autre élément')
  })
  it('au téléphone, moins de 44 px de haut : cible trop petite ; au grand écran, pas exigé', () => {
    const petit = mesure(rect(16, 190, 60, 92))
    expect(lectureDuBouton(petit, VUE, TEL)).toBe('cible trop petite (174×32 < 44×44)')
    expect(lectureDuBouton(petit, VUE)).toBe(LISIBLE)
  })
  it('plusieurs défauts : tous listés', () => {
    const m = mesure(rect(360, 400, 60, 90), { largeur: 140, hauteur: 20 }, { largeur: 40, hauteur: 30 })
    expect(lectureDuBouton(m, VUE, TEL).split(' ; ')).toHaveLength(3)
  })
  it('absent ou de taille nulle : absent', () => {
    expect(lectureDuBouton(null, VUE, TEL)).toBe('absent')
    expect(lectureDuBouton(mesure(rect(10, 10)), VUE, TEL)).toBe('absent')
  })
})

describe('lectureDuChevauchement', () => {
  it('côte à côte : aucun', () => expect(lectureDuChevauchement(rect(16, 190), rect(198, 374))).toBe(AUCUN_CHEVAUCHEMENT))
  it('bord contre bord : aucun', () => expect(lectureDuChevauchement(rect(16, 190), rect(190, 374))).toBe(AUCUN_CHEVAUCHEMENT))
  it('l’un sur l’autre : chevauchement', () => expect(lectureDuChevauchement(rect(16, 200), rect(190, 374))).toBe('les deux boutons se chevauchent'))
  it('l’un sous l’autre, sans contact : aucun', () => expect(lectureDuChevauchement(rect(16, 374, 60, 108), rect(16, 374, 116, 164))).toBe(AUCUN_CHEVAUCHEMENT))
  it('mesure absente : rouge', () => expect(lectureDuChevauchement(null, rect(0, 1))).toBe('mesure absente'))
})

describe('constater et resumeBarre', () => {
  const vertes = { libelleArreter: LIBELLE_ARRETER, arreter: LISIBLE, quitter: LISIBLE, chevauchement: AUCUN_CHEVAUCHEMENT }
  it('tout mesuré comme attendu : vert, aux deux tailles', () => {
    for (const taille of ['grand', 'telephone']) expect(constater(constatsBarre(taille), vertes).every((c) => c.vert)).toBe(true)
  })
  it('le libellé : espaces normalisés ; absent : rouge', () => {
    expect(lectureDuLibelle(`  ${LIBELLE_ARRETER}\n`)).toBe(LIBELLE_ARRETER)
    expect(lectureDuLibelle('')).toBe('aucun libellé')
    const r = constater(constatsBarre('telephone'), { ...vertes, libelleArreter: 'Enregistrer le cours' })
    expect(r[0]).toMatchObject({ vert: false, lu: 'Enregistrer le cours' })
  })
  it('« Quitter » hors de l’écran : rouge, avec ce qui a été mesuré', () => {
    const r = constater(constatsBarre('telephone'), { ...vertes, quitter: 'hors de l’écran (gauche 360, droite 430, écran 390)' })
    expect(r[2].vert).toBe(false)
    expect(r[2].lu).toContain('droite 430')
  })
  it('rien de lu : aucun vert', () => expect(constater(constatsBarre('grand'), {}).some((c) => c.vert)).toBe(false))
  it('résumé : VERT seulement si tout est vert ; un échec du parcours est ROUGE avec sa raison', () => {
    const ok = (taille) => ({ taille, echec: null, constats: constater(constatsBarre(taille), vertes) })
    expect(resumeBarre([ok('grand'), ok('telephone')]).vert).toBe(true)
    const { vert, markdown } = resumeBarre([ok('grand'), { taille: 'telephone', echec: 'la salle ne s’est pas ouverte', constats: [] }])
    expect(vert).toBe(false)
    expect(markdown).toContain('- ROUGE : la salle ne s’est pas ouverte')
    expect(resumeBarre([]).vert).toBe(false)
  })
})
