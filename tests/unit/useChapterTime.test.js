/**
 * #913 (D1) — l'ouverture d'un chapitre n'est jamais perdue, et son temps survit à la fermeture de l'onglet.
 * Règle : l'OUVERTURE s'écrit toujours, dès l'affichage, même lue moins de 5 s ; le seuil de 5 s ne vaut que pour le
 * temps cumulé. Le temps se vide à `visibilitychange` (page masquée) ET à `pagehide`, une seule fois : le segment
 * vidé est remis à zéro. Le temps d'un chapitre quitté s'écrit sur CE chapitre, jamais sur le suivant.
 */
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const envoyer = vi.fn(() => true)
vi.mock('@/services/chapterTime', () => ({ envoyerTempsDeChapitre: (...a) => envoyer(...a) }))

import { useChapterTime, SEUIL_TEMPS_SECONDES } from '@/composables/useChapterTime'

let visibilite = 'visible'
function rendreLaPage(etat) {
  visibilite = etat
  document.dispatchEvent(new Event('visibilitychange'))
}
const quitterLaPage = () => window.dispatchEvent(new Event('pagehide'))
const secondes = (n) => vi.advanceTimersByTime(n * 1000)

// Chaque composant monté écoute `document` et `window` : il est démonté après son test, sinon il écrirait pendant
// les suivants.
const montes = new Set()
async function monter(idInitial = null) {
  const actif = ref(idInitial)
  let api
  const Comp = defineComponent({ setup() { api = useChapterTime(() => actif.value); return () => null } })
  const wrapper = mount(Comp)
  montes.add(wrapper)
  await nextTick()
  return { actif, api, wrapper }
}

async function afficher(actif, id) {
  actif.value = id
  await nextTick()
}

describe('useChapterTime (#913 D1)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    envoyer.mockReset()
    envoyer.mockImplementation(() => true)
    visibilite = 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilite })
  })
  afterEach(() => {
    montes.forEach((w) => w.unmount())
    montes.clear()
    vi.useRealTimers()
  })

  it('le seuil du temps cumulé reste 5 s', () => {
    expect(SEUIL_TEMPS_SECONDES).toBe(5)
  })

  it('l’ouverture s’écrit dès l’affichage (0 s), avant tout départ', async () => {
    const { actif } = await monter()
    expect(envoyer).not.toHaveBeenCalled()
    await afficher(actif, 7)
    expect(envoyer.mock.calls).toEqual([[7, 0]])
  })

  it('une ouverture brève (1 s) puis l’onglet fermé : l’ouverture reste écrite, aucun temps sous le seuil', async () => {
    const { actif } = await monter()
    await afficher(actif, 7)
    secondes(1)
    quitterLaPage()
    expect(envoyer.mock.calls).toEqual([[7, 0]])
  })

  it('un chapitre déjà affiché au montage s’ouvre aussi', async () => {
    await monter(4)
    expect(envoyer.mock.calls).toEqual([[4, 0]])
  })

  it('page masquée après 12 s : une écriture de 12 s ; le pagehide qui suit n’écrit rien de plus', async () => {
    const { actif } = await monter()
    await afficher(actif, 7)
    secondes(12)
    rendreLaPage('hidden')
    expect(envoyer.mock.calls).toEqual([[7, 0], [7, 12]])
    secondes(30)
    quitterLaPage()
    expect(envoyer).toHaveBeenCalledTimes(2)
  })

  it('onglet fermé sans masquage préalable (pagehide seul) après 8 s : une écriture de 8 s', async () => {
    const { actif } = await monter()
    await afficher(actif, 7)
    secondes(8)
    quitterLaPage()
    expect(envoyer.mock.calls).toEqual([[7, 0], [7, 8]])
  })

  it('le temps passé page masquée ne compte pas ; la lecture reprend au retour', async () => {
    const { actif } = await monter()
    await afficher(actif, 7)
    secondes(6)
    rendreLaPage('hidden')
    secondes(600)
    rendreLaPage('visible')
    secondes(9)
    quitterLaPage()
    expect(envoyer.mock.calls).toEqual([[7, 0], [7, 6], [7, 9]])
  })

  it('changer de chapitre : le temps du chapitre QUITTÉ s’écrit sur lui, puis l’ouverture du nouveau', async () => {
    const { actif } = await monter()
    await afficher(actif, 1)
    secondes(9)
    await afficher(actif, 2)
    expect(envoyer.mock.calls).toEqual([[1, 0], [1, 9], [2, 0]])
  })

  it('revenir sur un chapitre déjà ouvert ne réécrit pas son ouverture', async () => {
    const { actif } = await monter()
    await afficher(actif, 1)
    await afficher(actif, 2)
    await afficher(actif, 1)
    expect(envoyer.mock.calls).toEqual([[1, 0], [2, 0]])
  })

  it('sous le seuil, une fois l’ouverture écrite, aucun temps n’est écrit', async () => {
    const { actif } = await monter()
    await afficher(actif, 1)
    secondes(SEUIL_TEMPS_SECONDES)
    rendreLaPage('hidden')
    expect(envoyer.mock.calls).toEqual([[1, 0]])
  })

  it('une ouverture qui n’a pas pu partir (aucun jeton) s’écrit au départ, même sous le seuil', async () => {
    envoyer.mockImplementationOnce(() => false)
    const { actif } = await monter()
    await afficher(actif, 1)
    secondes(2)
    quitterLaPage()
    expect(envoyer.mock.calls).toEqual([[1, 0], [1, 2]])
  })

  it('un chapitre affiché page masquée s’ouvre, mais son temps ne court qu’une fois la page visible', async () => {
    visibilite = 'hidden'
    const { actif } = await monter()
    await afficher(actif, 3)
    secondes(40)
    rendreLaPage('visible')
    secondes(7)
    quitterLaPage()
    expect(envoyer.mock.calls).toEqual([[3, 0], [3, 7]])
  })

  it('au démontage (navigation dans l’appli) : le temps se vide, puis plus aucun écouteur', async () => {
    const { actif, wrapper } = await monter()
    await afficher(actif, 5)
    secondes(10)
    montes.delete(wrapper)
    wrapper.unmount()
    expect(envoyer.mock.calls).toEqual([[5, 0], [5, 10]])
    secondes(20)
    rendreLaPage('hidden')
    quitterLaPage()
    expect(envoyer).toHaveBeenCalledTimes(2)
  })

  it('validation du chapitre : le segment se lit, puis repart de zéro (jamais compté deux fois)', async () => {
    const { actif, api } = await monter()
    await afficher(actif, 5)
    secondes(11)
    expect(api.secondesDuSegment()).toBe(11)
    api.repartirDeZero()
    secondes(3)
    expect(api.secondesDuSegment()).toBe(3)
    quitterLaPage()
    expect(envoyer.mock.calls).toEqual([[5, 0]])
  })

  it('aucun chapitre affiché : rien ne s’écrit, ni au masquage ni au départ', async () => {
    await monter()
    secondes(30)
    rendreLaPage('hidden')
    quitterLaPage()
    expect(envoyer).not.toHaveBeenCalled()
  })
})
