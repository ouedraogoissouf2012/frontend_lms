<template>
  <!-- #859 : un bloc propre au rôle ; chaque phrase est adossée au serveur (constants/visioConsent.js). -->
  <section class="consent" aria-labelledby="consent-titre" :data-bloc="bloc.nom">
    <h3 id="consent-titre" class="consent__titre">Enregistrement de la séance</h3>
    <p v-for="phrase in bloc.phrases" :key="phrase" class="consent__politique">{{ phrase }}</p>
    <ul class="consent__liste">
      <li v-for="finalite in finalites" :key="finalite.key">
        <label class="consent__item">
          <input
            type="checkbox"
            :checked="consent.choix.value[finalite.key]"
            @change="basculer(finalite.key, $event.target.checked)"
          >
          <span>
            <span class="consent__nom">{{ finalite.label }}</span>
            <span class="consent__detail">{{ finalite.detail }}</span>
            <span v-if="bloc.consequences[finalite.key]" class="consent__consequence">
              {{ bloc.consequences[finalite.key] }}
            </span>
          </span>
        </label>
      </li>
    </ul>
    <p class="consent__note">{{ bloc.portee }}</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useVisioConsent } from '@/composables/useVisioConsent'
import { VISIO_CONSENT_FINALITES } from '@/constants/visioConsent'
import { useAuthStore } from '@/stores/auth'
import { blocDeConsentement } from '@/utils/consentementVisio'

const finalites = VISIO_CONSENT_FINALITES
const consent = useVisioConsent()
const auth = useAuthStore()
const bloc = computed(() => blocDeConsentement(auth.currentUser))

function basculer(key, accepte) {
  consent.enregistrer({ ...consent.choix.value, [key]: accepte })
}
</script>

<style scoped>
.consent {
  margin: 0 0 1rem;
  padding: 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border-primary);
  background: var(--bg-secondary);
}

.consent__titre {
  margin: 0 0 0.35rem;
  font-size: 0.95rem;
}

.consent__politique,
.consent__note,
.consent__detail {
  margin: 0 0 0.5rem;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.consent__liste {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.consent__item {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  cursor: pointer;
}

.consent__nom {
  display: block;
  font-weight: 600;
}

.consent__detail,
.consent__consequence {
  display: block;
  margin: 0;
}

.consent__consequence {
  margin-top: 0.2rem;
  font-size: 0.85rem;
  color: var(--text-primary);
}
</style>
