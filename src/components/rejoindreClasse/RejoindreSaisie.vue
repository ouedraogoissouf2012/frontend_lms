<template>
  <div class="rejoindre-saisie">
    <span class="rejoindre-pastille rejoindre-pastille--cle" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="7.5" cy="15.5" r="4.5" />
        <path d="M10.7 12.3L21 2M17 6l3 3M15 8l2 2" />
      </svg>
    </span>
    <div class="rejoindre-saisie__entete">
      <h1 id="rejoindre-titre" class="rejoindre-titre rejoindre-saisie__titre">{{ TEXTES_SAISIE.titre }}</h1>
      <p class="rejoindre-texte rejoindre-saisie__consigne">{{ TEXTES_SAISIE.consigne }}</p>
    </div>

    <form class="rejoindre-saisie__formulaire" @submit.prevent="emit('envoyer')">
      <div class="rejoindre-saisie__champ">
        <label for="code-inscription" class="rejoindre-saisie__libelle">{{ TEXTES_SAISIE.libelleChamp }}</label>
        <input
          id="code-inscription"
          ref="champ"
          class="rejoindre-saisie__code"
          :class="{ 'is-invalide': saisieInvalide }"
          :value="code"
          type="text"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="16"
          required
          :placeholder="TEXTES_SAISIE.exemple"
          :aria-invalid="saisieInvalide ? 'true' : 'false'"
          :aria-describedby="error ? 'join-erreur' : 'join-aide'"
          @input="emit('update:code', $event.target.value)"
        >
        <p v-if="!error" id="join-aide" class="rejoindre-saisie__aide">{{ TEXTES_SAISIE.aide }}</p>
        <!-- Région présente DÈS le montage et jamais masquée (une région hors de l'arbre d'accessibilité n'est pas
             annoncée) : seule la présentation suit le contenu. L'erreur remplace l'aide sous le champ (planche 5). -->
        <p id="join-erreur" class="join-region rejoindre-saisie__erreur" :class="{ 'join-message is-error': error }" role="alert">
          <svg v-if="error" class="rejoindre-saisie__erreur-icone" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 7v6M12 17h.01" />
          </svg>{{ error }}
        </p>
      </div>
      <!-- aria-disabled, pas disabled : un bouton désactivé perd le focus clavier. -->
      <button type="submit" class="join-btn rejoindre-bouton rejoindre-saisie__envoyer" :aria-disabled="submitting ? 'true' : 'false'">
        {{ submitting ? TEXTES_SAISIE.envoi : TEXTES_SAISIE.bouton }}
      </button>
    </form>

    <p class="rejoindre-saisie__note">{{ TEXTES_SAISIE.note }}</p>
  </div>
</template>

<script setup>
/**
 * #856 — la carte de saisie de « Rejoindre une classe » (planches 1, 5 et 6 de la maquette validée). Le composable
 * (useJoinClass) reste seul juge : ce composant affiche et émet.
 */
import { ref } from 'vue'
import { TEXTES_SAISIE } from '@/constants/rejoindreClasse'
import './rejoindre.css'

defineOptions({ name: 'RejoindreSaisie' })

defineProps({
  code: { type: String, default: '' },
  submitting: { type: Boolean, default: false },
  error: { type: String, default: '' },
  saisieInvalide: { type: Boolean, default: false },
})
const emit = defineEmits(['update:code', 'envoyer'])

const champ = ref(null)
defineExpose({ focaliser: () => champ.value?.focus() })
</script>

<style scoped>
.rejoindre-saisie {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.rejoindre-saisie__entete,
.rejoindre-saisie__champ {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.rejoindre-saisie__titre {
  font-size: 1.625rem;
  line-height: 2rem;
}

.rejoindre-saisie__formulaire {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin: 0;
}

.rejoindre-saisie__libelle {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--rejoindre-libelle);
}

.rejoindre-saisie__code {
  box-sizing: border-box;
  block-size: 4rem;
  padding: 0 1rem;
  border: 1px solid var(--rejoindre-champ-bord);
  border-radius: 0.75rem;
  background: var(--bg-secondary);
  color: var(--rejoindre-champ-texte);
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 1.75rem;
  font-weight: 600;
  letter-spacing: 0.3em;
  text-align: center;
  text-transform: uppercase;
}

.rejoindre-saisie__code::placeholder {
  color: var(--input-placeholder);
}

.rejoindre-saisie__code:focus {
  outline: none;
  border: 2px solid var(--border-focus);
  box-shadow: 0 0 0 4px var(--rejoindre-halo);
}

.rejoindre-saisie__code.is-invalide {
  border: 2px solid var(--rejoindre-champ-erreur);
}

.rejoindre-saisie__aide {
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.125rem;
  color: var(--text-tertiary);
}

.rejoindre-saisie__erreur {
  margin: 0;
}

.rejoindre-saisie__erreur.is-error {
  display: flex;
  gap: 0.5rem;
  font-size: 0.875rem;
  line-height: 1.25rem;
  color: var(--error-text);
}

.rejoindre-saisie__erreur-icone {
  flex: none;
  margin-top: 1px;
}

.rejoindre-saisie__envoyer {
  block-size: 3.125rem;
  font-size: 1rem;
}

.rejoindre-saisie__envoyer[aria-disabled='true'] {
  cursor: wait;
  opacity: 0.7;
}

.rejoindre-saisie__note {
  margin: 0;
  padding-top: 1.125rem;
  border-top: 1px solid var(--rejoindre-separateur);
  font-size: 0.8125rem;
  line-height: 1.25rem;
  color: var(--text-tertiary);
}

@media (max-width: 640px) {
  .rejoindre-saisie {
    gap: 1.25rem;
  }

  .rejoindre-saisie__titre {
    font-size: 1.375rem;
    line-height: 1.75rem;
  }

  .rejoindre-saisie__code {
    block-size: 3.75rem;
    padding: 0 0.75rem;
    font-size: 1.5rem;
    letter-spacing: 0.25em;
  }

  .rejoindre-saisie__envoyer {
    block-size: 3.25rem;
  }

  .rejoindre-saisie__note {
    padding-top: 1rem;
  }
}
</style>
