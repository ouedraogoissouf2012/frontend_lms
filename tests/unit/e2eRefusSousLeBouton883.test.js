/**
 * #883 — les constats purs du parcours E2E « refus d'entrée sous le bouton » (e2e/refus-sous-le-bouton.mjs).
 * Un constat n'est vert que sur ce qui a été LU : une fenêtre fermée, un motif absent ou un toast affiché est rouge.
 */
import { describe, it, expect } from 'vitest'
import {
  AUCUN_MOTIF, AUCUN_TOAST, FENETRE_FERMEE, FENETRE_OUVERTE, FICHE_OUVERTE, FICHE_RELUE, SEANCE_RELUE,
  constater, constatsRefus, lectureDeLaFenetre, lectureDeLaFiche, lectureDeLaFicheRelue, lectureDeLaSeance,
  lectureDesToasts, lectureDuMotif, resumeRefus,
} from '../../e2e/refus-sous-le-bouton.mjs'

const MOTIF = 'Connexion à la visio impossible. Vérifiez votre réseau.'
const lecturesVertes = {
  grand: { fenetre: FENETRE_OUVERTE, motif: lectureDuMotif(MOTIF), toast: AUCUN_TOAST, seance: SEANCE_RELUE },
  telephone: { fiche: FICHE_OUVERTE, motif: lectureDuMotif(MOTIF), toast: AUCUN_TOAST, seance: FICHE_RELUE },
}

describe('lectures', () => {
  it('la fenêtre : ouverte ou fermée', () => {
    expect(lectureDeLaFenetre(true)).toBe(FENETRE_OUVERTE)
    expect(lectureDeLaFenetre(false)).toBe(FENETRE_FERMEE)
  })
  it('le motif : lu avec son texte, ou absent (vide, espaces)', () => {
    expect(lectureDuMotif(`  ${MOTIF}\n`)).toBe(`motif lu « ${MOTIF} »`)
    expect(lectureDuMotif('')).toBe(AUCUN_MOTIF)
    expect(lectureDuMotif(' \n ')).toBe(AUCUN_MOTIF)
    expect(lectureDuMotif(undefined)).toBe(AUCUN_MOTIF)
  })
  it('les toasts : aucun, ou leurs textes', () => {
    expect(lectureDesToasts([])).toBe(AUCUN_TOAST)
    expect(lectureDesToasts(['', '  '])).toBe(AUCUN_TOAST)
    expect(lectureDesToasts(['Erreur lors de la connexion a la visio', 'Autre'])).toBe('toast : Erreur lors de la connexion a la visio | Autre')
  })
  it('#906 — la séance relue : « Rejoindre la visio » proposé, plus aucun « Démarrer… »', () => {
    expect(lectureDeLaSeance(['Rejoindre la visio', 'Terminer la visio', 'Voir participants'])).toBe(SEANCE_RELUE)
    expect(lectureDeLaSeance(['Démarrer la visio', 'Voir participants'])).toBe('boutons : Démarrer la visio | Voir participants')
    expect(lectureDeLaSeance(['Rejoindre la visio', 'Démarrer la visio'])).not.toBe(SEANCE_RELUE)
    expect(lectureDeLaSeance([])).toBe('boutons : (aucun)')
  })
  it('#906 — la fiche relue : « Rejoindre le cours » proposé, plus « Démarrer le cours »', () => {
    expect(lectureDeLaFicheRelue(['Rejoindre le cours', 'Voir les participants'])).toBe(FICHE_RELUE)
    expect(lectureDeLaFicheRelue(['Démarrer le cours'])).toBe('boutons : Démarrer le cours')
    expect(lectureDeLaFicheRelue(['Rejoindre le cours', 'Démarrer le cours'])).not.toBe(FICHE_RELUE)
    expect(lectureDeLaFicheRelue(['Rejoindre la visio'])).not.toBe(FICHE_RELUE)
    expect(lectureDeLaFicheRelue(undefined)).toBe('boutons : (aucun)')
  })
  it('la fiche : ouverte sur la bonne séance seulement', () => {
    expect(lectureDeLaFiche('/seances/42', 42)).toBe(FICHE_OUVERTE)
    expect(lectureDeLaFiche('/seances/43', 42)).toBe('resté sur /seances/43')
    expect(lectureDeLaFiche('/teacher/schedule', 42)).toBe('resté sur /teacher/schedule')
  })
})

describe('constater — grand écran', () => {
  const constats = constatsRefus('grand')
  it('tout lu comme attendu : vert', () => {
    expect(constater(constats, lecturesVertes.grand).every((c) => c.vert)).toBe(true)
  })
  it('le front d’avant : fenêtre fermée, aucun motif, un toast — rouges, chacun avec ce qui a été lu', () => {
    const r = constater(constats, { fenetre: FENETRE_FERMEE, motif: AUCUN_MOTIF, toast: lectureDesToasts(['Erreur lors de la connexion a la visio']), seance: lectureDeLaSeance([]) })
    expect(r.map((c) => c.vert)).toEqual([false, false, false, false])
    expect(r[0].lu).toBe(FENETRE_FERMEE)
    expect(r[1].lu).toBe(AUCUN_MOTIF)
    expect(r[2].lu).toBe('toast : Erreur lors de la connexion a la visio')
  })
  it('le motif ET un toast : le toast seul rougit', () => {
    const r = constater(constats, { ...lecturesVertes.grand, toast: 'toast : x' })
    expect(r.map((c) => c.vert)).toEqual([true, true, false, true])
  })
  it('#906 — avant : la fenêtre ouverte garde « Démarrer… » (séance non relue) : ce seul constat rougit', () => {
    const r = constater(constats, { ...lecturesVertes.grand, seance: lectureDeLaSeance(['Démarrer la visio', 'Voir participants']) })
    expect(r.map((c) => c.vert)).toEqual([true, true, true, false])
    expect(r[3].lu).toBe('boutons : Démarrer la visio | Voir participants')
  })
  it('rien de lu : rouge (aucun vert par défaut)', () => {
    expect(constater(constats, {}).some((c) => c.vert)).toBe(false)
  })
})

describe('constater — téléphone', () => {
  const constats = constatsRefus('telephone')
  it('tout lu comme attendu : vert', () => {
    expect(constater(constats, lecturesVertes.telephone).every((c) => c.vert)).toBe(true)
  })
  it('la fiche non ouverte : rouge', () => {
    const r = constater(constats, { ...lecturesVertes.telephone, fiche: 'resté sur /teacher/schedule' })
    expect(r[0].vert).toBe(false)
  })
  it('« aucun motif » ne passe pas pour un motif lu', () => {
    const r = constater(constats, { ...lecturesVertes.telephone, motif: AUCUN_MOTIF })
    expect(r[1].vert).toBe(false)
  })
  it('#906 — avant : la fiche garde « Démarrer le cours » (séance non relue) : ce seul constat rougit', () => {
    const r = constater(constats, { ...lecturesVertes.telephone, seance: lectureDeLaFicheRelue(['Démarrer le cours']) })
    expect(r.map((c) => c.vert)).toEqual([true, true, true, false])
    expect(r[3].lu).toBe('boutons : Démarrer le cours')
  })
})

describe('resumeRefus', () => {
  const resultat = (taille, lectures, echec = null) => ({ taille, echec, constats: constater(constatsRefus(taille), lectures) })
  it('deux tailles vertes : VERT', () => {
    const { vert, markdown } = resumeRefus([resultat('grand', lecturesVertes.grand), resultat('telephone', lecturesVertes.telephone)])
    expect(vert).toBe(true)
    expect(markdown).toContain('Verdict : VERT')
  })
  it('un échec du parcours : ROUGE avec sa raison', () => {
    const { vert, markdown } = resumeRefus([{ taille: 'grand', echec: 'événement absent', constats: [] }])
    expect(vert).toBe(false)
    expect(markdown).toContain('- ROUGE : événement absent')
  })
  it('aucun résultat : ROUGE', () => expect(resumeRefus([]).vert).toBe(false))
  it('un constat rouge : ROUGE et ce qui a été lu', () => {
    const { vert, markdown } = resumeRefus([resultat('grand', { ...lecturesVertes.grand, fenetre: FENETRE_FERMEE })])
    expect(vert).toBe(false)
    expect(markdown).toContain(`lu : « ${FENETRE_FERMEE} »`)
  })
})
