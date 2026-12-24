<template>
  <div v-if="visible" class="demarrer-la-visio">
    <!-- Le refus du serveur (409 `visio_consignee`, `seance_past`…) se lit à côté du bouton qui l'a déclenché (R2) ;
         #857 : à SA place (juste au-dessus), vu dès que le bouton l'était, jamais sous une barre fixe du téléphone. -->
    <p v-if="erreur" class="demarrer-erreur" role="alert">{{ erreur }}</p>
    <button v-if="libelle" type="button" :class="classeBouton" :disabled="enCours" @click="$emit('demarrer')">
      <i class="fa fa-play btn-icon" aria-hidden="true"></i>
      <!-- #857 : l'attente se dit à l'endroit même du bouton, jusqu'à l'ouverture de la salle. -->
      {{ enCours ? 'Démarrage de la visio…' : libelle }}
    </button>
    <p v-else-if="mention" class="demarrer-mention">{{ mention }}</p>
  </div>
</template>

<script setup>
/**
 * front#814 (lms_backend#1888) — le bouton qui démarre ou reprend la visio d'une séance, le même dans les quatre écrans.
 * La règle est dans `repriseDeVisio.js` : « Démarrer la visio », « Reprendre la visio » (visio terminée, présences non
 * arrêtées), ou une mention sans bouton (présences arrêtées, séance passée). L'écran garde son action et son état :
 * ce composant émet `demarrer` et affiche l'erreur qu'on lui donne, sous le bouton.
 */
import { computed } from 'vue'
import { ACTIONS_VISIO, LIBELLE_DEMARRER, LIBELLE_REPRENDRE, PRESENCES_ARRETEES, actionVisio } from '@/utils/repriseDeVisio'
import { VISIO_SEANCE_PASSEE } from '@/utils/visioTimeWindow'

const props = defineProps({
  seance: { type: Object, required: true },
  enCours: { type: Boolean, default: false },
  erreur: { type: String, default: null },
  classeBouton: { type: String, default: 'btn-action btn-primary' },
  // Le libellé du premier démarrage, propre à l'écran (« Démarrer maintenant », « Démarrer le cours »…).
  libelleDemarrer: { type: String, default: LIBELLE_DEMARRER },
  // L'heure de l'écran qui en tient une (VisioManager la rafraîchit) : la fenêtre se ferme sans recharger.
  maintenant: { type: Date, default: null },
  // Sous une visio déjà « terminée », une séance passée n'a rien de plus à dire : le composant se tait.
  taireLaSeancePassee: { type: Boolean, default: false },
})

defineEmits(['demarrer'])

const action = computed(() => actionVisio(props.seance, props.maintenant ?? new Date()))
const LIBELLES = { [ACTIONS_VISIO.REPRENDRE]: () => LIBELLE_REPRENDRE, [ACTIONS_VISIO.DEMARRER]: () => props.libelleDemarrer }
const libelle = computed(() => LIBELLES[action.value]?.() ?? null)
const MENTIONS = { [ACTIONS_VISIO.ARRETEES]: PRESENCES_ARRETEES, [ACTIONS_VISIO.PASSEE]: VISIO_SEANCE_PASSEE }
const mention = computed(() => MENTIONS[action.value] ?? null)
const visible = computed(() => !(props.taireLaSeancePassee && action.value === ACTIONS_VISIO.PASSEE) || props.erreur !== null)
</script>

<style scoped lang="scss">
// L'apparence par défaut (`btn-action btn-primary`) est celle des boutons de la carte de séance : le composant la
// porte lui-même, car les styles scoped de la carte ne descendent pas dans un composant enfant (#814, vu en E2E).
@use '../../assets/styles/seance-card-buttons';

.demarrer-la-visio {
  display: flex;
  flex-direction: column;
  // Le bouton garde sa largeur : sans cela, il s'étire à celle du refus affiché dessous (#814, vu en E2E).
  align-items: flex-start;
  gap: 0.375rem;
}

.demarrer-mention {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.demarrer-erreur {
  margin: 0;
  font-size: 0.875rem;
  color: var(--error-text);
}
</style>
