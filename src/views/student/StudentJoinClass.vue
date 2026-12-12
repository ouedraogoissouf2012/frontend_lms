<template>
  <DashboardLayout>
    <!-- #778 : le formulaire occupe toute la largeur de la page (gabarit FormPage). D625 : la consigne (sous-titre)
         n'est jamais identique à l'erreur de saisie vide (ERROR_MESSAGES.codeVide). -->
    <FormPage class="join-container" titre="Rejoindre une classe" sous-titre="Entrez ici le code d'inscription remis par votre formateur.">
      <form class="join-card" @submit.prevent="rejoindre">
        <FormGrid>
          <div class="join-champ">
            <label for="code-inscription">Code d'inscription</label>
            <input
              id="code-inscription"
              v-model="code"
              class="join-field"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              maxlength="16"
              required
              :aria-invalid="saisieInvalide ? 'true' : 'false'"
              :aria-describedby="error ? 'join-erreur' : undefined"
            >
          </div>
        </FormGrid>
        <div class="join-actions">
          <!-- aria-disabled, pas disabled : un bouton désactivé perd le focus clavier. -->
          <button type="submit" class="join-btn" :aria-disabled="submitting ? 'true' : 'false'">
            {{ submitting ? 'Envoi…' : 'Rejoindre' }}
          </button>
        </div>
      </form>

      <!-- Régions présentes DÈS le montage et JAMAIS masquées (une région hors de l'arbre
           d'accessibilité n'est pas annoncée) : seule la présentation suit le contenu. -->
      <p id="join-erreur" class="join-region" :class="{ 'join-message is-error': error }" role="alert">{{ error }}</p>
      <div class="join-region" :class="{ 'join-message': result }" role="status" aria-live="polite">
        <template v-if="result">
          <p>{{ result.message }}<template v-if="result.classe"> — {{ result.classe.libelle }}</template></p>
          <router-link to="/student/courses">Voir mes cours</router-link>
        </template>
      </div>
    </FormPage>
  </DashboardLayout>
</template>

<script setup>
/**
 * Rejoindre une classe par son code (#391). Route gardée par `peutInscrireLocalement`
 * (sans liste d'élèves propre à l'établissement, aucun code n'existe). La logique vit dans
 * useJoinClass ; le serveur reste juge du code et des limites d'essais.
 */
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import FormPage from '@/components/ui/FormPage.vue'
import { useJoinClass } from '@/composables/useJoinClass'

defineOptions({ name: 'StudentJoinClass' })

const { code, submitting, error, saisieInvalide, result, rejoindre } = useJoinClass()
</script>

<style scoped>
.join-card {
  display: grid;
  gap: 0.75rem;
  padding: 1.5rem;
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: 0.75rem;
}

.join-champ {
  display: grid;
  gap: 0.75rem;
}

.join-actions {
  display: flex;
  justify-content: flex-end;
}

.join-field {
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

.join-btn {
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border-primary);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
}

.join-btn[aria-disabled='true'] {
  cursor: wait;
  opacity: 0.7;
}

.join-region {
  margin: 0;
}

.join-message {
  margin-top: 1rem;
  padding: 1rem;
  border-radius: 0.5rem;
  background: var(--card-bg);
  color: var(--text-primary);
}

.join-message.is-error {
  border: 1px solid var(--color-danger, var(--border-primary));
}
</style>
