<template>
  <div class="rejoindre-issue">
    <span class="rejoindre-pastille" :class="`rejoindre-pastille--${textes.pastille}`" aria-hidden="true">
      <svg v-if="textes.pastille === 'succes'" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20 6L9 17l-5-5" />
      </svg>
      <svg v-else-if="textes.pastille === 'attente'" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      <svg v-else width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </svg>
    </span>
    <div class="rejoindre-issue__entete">
      <!-- tabindex="-1" : la vue y porte le focus quand l'issue paraît (clavier et lecteur d'écran). -->
      <h1 id="rejoindre-titre" ref="titreEl" class="rejoindre-titre" tabindex="-1">{{ titre }}</h1>
      <p class="rejoindre-texte">{{ textes.phrase }}</p>
    </div>
    <div class="rejoindre-issue__actions">
      <router-link
        v-for="lien in textes.liens"
        :key="lien.vers"
        :to="lien.vers"
        class="rejoindre-action rejoindre-issue__action"
        :class="lien.plein ? 'rejoindre-bouton' : 'rejoindre-action--secondaire'"
      >
        {{ lien.texte }}
      </router-link>
    </div>
    <button type="button" class="rejoindre-lien" @click="emit('recommencer')">{{ AUTRE_CLASSE }}</button>
  </div>
</template>

<script setup>
/**
 * #856 — l'issue d'un envoi réussi (planches 2, 3 et 4 de la maquette validée) : rejointe, en attente de l'école, ou
 * déjà inscrit. Le titre porte le `libelle` rendu par le serveur, ou retombe sur un texte du front.
 */
import { computed, ref } from 'vue'
import { AUTRE_CLASSE, ISSUE, ISSUES, titreDeLIssue } from '@/constants/rejoindreClasse'
import './rejoindre.css'

defineOptions({ name: 'RejoindreIssue' })

const props = defineProps({
  issue: { type: String, required: true, validator: (v) => Object.values(ISSUE).includes(v) },
  libelle: { type: String, default: null },
})
const emit = defineEmits(['recommencer'])

const textes = computed(() => ISSUES[props.issue])
const titre = computed(() => titreDeLIssue(props.issue, props.libelle))

const titreEl = ref(null)
defineExpose({ focaliser: () => titreEl.value?.focus() })
</script>

<style scoped>
.rejoindre-issue {
  display: flex;
  flex-direction: column;
  gap: 1.375rem;
}

.rejoindre-issue__entete {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.rejoindre-issue__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.rejoindre-issue__action {
  flex: 1 1 10rem;
  block-size: 3rem;
  font-size: 0.9375rem;
}
</style>
