/**
 * #867-a (recette du 22/12, UX01) — le comportement commun de TOUTES les fenêtres (`ui/Modal.vue`) :
 * - à l'ouverture, le focus entre dans la fenêtre (le premier champ du corps ; un focus déjà placé dedans est gardé) ;
 * - Tab et Maj+Tab restent dans la fenêtre (piège du focus) ;
 * - à la fermeture (Échap, ✕, modèle remis à faux, démontage), le focus revient au bouton qui l'a ouverte ;
 * - deux fenêtres empilées : seule celle du dessus répond à Échap et à Tab ;
 * - `occupe` : pendant un envoi, ni Échap, ni ✕, ni la surimpression ne ferment (la réponse ne se perd pas).
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import Modal from '@/components/ui/Modal.vue'

const montes = []
afterEach(() => {
  while (montes.length) montes.pop().unmount()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

const touche = (key, extra = {}) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra })
  ;(document.activeElement ?? document).dispatchEvent(e)
  return e
}

/** Une page : un bouton « Ouvrir » et une fenêtre à formulaire (deux champs, un bouton d'action). */
function page({ occupe = ref(false), modalProps = {} } = {}) {
  const ouverte = ref(false)
  const Page = defineComponent({
    setup: () => () => h('div', [
      h('button', { id: 'ouvrir', onClick: () => { ouverte.value = true } }, 'Ouvrir'),
      h(Modal, {
        modelValue: ouverte.value,
        'onUpdate:modelValue': (v) => { ouverte.value = v },
        title: 'Nouvelle classe',
        occupe: occupe.value,
        ...modalProps,
      }, () => h('form', [
        h('input', { id: 'libelle' }),
        h('input', { id: 'code' }),
        h('button', { id: 'creer', type: 'submit' }, 'Créer la classe'),
      ])),
    ]),
  })
  const w = mount(Page, { attachTo: document.body })
  montes.push(w)
  return { w, ouverte, occupe }
}

async function ouvrirParLeBouton(w) {
  const bouton = document.getElementById('ouvrir')
  bouton.focus()
  await w.find('#ouvrir').trigger('click')
  await nextTick()
  await nextTick()
  return bouton
}

describe('#867-a — le focus entre dans la fenêtre', () => {
  it('à l’ouverture, le premier champ du corps reçoit le focus', async () => {
    const { w } = page()
    await ouvrirParLeBouton(w)
    expect(document.activeElement?.id).toBe('libelle')
  })

  it('un focus déjà placé DANS la fenêtre par son contenu est gardé', async () => {
    const ouverte = ref(false)
    const Page = defineComponent({
      setup: () => () => h('div', [
        h('button', { id: 'ouvrir', onClick: () => { ouverte.value = true } }, 'Ouvrir'),
        h(Modal, { modelValue: ouverte.value, title: 'T' }, () => [h('input', { id: 'a' }), h('input', { id: 'b', autofocus: true })]),
      ]),
    })
    const w = mount(Page, { attachTo: document.body })
    montes.push(w)
    await ouvrirParLeBouton(w)
    expect(document.activeElement?.id).toBe('b')
  })
})

describe('#867-a — le piège du focus', () => {
  it('Tab sur le dernier élément revient au premier ; Maj+Tab sur le premier va au dernier', async () => {
    const { w } = page()
    await ouvrirParLeBouton(w)
    const fenetre = document.querySelector('[role="dialog"]')
    const focalisables = [...fenetre.querySelectorAll('button, input')]
    const [premier, dernier] = [focalisables[0], focalisables.at(-1)]
    dernier.focus()
    expect(touche('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(premier)
    expect(touche('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(dernier)
  })

  it('Tab au milieu de la fenêtre est laissé au navigateur', async () => {
    const { w } = page()
    await ouvrirParLeBouton(w)
    document.getElementById('libelle').focus()
    expect(touche('Tab').defaultPrevented).toBe(false)
  })

  it('un focus sorti de la fenêtre y est ramené au Tab suivant', async () => {
    const { w } = page()
    await ouvrirParLeBouton(w)
    document.getElementById('ouvrir').focus()
    expect(touche('Tab').defaultPrevented).toBe(true)
    expect(document.querySelector('[role="dialog"]').contains(document.activeElement)).toBe(true)
  })
})

describe('#867-a — le focus revient au bouton qui a ouvert la fenêtre', () => {
  it('Échap ferme et rend le focus au bouton', async () => {
    const { w, ouverte } = page()
    const bouton = await ouvrirParLeBouton(w)
    touche('Escape')
    await nextTick()
    expect(ouverte.value).toBe(false)
    expect(document.activeElement).toBe(bouton)
  })

  it('le ✕ ferme et rend le focus au bouton', async () => {
    const { w } = page()
    const bouton = await ouvrirParLeBouton(w)
    await w.find('.modal-close-btn').trigger('click')
    await nextTick()
    expect(document.activeElement).toBe(bouton)
  })

  it('une fermeture par le modèle (Annuler, succès) rend aussi le focus', async () => {
    const { w, ouverte } = page()
    const bouton = await ouvrirParLeBouton(w)
    ouverte.value = false
    await nextTick()
    expect(document.activeElement).toBe(bouton)
  })

  it('un focus que la page a placé AILLEURS après la fermeture n’est pas repris', async () => {
    const { w, ouverte } = page()
    await ouvrirParLeBouton(w)
    const ailleurs = document.createElement('a')
    ailleurs.href = '#voir'
    document.body.appendChild(ailleurs)
    ailleurs.focus()
    ouverte.value = false
    await nextTick()
    expect(document.activeElement).toBe(ailleurs)
  })
})

describe('#867-a — deux fenêtres empilées', () => {
  it('Échap ne ferme que celle du dessus', async () => {
    const a = ref(true)
    const b = ref(false)
    const Page = defineComponent({
      setup: () => () => h('div', [
        h(Modal, { modelValue: a.value, 'onUpdate:modelValue': (v) => { a.value = v }, title: 'A' }, () => h('input', { id: 'dans-a' })),
        h(Modal, { modelValue: b.value, 'onUpdate:modelValue': (v) => { b.value = v }, title: 'B' }, () => h('input', { id: 'dans-b' })),
      ]),
    })
    const w = mount(Page, { attachTo: document.body })
    montes.push(w)
    await nextTick()
    document.getElementById('dans-a').focus()
    b.value = true
    await nextTick()
    await nextTick()
    touche('Escape')
    await nextTick()
    expect([a.value, b.value]).toEqual([true, false])
    expect(document.activeElement?.id).toBe('dans-a')
    touche('Escape')
    await nextTick()
    expect(a.value).toBe(false)
  })
})

describe('#867-a — `occupe` : un envoi en vol ne se perd pas', () => {
  it('ni Échap, ni ✕, ni la surimpression ne ferment pendant l’envoi ; après, Échap ferme', async () => {
    const { w, ouverte, occupe } = page({ occupe: ref(true) })
    await ouvrirParLeBouton(w)
    touche('Escape')
    await w.find('.modal-close-btn').trigger('click')
    await w.find('.modal-overlay').trigger('click')
    await nextTick()
    expect(ouverte.value).toBe(true)
    occupe.value = false
    await nextTick()
    touche('Escape')
    await nextTick()
    expect(ouverte.value).toBe(false)
  })

  it('le ✕ se dit indisponible pendant l’envoi', async () => {
    const { w } = page({ occupe: ref(true) })
    await ouvrirParLeBouton(w)
    expect(w.find('.modal-close-btn').attributes('aria-disabled')).toBe('true')
  })
})
