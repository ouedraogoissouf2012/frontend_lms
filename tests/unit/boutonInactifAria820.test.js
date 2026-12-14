/**
 * #820, vu sur les captures de l'APRÈS : « Créer la formation » et « Créer la période » sont inactifs par
 * `aria-disabled="true"` (R1 : le bouton garde le focus et sa raison se lit avec lui), mais BaseButton ne stylait que
 * `:disabled`. Le bouton inactif avait l'air actif. #781 l'avait corrigé localement (DemandeOuvertureCarte,
 * `.demande__action[aria-disabled='true']`) ; la règle vit désormais dans BaseButton, pour tous.
 *
 * jsdom n'applique pas les styles `scoped` : ce test lit la RÈGLE du composant ; la preuve au rendu est la capture E2E.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

const source = readFileSync(resolve(__dirname, '../../src/components/ui/BaseButton.vue'), 'utf8')
const style = source.slice(source.indexOf('<style'))

describe('BaseButton — un bouton inactif par aria-disabled se voit inactif', () => {
  it('[aria-disabled="true"] partage la règle de :disabled (opacité, curseur)', () => {
    const i = style.indexOf(".base-btn:disabled,\n.base-btn[aria-disabled='true'] {")
    expect(i).toBeGreaterThan(-1)
    const corps = style.slice(i, style.indexOf('}', i) + 1)
    expect(corps).toContain('opacity: 0.6;')
    expect(corps).toContain('cursor: not-allowed;')
  })

  it('aucun survol ne le fait paraître actif', () => {
    const survols = style.match(/\.base-btn--\w+:hover[^{]*\{/g) ?? []
    expect(survols.length).toBe(4)
    for (const s of survols) expect(s).toContain("[aria-disabled='true']")
  })
})
