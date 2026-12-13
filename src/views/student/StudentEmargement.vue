<template>
  <DashboardLayout>
    <!-- #778 : le formulaire occupe toute la largeur de la page (gabarit FormPage). -->
    <FormPage class="emarge-container" titre="Signer ma présence" sous-titre="Entrez le code d’émargement affiché par votre formateur pendant la séance.">
      <form class="emarge-card" @submit.prevent="signer">
        <FormGrid>
          <div class="emarge-champ">
            <label for="code-emargement">Code d’émargement</label>
            <input
              id="code-emargement"
              v-model="code"
              class="emarge-field"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              maxlength="16"
              required
              :aria-describedby="erreur ? 'emarge-erreur' : undefined"
            >
          </div>
        </FormGrid>
        <div class="emarge-actions">
          <!-- aria-disabled, pas disabled : un bouton désactivé perd le focus clavier. -->
          <button type="submit" class="emarge-btn" :aria-disabled="envoi ? 'true' : 'false'">
            {{ envoi ? 'Envoi…' : 'Signer' }}
          </button>
        </div>
      </form>

      <!-- Régions présentes DÈS le montage et jamais masquées : seule la présentation suit le contenu. -->
      <p id="emarge-erreur" class="emarge-region" :class="{ 'emarge-message is-error': erreur }" role="alert">{{ erreur }}</p>
      <p class="emarge-region" :class="{ 'emarge-message': resultat }" role="status" aria-live="polite">{{ resultat }}</p>
    </FormPage>
  </DashboardLayout>
</template>

<script setup>
/**
 * Signer sa présence par le code d'émargement (lms_backend#1680, #335), sur le patron de « Rejoindre une classe ».
 * Le QR du code y mène avec `?code=` : le champ est pré-rempli, l'élève n'a plus qu'à signer. Route gardée par
 * `peutInscrireLocalement`. La logique vit dans `useEmargementEleve` ; le serveur reste juge du code et des essais.
 */
import { useRoute } from 'vue-router'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import FormPage from '@/components/ui/FormPage.vue'
import { useEmargementEleve } from '@/composables/useEmargementEleve'

defineOptions({ name: 'StudentEmargement' })

const { code, envoi, erreur, resultat, signer } = useEmargementEleve(useRoute().query.code)
</script>

<style scoped>
.emarge-card {
  display: grid;
  gap: 0.75rem;
  padding: 1.5rem;
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: 0.75rem;
}

.emarge-champ {
  display: grid;
  gap: 0.75rem;
}

.emarge-actions {
  display: flex;
  justify-content: flex-end;
}

.emarge-field {
  padding: 0.75rem;
  font-family: monospace;
  font-size: 1.25rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--text-primary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
}

.emarge-btn {
  padding: 0.75rem 1.5rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
}

.emarge-btn[aria-disabled='true'] {
  cursor: wait;
  opacity: 0.7;
}

.emarge-region {
  margin: 0;
}

.emarge-message {
  margin-top: 1rem;
  padding: 1rem;
  border-radius: 0.5rem;
  background: var(--card-bg);
  color: var(--text-primary);
}
</style>
