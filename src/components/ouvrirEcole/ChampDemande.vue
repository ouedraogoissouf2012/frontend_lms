<template>
  <div class="flex flex-col gap-1.5">
    <label :for="champ.cle" class="text-sm font-semibold text-slate-800">{{ champ.libelle }}</label>
    <textarea
      v-if="champ.multiligne"
      :id="champ.cle"
      :name="champ.cle"
      :value="modelValue"
      rows="3"
      :placeholder="champ.placeholder"
      :aria-invalid="erreur ? 'true' : null"
      :aria-describedby="decritPar"
      class="box-border block w-full resize-y rounded-[10px] bg-white py-[11px] text-base leading-[22px] text-slate-900 placeholder:text-slate-500 focus:outline-none lg:text-[15px]"
      :class="bordure"
      @input="emit('update:modelValue', $event.target.value)"
      @blur="emit('quitter')"
    />
    <div v-else class="flex gap-2">
      <slot name="avant" />
      <div class="relative min-w-0 flex-1">
        <input
          :id="champ.cle"
          :name="champ.cle"
          :value="modelValue"
          :type="champ.type"
          :autocomplete="champ.autocomplete"
          :placeholder="champ.placeholder"
          :aria-invalid="erreur ? 'true' : null"
          :aria-describedby="decritPar"
          class="box-border block h-12 w-full rounded-[10px] bg-white text-base text-slate-900 placeholder:text-slate-500 focus:outline-none lg:h-[46px] lg:text-[15px]"
          :class="[bordure, { 'pr-10': valide }]"
          @input="emit('update:modelValue', $event.target.value)"
          @blur="emit('quitter')"
        >
        <svg
          v-if="valide"
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-green-700"
        >
          <path d="M20 6L9 17l-5-5" />
        </svg>
      </div>
    </div>
    <div v-if="erreur || compteur" class="flex justify-between gap-3 text-[13px] leading-[18px]">
      <span v-if="erreur" :id="idErreur" class="flex gap-1.5 text-red-700">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="mt-px flex-none">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 7v6M12 17h.01" />
        </svg>
        {{ erreur }}
      </span>
      <span v-if="compteur" class="ml-auto flex-none text-slate-600">{{ compteur }}</span>
    </div>
    <span v-if="!erreur && champ.aide" :id="idAide" class="text-[13px] leading-[18px] text-slate-600">{{ champ.aide }}</span>
  </div>
</template>

<script setup>
// #847 — un champ de la demande d'ouverture, selon la maquette « Proposition 2 » : libellé, saisie, aide ou erreur.
// Le champ en erreur porte aria-invalid ; aria-describedby désigne le message d'erreur (qui remplace l'aide), sinon
// l'aide. Les formations prévues comptent leurs caractères jusqu'au minimum du serveur. Le créneau « avant » range un
// contrôle devant la saisie, sur la même ligne (#865 T53 : l'indicatif du téléphone).
import { computed } from 'vue'
import { MIN_FORMATIONS, longueur } from '@/utils/demandeEcole'

const props = defineProps({
  champ: { type: Object, required: true },
  modelValue: { type: String, default: '' },
  erreur: { type: String, default: null },
  valide: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'quitter'])

const idErreur = computed(() => `${props.champ.cle}-erreur`)
const idAide = computed(() => `${props.champ.cle}-aide`)
const decritPar = computed(() => (props.erreur ? idErreur.value : props.champ.aide ? idAide.value : null))

/** Bordure de la maquette (3,6:1 sur blanc) ; 2px rouges en erreur ; 2px bleus et un halo au focus. */
const bordure = computed(() => (props.erreur
  ? 'border-2 border-red-700 px-[13px]'
  : 'border border-bordure-champ-acces px-3.5 focus:border-2 focus:border-blue-600 focus:px-[13px] focus:ring-4 focus:ring-blue-600/15'))

/** « n / 10 » tant que les formations n'atteignent pas le minimum, dès la première frappe ou une fois accusées. */
const compteur = computed(() => {
  if (props.champ.cle !== 'usage_prevu') return null
  const n = longueur(props.modelValue)
  return (n > 0 || props.erreur) && n < MIN_FORMATIONS ? `${n} / ${MIN_FORMATIONS}` : null
})
</script>
