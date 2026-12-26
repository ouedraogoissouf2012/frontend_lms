/**
 * #843 — les verdicts PURS du parcours E2E des pages d'accès (e2e/pages-acces.mjs) : chacun vu VERT sur une mesure de
 * l'interface d'avant #801 (carte blanche centrée sur un dégradé) et ROUGE sur celle de #801 (FormPage publique : le
 * titre dans un bandeau, le corps sur le fond du thème, des libellés gris illisibles en sombre).
 */
import { describe, expect, it } from 'vitest'
import {
  BLANC, CONTRASTE_TEXTE_MIN, PAGES_ACCES, SCHEMAS,
  contrasteDuTexte, controlerLaMiseEnPage, controlerLesContrastes, melanger, nomDeCapture, resumeMarkdown,
} from '../../e2e/pages-acces.mjs'

const CONNEXION = PAGES_ACCES[0]
const ACTIVATION = PAGES_ACCES.find((p) => p.id === 'activation')
// Une carte max-w-md (448px) centrée dans 1920px, sur le dégradé : l'interface d'avant.
const AVANT_801 = { carte: { fond: BLANC, largeur: 448, gauche: 736, droite: 1184, contientFormulaire: true }, degrade: true, fenetre: 1920 }

describe('#843 — les pages mesurées et leurs noms', () => {
  // #847 (décision du user, 14/12 ; modification DÉCLARÉE de ce test figé) : /ouvrir-une-ecole quitte la carte pour la
  // maquette « Proposition 2 », mesurée par e2e/parcours-ouvrir-une-ecole.mjs.
  // #864 (C02, modification DÉCLARÉE de ce test figé) : « Activer mon compte » rejoint les pages d'accès à carte.
  it('les 4 pages d’accès à carte, l’activation sur un jeton invalide et sans formulaire', () => {
    expect(PAGES_ACCES.map((p) => p.chemin)).toEqual(['/login', '/forgot-password', '/activer-mon-compte', '/activation/jeton-e2e-843-invalide'])
    expect(PAGES_ACCES.map((p) => p.formulaire)).toEqual([true, true, true, false])
  })

  it('les deux thèmes du système ; une capture par page, thème et taille', () => {
    expect(SCHEMAS.map((s) => [s.nom, s.colorScheme])).toEqual([['clair', 'light'], ['sombre', 'dark']])
    expect(nomDeCapture(CONNEXION, 'sombre', 'telephone')).toBe('pages-acces/connexion_sombre_telephone.png')
  })
})

describe('#843 (a) — controlerLaMiseEnPage', () => {
  it('vert : la carte blanche d’avant, centrée, sur le dégradé', () => {
    expect(controlerLaMiseEnPage(AVANT_801, CONNEXION, 'grand')).toBeNull()
  })

  it('vert au téléphone : la carte prend la largeur de l’écran, le centrage n’est pas jugé', () => {
    expect(controlerLaMiseEnPage({ ...AVANT_801, carte: { ...AVANT_801.carte, largeur: 390, gauche: 0, droite: 390 }, fenetre: 390 }, CONNEXION, 'telephone')).toBeNull()
  })

  it('vert : l’activation (lien mort) n’a pas de formulaire à contenir', () => {
    expect(controlerLaMiseEnPage({ ...AVANT_801, carte: { ...AVANT_801.carte, contientFormulaire: false } }, ACTIVATION, 'grand')).toBeNull()
  })

  it('rouge : FormPage publique (#801) — le titre dans un bandeau bleu, pleine largeur, sans dégradé', () => {
    const defaut = controlerLaMiseEnPage({ carte: { fond: 'rgb(37, 99, 235)', largeur: 1600, gauche: 160, droite: 1760, contientFormulaire: false }, degrade: false, fenetre: 1920 }, CONNEXION, 'grand')
    expect(defaut).toBe('le titre est posé sur un fond rgb(37, 99, 235), pas sur une carte blanche ; aucun dégradé derrière la carte ; '
      + 'carte large de 1600px (28rem au plus) ; le formulaire n’est pas dans la carte')
  })

  it('rouge : aucune carte, ou une carte décentrée', () => {
    expect(controlerLaMiseEnPage({ carte: null, degrade: false, fenetre: 1920 }, CONNEXION, 'grand')).toContain('pas de carte')
    expect(controlerLaMiseEnPage({ ...AVANT_801, carte: { ...AVANT_801.carte, gauche: 100, droite: 548 } }, CONNEXION, 'grand'))
      .toBe('carte non centrée (100px à gauche, 1372px à droite)')
  })
})

describe('#843 (b) — le contraste de chaque texte', () => {
  it('un texte semi-transparent est posé sur son fond avant d’être mesuré', () => {
    expect(melanger({ r: 0, g: 0, b: 0, a: 0.5 }, { r: 255, g: 255, b: 255 })).toEqual({ r: 128, g: 128, b: 128, a: 1 })
  })

  it('le rapport WCAG, arrondi au centième ; null sans fond opaque lu', () => {
    expect(contrasteDuTexte({ couleur: 'rgb(0, 0, 0)', fond: BLANC })).toBe(21)
    expect(contrasteDuTexte({ couleur: 'rgb(55, 65, 81)', fond: BLANC })).toBeGreaterThan(CONTRASTE_TEXTE_MIN) // gray-700
    expect(contrasteDuTexte({ couleur: 'rgb(0, 0, 0)', fond: 'rgba(0, 0, 0, 0.5)' })).toBeNull()
    expect(contrasteDuTexte({ couleur: 'rgb(0, 0, 0)', fond: null })).toBeNull()
  })

  it('vert : les libellés gris sur la carte blanche ; le pire est relevé', () => {
    const r = controlerLesContrastes([
      { texte: 'Nom d’utilisateur', couleur: 'rgb(55, 65, 81)', fond: BLANC, surDegrade: false },
      { texte: 'Ce n’est qu’un souhait', couleur: 'rgb(107, 114, 128)', fond: BLANC, surDegrade: false },
    ])
    expect(r.defaut).toBeNull()
    expect(r.pire.texte).toBe('Ce n’est qu’un souhait')
    expect(r.pire.rapport).toBeGreaterThanOrEqual(CONTRASTE_TEXTE_MIN)
  })

  it('rouge : le libellé gris-700 sur le fond sombre du thème (la capture du user)', () => {
    const r = controlerLesContrastes([{ texte: 'Votre nom', couleur: 'rgb(55, 65, 81)', fond: 'rgb(17, 24, 39)', surDegrade: false }])
    expect(r.defaut).toMatch(/^1 texte\(s\) sous 4,5:1 : « Votre nom » 1\.\d+:1 \(rgb\(55, 65, 81\) sur rgb\(17, 24, 39\)\)$/)
  })

  it('rouge : un texte posé sur un dégradé n’est pas réputé lisible', () => {
    const r = controlerLesContrastes([{ texte: 'LMS', couleur: BLANC, fond: null, surDegrade: true }])
    expect(r.defaut).toBe('1 texte(s) sur un dégradé ou un fond illisible, contraste non mesurable : « LMS »')
  })

  it('rouge : aucun texte lu', () => {
    expect(controlerLesContrastes([]).defaut).toBe('aucun texte lu sur la page')
  })
})

describe('#843 — le résumé', () => {
  it('compte les rouges et liste les captures', () => {
    const md = resumeMarkdown([{ controle: 'a', verdict: 'VERT', defaut: null }, { controle: 'b', verdict: 'ROUGE', defaut: 'x', mesure: 'm' }], ['pages-acces/connexion_clair_grand.png'])
    expect(md).toContain('2 contrôles, 1 ROUGE')
    expect(md).toContain('| b | ROUGE | x | m |')
    expect(md).toContain('- pages-acces/connexion_clair_grand.png')
  })
})
