/**
 * #857 — les constats purs du parcours E2E « démarrer la visio sans défiler » (e2e/visio-sans-defiler.mjs).
 * Un constat n'est vert que sur ce qui a été LU : un élément hors de la fenêtre, absent, ou un motif non lu est rouge.
 */
import { describe, it, expect } from 'vitest'
import {
  AUCUNE_SALLE, AUCUN_MOTIF, CONSTATS_SANS_DEFILER, DEMARRAGE, ETAT_EN_DIRECT, OUVERTURE, SALLE_AU_PREMIER_PLAN,
  lectureDesEtats,
  constater, dansLaFenetre, lectureDeLaSalle, lectureDesAppels, lectureDuMotif, lectureEnVue, position, resumeSansDefiler,
} from '../../e2e/visio-sans-defiler.mjs'

const VUE = { largeur: 390, hauteur: 844 }
const rect = (top, bottom, left = 10, right = 300) => ({ top, bottom, left, right, width: right - left, height: bottom - top })

describe('dansLaFenetre — entièrement visible, sans défilement', () => {
  it('dedans : vrai', () => expect(dansLaFenetre(rect(100, 140), VUE)).toBe(true))
  it('sous le bas de la fenêtre (il faudrait défiler) : faux', () => expect(dansLaFenetre(rect(900, 940), VUE)).toBe(false))
  it('à cheval sur le bas : faux', () => expect(dansLaFenetre(rect(820, 860), VUE)).toBe(false))
  it('au-dessus du haut : faux', () => expect(dansLaFenetre(rect(-50, 20), VUE)).toBe(false))
  it('plus large que la fenêtre : faux', () => expect(dansLaFenetre(rect(10, 40, 0, 500), VUE)).toBe(false))
  it('absent ou de taille nulle : faux', () => {
    expect(dansLaFenetre(null, VUE)).toBe(false)
    expect(dansLaFenetre(rect(10, 10), VUE)).toBe(false)
  })
  it('dans les bords mais recouvert à son centre (barre de navigation fixe) : faux, et dit « recouvert »', () => {
    const sousLaBarre = { ...rect(795, 835), couvert: true }
    expect(dansLaFenetre(sousLaBarre, VUE)).toBe(false)
    expect(position(sousLaBarre, VUE)).toBe('recouvert par un autre élément (haut 795, bas 835, fenêtre 844)')
    expect(dansLaFenetre({ ...rect(100, 140), couvert: false }, VUE)).toBe(true)
  })
  it('position dit les bords lus quand c’est hors de la fenêtre', () => {
    expect(position(rect(900, 940), VUE)).toBe('hors de la fenêtre (haut 900, bas 940, fenêtre 844)')
    expect(position(null, VUE)).toBe('absent')
  })
})

describe('les lectures', () => {
  it('lectureEnVue : le texte du bouton, normalisé, et sa place', () => {
    expect(lectureEnVue(`  ${DEMARRAGE}\n`, rect(100, 140), VUE)).toBe(`${DEMARRAGE} | dans la fenêtre`)
  })
  it('lectureDeLaSalle : au premier plan, ou absente, ou hors de vue', () => {
    expect(lectureDeLaSalle(rect(0, 844, 0, 390), VUE)).toBe(SALLE_AU_PREMIER_PLAN)
    expect(lectureDeLaSalle(null, VUE)).toBe(AUCUNE_SALLE)
    expect(lectureDeLaSalle(rect(900, 1200), VUE)).toContain('hors de la fenêtre')
  })
  it('lectureDuMotif : un texte vide est « aucun motif »', () => {
    expect(lectureDuMotif('', null, VUE)).toBe(AUCUN_MOTIF)
    expect(lectureDuMotif(' Réseau  indisponible ', rect(100, 120), VUE)).toBe('motif lu « Réseau indisponible » | dans la fenêtre')
  })
  it('lectureDesAppels : un appel jamais parti se dit « absent »', () => {
    expect(lectureDesAppels({ start: 200, join: 200 })).toBe('start 200, join 200')
    expect(lectureDesAppels({ start: 200, join: null })).toBe('start 200, join absent')
  })
})

const LECTURES_VERTES = {
  attente: `${DEMARRAGE} | dans la fenêtre`,
  appels: 'start 200, join 200',
  salle: SALLE_AU_PREMIER_PLAN,
  echec: 'motif lu « Réseau indisponible » | dans la fenêtre',
  apprenantEchec: 'motif lu « Réseau indisponible » | dans la fenêtre',
  apprenantAttente: `${OUVERTURE} | dans la fenêtre`,
  apprenantSalle: SALLE_AU_PREMIER_PLAN,
  apprenantEtat: ETAT_EN_DIRECT,
}

describe('constater', () => {
  it('toutes les lectures attendues : tout est vert', () => {
    expect(constater(LECTURES_VERTES).every((c) => c.vert)).toBe(true)
    expect(constater(LECTURES_VERTES)).toHaveLength(CONSTATS_SANS_DEFILER.length)
  })

  it('l’écran d’avant #857 : aucune salle, pas de join, l’ancien libellé, aucun motif à côté du bouton', () => {
    const avant = constater({
      attente: 'Démarrage... | dans la fenêtre', appels: 'start 200, join absent', salle: AUCUNE_SALLE,
      echec: AUCUN_MOTIF, apprenantEchec: AUCUN_MOTIF, apprenantAttente: 'Validation en cours... | dans la fenêtre',
      apprenantSalle: SALLE_AU_PREMIER_PLAN, apprenantEtat: ETAT_EN_DIRECT,
    })
    const rouges = avant.filter((c) => !c.vert).map((c) => c.libelle)
    expect(rouges).toHaveLength(6)
    expect(avant.find((c) => c.libelle.startsWith('apprenant : « Rejoindre')).vert).toBe(true)
  })

  it('un motif hors de la fenêtre est rouge, et une lecture manquante aussi', () => {
    const c = constater({ ...LECTURES_VERTES, echec: 'motif lu « x » | hors de la fenêtre (haut 900, bas 920, fenêtre 844)', salle: undefined })
    expect(c.find((x) => x.libelle.startsWith('entrée en échec')).vert).toBe(false)
    expect(c.find((x) => x.libelle.includes('la salle au premier plan, sans défiler')).vert).toBe(false)
  })
})

describe('resumeSansDefiler', () => {
  const constats = constater(LECTURES_VERTES)
  it('vert seulement si chaque taille est lue et verte', () => {
    expect(resumeSansDefiler([{ taille: 'grand', echec: null, constats }, { taille: 'telephone', echec: null, constats }]).vert).toBe(true)
  })
  it('un échec du parcours, une taille sans constat ou aucun résultat : rouge', () => {
    expect(resumeSansDefiler([{ taille: 'grand', echec: 'connexion refusée', constats }]).markdown).toContain('ROUGE : connexion refusée')
    expect(resumeSansDefiler([{ taille: 'grand', echec: 'x', constats }]).vert).toBe(false)
    expect(resumeSansDefiler([{ taille: 'grand', echec: null, constats: [] }]).vert).toBe(false)
    expect(resumeSansDefiler([]).vert).toBe(false)
  })
})

describe('#889 — un seul état de la visio sur la fiche', () => {
  it('lectureDesEtats : les états lus, dans leur ordre, ou « aucun état lu »', () => {
    expect(lectureDesEtats('… COURS EN DIRECT …')).toBe(ETAT_EN_DIRECT)
    expect(lectureDesEtats('La visio ouvrira 15 minutes avant le cours\n … COURS  EN DIRECT'))
      .toBe('La visio ouvrira 15 minutes avant le cours + COURS EN DIRECT')
    expect(lectureDesEtats('')).toBe('aucun état lu')
  })

  it('les deux états ensemble (l’écran d’avant #889) : rouge ; aucun état lu : rouge', () => {
    const constat = (lu) => constater({ ...LECTURES_VERTES, apprenantEtat: lu }).find((c) => c.libelle.includes('#889'))
    expect(constat(ETAT_EN_DIRECT).vert).toBe(true)
    expect(constat('La visio ouvrira 15 minutes avant le cours + COURS EN DIRECT').vert).toBe(false)
    expect(constat('aucun état lu').vert).toBe(false)
  })
})
