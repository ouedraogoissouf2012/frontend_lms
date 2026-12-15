<template>
  <div
    ref="racine"
    role="alert"
    tabindex="-1"
    class="flex gap-3 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
  >
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mt-px flex-none text-red-700">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 7v6M12 17h.01" />
    </svg>
    <div class="flex flex-col gap-1 text-sm leading-5 text-red-900">
      <strong>{{ resumeDesErreurs(champs.length) }}</strong>
      <span>
        <template v-for="(champ, i) in champs" :key="champ.cle">
          <span v-if="i" aria-hidden="true"> · </span>
          <a :href="`#${champ.cle}`" class="text-red-800 underline hover:text-red-900" @click.prevent="emit('aller', champ.cle)">{{ champ.court }}</a>
        </template>
      </span>
    </div>
  </div>
</template>

<script setup>
// #847 — l'encadré des erreurs, en haut du formulaire, après un envoi refusé (maquette « Proposition 2 ») : il compte
// les champs à corriger et mène à chacun. role="alert" l'annonce ; il reçoit le focus quand l'envoi est refusé.
import { ref } from 'vue'
import { resumeDesErreurs } from '@/utils/demandeEcole'

defineProps({
  champs: { type: Array, required: true },
})
const emit = defineEmits(['aller'])

const racine = ref(null)
defineExpose({ focus: () => racine.value?.focus() })
</script>
