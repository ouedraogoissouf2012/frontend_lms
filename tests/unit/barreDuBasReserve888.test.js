/**
 * #888 — au téléphone, la barre du bas (fixe) couvrait des boutons de page, dont « Nouvelle discussion » du Forum.
 * La barre publie la hauteur qu'elle occupe, zone sûre de l'appareil comprise (`--reserve-du-bas`) ; le contenu la
 * réserve, et un bouton fixe de page se pose au-dessus. Plus les constats purs de l'E2E, et son pas.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { FORUM, NOUVELLE_DISCUSSION, constaterLaPage, constaterLeRole, resumer } from '../../e2e/boutons-sous-la-barre.mjs'

const lire = (chemin) => readFileSync(resolve(process.cwd(), chemin), 'utf8')
const style = (chemin) => lire(chemin).split('<style')[1] ?? ''
const RESERVE = 'calc(56px + env(safe-area-inset-bottom, 0px))'

afterEach(() => {
  document.documentElement.style.removeProperty('--reserve-du-bas')
})

describe('#888 — la barre publie la hauteur qu’elle occupe', () => {
  it('affichée (téléphone) : --reserve-du-bas vaut sa hauteur et la zone sûre ; démontée : la variable disparaît', async () => {
    const modules = import.meta.glob('/src/components/layout/BottomNavigation.vue')
    const { default: BottomNavigation } = await modules['/src/components/layout/BottomNavigation.vue']()
    setActivePinia(createPinia())
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
    router.push('/')
    await router.isReady()
    window.innerWidth = 390
    const w = mount(BottomNavigation, { global: { plugins: [router] } })
    expect(document.documentElement.style.getPropertyValue('--reserve-du-bas')).toBe(RESERVE)
    w.unmount()
    expect(document.documentElement.style.getPropertyValue('--reserve-du-bas')).toBe('')
  })

  it('la barre grandit de la zone sûre : ses icônes restent au-dessus de l’indicateur d’accueil', () => {
    const css = style('src/components/layout/BottomNavigation.vue')
    expect(css).toMatch(/height:\s*calc\(56px \+ env\(safe-area-inset-bottom, 0px\)\)/)
    expect(css).toMatch(/padding-bottom:\s*env\(safe-area-inset-bottom, 0px\)/)
  })
})

describe('#888 — le contenu et les boutons fixes réservent la barre', () => {
  it('le contenu au téléphone réserve --reserve-du-bas', () => {
    expect(style('src/components/layout/DashboardLayout.vue')).toMatch(/padding-bottom:\s*var\(--reserve-du-bas, 56px\)/)
  })

  it('« Nouvelle discussion » se pose au-dessus de la barre', () => {
    const forum = lire('src/views/Forum.vue')
    expect(forum).not.toMatch(/class="fixed bottom-8/)
    expect(forum.split('<style')[1] ?? '').toMatch(/bottom:\s*calc\(2rem \+ var\(--reserve-du-bas, 0px\)\)/)
  })
})

describe('#888 — les constats purs de l’E2E', () => {
  const page = (chemin, boutons, barre = true) => ({ chemin, barre, boutons })

  it('aucun bouton sous la barre : vert ; un bouton sous la barre : rouge, nommé', () => {
    expect(constaterLaPage(page('/student/grades', [{ nom: 'Voir', touche: 'soi' }])).every((c) => c.vert)).toBe(true)
    const rouge = constaterLaPage(page('/student/grades', [{ nom: 'Voir', touche: 'barre' }]))
    expect(rouge.find((c) => !c.vert).lu).toBe('couverts : Voir')
  })

  it('le Forum : « Nouvelle discussion » doit être atteignable', () => {
    const avant = constaterLaPage(page(FORUM, [{ nom: NOUVELLE_DISCUSSION, touche: 'barre' }]))
    expect(avant.filter((c) => !c.vert)).toHaveLength(2)
    expect(constaterLaPage(page(FORUM, [{ nom: NOUVELLE_DISCUSSION, touche: 'soi' }])).every((c) => c.vert)).toBe(true)
    expect(constaterLaPage(page(FORUM, [])).find((c) => c.libelle.includes(NOUVELLE_DISCUSSION)).vert).toBe(false)
  })

  it('sans barre affichée, rien n’est vert ; un rôle sans aucun bouton lu, non plus', () => {
    expect(constaterLaPage(page('/x', [{ nom: 'A', touche: 'soi' }], false)).every((c) => !c.vert)).toBe(true)
    expect(constaterLeRole([{ boutons: [] }, { boutons: [] }])[0].vert).toBe(false)
  })

  it('resumer : vert seulement si chaque rôle est lu et vert', () => {
    const ok = { role: 'etudiant', echec: null, constats: constaterLaPage(page(FORUM, [{ nom: NOUVELLE_DISCUSSION, touche: 'soi' }])) }
    expect(resumer([ok]).vert).toBe(true)
    expect(resumer([]).vert).toBe(false)
    expect(resumer([{ ...ok, echec: 'connexion refusée' }]).vert).toBe(false)
  })
})

describe('#888 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: La barre du bas ne couvre aucun bouton (#888'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(etape).toMatch(/^- name: La barre du bas ne couvre aucun bouton \(#888[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-boutons-sous-la-barre.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('      # #894 : le serveur limite la connexion'))
    expect(flux).toContain('cat sortie/boutons-sous-la-barre.md')
  })
})
