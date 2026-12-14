/**
 * #780 (règle R2) — les erreurs de validation du serveur se rangent : celles d'un champ de l'écran SOUS ce champ, les
 * autres dans l'alerte du conteneur de l'action. La boucle était recopiée dans 8 composables (useClasseCreation:50,
 * useMonProfil:29…) ; leur migration vers ce répartiteur est la dette tracée #808. Ces tests tiennent la sémantique
 * de ces copies : messages d'une clé joints par une espace, repli sur le message générique de validation.
 */
import { describe, it, expect } from 'vitest'
import { repartirErreurs } from '@/utils/erreursDuServeur'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

describe('#780 — repartirErreurs', () => {
  it('range l’erreur d’un champ connu sous ce champ, sous le nom de l’écran', () => {
    const { parChamp, reste } = repartirErreurs({ motif_refus: ['Trop court.'] }, { motif_refus: 'motif' })

    expect(parChamp).toEqual({ motif: 'Trop court.' })
    expect(reste).toBe('')
  })

  it('les messages d’une même clé sont joints ; une clé inconnue de l’écran va dans le reste', () => {
    const { parChamp, reste } = repartirErreurs(
      { motif_refus: ['Trop court.', 'Trop vague.'], statut: ['Déjà tranchée.'], autre: 'Seul.' },
      { motif_refus: 'motif' },
    )

    expect(parChamp).toEqual({ motif: 'Trop court. Trop vague.' })
    expect(reste).toBe('Déjà tranchée. Seul.')
  })

  it('une clé sans texte lisible donne le message générique, jamais une région vide', () => {
    const { parChamp, reste } = repartirErreurs({ motif_refus: [null, ''], statut: [] }, { motif_refus: 'motif' })

    expect(parChamp).toEqual({ motif: ERROR_MESSAGES.validation })
    expect(reste).toBe(ERROR_MESSAGES.validation)
  })

  it('deux clés du serveur pour le même champ : les deux messages sont gardés', () => {
    const { parChamp } = repartirErreurs({ nom: ['Requis.'], 'nom.0': ['Invalide.'] }, { nom: 'nom', 'nom.0': 'nom' })

    expect(parChamp).toEqual({ nom: 'Requis. Invalide.' })
  })

  it('sans erreurs du serveur : rien sous les champs, rien dans le reste', () => {
    for (const vide of [null, undefined, {}]) {
      expect(repartirErreurs(vide, { motif_refus: 'motif' })).toEqual({ parChamp: {}, reste: '' })
    }
  })

  it('une clé qui n’est qu’une propriété héritée (constructor, toString) n’est pas prise pour un champ', () => {
    const { parChamp, reste } = repartirErreurs({ constructor: ['A.'], toString: ['B.'] }, { motif_refus: 'motif' })

    expect(parChamp).toEqual({})
    expect(reste).toBe('A. B.')
  })
})
