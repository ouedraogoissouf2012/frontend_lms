<template>
  <div class="bg-white shadow rounded-lg p-6 mb-6">
    <h2 class="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
      <i class="fa fa-dot-circle-o visio-header-icon"></i> Visioconférence {{ visio.type }}
    </h2>

    <!-- #889 : UN état, lu dans l'état réel de la visio (etatDeLaVisio) ; en direct, le bloc « COURS EN DIRECT » le dit. -->
    <div v-if="visio.window && bandeau" :class="['mb-4 p-4 rounded-lg border-2', bandeau.classe]">
      <p class="font-medium">
        <i v-if="bandeau.icone" :class="['fa', bandeau.icone, 'status-icon']"></i>
        <span v-else class="status-icon">■</span>
        {{ bandeau.texte }}
      </p>
    </div>

    <div
      v-if="recordingProviderUnavailableStatus"
      class="mb-4 p-4 rounded-lg border border-orange-300 bg-orange-50 text-orange-900"
      role="status"
      data-test="recording-provider-unavailable"
    >
      <p class="font-semibold flex items-center gap-2">
        <i class="fa fa-exclamation-triangle"></i>
        Enregistrement indisponible
      </p>
      <p class="mt-1 text-sm">{{ recordingUnavailableMessage }}</p>
    </div>

    <div
      v-if="recordingStatus"
      class="mb-4 p-4 rounded-lg border"
      :class="recordingStatus.containerClass"
      role="status"
      aria-live="polite"
      data-test="recording-status"
    >
      <div
        class="inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold"
        :class="recordingStatus.badgeClass"
      >
        <i :class="recordingStatus.iconClass"></i>
        {{ recordingStatus.label }}
      </div>
      <p class="mt-2 text-sm">
        {{ recordingStatus.description }}
      </p>
      <p v-if="recording.isFailed && recording.errorMessage" class="mt-1 text-sm font-medium">
        {{ recording.errorMessage }}
      </p>
      <p v-if="recording.canOpen" class="mt-3">
        <a
          :href="recording.href"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-2 text-blue-700 hover:underline font-semibold"
          data-test="recording-link"
        >
          <i class="fa fa-play recording-icon"></i> Voir l'enregistrement
        </a>
      </p>
    </div>

    <div
      v-if="recording.isRecording && recordingProviderEnabled"
      class="mb-4 p-4 rounded-lg border border-yellow-300 bg-yellow-50 text-yellow-900"
      data-test="recording-consent"
    >
      <p class="font-semibold flex items-center gap-2">
        <i class="fa fa-info-circle"></i>
        Cette séance est enregistrée
      </p>
      <p class="mt-1 text-sm">
        La vidéo pourra être rattachée au cours et consultée par les participants autorisés.
      </p>
    </div>

    <!-- Bouton Enseignant / Coordinateur ; #861 : l'ancre de la fiche ouverte depuis l'emploi du temps (#visio). -->
    <div v-if="isTeacher" :id="ANCRE_ACTION_VISIO">
      <!-- Si le cours est déjà actif, permettre de rejoindre (pour coordinateur aussi) -->
      <div v-if="visio.status === 'active'">
        <div class="mb-3 p-3 bg-red-50 border-2 border-red-400 rounded-lg text-center">
          <span class="text-red-600 font-bold text-lg"><i class="fa fa-circle text-red"></i> COURS EN DIRECT</span>
        </div>
        <!-- #857 : l'entrée en vol se dit sur le bouton ; son refus prend SA place (juste au-dessus) : vu dès que le
             bouton l'était, jamais sous la barre de navigation fixe du téléphone (vu en E2E). -->
        <p v-if="erreurDeConnexion" class="visio-erreur" role="alert">{{ erreurDeConnexion }}</p>
        <button
          @click="$emit('join')"
          :disabled="joiningVisio"
          class="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <span v-if="!joiningVisio"><i class="fa fa-dot-circle-o btn-icon"></i> Rejoindre le cours</span>
          <span v-else>Ouverture de la visio…</span>
        </button>

        <div
          v-if="canManageRecording"
          class="mt-3 p-3 bg-gray-50 border border-gray-200 rounded-lg"
          data-test="recording-controls"
        >
          <div
            v-if="!recordingProviderEnabled"
            class="text-sm text-orange-800 text-center"
            data-test="recording-controls-unavailable"
          >
            {{ recordingUnavailableMessage }}
          </div>
          <template v-else>
            <button
              v-if="recording.isRecording"
              data-test="recording-stop"
              type="button"
              :disabled="recordingActionLoading"
              @click="$emit('stop-recording')"
              class="w-full px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition disabled:opacity-50"
            >
              {{ recordingActionLoading ? 'Action en cours...' : "Arrêter l'enregistrement" }}
            </button>
            <button
              v-else-if="recording.isIdle || recording.isFailed"
              data-test="recording-start"
              type="button"
              :disabled="recordingActionLoading"
              @click="$emit('start-recording')"
              class="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition disabled:opacity-50"
            >
              {{ recordingActionLoading ? 'Action en cours...' : "Démarrer l'enregistrement" }}
            </button>
            <p v-else class="text-sm text-gray-600 text-center">
              Statut d'enregistrement suivi par le backend.
            </p>
          </template>
          <p v-if="recordingPolling" class="mt-2 text-xs text-gray-500 text-center">
            Mise à jour du statut en cours...
          </p>
        </div>
      </div>
      <!-- Sinon, afficher le bouton de démarrage (enseignant seulement) -->
      <div v-else>
        <p v-if="avantLaFenetre" class="text-center py-4 text-gray-600">
          Vous pourrez démarrer le cours 15 minutes avant l'heure prévue
        </p>
        <!-- #814 : démarrer, reprendre une visio terminée, ou dire pourquoi pas ; le refus sous le bouton. -->
        <DemarrerLaVisio
          v-else
          :seance="{ visio }"
          :en-cours="demarrageEnCours"
          :erreur="erreurDeDemarrage"
          libelle-demarrer="Démarrer le cours"
          classe-bouton="w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition flex items-center justify-center gap-2"
          @demarrer="$emit('start')"
        />
      </div>
    </div>

    <!-- Bouton Étudiant ; #861 : même ancre. -->
    <div v-else-if="isStudent" :id="ANCRE_ACTION_VISIO">
      <!-- Cours EN DIRECT: Accessible si status = 'active' OU dans la fenêtre temporelle. #882 : jamais une visio
           terminée, même dans sa fenêtre (fin anticipée) : « Fenêtre visio fermée » et « Rejoindre » se contrediraient. -->
      <div v-if="visio.status === 'active' || (visio.window?.is_accessible && roomActive && !terminee)">
        <div v-if="visio.status === 'active'" class="mb-3 p-3 bg-red-50 border-2 border-red-400 rounded-lg text-center">
          <span class="text-red-600 font-bold text-lg"><i class="fa fa-circle text-red"></i> COURS EN DIRECT</span>
        </div>

        <!-- #857 : le refus de l'entrée à la place du bouton (juste au-dessus), jamais dans un toast hors de vue. -->
        <p v-if="erreurDeConnexion" class="visio-erreur" role="alert">{{ erreurDeConnexion }}</p>
        <button
          @click="$emit('join')"
          :disabled="joiningVisio"
          class="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <span v-if="!joiningVisio"><i class="fa fa-dot-circle-o btn-icon"></i> Rejoindre le cours</span>
          <span v-else><i class="fa fa-clock-o waiting-icon"></i> Ouverture de la visio…</span>
        </button>
      </div>

      <!-- Cours pas encore démarré -->
      <div v-else-if="!visio.window?.has_started" class="text-center py-6">
        <div class="inline-flex items-center gap-2 px-4 py-2 bg-orange-100 text-orange-700 rounded-lg">
          <i class="fa fa-clock-o waiting-icon"></i> En attente de l'enseignant
        </div>
        <p class="mt-2 text-sm text-gray-600">
          Le cours commencera à {{ seance.heure_debut }}
        </p>
      </div>

      <!-- Cours terminé -->
      <div v-else-if="visio.window?.has_ended" class="text-center py-6">
        <div class="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg">
          <i class="fa fa-check finished-icon"></i> Cours terminé
        </div>
      </div>

      <!-- Fallback: en attente -->
      <div v-else class="text-center py-6 text-gray-600">
        <p>En attente du démarrage par l'enseignant...</p>
      </div>
    </div>

    <!-- #794 : l'identifiant technique de la salle (« Room ID ») n'est plus affiché : il ne disait rien à personne. -->
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { normalizeVisioRecording, recordingStatusPresentation } from '@/utils/visioRecording'
import { VISIO_RECORDING_UNAVAILABLE_MESSAGE } from '@/constants/visio'
import DemarrerLaVisio from '@/components/visio/DemarrerLaVisio.vue'
import { presencesArretees } from '@/utils/repriseDeVisio'
import { ANCRE_ACTION_VISIO } from '@/utils/ficheDeSeance'
import { ETATS_DE_LA_VISIO, etatDeLaVisio } from '@/utils/etatDeLaVisio'

/**
 * Section visioconférence de SeanceDetails (#H6 ≤300) : fenêtre temporelle,
 * commandes enseignant/coordinateur (démarrer/rejoindre), parcours étudiant
 * (en direct / attente / terminé) et infos room. Présentation pure extraite
 * VERBATIM ; émet `start` et `join`, la logique reste dans la vue parente.
 */
const props = defineProps({
  visio: { type: Object, required: true },
  seance: { type: Object, required: true },
  isTeacher: { type: Boolean, default: false },
  isStudent: { type: Boolean, default: false },
  canManageRecording: { type: Boolean, default: false },
  recordingProviderEnabled: { type: Boolean, default: false },
  recordingUnavailableMessage: { type: String, default: VISIO_RECORDING_UNAVAILABLE_MESSAGE },
  roomActive: { type: Boolean, default: false },
  joiningVisio: { type: Boolean, default: false },
  recordingActionLoading: { type: Boolean, default: false },
  recordingPolling: { type: Boolean, default: false },
  // #814 : le démarrage en vol, et son refus, lu sous le bouton (R2).
  demarrageEnCours: { type: Boolean, default: false },
  erreurDeDemarrage: { type: String, default: null },
  // #857 : le refus de la dernière entrée (« Rejoindre le cours »), lu sous le bouton.
  erreurDeConnexion: { type: String, default: null }
})

// La fenêtre n'est pas encore ouverte (ni démarrage possible, ni début passé) : « 15 minutes avant ». Le serveur
// ouvre `can_start` 15 min AVANT le début (`has_started` encore faux) : là, le bouton. Des présences arrêtées se disent.
const avantLaFenetre = computed(() => {
  const fenetre = props.visio.window ?? {}
  return !fenetre.can_start && !fenetre.has_started && !presencesArretees({ visio: props.visio })
})

// #889 : le bandeau de l'état ; aucun quand la visio est en direct (« COURS EN DIRECT » le dit, une seule fois).
const BANDEAUX = Object.freeze({
  [ETATS_DE_LA_VISIO.PROGRAMMEE]: { texte: 'La visio ouvrira 15 minutes avant le cours', icone: 'fa-clock-o', classe: 'bg-orange-50 border-orange-300' },
  [ETATS_DE_LA_VISIO.OUVERTE]: { texte: 'Fenêtre visio active', icone: 'fa-check', classe: 'bg-green-50 border-green-300' },
  [ETATS_DE_LA_VISIO.TERMINEE]: { texte: 'Fenêtre visio fermée', icone: null, classe: 'bg-gray-50 border-gray-300' },
})
const bandeau = computed(() => BANDEAUX[etatDeLaVisio(props.visio)] ?? null)
const terminee = computed(() => etatDeLaVisio(props.visio) === ETATS_DE_LA_VISIO.TERMINEE)

defineEmits(['start', 'join', 'start-recording', 'stop-recording'])

const recording = computed(() => normalizeVisioRecording(props.visio))
const recordingProviderUnavailableStatus = computed(() =>
  !props.recordingProviderEnabled && recording.value.isRecording
)
const recordingStatus = computed(() => {
  if (recordingProviderUnavailableStatus.value) return null
  return recordingStatusPresentation(recording.value)
})
</script>

<style scoped lang="scss">
@use '../../assets/styles/seance-details';

// #857 : le refus d'une entrée, à la place de « Rejoindre le cours » (même jeton que celui du démarrage).
.visio-erreur {
  margin: 0 0 0.5rem;
  font-size: 0.875rem;
  color: var(--error-text);
}
</style>
