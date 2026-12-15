<template>
  <!-- Grand écran (≥ 1024px) : le panneau bleu de la maquette, fluide (360 à 600px), marges réduites sous 1280px. -->
  <aside
    class="relative hidden w-[clamp(360px,42%,600px)] flex-none flex-col justify-between overflow-hidden bg-blue-900 px-10 py-12 text-white lg:flex xl:px-16 xl:py-14"
  >
    <div aria-hidden="true" class="absolute -right-[140px] -top-[140px] h-[420px] w-[420px] rounded-full border-[64px] border-white/[0.06]" />
    <div aria-hidden="true" class="absolute -bottom-[120px] -left-[90px] h-[300px] w-[300px] rounded-full bg-white/5" />

    <MarqueProduit />

    <div class="relative flex flex-col gap-8">
      <div class="flex flex-col gap-3.5">
        <h2 class="m-0 text-[40px] font-bold leading-[48px] tracking-[-0.01em]">{{ ACCROCHE.titre }}</h2>
        <p class="m-0 text-[17px] leading-[26px] text-blue-100">{{ ACCROCHE.texte }}</p>
      </div>
      <ul v-if="variante === 'formulaire'" class="m-0 flex list-none flex-col gap-3.5 p-0">
        <li v-for="atout in ATOUTS" :key="atout" class="flex items-center gap-3 text-base leading-[22px]">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="flex-none text-blue-300">
            <path d="M20 6L9 17l-5-5" />
          </svg>
          {{ atout }}
        </li>
      </ul>
    </div>

    <div v-if="variante !== 'envoyee'" class="relative flex flex-col gap-4">
      <span class="text-[13px] font-semibold uppercase tracking-[0.08em] text-blue-300">Comment ça se passe</span>
      <EtapesDemande sur-panneau />
    </div>
    <div v-else class="h-7" />
  </aside>
</template>

<script setup>
// #847 — le panneau gauche de /ouvrir-une-ecole (maquette « Proposition 2 ») : la marque, l'accroche, les 4 points
// forts (formulaire seulement) et les 3 étapes (sauf une fois la demande envoyée), comme les 3 écrans de la maquette.
import { ACCROCHE, ATOUTS } from '@/constants/ouvrirEcole'
import EtapesDemande from './EtapesDemande.vue'
import MarqueProduit from './MarqueProduit.vue'

defineProps({
  variante: {
    type: String,
    default: 'formulaire',
    validator: (v) => ['formulaire', 'erreurs', 'envoyee'].includes(v),
  },
})
</script>
