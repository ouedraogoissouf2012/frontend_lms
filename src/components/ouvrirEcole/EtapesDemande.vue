<template>
  <!-- Dans le panneau bleu : 3 colonnes, l'étape 1 pleine ; au téléphone : une liste, sur fond blanc. Dessous, dans les
       deux cas, quoi faire si le lien tarde (#865, E04). -->
  <div class="flex flex-col" :class="surPanneau ? 'gap-5' : 'gap-4'">
    <ol
      v-if="surPanneau"
      class="m-0 grid list-none grid-cols-3 gap-4 p-0"
    >
      <li v-for="(etape, i) in ETAPES" :key="etape" class="flex flex-col gap-2">
        <span
          class="box-border flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold"
          :class="i === 0 ? 'bg-white text-blue-900' : 'border-2 border-blue-300 text-white'"
        >{{ i + 1 }}</span>
        <span class="text-sm leading-5" :class="i === 0 ? 'text-white' : 'text-blue-100'">{{ etape }}</span>
      </li>
    </ol>
    <ol v-else class="m-0 flex list-none flex-col gap-3 p-0">
      <li v-for="(etape, i) in ETAPES" :key="etape" class="flex items-center gap-3 text-[15px] leading-[22px]">
        <span
          class="box-border flex h-7 w-7 flex-none items-center justify-center rounded-full text-[13px] font-bold"
          :class="i === 0 ? 'bg-blue-600 text-white' : 'border-2 border-blue-600 text-blue-700'"
        >{{ i + 1 }}</span>
        {{ etape }}
      </li>
    </ol>
    <p class="m-0 text-sm leading-5" :class="surPanneau ? 'text-blue-100' : 'text-slate-600'">{{ SI_RIEN_RECU }}</p>
  </div>
</template>

<script setup>
// #847 — « Comment ça se passe » : les 3 étapes d'une demande, avant l'envoi, selon la maquette. Elles disent qui
// valide et par quel canal ; #865 (recette du 22/12, E04) y ajoute quoi faire si le lien tarde, sans délai ni contact.
import { ETAPES, SI_RIEN_RECU } from '@/constants/ouvrirEcole'

defineProps({
  surPanneau: { type: Boolean, default: false },
})
</script>
