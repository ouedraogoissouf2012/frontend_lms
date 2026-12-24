<template>
  <!--
    #816 : un 404 du heartbeat SANS motif (séance introuvable, ou serveur d'avant lms_backend#1903) ne ferme plus la
    salle en silence. Elle reste ouverte, et ce bandeau dit la vérité : la présence n'est plus comptée tant que l'élève
    ne revient pas. Le bouton fait le même `join` que le retour automatique.
  -->
  <div v-if="visioStore.presenceNonSuivie" class="presence-non-suivie" role="status">
    <span>Votre présence n’est plus suivie.</span>
    <button type="button" class="presence-non-suivie__revenir" :disabled="enCours" @click="revenir">
      Revenir dans le cours
    </button>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useVisioStore } from '@/stores/visio'

const visioStore = useVisioStore()
const enCours = ref(false)

async function revenir() {
  enCours.value = true
  try {
    await visioStore.revenirDansLeCours()
  } finally {
    enCours.value = false
  }
}
</script>

<style scoped>
.presence-non-suivie {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 1rem;
  background: var(--warning-bg);
  border-bottom: 1px solid var(--warning-border);
  color: var(--warning-text);
  font-size: 0.875rem;
}

.presence-non-suivie__revenir {
  padding: 0.3rem 0.8rem;
  border: 1px solid var(--warning-border);
  border-radius: 0.375rem;
  background: var(--bg-primary);
  color: var(--text-primary);
  font-weight: 500;
  cursor: pointer;
}

.presence-non-suivie__revenir:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
