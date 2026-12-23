/**
 * #785 — les verdicts PURS ajoutés au parcours E2E « créer une formation, puis une période » (e2e/sessions-creation.mjs) :
 * chacun vu VERT sur la carte attendue et ROUGE sur la carte d'avant (celle de #820 : « 2027-02-01 → — »,
 * « Brouillon · À venir », « Période en cours » encadrée comme un bouton, Clôturer sans confirmation).
 */
import { describe, expect, it } from 'vitest'
import {
  COURS_ATTENDU, ETAT_BROUILLON, controlerLAideDesActions, controlerLaConfirmationDeCloture, controlerLaPastille,
  controlerLEtatDuBrouillon, controlerLesDatesDeLaCarte,
} from '../../e2e/sessions-creation.mjs'

const AVANT = 'Année E2E 2026-2027\nNouvelle\nBrouillon · À venir\nFormation : Alpha\n2027-02-01 → —\nTarif : 150 000 FCFA (XOF)'
const APRES = `Année E2E 2026-2027\nNouvelle\n${ETAT_BROUILLON}\nFormation : Alpha\n${COURS_ATTENDU}\nTarif : 150 000 FCFA (XOF)`

describe('controlerLesDatesDeLaCarte', () => {
  it('vert : libellée, lisible', () => expect(controlerLesDatesDeLaCarte(APRES)).toBeNull())
  it('rouge : la carte d’avant', () => {
    const defaut = controlerLesDatesDeLaCarte(AVANT)
    expect(defaut).toContain(`ne dit pas « ${COURS_ATTENDU} »`)
    expect(defaut).toContain('« 2027-02-01 »')
  })
})

describe('controlerLEtatDuBrouillon', () => {
  it('vert', () => expect(controlerLEtatDuBrouillon(APRES)).toBeNull())
  it('rouge : « Brouillon · À venir »', () => {
    expect(controlerLEtatDuBrouillon(AVANT)).toBe(`un brouillon dit « Brouillon · À venir », pas « ${ETAT_BROUILLON} »`)
  })
})

describe('controlerLAideDesActions', () => {
  it('vert : chaque bouton a sa phrase', () => {
    expect(controlerLAideDesActions([{ bouton: 'Publier', aide: 'La rend publiée…' }, { bouton: 'Annuler', aide: 'Irréversible…' }])).toBeNull()
  })
  it('rouge : sans phrase, ou sans action', () => {
    expect(controlerLAideDesActions([{ bouton: 'Publier', aide: '' }, { bouton: 'Annuler', aide: '' }])).toBe('sans phrase d’aide : « Publier », « Annuler »')
    expect(controlerLAideDesActions([])).toBe('aucune action sur la carte')
  })
})

describe('controlerLaPastille', () => {
  const BOUTON = 'rgb(229, 231, 235)'
  it('vert : arrondie, bordure d’état', () => {
    expect(controlerLaPastille({ texte: 'Période en cours', rayon: '9999px', bordure: 'rgb(147, 197, 253)', bordureDesBoutons: BOUTON })).toBeNull()
  })
  it('rouge : dessinée comme un bouton (la carte d’avant)', () => {
    expect(controlerLaPastille({ texte: 'Période en cours', rayon: '6px', bordure: BOUTON, bordureDesBoutons: BOUTON }))
      .toBe(`bord arrondi 6px, pas une pastille ; même bordure que les boutons (${BOUTON})`)
  })
  it('rouge : absente', () => {
    expect(controlerLaPastille({ texte: null })).toContain('pastille absente')
  })
})

describe('controlerLaConfirmationDeCloture', () => {
  it('vert : la conséquence dite, « Garder la période » n’envoie rien', () => {
    expect(controlerLaConfirmationDeCloture({
      dialogue: 'Clôturer « Année E2E 2026-2027 » ? La période prendra fin ; elle ne pourra plus qu\'être archivée.', appels: 0,
    })).toBeNull()
  })
  it('rouge : aucune confirmation, le premier clic envoie (l’écran d’avant)', () => {
    expect(controlerLaConfirmationDeCloture({ dialogue: null, appels: 1 })).toBe('aucune confirmation : 1 POST /cloturer envoyé(s) au premier clic')
  })
  it('rouge : une confirmation muette sur la conséquence', () => {
    expect(controlerLaConfirmationDeCloture({ dialogue: 'Êtes-vous sûr ?', appels: 0 })).toContain('ne dit pas')
  })
})
