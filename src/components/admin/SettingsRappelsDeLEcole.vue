<template>
  <section class="settings-section" data-test="rappels-de-l-ecole" aria-labelledby="rappels-ecole-titre">
    <div class="section-header">
      <ClockIcon class="section-icon" />
      <h2 id="rappels-ecole-titre" class="section-title">Rappels de séance</h2>
    </div>

    <p v-if="!peutRegler" class="carte-note">Seule l’administration de l’école modifie ces réglages ; vous les consultez.</p>
    <p v-if="reglages.erreurDeLecture.value" class="carte-erreur" role="alert">
      {{ reglages.erreurDeLecture.value }}
      <button v-if="reglages.peutReessayer.value" type="button" class="carte-relire" @click="reglages.charger">Réessayer</button>
    </p>
    <p v-else-if="!saisie" class="carte-note">Chargement des réglages…</p>

    <div v-if="saisie" class="carte-corps">
      <ChampsDesRappelsDeLEcole v-model:saisie="saisie" :verrouille="verrouille" />
      <ApercuDesRappels :rappels="saisie.rappels" :zone="saisie.zone" />
    </div>

    <div v-if="saisie && peutRegler" class="carte-pied">
      <BaseButton :loading="reglages.enCours.value" :disabled="!reglages.modifie.value" @click="reglages.enregistrer">
        Enregistrer
      </BaseButton>
    </div>
  </section>
</template>

<script setup>
/**
 * La carte « Rappels de séance » des Paramètres de la gestion (lms_backend#1936, R4) : les rappels de l'école (actifs,
 * deux délais en liste fermée, destinataires, séances facultatives) et son fuseau horaire, lus et écrits sur le
 * serveur par {@link useReglagesDeLEcole}. L'administration règle ; le coordinateur consulte, champs désactivés et
 * sans bouton (le serveur refuserait son PUT en 403). L'aperçu est calculé de la saisie, avant tout envoi.
 */
import { computed, onMounted } from 'vue'
import { ClockIcon } from '@heroicons/vue/24/outline'
import BaseButton from '@/components/ui/BaseButton.vue'
import ApercuDesRappels from '@/components/admin/ApercuDesRappels.vue'
import ChampsDesRappelsDeLEcole from '@/components/admin/ChampsDesRappelsDeLEcole.vue'
import { useReglagesDeLEcole } from '@/composables/useReglagesDeLEcole'

const props = defineProps({ peutRegler: { type: Boolean, default: false } })

const reglages = useReglagesDeLEcole()
const saisie = reglages.saisie
const verrouille = computed(() => !props.peutRegler || reglages.enCours.value)

onMounted(reglages.charger)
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
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.carte-note,
.carte-erreur {
  margin: 0 0 1rem;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.carte-erreur {
  color: var(--error-text);
}

.carte-relire {
  margin-left: 0.5rem;
  border: 0;
  background: none;
  color: var(--text-primary);
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}

.carte-corps {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 1.5rem;
}

.carte-pied {
  display: flex;
  justify-content: flex-end;
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-primary);
}

@media (max-width: 960px) {
  .carte-corps {
    grid-template-columns: 1fr;
  }
}
</style>
