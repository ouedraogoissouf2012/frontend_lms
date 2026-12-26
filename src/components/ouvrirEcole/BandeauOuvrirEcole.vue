<template>
  <!-- Téléphone et tablette (< 1024px) : le bandeau bleu en haut de la maquette. -->
  <header class="relative flex flex-col gap-5 overflow-hidden bg-blue-900 px-5 pb-7 pt-6 text-white lg:hidden">
    <div aria-hidden="true" class="absolute -right-[90px] -top-[90px] h-[220px] w-[220px] rounded-full border-[40px] border-white/[0.06]" />
    <MarqueProduit petit />
    <div v-if="avecTitre" class="relative flex flex-col gap-2">
      <h1 class="m-0 text-[26px] font-bold leading-8">{{ TITRE }}</h1>
      <p class="m-0 text-[15px] leading-[22px] text-blue-100">{{ INTRODUCTION }}</p>
    </div>
  </header>
</template>

<script setup>
// #847 — le bandeau de /ouvrir-une-ecole au téléphone. Une fois la demande envoyée, il ne garde que la marque : le
// titre de la page est alors celui de l'écran de confirmation.
import { INTRODUCTION, TITRE } from '@/constants/ouvrirEcole'
import MarqueProduit from './MarqueProduit.vue'

defineProps({
  avecTitre: { type: Boolean, default: true },
})
</script>
