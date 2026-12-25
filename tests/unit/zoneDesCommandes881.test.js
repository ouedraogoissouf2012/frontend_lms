/**
 * #881 — au téléphone, le toast « Votre connexion a été interrompue… » recouvrait le bandeau « Votre présence n'est
 * plus suivie. » et son bouton « Revenir dans le cours ». La salle publie désormais où finissent ses commandes
 * (`--salle-commandes-bas`, le haut du cadre de la visio), et les toasts se posent dessous.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'

const modules = import.meta.glob('/src/composables/useZoneDesCommandes.js')
const VARIABLE = '--salle-commandes-bas'
const lire = (chemin) => readFileSync(resolve(process.cwd(), chemin), 'utf8')
const valeur = () => document.documentElement.style.getPropertyValue(VARIABLE)

async function composable() {
  const charger = modules['/src/composables/useZoneDesCommandes.js']
  expect(charger, 'src/composables/useZoneDesCommandes.js existe').toBeTypeOf('function')
  return (await charger()).useZoneDesCommandes
}

/** Une salle minimale : un cadre dont le haut est à `haut` px, monté tant que `ouverte` est vrai. */
function salle(useZoneDesCommandes, haut, ouverte) {
  return defineComponent({
    setup() {
      const cadre = ref(null)
      useZoneDesCommandes(cadre)
      return () => (ouverte.value
        ? h('div', { ref: cadre, 'data-haut': haut })
        : h('span'))
    },
  })
}

afterEach(() => {
  document.documentElement.style.removeProperty(VARIABLE)
})

describe('#881 — la salle publie où finissent ses commandes', () => {
  it('le haut du cadre de la visio, arrondi au pixel supérieur, tant que la salle est ouverte', async () => {
    const useZoneDesCommandes = await composable()
    const ouverte = ref(true)
    const original = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      const haut = Number(this.dataset?.haut ?? 0)
      return { top: haut, bottom: haut + 400, left: 0, right: 390, width: 390, height: 400 }
    }
    try {
      const w = mount(salle(useZoneDesCommandes, 131.4, ouverte))
      await nextTick()
      expect(valeur()).toBe('132px')

      ouverte.value = false
      await nextTick()
      await nextTick()
      expect(valeur()).toBe('')
      w.unmount()
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original
    }
  })

  it('la variable disparaît quand la salle est démontée', async () => {
    const useZoneDesCommandes = await composable()
    const w = mount(salle(useZoneDesCommandes, 90, ref(true)))
    await nextTick()
    w.unmount()
    expect(valeur()).toBe('')
  })
})

describe('#881 — les deux bouts du raccord', () => {
  it('VisioRoom publie la zone à partir du cadre de la visio', () => {
    const source = lire('src/components/visio/VisioRoom.vue')
    expect(source).toContain("import { useZoneDesCommandes } from '@/composables/useZoneDesCommandes'")
    expect(source).toMatch(/useZoneDesCommandes\(container\)/)
  })

  it('les toasts se posent sous la zone, sur grand écran comme au téléphone', () => {
    const style = lire('src/components/ui/ToastContainer.vue').split('<style scoped>')[1]
    const occurrences = style.match(/top:\s*max\([^;]*var\(--salle-commandes-bas,\s*0px\)[^;]*\);/g) ?? []
    expect(occurrences).toHaveLength(2)
  })
})
