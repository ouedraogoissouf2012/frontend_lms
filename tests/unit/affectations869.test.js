/**
 * #869 (recette du 22/12, ENS05 à ENS08) — la logique PURE des affectations d'un enseignant (src/utils/affectations.js).
 *
 * Une affectation est un COUPLE (matière, classe), jamais deux listes indépendantes (recette, p. 21 : elles feraient
 * croire qu'il assure chaque matière dans chaque classe). La validation n'envoie que la différence : valider deux fois
 * ne crée aucun doublon (T34) ; retirer un couple laisse les autres intacts (T36).
 */
import { describe, expect, it } from 'vitest'
import {
  accorder, changements, compter, couplesDe, couplesDesLignes, libelleDeConfirmation, lignesDe, resumeDesAffectations,
  titulairesDesCouples,
} from '@/utils/affectations'

// L'exemple de la recette (p. 21) : Développement web en BTS 1A et BTS 1B ; Bases de données en BTS 1B seulement.
const AMINATA = {
  id: 7, nom: 'Aminata Kouamé',
  matieres: [
    { id: 1, nom: 'Développement web', classes: [{ id: 10, nom: 'BTS 1A' }, { id: 11, nom: 'BTS 1B' }] },
    { id: 2, nom: 'Bases de données', classes: [{ id: 11, nom: 'BTS 1B' }] },
  ],
}

describe('#869 — les couples d’un enseignant', () => {
  it('trois couples exacts : deux matières, deux classes distinctes (T34)', () => {
    expect(couplesDe(AMINATA)).toEqual([
      { matiereId: '1', classeId: '10' }, { matiereId: '1', classeId: '11' }, { matiereId: '2', classeId: '11' },
    ])
  })

  it('sans doublon, robuste aux entrées illisibles', () => {
    const double = { matieres: [{ id: 1, classes: [{ id: 10 }, { id: 10 }, null] }, null, { classes: [{ id: 3 }] }] }
    expect(couplesDe(double)).toEqual([{ matiereId: '1', classeId: '10' }])
    expect(couplesDe(null)).toEqual([])
    expect(couplesDe({ matieres: { id: 1 } })).toEqual([])
  })

  it('le brouillon : une ligne par matière, avec ses classes', () => {
    expect(lignesDe(AMINATA)).toEqual([{ matiereId: '1', classes: ['10', '11'] }, { matiereId: '2', classes: ['11'] }])
    expect(couplesDesLignes(lignesDe(AMINATA))).toEqual(couplesDe(AMINATA))
  })
})

describe('#869 — ce que la validation envoie : la différence seule', () => {
  it('rien de changé : rien à envoyer (aucun doublon à la revalidation, T34)', () => {
    expect(changements(couplesDe(AMINATA), lignesDe(AMINATA))).toEqual({ ajouts: [], retraits: [] })
  })

  it('retirer Développement web en BTS 1B : un retrait, les deux autres couples intacts (T36)', () => {
    const lignes = [{ matiereId: '1', classes: ['10'] }, { matiereId: '2', classes: ['11'] }]
    expect(changements(couplesDe(AMINATA), lignes)).toEqual({ ajouts: [], retraits: [{ matiereId: '1', classeId: '11' }] })
  })

  it('une ligne retirée retire tous ses couples ; une ligne sans classe n’en ajoute aucun', () => {
    const lignes = [{ matiereId: '1', classes: ['10', '11'] }, { matiereId: '3', classes: [] }]
    expect(changements(couplesDe(AMINATA), lignes)).toEqual({ ajouts: [], retraits: [{ matiereId: '2', classeId: '11' }] })
  })

  it('depuis zéro : les trois associations de la recette', () => {
    const lignes = [{ matiereId: '1', classes: ['10', '11'] }, { matiereId: '2', classes: ['11'] }]
    expect(changements([], lignes).ajouts).toHaveLength(3)
  })
})

describe('#869 — le bouton nomme l’action (ENS06)', () => {
  const ajout = (matiereId, classeId) => ({ matiereId, classeId })
  it('« Affecter les 3 matières », « Affecter la matière »', () => {
    expect(libelleDeConfirmation({ ajouts: [ajout('1', '10'), ajout('2', '10'), ajout('3', '10')], retraits: [] })).toBe('Affecter les 3 matières')
    expect(libelleDeConfirmation({ ajouts: [ajout('1', '10'), ajout('1', '11')], retraits: [] })).toBe('Affecter la matière')
  })

  it('un retrait, ou rien : « Enregistrer les affectations »', () => {
    expect(libelleDeConfirmation({ ajouts: [ajout('1', '10')], retraits: [ajout('2', '11')] })).toBe('Enregistrer les affectations')
    expect(libelleDeConfirmation({ ajouts: [], retraits: [] })).toBe('Enregistrer les affectations')
  })
})

describe('#869 — ENS08 : un résumé accordé, dit une fois', () => {
  it('« 2 matières · 2 classes », « 1 matière · 1 classe », « Aucune affectation »', () => {
    expect(resumeDesAffectations(AMINATA)).toBe('2 matières · 2 classes')
    expect(resumeDesAffectations({ matieres: [{ id: 1, classes: [{ id: 10 }] }] })).toBe('1 matière · 1 classe')
    expect(resumeDesAffectations({ matieres: [] })).toBe('Aucune affectation')
  })

  it('accorder : singulier à 0 et 1, pluriel au-delà et quand le nombre est inconnu', () => {
    expect([0, 1, 2, null].map((n) => accorder(n, 'classe'))).toEqual(['classe', 'classe', 'classes', 'classes'])
    expect(compter(3, 'matière')).toBe('3 matières')
    expect(accorder(2, 'Classe assignée', 'Classes assignées')).toBe('Classes assignées')
  })
})

describe('#869 — qui assure chaque couple (un ajout remplace son titulaire)', () => {
  it('le titulaire de chaque couple, nommé', () => {
    const titulaires = titulairesDesCouples([AMINATA, { id: 8, nom: 'Paul', prenom: 'N.', matieres: [{ id: 3, classes: [{ id: 10 }] }] }])
    expect(titulaires.get('1:11')).toEqual({ id: '7', nom: 'Aminata Kouamé' })
    expect(titulaires.get('3:10')).toEqual({ id: '8', nom: 'Paul N.' })
    expect(titulaires.has('2:10')).toBe(false)
  })
})
