<template>
  <!-- tabindex -1 : focalisable par script quand plus aucun bouton n'est permis (revue #441, A3). -->
  <article class="card period-card" tabindex="-1">
    <h2>{{ periode.libelle }}</h2>
    <!-- #658 : la période en cours de l'école (une seule, publiée), dite en TEXTE, pas par une couleur. -->
    <!-- #784 : la période qui vient d'être créée se repère, en tête de liste. -->
    <p v-if="nouvelle" class="period-nouvelle">Nouvelle</p>
    <!-- #785 (D4) : un ÉTAT, pas un bouton : une pastille, sans le cadre des gestes. -->
    <p v-if="periode.en_cours === true" class="period-en-cours">Période en cours</p>
    <!-- #785 (D3) : la phase vient des dates seules ; elle n'est dite qu'une fois la période publiée. -->
    <p class="period-etat">{{ etat }}</p>
    <!-- #606 : où en est la session, et ce qu'on peut en faire (le graphe des transitions). -->
    <p v-if="cycle" class="period-cycle">{{ cycle }}</p>
    <!-- #606 : la formation par son titre (TrainingSessionView.program), jamais par un numéro. -->
    <p class="period-programme">Formation : {{ periode.program?.titre || '—' }}</p>
    <!-- #785 (D2) : les dates, libellées et lisibles (« Cours : du 14 décembre 2026 au 30 juin 2027 »). -->
    <p v-for="ligne in dates" :key="ligne.cle" class="period-dates" :class="`period-dates--${ligne.cle}`">{{ ligne.texte }}</p>
    <!-- #784 : ce qui se saisit se revoit. Sans tarif, rien (jamais « 0 », jamais « gratuit »). -->
    <p v-if="tarif" class="period-tarif">{{ tarif }}</p>

    <div v-if="actions.length" class="period-actions">
      <span v-for="action in actions" :key="action" class="period-action">
        <button
          type="button"
          class="transition-btn"
          :class="{ 'is-irreversible': IRREVERSIBLES.includes(action) }"
          :disabled="busy || !!raisonBlocage(periode, action)"
          :aria-describedby="decritPar(action)"
          @click="$emit('transition', action)"
        >{{ LIBELLES_TRANSITION[action] }}</button>
        <!-- #785 (D5) : ce que fait l'action, lu avec le bouton. -->
        <small :id="`${base}-${action}-aide`" class="period-aide">{{ AIDES_TRANSITION[action] }}</small>
        <small v-if="raisonBlocage(periode, action)" :id="`${base}-${action}-blocage`" class="period-blocage">{{ raisonBlocage(periode, action) }}</small>
      </span>
    </div>

    <!-- #658 : modifier (brouillon ou publiée), supprimer un brouillon, désigner la période en cours.
         Des GESTES, pas des transitions : `.transition-btn` reste réservé au graphe des transitions. -->
    <PeriodeModification v-if="MODIFIABLES.includes(periode.status)" :periode="periode" @modifiee="$emit('modifiee', $event)" />
    <div v-if="periode.status === 'brouillon' || peutDevenirEnCours" class="period-actions">
      <button v-if="peutDevenirEnCours" type="button" class="geste-btn" :disabled="busy" @click="$emit('en-cours')">
        Définir comme période en cours
      </button>
      <button v-if="periode.status === 'brouillon'" type="button" class="geste-btn is-irreversible" :disabled="busy" @click="$emit('supprimer')">
        Supprimer le brouillon
      </button>
    </div>
  </article>
</template>

<script setup>
/**
 * Une période de formation et ses seules transitions possibles (#391). Présentation
 * pure : reçoit la période, émet `transition` avec l'action. La table vient de
 * `constants/trainingSessionTransitions` (copie de l'ADR-845-01, dette nommée) ; le
 * serveur reste l'autorité. « Publier » sans date de début est désactivé avec sa
 * raison, si bien que le 422 du serveur n'est pas atteignable depuis l'écran.
 * #658 : la carte porte aussi la modification (PeriodeModification), la suppression d'un brouillon et
 * la désignation de la période en cours ; elle émet `modifiee`, `supprimer` et `en-cours`.
 */
import { computed, useId } from 'vue'
import PeriodeModification from '@/components/admin/PeriodeModification.vue'
import { descriptionStatut, libellePhase, libelleStatut } from '@/composables/useAdminTrainingSessions'
import { lignesDesDates } from '@/utils/datesDeLaPeriode'
import { MODIFIABLES } from '@/composables/useModificationDePeriode'
import { tarifDeLaPeriode } from '@/utils/tarifDeLaPeriode'
import {
  AIDES_TRANSITION,
  IRREVERSIBLES,
  LIBELLES_TRANSITION,
  raisonBlocage,
  transitionsPermises,
} from '@/constants/trainingSessionTransitions'

const props = defineProps({
  periode: { type: Object, required: true },
  // Une transition de cette période est en cours : aucun double envoi.
  busy: { type: Boolean, default: false },
  /** #784 : la période vient d'être créée. */
  nouvelle: { type: Boolean, default: false },
})

defineEmits(['transition', 'modifiee', 'supprimer', 'en-cours'])

const actions = computed(() => transitionsPermises(props.periode))
const cycle = computed(() => descriptionStatut(props.periode.status))
const tarif = computed(() => tarifDeLaPeriode(props.periode))
const dates = computed(() => lignesDesDates(props.periode))
const base = `periode-carte-${useId().replace(/[^\w-]/g, '-')}`

/**
 * #785 (D3) : la phase est DÉRIVÉE des dates seules, le serveur ignore le statut (TrainingSessionPhase) ; un brouillon
 * pouvait se dire « Inscriptions ouvertes ». Elle n'est dite que d'une période publiée. Rien sur la visibilité des
 * élèves : le serveur ne la garantit pas (lms_backend#1208).
 */
const etat = computed(() => {
  const status = props.periode.status
  if (status === 'brouillon') return 'Brouillon : pas encore publiée'
  if (status === 'publiee') return `${libelleStatut(status)} · ${libellePhase(props.periode.phase)}`
  return libelleStatut(status)
})

/** Le bouton est lu avec son aide, et avec la raison qui le bloque s'il en a une. */
function decritPar(action) {
  const blocage = raisonBlocage(props.periode, action) ? ` ${base}-${action}-blocage` : ''
  return `${base}-${action}-aide${blocage}`
}
// #658 : seule une période PUBLIÉE devient la période en cours ; celle qui l'est déjà n'offre plus le geste.
const peutDevenirEnCours = computed(() => props.periode.status === 'publiee' && props.periode.en_cours !== true)
</script>

<style scoped>
.period-card {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-md);
}

.period-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
  margin-top: var(--spacing-md);
}

.period-action {
  display: inline-flex;
  flex-direction: column;
  gap: var(--spacing-xs, 0.25rem);
}

.transition-btn,
.geste-btn {
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-primary);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
}

.transition-btn.is-irreversible,
.geste-btn.is-irreversible {
  border-color: var(--color-danger, var(--border-primary));
}

.transition-btn:disabled,
.geste-btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.period-blocage,
.period-aide,
.period-cycle {
  color: var(--text-secondary);
}

.period-aide {
  max-width: 22rem;
}

.period-nouvelle {
  display: inline-block;
  margin: 0 var(--spacing-sm) var(--spacing-sm) 0;
  padding: 0 var(--spacing-sm);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--success-text);
  background: var(--success-bg);
  border: 1px solid var(--success-border);
  border-radius: var(--radius-full);
}

.period-en-cours {
  display: inline-block;
  margin: 0 0 var(--spacing-sm);
  padding: 0 var(--spacing-sm);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--info-text);
  background: var(--info-bg);
  border: 1px solid var(--info-border);
  border-radius: var(--radius-full);
}
</style>
