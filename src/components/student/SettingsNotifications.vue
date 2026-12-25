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
            <input type="checkbox" v-model="emailNotifications" @change="$emit('change')">
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
      <div class="preference-item">
        <div class="preference-info">
          <label class="preference-label" for="rappels-de-seance">Rappels de séance par courriel</label>
          <p class="preference-description">Un courriel avant chaque séance en direct de vos classes. Les délais sont fixés par votre école.</p>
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
/**
 * Section Notifications de StudentSettings (#H10 ≤300). Deux interrupteurs :
 * - « Notifications par email » en v-model, émet `change` pour que le parent le garde (front#920 en traite le fond) ;
 * - « Rappels de séance par courriel », lu et écrit sur le SERVEUR (front#914, lms_backend#1936) par
 *   {@link useRappelsDeSeance} : jamais dans ce navigateur, jamais annoncé avant la réponse du serveur.
 * Chrome via `@use`.
 */
import { onMounted } from 'vue'
import { BellIcon } from '@heroicons/vue/24/outline'
import { useRappelsDeSeance } from '@/composables/useRappelsDeSeance'

const emailNotifications = defineModel('emailNotifications', { type: Boolean, default: true })
defineEmits(['change'])

const rappels = useRappelsDeSeance()
onMounted(rappels.charger)
</script>

<style scoped lang="scss">
@use '../../assets/styles/student-settings';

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
