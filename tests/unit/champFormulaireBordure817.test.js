/**
 * #817 — un champ en erreur se distingue : la saisie `[aria-invalid="true"]` fournie à ChampFormulaire prend une
 * bordure et un anneau de focus au jeton du texte d'erreur.
 *
 * Pourquoi --error-text et pas --error-border (D7, mesuré) : en clair, --error-border (#fca5a5) sur blanc fait environ
 * 1,9:1, sous le 3:1 de WCAG 1.4.11 pour le bord d'un composant ; --error-text (#991b1b en clair, #fca5a5 en sombre)
 * le tient dans les deux thèmes.
 *
 * jsdom n'applique pas les styles `scoped` : ce test lit la RÈGLE du composant. La preuve au rendu (getComputedStyle,
 * clair et sombre) est l'E2E de la PR.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

const source = readFileSync(resolve(__dirname, '../../src/components/ui/ChampFormulaire.vue'), 'utf8')
const style = source.slice(source.indexOf('<style'))

/** Le corps de la règle dont le sélecteur est exactement `selecteur`, ou null. */
function regle(selecteur) {
  const i = style.indexOf(`${selecteur} {`)
  if (i === -1) return null
  return style.slice(i, style.indexOf('}', i) + 1)
}

describe('#817 — la saisie en erreur porte le style d’erreur', () => {
  it('une saisie aria-invalid de la fente prend une bordure au jeton du texte d’erreur', () => {
    const corps = regle(".champ :slotted([aria-invalid='true'])")
    expect(corps).not.toBe(null)
    expect(corps).toContain('border-color: var(--error-text);')
  })

  it('au focus, l’anneau aussi est au jeton d’erreur', () => {
    const corps = regle(".champ :slotted([aria-invalid='true']:focus-visible)")
    expect(corps).not.toBe(null)
    expect(corps).toMatch(/outline: 2px solid var\(--error-text\);/)
  })

  it('jamais --error-border pour le bord d’une saisie (1,9:1 en clair)', () => {
    expect(style).not.toMatch(/:slotted\([^)]*\)[^{]*\{[^}]*--error-border/)
  })
})
