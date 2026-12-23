// @vitest-environment node
/**
 * #843 — décision du user (14/12, remarque 1 du test 2) : « ramène-moi mon ancienne interface ». Les 4 pages d'accès
 * retrouvent la mise en page d'avant #801 : une carte blanche centrée sur un dégradé primary-500→700, sans le gabarit
 * FormPage (variante publique, dont le fond suit le thème : les libellés gris y devenaient illisibles en sombre).
 * Le gabarit est lu comme du CODE (arbre de @vue/compiler-sfc), pas comme du texte. Le rendu réel, dans les deux thèmes,
 * est mesuré par l'E2E (e2e/parcours-pages-acces.mjs).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

const RACINE = resolve(__dirname, '../..')
// #847 (décision du user, 14/12 ; modification DÉCLARÉE de ce test figé) : /ouvrir-une-ecole quitte la carte pour la
// maquette « Proposition 2 » (tests/unit/SchoolRequest847.test.js). Les 3 autres pages gardent la carte.
const PAGES = ['src/views/Login.vue', 'src/views/ForgotPassword.vue', 'src/views/ActivateAccount.vue']
const FOND = ['min-h-screen', 'flex', 'items-center', 'justify-center', 'bg-gradient-to-br', 'from-primary-500', 'to-primary-700']
const CARTE = ['bg-white', 'p-8', 'rounded-xl', 'shadow-2xl', 'w-full', 'max-w-md']

const ELEMENT = 1
const ATTRIBUT = 6
const enfants = (n) => (n.children ?? []).filter((c) => c.type === ELEMENT)
const classes = (n) => (n.props.find((p) => p.type === ATTRIBUT && p.name === 'class')?.value?.content ?? '').split(/\s+/).filter(Boolean)

function lire(fichier) {
  const { descriptor, errors } = parse(readFileSync(resolve(RACINE, fichier), 'utf8'), { filename: fichier })
  if (errors.length) throw new Error(`${fichier} : ${errors[0].message}`)
  return descriptor
}

describe('#843 — les pages d’accès retrouvent l’interface d’avant #801', () => {
  it.each(PAGES)('%s : un fond en dégradé, puis une carte blanche de 28rem au plus', (fichier) => {
    const { template } = lire(fichier)
    const [racine, ...autres] = enfants(template.ast)
    expect(autres).toEqual([])
    expect(racine.tag).toBe('div')
    expect(classes(racine)).toEqual(expect.arrayContaining(FOND))
    const [carte, ...horsCarte] = enfants(racine)
    expect(horsCarte).toEqual([])
    expect(carte.tag).toBe('div')
    expect(classes(carte)).toEqual(expect.arrayContaining(CARTE))
  })

  it.each(PAGES)('%s : ni FormPage ni FormGrid', (fichier) => {
    const { script, scriptSetup, template } = lire(fichier)
    const code = `${script?.content ?? ''}\n${scriptSetup?.content ?? ''}`
    expect(code).not.toMatch(/components\/ui\/Form(Page|Grid)\.vue/)
    expect(template.content).not.toMatch(/<Form(Page|Grid)\b/)
  })
})
