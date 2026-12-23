<template>
  <!-- Au téléphone, sous le formulaire : les étapes, puis ce que l'école aura (maquette « Proposition 2 »). -->
  <div class="flex flex-col gap-7">
    <section class="flex flex-col gap-3.5 border-t border-slate-200 pt-6">
      <h2 class="m-0 text-[13px] font-semibold uppercase tracking-[0.08em] text-slate-600">Comment ça se passe</h2>
      <EtapesDemande />
    </section>
    <section class="flex flex-col gap-3 rounded-xl bg-blue-50 p-[18px]">
      <h2 class="m-0 text-base font-bold leading-[22px] text-blue-900">Ce que votre école aura</h2>
      <ul class="m-0 flex list-none flex-col gap-2.5 p-0">
        <li v-for="atout in ATOUTS" :key="atout" class="flex items-center gap-2.5 text-sm leading-5 text-slate-800">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="flex-none text-blue-700">
            <path d="M20 6L9 17l-5-5" />
          </svg>
          {{ atout }}
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup>
// #847 — au téléphone, le panneau du grand écran passe sous le formulaire.
import { ATOUTS } from '@/constants/ouvrirEcole'
import EtapesDemande from './EtapesDemande.vue'
</script>
