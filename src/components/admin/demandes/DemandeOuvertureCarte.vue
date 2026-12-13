<template>
  <article class="demande" :aria-labelledby="ids.nom">
    <header class="demande__entete">
      <div class="demande__titres">
        <h2 :id="ids.nom" class="demande__nom">{{ demande.nom_ecole }}</h2>
        <p v-if="recueLe" class="demande__recue">
          Reçue le <time :datetime="demande.created_at">{{ recueLe }}</time>
        </p>
      </div>
      <span v-if="statut" class="demande__statut" :class="`demande__statut--${demande.statut}`">{{ statut }}</span>
    </header>

    <dl class="demande__details">
      <div class="demande__detail">
        <dt>Demandeur</dt>
        <dd>{{ demande.nom_demandeur }}</dd>
      </div>
      <div class="demande__detail">
        <dt>Courriel</dt>
        <dd class="demande__courriel">{{ demande.email_demandeur }}</dd>
      </div>
      <div class="demande__detail">
        <dt>Téléphone</dt>
        <dd>{{ demande.telephone_demandeur || 'Non renseigné' }}</dd>
      </div>
      <div class="demande__detail demande__detail--large">
        <dt>Formations prévues</dt>
        <dd class="demande__texte">{{ demande.usage_prevu }}</dd>
      </div>
    </dl>

    <div class="demande__identifiant">
      <label :for="ids.identifiant">Identifiant de l'école</label>
      <input
        :id="ids.identifiant"
        v-model="identifiant"
        class="demande__champ"
        autocomplete="off"
        spellcheck="false"
        :aria-describedby="ids.aide"
      >
      <p :id="ids.aide" class="demande__aide">{{ AIDE_IDENTIFIANT }}</p>
    </div>

    <!-- aria-disabled, pas disabled : le bouton garde le focus clavier, et la raison du refus est lue avec lui.
         L'action dangereuse est tenue à part, à gauche ; l'action principale ferme la ligne. -->
    <footer class="demande__actions">
      <BaseButton
        variant="danger"
        class="demande__action"
        :aria-disabled="peutRefuser ? 'false' : 'true'"
        @click="peutRefuser && $emit('refuser')"
      >
        Refuser
      </BaseButton>
      <BaseButton
        variant="primary"
        class="demande__action"
        :aria-disabled="peutValider ? 'false' : 'true'"
        :aria-describedby="peutValider ? undefined : idRaisonValidation"
        @click="$emit('valider')"
      >
        Valider
      </BaseButton>
    </footer>
  </article>
</template>

<script setup>
/**
 * #779 — une demande d'ouverture d'école, lisible d'un coup d'œil : le nom de l'école en titre, la date de réception
 * en clair (« 12 décembre 2026 à 15 h 34 », heure locale), le statut en badge, les coordonnées LIBELLÉES, et
 * l'identifiant de l'école expliqué (le mot « slug » ne disait rien à personne).
 *
 * Présentationnelle : la décision (valider, refuser) appartient à la page, qui tient les règles du composable.
 */
import { computed, useId } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { formatDateHeure } from '@/utils/formatters'

/** Les statuts du contrat serveur (lms#1882). Un statut inconnu n'a pas de badge : jamais un libellé brut. */
const STATUTS = Object.freeze({ en_attente: 'En attente', validee: 'Validée', refusee: 'Refusée' })
/** Vrai côté serveur (`slugRetenu`) : vide, l'identifiant est tiré du nom de l'école. */
const AIDE_IDENTIFIANT = 'Proposé par le demandeur, modifiable avant de valider. Laissé vide, il est tiré du nom de l’école.'

const props = defineProps({
  demande: { type: Object, required: true },
  peutValider: { type: Boolean, default: false },
  peutRefuser: { type: Boolean, default: false },
  /** L'id du texte qui explique un « Valider » refusé (dans l'encadré du lien). */
  idRaisonValidation: { type: String, default: undefined },
})
defineEmits(['valider', 'refuser'])

/** L'identifiant retenu à la validation, tenu par la page. */
const identifiant = defineModel('identifiant', { type: String, default: '' })

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `demande-${useId().replace(/[^\w-]/g, '-')}`
const ids = Object.freeze({ nom: `${base}-nom`, identifiant: `${base}-identifiant`, aide: `${base}-aide` })

const recueLe = computed(() => formatDateHeure(props.demande.created_at, { fallback: '' }))
const statut = computed(() => STATUTS[props.demande.statut] ?? '')
</script>

<style scoped>
.demande {
  display: grid;
  gap: var(--spacing-md);
  padding: var(--spacing-lg);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
}

.demande__entete {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm) var(--spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.demande__titres {
  display: grid;
  gap: var(--spacing-xs);
}

.demande__nom {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: 700;
  color: var(--text-primary);
}

.demande__recue,
.demande__aide {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

.demande__statut {
  padding: var(--spacing-xs) var(--spacing-sm);
  font-size: var(--font-size-xs);
  font-weight: 600;
  white-space: nowrap;
  border: 1px solid transparent;
  border-radius: var(--radius-full);
}

.demande__statut--en_attente {
  color: var(--warning-text);
  background: var(--warning-bg);
  border-color: var(--warning-border);
}

.demande__statut--validee {
  color: var(--success-text);
  background: var(--success-bg);
  border-color: var(--success-border);
}

.demande__statut--refusee {
  color: var(--error-text);
  background: var(--error-bg);
  border-color: var(--error-border);
}

.demande__details {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  gap: var(--spacing-md);
  margin: 0;
}

.demande__detail {
  display: grid;
  gap: var(--spacing-xs);
  min-inline-size: 0;
}

.demande__detail--large {
  grid-column: 1 / -1;
}

.demande__detail dt {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.demande__detail dd {
  margin: 0;
  color: var(--text-primary);
}

.demande__courriel {
  overflow-wrap: anywhere;
}

.demande__texte {
  white-space: pre-line;
}

.demande__identifiant {
  display: grid;
  gap: var(--spacing-xs);
  padding-block-start: var(--spacing-md);
  border-block-start: 1px solid var(--border-primary);
}

.demande__identifiant label {
  font-weight: 600;
  color: var(--text-primary);
}

.demande__champ {
  inline-size: 100%;
  padding: var(--spacing-sm);
  color: var(--text-primary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
}

.demande__champ:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 1px;
}

.demande__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  justify-content: space-between;
}

.demande__action[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>
