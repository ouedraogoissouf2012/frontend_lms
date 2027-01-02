<template>
  <div class="empty-state" :data-etat="etat">
    <template v-if="etat === 'sans-session'">
      <h3 class="empty-title">Aucune session pour le moment</h3>
      <p class="empty-message">Créez la première session de votre établissement.</p>
      <BaseButton type="button" variant="primary" @click="$emit('creer')">Créer ma première session</BaseButton>
    </template>
    <p v-else class="empty-message">{{ ERROR_MESSAGES.periodesArchiveesMasquees }}</p>
  </div>
</template>

<script setup>
/**
 * Les états vides de la liste des sessions (#867-b, recette du 22/12 : CL05 appliqué à Sessions, UX01), DISTINCTS :
 * - `sans-session` : l'école n'a aucune session, archivées comprises ; « Créer ma première session » ouvre la fenêtre ;
 * - `archivees-masquees` : des sessions existent, toutes archivées, et la case qui les montre est décochée (#611).
 * L'erreur de chargement n'est PAS un état vide : l'écran la dit, avec « Réessayer » sur une panne passagère.
 */
import BaseButton from '@/components/ui/BaseButton.vue'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

defineProps({
  etat: { type: String, required: true, validator: (v) => ['sans-session', 'archivees-masquees'].includes(v) },
})

defineEmits(['creer'])
</script>

<style scoped>
.empty-state {
  display: grid;
  justify-items: center;
  gap: var(--spacing-md);
  padding: var(--spacing-xl) var(--spacing-lg);
  margin-bottom: var(--spacing-md);
  text-align: center;
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
}

.empty-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.empty-message {
  margin: 0;
  line-height: 1.6;
  color: var(--text-secondary);
}
</style>
