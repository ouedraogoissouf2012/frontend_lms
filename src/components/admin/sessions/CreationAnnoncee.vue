<template>
  <!-- Région présente DÈS le montage (une région ajoutée plus tard n'est pas annoncée) ; seul son contenu change. -->
  <div class="creation-annoncee" :class="{ banner: creation }" role="status" aria-live="polite">
    <template v-if="creation?.genre === 'session'">
      <span>{{ phraseDeSession(creation.objet) }}</span>
      <BaseButton v-if="Number.isInteger(creation.objet?.id)" type="button" variant="secondary" @click="$emit('voir', creation.objet.id)">
        Voir la session
      </BaseButton>
    </template>
    <template v-else-if="creation?.genre === 'formation'">
      <span>{{ phraseDeFormation(creation.objet) }}</span>
      <BaseButton type="button" variant="secondary" @click="$emit('creer-session')">Créer une session pour cette formation</BaseButton>
    </template>
  </div>
</template>

<script setup>
/**
 * #867-b (décision du 23/12) : après une création en fenêtre, la PAGE dit ce qui a été créé, avec l'étape suivante
 * (#783, #784, R3), et propose d'y aller : « Voir la session » (sa carte, en tête de liste) ou « Créer une session pour
 * cette formation » (la fenêtre « Nouvelle session », la formation présélectionnée). Vocabulaire : « session » (#866 S01).
 */
import BaseButton from '@/components/ui/BaseButton.vue'

defineProps({
  /** `{ genre: 'session'|'formation', objet }` : ce que le serveur a rendu ; `null` tant que rien n'a été créé. */
  creation: { type: Object, default: null },
})

defineEmits(['voir', 'creer-session'])

const nomme = (nom, genre) => (typeof nom === 'string' && nom.trim() ? `${genre} « ${nom} » créée` : `${genre} créée`)

const phraseDeSession = (session) => `${nomme(session?.libelle, 'Session')}, en brouillon. Étape suivante : publiez-la depuis sa carte, dans la liste.`

const phraseDeFormation = (formation) => `${nomme(formation?.titre, 'Formation')}. Étape suivante : créez une session pour cette formation.`
</script>

<style scoped>
.creation-annoncee {
  margin: 0;
}

.banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm) var(--spacing-md);
  padding: var(--spacing-md) var(--spacing-lg);
  margin-bottom: var(--spacing-md);
  font-weight: 500;
  color: var(--success-text);
  background: var(--success-bg);
  border: 1px solid var(--success-border);
  border-radius: var(--radius-lg);
}
</style>
