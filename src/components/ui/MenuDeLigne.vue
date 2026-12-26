<template>
  <button
    :id="idBouton"
    ref="bouton"
    v-bind="$attrs"
    type="button"
    aria-haspopup="menu"
    :aria-expanded="ouvert ? 'true' : 'false'"
    :aria-controls="ouvert ? idMenu : undefined"
    :aria-label="libelle"
    @click.stop="basculer"
    @keydown="toucheDuBouton"
  >
    <i class="fa fa-ellipsis-v" aria-hidden="true"></i>
  </button>
  <Teleport to="body">
    <ul
      v-if="ouvert"
      :id="idMenu"
      ref="menu"
      role="menu"
      :aria-labelledby="idBouton"
      class="menu-de-ligne"
      :class="{ 'menu-de-ligne--place': place !== null }"
      :style="place ? { top: `${place.haut}px`, left: `${place.gauche}px`, width: `${place.largeur}px` } : null"
      @keydown="toucheDuMenu"
    >
      <li v-for="el in elements" :key="el.cle" role="none">
        <router-link
          v-if="el.vers"
          :to="el.vers"
          role="menuitem"
          tabindex="-1"
          class="menu-de-ligne__element"
          :data-test="el.test"
          @click="fermer(false)"
        >
          <i :class="['fa', el.icone]" aria-hidden="true"></i>
          <span>{{ el.libelle }}</span>
        </router-link>
        <button
          v-else
          type="button"
          role="menuitem"
          tabindex="-1"
          class="menu-de-ligne__element"
          :data-test="el.test"
          @click="choisir(el)"
        >
          <i :class="['fa', el.icone]" aria-hidden="true"></i>
          <span>{{ el.libelle }}</span>
        </button>
      </li>
    </ul>
  </Teleport>
</template>

<script setup>
/**
 * #873 — le menu d'une ligne de tableau (motif « menu button » de l'APG), testé par tests/unit/menuDeLigne873.test.js.
 *
 * - Le bouton porte le nom accessible donné par la ligne (`libelle`, ex. « Actions pour Aya Kouassi ») : on sait quel
 *   compte il ouvre. Les attributs passés au composant (classe, data-test) vont au BOUTON.
 * - Le menu est rendu dans <body>, en position fixe, placé par `placerMenu` : aucun cadre `overflow: hidden` ne le
 *   coupe, et il reste dans la fenêtre (390 px, dernière ligne). Il suit son bouton au défilement et au redimensionnement.
 * - Clavier : à l'ouverture (clic, Entrée, Espace, Flèche bas) le focus va au 1er élément, Flèche haut au dernier ;
 *   flèches (en boucle), Début, Fin ; Échap ferme et rend le focus au bouton ; Tab ferme et rend le focus au bouton,
 *   sans empêcher la tabulation, qui continue donc de la ligne. Un appui hors du menu le ferme.
 *
 * `elements` : [{ cle, libelle, icone, vers?, test? }] ; un élément à `vers` est un lien, les autres émettent
 * `choisir(cle)`.
 */
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { placerMenu } from '@/utils/placerMenu'

defineOptions({ inheritAttrs: false })

defineProps({
  libelle: { type: String, required: true },
  elements: { type: Array, required: true },
})
const emit = defineEmits(['choisir'])

const id = useId()
const idBouton = `menu-de-ligne-${id}-bouton`
const idMenu = `menu-de-ligne-${id}`
const ouvert = ref(false)
const place = ref(null)
const bouton = ref(null)
const menu = ref(null)

const elementsDuMenu = () => [...(menu.value?.querySelectorAll('[role="menuitem"]') ?? [])]
const focaliser = (index) => {
  const liste = elementsDuMenu()
  if (liste.length > 0) liste[(index + liste.length) % liste.length].focus()
}

function placer() {
  if (!ouvert.value || !bouton.value || !menu.value) return
  const a = bouton.value.getBoundingClientRect()
  place.value = placerMenu({
    ancre: { gauche: a.left, haut: a.top, droite: a.right, bas: a.bottom },
    menu: { largeur: menu.value.offsetWidth, hauteur: menu.value.offsetHeight },
    fenetre: { largeur: document.documentElement.clientWidth, hauteur: window.innerHeight },
  })
}

let image = 0
const replacer = () => {
  if (image) cancelAnimationFrame(image)
  image = requestAnimationFrame(() => {
    image = 0
    placer()
  })
}
const appuiAilleurs = (e) => {
  if (!bouton.value?.contains(e.target) && !menu.value?.contains(e.target)) fermer(false)
}
const ecouter = (oui) => {
  const methode = oui ? 'addEventListener' : 'removeEventListener'
  document[methode]('pointerdown', appuiAilleurs, true)
  window[methode]('scroll', replacer, true)
  window[methode]('resize', replacer)
}

async function ouvrir(focus = 0) {
  if (!ouvert.value) {
    ouvert.value = true
    place.value = null
    ecouter(true)
  }
  await nextTick()
  placer()
  // Le menu n'est visible (donc focalisable) qu'une fois placé : le focus attend ce rendu.
  await nextTick()
  focaliser(focus)
}

function fermer(rendreLeFocus) {
  if (!ouvert.value) return
  ouvert.value = false
  place.value = null
  ecouter(false)
  if (image) cancelAnimationFrame(image)
  image = 0
  if (rendreLeFocus) bouton.value?.focus()
}

const basculer = () => (ouvert.value ? fermer(true) : ouvrir(0))

function choisir(el) {
  fermer(false)
  emit('choisir', el.cle)
}

function toucheDuBouton(e) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    ouvrir(e.key === 'ArrowDown' ? 0 : -1)
  }
}

function toucheDuMenu(e) {
  const liste = elementsDuMenu()
  const actuel = liste.indexOf(document.activeElement)
  const deplacements = { ArrowDown: actuel + 1, ArrowUp: actuel - 1, Home: 0, End: -1 }
  if (e.key in deplacements) {
    e.preventDefault()
    focaliser(deplacements[e.key])
  } else if (e.key === 'Escape') {
    e.preventDefault()
    fermer(false)
  } else if (e.key === 'Tab') {
    fermer(true)
  } else if (e.key === ' ' && document.activeElement?.tagName === 'A') {
    e.preventDefault()
    document.activeElement.click()
  }
}

onBeforeUnmount(() => fermer(false))
</script>

<style scoped>
.menu-de-ligne {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--z-popover);
  visibility: hidden;
  min-width: 12rem;
  max-height: calc(100vh - 1rem);
  margin: 0;
  padding: var(--spacing-xs, 0.25rem);
  overflow-y: auto;
  list-style: none;
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-xl);
}

/* Visible une fois placé : jamais un instant en haut à gauche de la page. */
.menu-de-ligne--place {
  visibility: visible;
}

.menu-de-ligne__element {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  width: 100%;
  min-height: 2.75rem;
  padding: 0 var(--spacing-md);
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text-primary);
  font-size: var(--font-size-sm);
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}

.menu-de-ligne__element:hover,
.menu-de-ligne__element:focus-visible {
  background: var(--bg-hover);
}

.menu-de-ligne__element:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}
</style>
