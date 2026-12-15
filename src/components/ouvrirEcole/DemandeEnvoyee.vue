<template>
  <div role="status" class="flex w-full max-w-[480px] flex-col gap-7">
    <div class="flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
      <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="text-green-700">
        <path d="M20 6L9 17l-5-5" />
      </svg>
    </div>
    <div class="flex flex-col gap-2.5">
      <h1 ref="titre" tabindex="-1" class="m-0 text-[30px] font-bold leading-9 tracking-[-0.01em] focus:outline-none">Demande envoyée</h1>
      <p class="m-0 text-base leading-6 text-slate-700">Merci {{ demande.nom }}. Nous avons bien reçu la demande d'ouverture de <strong>{{ demande.ecole }}</strong>.</p>
    </div>

    <ol class="m-0 flex list-none flex-col p-0">
      <li v-for="(etape, i) in ETAPES_ENVOYEE" :key="etape.titre" class="flex gap-4">
        <div class="flex flex-col items-center">
          <span v-if="i === 0" class="flex h-7 w-7 items-center justify-center rounded-full bg-green-700">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="text-white">
              <path d="M20 6L9 17l-5-5" />
            </svg>
          </span>
          <span
            v-else
            class="box-border flex h-7 w-7 items-center justify-center rounded-full border-2 text-[13px] font-bold"
            :class="i === 1 ? 'border-blue-600 text-blue-700' : 'border-slate-400 text-slate-600'"
          >{{ i + 1 }}</span>
          <span v-if="i < ETAPES_ENVOYEE.length - 1" class="min-h-5 w-0.5 flex-1 bg-slate-300" />
        </div>
        <div class="flex flex-col gap-0.5" :class="{ 'pb-5': i < ETAPES_ENVOYEE.length - 1 }">
          <span v-if="i === 0" class="sr-only">Étape terminée : </span>
          <strong class="text-[15px] leading-7">{{ etape.titre }}</strong>
          <span v-if="etape.texte" class="text-sm leading-5 text-slate-600">{{ etape.texte }}</span>
          <span v-else class="text-sm leading-5 text-slate-600">Si la demande est acceptée, un lien arrive à <strong class="text-slate-900">{{ demande.email }}</strong> : vous y choisissez votre mot de passe.</span>
        </div>
      </li>
    </ol>

    <div class="flex gap-3 rounded-[10px] bg-slate-100 px-4 py-3.5 text-sm leading-5 text-slate-700">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="flex-none text-slate-600">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </svg>
      <span>Rien reçu ? Regardez dans les courriers indésirables avant de refaire une demande.</span>
    </div>

    <router-link to="/login" class="flex min-h-11 items-center self-start text-[15px] font-semibold text-blue-700 hover:text-blue-900">Retour à la connexion</router-link>
  </div>
</template>

<script setup>
// #847 — l'écran « Demande envoyée » de la maquette « Proposition 2 » : role="status", l'école nommée, les 3 étapes
// (la 1re terminée, dite aussi aux lecteurs d'écran), l'adresse où arrivera le lien, le conseil, le retour. Le focus
// va sur le titre à l'affichage, pour que la confirmation soit lue.
import { onMounted, ref } from 'vue'
import { ETAPES_ENVOYEE } from '@/constants/ouvrirEcole'

defineProps({
  demande: { type: Object, required: true },
})

const titre = ref(null)
onMounted(() => titre.value?.focus())
</script>
