/**
 * #580 : la modale « Nouvelle séance » disait « La visioconférence n'est pas encore disponible pour une séance créée
 * ici. ». C'est faux depuis que le back active la visio d'une séance locale (VisioServiceProvider → LocalVisioActivation) :
 * la carte de la séance propose « Activer la visio ». L'écran dit désormais ce qui est vrai.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

const source = readFileSync(resolve(__dirname, '../../src/components/seances/SeanceCreateAction.vue'), 'utf8')

describe('#580 — « Nouvelle séance » ne dit plus que la visio est indisponible', () => {
  it('le texte périmé est retiré', () => {
    expect(source).not.toContain("La visioconférence n'est pas encore disponible pour une séance créée ici.")
  })

  // #794 : la visio s'active et démarre désormais dans la suite de la création, plus « depuis la carte ».
  it('l’écran dit ce qui suit : la visio s’active et démarre une fois la séance créée', () => {
    expect(source).toContain('Une fois la séance créée, vous pourrez activer et démarrer sa visio.')
    expect(source).not.toContain('depuis la carte de la séance')
  })
})
