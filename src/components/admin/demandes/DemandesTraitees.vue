<template>
  <section class="traitees" aria-labelledby="traitees-titre">
    <div class="traitees__entete">
      <h2 id="traitees-titre" class="traitees__titre">Demandes traitées</h2>
      <div class="traitees__choix" role="group" aria-label="Statut des demandes traitées">
        <button
          v-for="option in OPTIONS"
          :key="option.statut"
          type="button"
          class="traitees__option"
          :aria-pressed="statut === option.statut ? 'true' : 'false'"
          @click="statut !== option.statut && $emit('choisir', option.statut)"
        >
          {{ option.libelle }}
        </button>
      </div>
    </div>

    <!-- Région présente DÈS le montage : un échec de lecture se dit ICI, pas dans le bandeau de la page. -->
    <p class="traitees__erreur" :class="{ 'traitees__erreur--visible': error }" role="alert">{{ error }}</p>

    <p v-if="loading" class="traitees__attente">Chargement des demandes traitées…</p>
    <p v-else-if="!error && lignes.length === 0" class="traitees__vide">{{ vide }}</p>
    <ul v-else-if="lignes.length" class="traitees__liste">
      <li v-for="d in lignes" :key="d.id" class="traitee">
        <p class="traitee__ecole">{{ d.nom_ecole }}</p>
        <p class="traitee__demandeur">{{ d.nom_demandeur }}</p>
        <p class="traitee__decision" :class="`traitee__decision--${d.statut}`">{{ decision(d) }}</p>
        <p v-if="d.statut === 'validee'" class="traitee__detail">Lien d'activation : {{ envoiEnListe(d.activation_envoi) }}</p>
        <p v-else-if="d.motif_refus" class="traitee__detail">Motif : {{ d.motif_refus }}</p>
      </li>
    </ul>

    <nav v-if="lastPage > 1" class="traitees__pages" aria-label="Pages des demandes traitées">
      <button type="button" class="traitees__option" :aria-disabled="!loading && page > 1 ? 'false' : 'true'" @click="!loading && page > 1 && $emit('page', page - 1)">Précédent</button>
      <span>Page {{ page }} / {{ lastPage }}</span>
      <button type="button" class="traitees__option" :aria-disabled="!loading && page < lastPage ? 'false' : 'true'" @click="!loading && page < lastPage && $emit('page', page + 1)">Suivant</button>
    </nav>
  </section>
</template>

<script setup>
/**
 * #781 (D3) — les demandes d'ouverture déjà tranchées, pour savoir où l'on en est APRÈS la décision (remarque n° 4 du
 * test du 12/12). Une validée dit l'état de l'envoi de son lien ; une refusée, son motif.
 *
 * AUCUNE adresse sur les lignes : le serveur ne l'expose pas (lms#1882, « ni le lien ni l'adresse »), et la déduire du
 * courriel du demandeur pourrait devenir faux. L'adresse n'est dite que dans l'encadré, juste après la validation.
 *
 * Présentationnel : les lectures appartiennent à useDemandesTraitees, que la page tient.
 */
import { computed } from 'vue'
import { formatDateHeure } from '@/utils/formatters'
import { envoiEnListe } from '@/utils/envoiDuLien'

const OPTIONS = Object.freeze([
  { statut: 'validee', libelle: 'Validées' },
  { statut: 'refusee', libelle: 'Refusées' },
])
const DECISIONS = Object.freeze({ validee: 'Validée', refusee: 'Refusée' })

const props = defineProps({
  statut: { type: String, required: true },
  lignes: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  page: { type: Number, default: 1 },
  lastPage: { type: Number, default: 1 },
})
defineEmits(['choisir', 'page'])

const vide = computed(() => (props.statut === 'refusee'
  ? 'Aucune demande refusée pour l’instant.'
  : 'Aucune demande validée pour l’instant.'))

/** « Validée le 14 décembre 2026 à 1 h 42 » ; sans date, la décision seule. */
function decision(d) {
  const libelle = DECISIONS[d.statut] ?? 'Traitée'
  const le = formatDateHeure(d.decide_le, { fallback: '' })
  return le ? `${libelle} le ${le}` : libelle
}
</script>

<style scoped>
.traitees {
  display: grid;
  gap: var(--spacing-md);
  padding-block-start: var(--spacing-lg);
  border-block-start: 1px solid var(--border-primary);
}

.traitees__entete {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm) var(--spacing-md);
  align-items: center;
  justify-content: space-between;
}

.traitees__titre,
.traitees__erreur,
.traitees__attente,
.traitees__vide,
.traitee p {
  margin: 0;
}

.traitees__titre {
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--text-primary);
}

.traitees__choix,
.traitees__pages {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-xs);
  align-items: center;
}

.traitees__pages {
  justify-content: center;
}

.traitees__option {
  padding: var(--spacing-xs) var(--spacing-md);
  color: var(--text-primary);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  cursor: pointer;
}

.traitees__option[aria-pressed='true'] {
  font-weight: 600;
  color: var(--primary-color);
  border-color: var(--primary-color);
}

.traitees__option[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}

.traitees__erreur--visible {
  padding: var(--spacing-md) var(--spacing-lg);
  color: var(--error-text);
  background: var(--error-bg);
  border: 1px solid var(--error-border);
  border-radius: var(--radius-lg);
}

.traitees__attente,
.traitees__vide,
.traitee__demandeur,
.traitee__detail {
  color: var(--text-secondary);
}

.traitees__liste {
  display: grid;
  gap: var(--spacing-sm);
  margin: 0;
  padding: 0;
  list-style: none;
}

.traitee {
  display: grid;
  gap: var(--spacing-xs);
  padding: var(--spacing-md);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
}

.traitee__ecole {
  font-weight: 600;
  color: var(--text-primary);
}

.traitee__decision {
  font-weight: 500;
}

.traitee__decision--validee {
  color: var(--success-text);
}

.traitee__decision--refusee {
  color: var(--error-text);
}
</style>
