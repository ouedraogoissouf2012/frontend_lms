<template>
  <div ref="racine" class="relative flex-none" @focusout="surSortieDuFocus">
    <button
      :id="id"
      ref="bouton"
      type="button"
      aria-haspopup="listbox"
      :aria-expanded="ouvert ? 'true' : 'false'"
      :aria-controls="ouvert ? idListe : null"
      :aria-label="`Indicatif du pays : ${choisi.nom} (+${choisi.indicatif})`"
      class="box-border flex h-12 items-center gap-1.5 rounded-[10px] border border-bordure-champ-acces bg-white px-3 text-base text-slate-900 focus:border-2 focus:border-blue-600 focus:px-[11px] focus:outline-none focus:ring-4 focus:ring-blue-600/15 lg:h-[46px] lg:text-[15px]"
      @click="basculer"
      @keydown.down.prevent="ouvrir"
    >
      <span>+{{ choisi.indicatif }}</span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="flex-none text-slate-600">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>

    <div
      v-if="ouvert"
      class="absolute left-0 z-20 flex w-[min(320px,calc(100vw-40px))] flex-col rounded-[10px] border border-slate-200 bg-white shadow-lg"
      :class="versLeHaut ? 'bottom-full mb-1' : 'top-full mt-1'"
    >
      <div class="p-2">
        <input
          :id="`${id}-recherche`"
          ref="recherche"
          v-model="requete"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          :aria-controls="idListe"
          :aria-activedescendant="actif ? idOption(actif) : null"
          aria-label="Rechercher un pays ou un indicatif"
          placeholder="Rechercher un pays ou un indicatif"
          autocomplete="off"
          class="box-border block h-11 w-full rounded-lg border border-bordure-champ-acces bg-white px-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-2 focus:border-blue-600 focus:px-[11px] focus:outline-none"
          @keydown="auClavier"
        >
      </div>
      <ul :id="idListe" role="listbox" aria-label="Pays" tabindex="-1" class="m-0 max-h-64 list-none overflow-y-auto p-1 focus:outline-none">
        <li
          v-for="pays in trouves"
          :id="idOption(pays.code)"
          :key="pays.code"
          role="option"
          :aria-selected="pays.code === actif ? 'true' : 'false'"
          class="flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2.5 text-[15px] leading-5 text-slate-900"
          :class="{ 'bg-blue-50': pays.code === actif, 'font-semibold': pays.code === modelValue }"
          @mousedown.prevent
          @mousemove="actif = pays.code"
          @click="choisir(pays.code)"
        >
          <span>{{ pays.nom }}</span>
          <span class="flex-none text-slate-600">+{{ pays.indicatif }}</span>
        </li>
      </ul>
      <p role="status" :class="trouves.length ? 'sr-only' : 'm-0 px-4 pb-3 text-sm text-slate-600'">{{ trouves.length ? '' : 'Aucun pays ne correspond.' }}</p>
    </div>
  </div>
</template>

<script setup>
// #865 T53 (recette du 22/12, décision du user du 01/01/2027) — l'indicatif du téléphone de /ouvrir-une-ecole : un
// bouton qui dit l'indicatif choisi (« +225 » par défaut) et ouvre la liste de TOUS les pays, avec sa recherche (par
// nom, code ou indicatif ; utils/indicatifsPays.js). Motif « combobox à liste » : la recherche garde le focus et
// désigne l'option active (aria-activedescendant) ; flèches haut et bas, Entrée choisit, Échap ferme ; le focus revient
// au bouton. Un clic hors du sélecteur, ou Tab, ferme sans rien changer. Couleurs propres, comme le reste de la page.
// La liste s'ouvre vers le haut quand la place manque sous le bouton et qu'il y en a plus au-dessus.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { INDICATIFS, PAYS_PAR_DEFAUT, listeDesPays, rechercherPays } from '@/utils/indicatifsPays'

const props = defineProps({
  id: { type: String, required: true },
  modelValue: { type: String, default: PAYS_PAR_DEFAUT },
})
const emit = defineEmits(['update:modelValue'])

const PAYS = listeDesPays()
const racine = ref(null)
const bouton = ref(null)
const recherche = ref(null)
const ouvert = ref(false)
const requete = ref('')
const actif = ref(null)
const versLeHaut = ref(false)

/** La hauteur de la liste ouverte : la recherche (60px), 16rem d'options (256px), les marges. */
const HAUTEUR_LISTE = 330

const idListe = computed(() => `${props.id}-liste`)
const idOption = (code) => `${props.id}-${code}`
const choisi = computed(() => PAYS.find((p) => p.code === props.modelValue) ?? PAYS.find((p) => p.code === PAYS_PAR_DEFAUT))
const trouves = computed(() => rechercherPays(PAYS, requete.value))

// Chaque recherche rend active la première option trouvée.
watch(requete, () => { actif.value = trouves.value[0]?.code ?? null })

function montrerActif() {
  nextTick(() => document.getElementById(idOption(actif.value))?.scrollIntoView?.({ block: 'nearest' }))
}

function surClicDehors(evenement) {
  if (!racine.value?.contains(evenement.target)) fermer(false)
}

// La recherche est vidée à la FERMETURE : à l'ouverture, aucun observateur ne passe après le pays choisi, qui est
// l'option active dès le premier rendu de la liste.
async function ouvrir() {
  if (ouvert.value) return
  const { top, bottom } = bouton.value.getBoundingClientRect()
  const dessous = window.innerHeight - bottom
  versLeHaut.value = dessous < HAUTEUR_LISTE && top > dessous
  ouvert.value = true
  actif.value = INDICATIFS[props.modelValue] ? props.modelValue : PAYS_PAR_DEFAUT
  document.addEventListener('mousedown', surClicDehors)
  await nextTick()
  recherche.value?.focus()
  montrerActif()
}

function fermer(rendreLeFocus) {
  if (!ouvert.value) return
  ouvert.value = false
  requete.value = ''
  document.removeEventListener('mousedown', surClicDehors)
  if (rendreLeFocus) bouton.value?.focus()
}

function basculer() {
  if (ouvert.value) fermer(true)
  else ouvrir()
}

function choisir(code) {
  emit('update:modelValue', code)
  fermer(true)
}

function deplacer(pas) {
  const codes = trouves.value.map((p) => p.code)
  if (!codes.length) return
  const i = Math.min(Math.max(codes.indexOf(actif.value) + pas, 0), codes.length - 1)
  actif.value = codes[i]
  montrerActif()
}

function auClavier(evenement) {
  if (evenement.key === 'ArrowDown') { evenement.preventDefault(); deplacer(1) }
  else if (evenement.key === 'ArrowUp') { evenement.preventDefault(); deplacer(-1) }
  else if (evenement.key === 'Enter') { evenement.preventDefault(); if (actif.value) choisir(actif.value) }
  else if (evenement.key === 'Escape') { evenement.preventDefault(); fermer(true) }
}

/** Tab, ou le focus parti ailleurs : la liste se ferme sans rien changer. */
function surSortieDuFocus(evenement) {
  if (evenement.relatedTarget && !racine.value?.contains(evenement.relatedTarget)) fermer(false)
}

onBeforeUnmount(() => document.removeEventListener('mousedown', surClicDehors))
</script>
