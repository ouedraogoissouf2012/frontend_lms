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
        <dt>Type d'établissement</dt>
        <dd>{{ libelleDuType(demande.type_etablissement, demande.type_etablissement_precision) }}</dd>
      </div>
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

    <!-- #781 (R1, R2) : la règle du serveur est affichée, et l'erreur de l'identifiant s'écrit SOUS lui : le défaut de
         la saisie en cours, dès qu'elle sort de la règle, sinon l'erreur rendue par le serveur. -->
    <ChampFormulaire
      :id="ids.identifiant"
      class="demande__identifiant"
      etiquette="Identifiant de l'école"
      :aide="AIDE_IDENTIFIANT"
      :regle="REGLE_IDENTIFIANT"
      :erreur="erreurDuChamp"
    >
      <template #default="{ id, decritPar, invalide }">
        <input
          :id="id"
          ref="champ"
          v-model="identifiant"
          class="demande__champ"
          autocomplete="off"
          spellcheck="false"
          :aria-describedby="decritPar"
          :aria-invalid="invalide ? 'true' : 'false'"
        >
      </template>
    </ChampFormulaire>

    <!-- #781 (R2) : un échec de la validation qui n'est d'aucun champ se dit ICI, dans la carte. Région présente dès
         le montage. -->
    <p class="demande__erreur" :class="{ 'demande__erreur--visible': erreurs.general }" role="alert">{{ erreurs.general }}</p>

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
        :aria-disabled="validable ? 'false' : 'true'"
        :aria-describedby="raisonDuValider"
        @click="identifiantTenu && $emit('valider')"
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
import { computed, nextTick, ref, useId, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'
import { defautDeLIdentifiant, REGLE_IDENTIFIANT } from '@/utils/identifiantEcole'
// #865 E01 : le type de l'école (lms_backend#1981), « Non renseigné » pour une demande déposée sans lui.
import { libelleDuType } from '@/constants/typesEtablissement'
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
  /** #781 (R2) : les erreurs de la validation de CETTE demande — sous l'identifiant, ou dans l'alerte de la carte. */
  erreurs: { type: Object, default: () => ({ slug: '', general: '' }) },
})
defineEmits(['valider', 'refuser'])

/** L'identifiant retenu à la validation, tenu par la page. */
const identifiant = defineModel('identifiant', { type: String, default: '' })

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `demande-${useId().replace(/[^\w-]/g, '-')}`
const ids = Object.freeze({ nom: `${base}-nom`, identifiant: `${base}-identifiant` })
const champ = ref(null)

/**
 * #781 (R1) : un identifiant hors règle ne part pas. Son défaut précis s'écrit sous le champ dès la saisie, sans
 * attendre un clic : un « Valider » inactif dit pourquoi. Le bouton renvoie à ce défaut, puis à la règle ; la garde du
 * composable tient même si un écran l'oublie.
 */
const defautEnDirect = computed(() => defautDeLIdentifiant(identifiant.value))
const identifiantTenu = computed(() => !defautEnDirect.value)
/** La saisie en cours passe avant une erreur du serveur, rendue sur une saisie d'avant. */
const erreurDuChamp = computed(() => defautEnDirect.value || props.erreurs.slug)
const validable = computed(() => props.peutValider && identifiantTenu.value)
const raisonDuValider = computed(() => {
  if (!identifiantTenu.value) return `${ids.identifiant}-erreur ${ids.identifiant}-regle`
  return props.peutValider ? undefined : props.idRaisonValidation
})

// #781 (R2) : une erreur du serveur sur l'identifiant ramène le focus au champ, où elle est lue.
watch(() => props.erreurs.slug, async (erreur) => {
  if (!erreur) return
  await nextTick()
  champ.value?.focus()
})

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

.demande__recue {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

.demande__erreur {
  margin: 0;
}

.demande__erreur--visible {
  padding: var(--spacing-sm) var(--spacing-md);
  color: var(--error-text);
  background: var(--error-bg);
  border: 1px solid var(--error-border);
  border-radius: var(--radius-md);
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
