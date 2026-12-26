<template>
  <div class="settings-section">
    <div class="section-header">
      <BellIcon class="section-icon" />
      <h2 class="section-title">Notifications</h2>
    </div>
    <div class="section-body">
      <div class="preference-item">
        <div class="preference-info">
          <label class="preference-label">Notifications par email</label>
          <p class="preference-description">Recevoir des notifications pour les nouvelles évaluations et cours</p>
        </div>
        <div class="preference-control">
          <label class="toggle-switch">
            <input type="checkbox" v-model="emailNotifications" @change="$emit('save')">
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
      <div class="preference-item">
        <div class="preference-info">
          <label class="preference-label" for="rappels-de-seance">Rappels de séances</label>
          <p class="preference-description">Un courriel avant chacune de vos séances en direct, avec le nombre d’apprenants inscrits. Les délais sont fixés par votre école.</p>
          <p v-if="rappels.erreurDeLecture.value" class="preference-erreur" role="alert">
            {{ rappels.erreurDeLecture.value }}
            <button v-if="rappels.peutReessayer.value" type="button" class="preference-relire" @click="rappels.charger">Réessayer</button>
          </p>
        </div>
        <div class="preference-control">
          <label class="toggle-switch">
            <input
              id="rappels-de-seance"
              type="checkbox"
              :checked="rappels.actifs.value === true"
              :disabled="rappels.actifs.value === null || rappels.enCours.value"
              @change="rappels.regler($event.target.checked)"
            >
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
/** Section « Notifications » des paramètres enseignant (#H11 ≤300).
 *  « Notifications par email » en v-model, émet `save` au changement (persistance parent, front#920) ;
 *  « Rappels de séances » lu et écrit sur le SERVEUR (front#914, lms_backend#1936) par useRappelsDeSeance. */
import { onMounted } from 'vue'
import { BellIcon } from '@heroicons/vue/24/outline'
import { useRappelsDeSeance } from '@/composables/useRappelsDeSeance'

const emailNotifications = defineModel('emailNotifications', { type: Boolean, default: true })
defineEmits(['save'])

const rappels = useRappelsDeSeance()
onMounted(rappels.charger)
</script>

<style scoped>
.settings-section {
  background: var(--card-bg);
  border-radius: 0.75rem;
  box-shadow: var(--card-shadow);
  padding: 1.5rem;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-primary);
}

.section-icon {
  width: 1.5rem;
  height: 1.5rem;
  color: var(--text-secondary);
}

.section-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.section-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* Preferences */
.preference-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 0.5rem;
}

.preference-info {
  flex: 1;
}

.preference-label {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  display: block;
  margin-bottom: 0.25rem;
}

.preference-description {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin: 0;
}

.preference-control {
  margin-left: 1rem;
}

/* Toggle Switch */
.toggle-switch {
  position: relative;
  display: inline-block;
  width: 50px;
  height: 26px;
}

.toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  cursor: pointer;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: var(--gray-300);
  transition: 0.3s;
  border-radius: 26px;
}

.toggle-slider:before {
  position: absolute;
  content: "";
  height: 20px;
  width: 20px;
  left: 3px;
  bottom: 3px;
  background-color: white;
  transition: 0.3s;
  border-radius: 50%;
}

input:checked + .toggle-slider {
  background-color: var(--blue-500);
}

input:checked + .toggle-slider:before {
  transform: translateX(24px);
}

@media (max-width: 768px) {
  .preference-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }

  .preference-control {
    margin-left: 0;
  }
}
.toggle-switch input:disabled + .toggle-slider {
  cursor: not-allowed;
  opacity: 0.5;
}

.preference-erreur {
  margin: 0.375rem 0 0;
  color: var(--error-text);
  font-size: 0.875rem;
}

.preference-relire {
  margin-left: 0.5rem;
  border: 0;
  background: none;
  padding: 0;
  color: var(--primary-color);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}
</style>
