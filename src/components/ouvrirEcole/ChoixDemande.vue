<template>
  <fieldset
    :id="champ.cle"
    role="radiogroup"
    aria-required="true"
    :aria-invalid="erreur ? 'true' : null"
    :aria-describedby="erreur ? idErreur : null"
    class="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0"
    :class="{ 'border-l-[3px] border-solid border-red-700 pl-3': erreur }"
    @focusout="sortir"
  >
    <legend class="mb-1.5 p-0 text-sm font-semibold text-slate-800">{{ champ.libelle }}</legend>
    <span v-if="erreur" :id="idErreur" class="flex gap-1.5 text-[13px] leading-[18px] text-red-700">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="mt-px flex-none">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 7v6M12 17h.01" />
      </svg>
      {{ erreur }}
    </span>
    <div class="flex flex-col gap-2">
      <label
        v-for="option in champ.choix"
        :key="option.valeur"
        :for="idDe(option)"
        class="box-border flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] py-2.5 text-base leading-[22px] text-slate-900 focus-within:ring-4 focus-within:ring-blue-600/15 lg:min-h-[46px] lg:text-[15px]"
        :class="modelValue === option.valeur ? 'border-2 border-blue-600 bg-blue-50 px-[13px]' : 'border border-bordure-champ-acces bg-white px-3.5'"
      >
        <input
          :id="idDe(option)"
          type="radio"
          :name="champ.cle"
          :value="option.valeur"
          :checked="modelValue === option.valeur"
          class="m-0 h-[18px] w-[18px] flex-none cursor-pointer accent-blue-600"
          @change="emit('update:modelValue', option.valeur)"
        >
        {{ option.libelle }}
      </label>
    </div>
  </fieldset>
</template>

<script setup>
// #865 E01 — un champ à choix unique de la demande d'ouverture (le type d'établissement) : des boutons radio, pas une
// liste déroulante, pour que chaque libellé se lise en entier, même au téléphone. Le groupe (role="radiogroup", sous sa
// légende) porte l'exigence, aria-invalid et le message d'erreur, dit juste sous la légende, avant les choix. Son id
// est la clé du champ : l'encadré des erreurs y mène (la vue place le focus sur le choix retenu, sinon le premier).
// Le champ est « quitté » quand le focus sort du groupe, pas quand il passe d'un choix à l'autre.
import { computed } from 'vue'

const props = defineProps({
  champ: { type: Object, required: true },
  modelValue: { type: String, default: '' },
  erreur: { type: String, default: null },
})
const emit = defineEmits(['update:modelValue', 'quitter'])

const idErreur = computed(() => `${props.champ.cle}-erreur`)
const idDe = (option) => `${props.champ.cle}-${option.valeur}`

function sortir(evenement) {
  if (!evenement.currentTarget.contains(evenement.relatedTarget)) emit('quitter')
}
</script>
