/**
 * #861 — les constats purs du parcours E2E « emploi du temps au téléphone » (e2e/emploi-du-temps-telephone.mjs).
 * Un constat n'est vert que sur ce qui a été LU : une grille coupée, une fiche non ouverte, une carte qui sort de la
 * largeur ou un bouton hors de vue sont rouges.
 */
import { describe, expect, it } from 'vitest'
import {
  CALENDRIER_GRILLE, CALENDRIER_LISTE, CHOIX_ENTIER, CONSTATS_861, FENETRE_OUVERTE, FICHE_OUVERTE, TAILLES_861, VUE_GRILLE,
  VUE_LISTE, constater, lectureDeLaFenetre, lectureDeLaFiche, lectureDeLaVue, lectureDuCalendrier, lectureDuChoix, resume861,
} from '../../e2e/emploi-du-temps-telephone.mjs'

const VUE = { largeur: 390, hauteur: 844 }
const rect = (left, right, top = 100, bottom = 140) => ({ left, right, top, bottom, width: right - left, height: bottom - top })

describe('les tailles', () => {
  it('téléphone et 600 px en émulation mobile, grand écran sans', () => {
    expect(TAILLES_861.map((t) => [t.nom, t.width, t.mobile])).toEqual([['telephone', 390, true], ['etroit', 600, true], ['grand', 1920, false]])
  })
})

describe('lectureDeLaVue', () => {
  it('la liste seule, sans débordement', () => {
    expect(lectureDeLaVue({ grille: false, liste: true, largeurDocument: 390, largeurVue: 390 })).toBe(VUE_LISTE)
  })
  it('la grille seule, sans débordement', () => {
    expect(lectureDeLaVue({ grille: true, liste: false, largeurDocument: 1920, largeurVue: 1920 })).toBe(VUE_GRILLE)
  })
  it('la grille coupée à 600 px n’est pas la liste', () => {
    expect(lectureDeLaVue({ grille: true, liste: false, largeurDocument: 600, largeurVue: 600 })).not.toBe(VUE_LISTE)
  })
  it('un débordement en largeur est dit, avec ses mesures', () => {
    expect(lectureDeLaVue({ grille: false, liste: true, largeurDocument: 700, largeurVue: 390 })).toBe('liste seule, débordement 700 > 390')
  })
  it('les deux, ou aucune', () => {
    expect(lectureDeLaVue({ grille: true, liste: true, largeurDocument: 1, largeurVue: 1 })).toBe('grille visible, liste visible, sans débordement')
    expect(lectureDeLaVue({ grille: false, liste: false, largeurDocument: 1, largeurVue: 1 })).toBe('grille cachée, liste cachée, sans débordement')
  })
})

describe('lectureDeLaFiche', () => {
  it('la fiche de LA séance', () => expect(lectureDeLaFiche('/seances/12', 12)).toBe(FICHE_OUVERTE))
  it('restée sur l’emploi du temps (la fenêtre s’est ouverte à la place)', () => {
    expect(lectureDeLaFiche('/student/schedule', 12)).toBe('pas de fiche : adresse /student/schedule')
  })
  it('la fiche d’une autre séance n’est pas la bonne', () => expect(lectureDeLaFiche('/seances/13', 12)).not.toBe(FICHE_OUVERTE))
})

describe('lectureDuChoix', () => {
  const bouton = { ...rect(40, 350, 760, 800), couvert: false }
  it('carte, titre et bouton en place : entier', () => {
    expect(lectureDuChoix({ carte: rect(16, 374), titre: rect(41, 300), bouton }, VUE)).toBe(CHOIX_ENTIER)
  })
  it('coupée sur le bord gauche : la carte et le titre le disent', () => {
    const lu = lectureDuChoix({ carte: rect(-9, 399), titre: rect(-2, 250), bouton }, VUE)
    expect(lu).toContain('carte coupée (gauche -9, droite 399, largeur 390)')
    expect(lu).toContain('« Enregistrement de la séance » coupé (gauche -2, droite 250)')
  })
  it('le bouton sous le pli de la carte (il faudrait défiler) : rouge', () => {
    expect(lectureDuChoix({ carte: rect(16, 374), titre: rect(41, 300), bouton: rect(40, 350, 900, 940) }, VUE))
      .toBe('« Rejoindre le cours » hors de vue (haut 900, bas 940, fenêtre 844)')
  })
  it('le bouton recouvert : rouge, et dit', () => {
    expect(lectureDuChoix({ carte: rect(16, 374), titre: rect(41, 300), bouton: { ...bouton, couvert: true } }, VUE)).toContain('recouvert')
  })
  it('rien de lu : tout est absent', () => {
    expect(lectureDuChoix({ carte: null, titre: null, bouton: null }, VUE)).toBe(
      'carte coupée (absent, largeur 390) ; « Enregistrement de la séance » coupé (absent) ; « Rejoindre le cours » absent')
  })
})

describe('lectureDuCalendrier et lectureDeLaFenetre', () => {
  it('téléphone : la liste sans « Mois »', () => expect(lectureDuCalendrier({ grille: false, liste: true, boutonMois: false })).toBe(CALENDRIER_LISTE))
  it('grand : la grille avec « Mois »', () => expect(lectureDuCalendrier({ grille: true, liste: false, boutonMois: true })).toBe(CALENDRIER_GRILLE))
  it('la grille coupée au téléphone n’est pas la liste', () => {
    expect(lectureDuCalendrier({ grille: true, liste: false, boutonMois: true })).not.toBe(CALENDRIER_LISTE)
  })
  it('la liste mais « Mois » encore proposé : ni l’un ni l’autre', () => {
    expect(lectureDuCalendrier({ grille: false, liste: true, boutonMois: true })).toBe('grille cachée, liste visible, « Mois » proposé')
  })
  it('la fenêtre du grand écran', () => {
    expect(lectureDeLaFenetre(true)).toBe(FENETRE_OUVERTE)
    expect(lectureDeLaFenetre(false)).toBe('aucune fenêtre ouverte')
  })
})

describe('constater et resume861', () => {
  const lecturesVertes = (taille) => Object.fromEntries(CONSTATS_861.filter((c) => c.taille === taille).map((c) => [c.ou, c.attendu]))

  it('chaque taille a ses constats', () => {
    for (const t of TAILLES_861) expect(constater(t.nom, {}).length).toBeGreaterThan(0)
  })
  it('une lecture absente est rouge, « (non lu) »', () => {
    expect(constater('telephone', {}).every((c) => !c.vert && c.lu === '(non lu)')).toBe(true)
  })
  it('les lectures attendues sont vertes ; le bouton se lit « texte | dans la fenêtre »', () => {
    expect(constater('telephone', lecturesVertes('telephone')).every((c) => c.vert)).toBe(true)
    expect(constater('telephone', { ...lecturesVertes('telephone'), bouton: 'Rejoindre le cours | hors de la fenêtre (haut 900, bas 940, fenêtre 844)' })
      .find((c) => c.libelle.includes('arrivée, sans défiler')).vert).toBe(false)
  })
  it('vert seulement si les trois tailles sont jouées, sans échec, tous constats verts', () => {
    const resultats = TAILLES_861.map((t) => ({ taille: t.nom, echec: null, constats: constater(t.nom, lecturesVertes(t.nom)) }))
    expect(resume861(resultats).vert).toBe(true)
    expect(resume861(resultats.slice(0, 2)).vert).toBe(false)
    expect(resume861([{ ...resultats[0], echec: 'connexion refusée' }, ...resultats.slice(1)]).vert).toBe(false)
    expect(resume861(resultats).markdown).toContain('Verdict : VERT.')
  })
})
