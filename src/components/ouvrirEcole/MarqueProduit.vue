<template>
  <div class="relative flex items-center" :class="petit ? 'gap-2.5' : 'gap-3'">
    <div class="flex items-center justify-center bg-white" :class="petit ? 'h-[34px] w-[34px] rounded-[9px]' : 'h-10 w-10 rounded-[10px]'">
      <svg
        aria-hidden="true"
        :width="petit ? 20 : 24"
        :height="petit ? 20 : 24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        class="text-blue-700"
      >
        <path d="M2 9l10-5 10 5-10 5z" />
        <path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" />
      </svg>
    </div>
    <span class="font-bold tracking-[0.02em]" :class="petit ? 'text-[15px]' : 'text-[17px]'">{{ MARQUE }}</span>
  </div>
</template>

<script setup>
// #847 — la marque du produit, en tête du panneau (grand écran) et du bandeau (téléphone), selon la maquette.
import { MARQUE } from '@/constants/ouvrirEcole'

defineProps({
  petit: { type: Boolean, default: false },
})
</script>
