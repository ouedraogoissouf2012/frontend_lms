<template>
  <!--
    Le choix du mode reseau precede TOUT montage (#328). Il remplace le pre-join
    natif de Jitsi, desactive en #327 : c'etait le seul ecran ou l'apprenant
    pouvait couper sa camera avant de depenser sa data.
  -->
  <VisioJoinChoice
    v-if="visioStore.roomConfig && !modeChoisi"
    @rejoindre="demarrer"
    @annuler="annuler"
  />

  <div v-else-if="visioStore.roomConfig" class="visio-room" role="dialog" aria-label="Salle de visioconférence">
    <div class="visio-room__bar">
      <span class="visio-room__title">Visioconférence en cours</span>
      <span v-if="room.isRecording.value" class="visio-room__recording">
        <i class="fa fa-circle" aria-hidden="true"></i> Enregistrement en cours
      </span>
      <button
        v-if="enregistrement.peutCommander.value"
        type="button"
        class="visio-room__record"
        :class="{ 'visio-room__record--active': enregistrement.enregistre.value }"
        :disabled="enregistrement.enCours.value || !enregistrement.pret.value"
        @click="enregistrement.basculer"
      >
        <i class="fa fa-circle" aria-hidden="true"></i> {{ enregistrement.libelle.value }}
      </button>
      <!-- #796 : qui peut terminer la séance choisit d'abord (ChoixDeDepart) ; les autres sortent. -->
      <button type="button" class="visio-room__leave" @click="choixDeDepart?.quitterLeCours()">
        Quitter le cours
      </button>
    </div>

    <PresenceNonSuivie />
    <ModerationEnSalle
      v-if="consignes.actives.value"
      :seance-id="visioStore.activeSeanceId"
      :phrases="consignes.phrases.value"
      :pouvant-parler="consignes.apprenantsPouvantParler.value"
    />
    <div ref="container" class="visio-room__frame"></div>
  </div>

  <!-- Hors de la salle : la fenêtre survit à la sortie, pour dire la fin et l'étape suivante (#796). -->
  <ChoixDeDepart ref="choixDeDepart" />
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import lmsService from '@/services/lms'
import { useAuthStore } from '@/stores/auth'
import { isSupradmin } from '@/constants/roles'
import { useVisioStore } from '@/stores/visio'
import { useJitsiRoom } from '@/composables/useJitsiRoom'
import { useVisioRecordingMirror } from '@/composables/useVisioRecordingMirror'
import { useRoomRecording } from '@/composables/useRoomRecording'
import { useConsignesDeCaptation } from '@/composables/useConsignesDeCaptation'
import ModerationEnSalle from '@/components/visio/ModerationEnSalle.vue'
import VisioJoinChoice from '@/components/visio/VisioJoinChoice.vue'
import PresenceNonSuivie from '@/components/visio/PresenceNonSuivie.vue'
import { jitsiConfigForMode } from '@/constants/visioNetwork'
import { notifyVisioError } from '@/services/visioFeedback'
import ChoixDeDepart from '@/components/visio/ChoixDeDepart.vue'
import { useZoneDesCommandes } from '@/composables/useZoneDesCommandes'

/**
 * Salle de visioconférence embarquée (#673).
 *
 * ## Pourquoi ce composant est monté à la RACINE de l'application
 *
 * Il suit le motif déjà posé dans `App.vue` pour `ToastContainer` et
 * `ConfirmDialog` : monté une fois, hors de `<router-view>`. C'est ce qui fait
 * survivre la salle à la navigation interne — la propriété que l'onglet séparé
 * apportait, et qu'il fallait conserver en le supprimant.
 *
 * ## Ce qu'il apporte au-delà de l'affichage
 *
 * Il porte le **miroir d'enregistrement** : le LMS persiste l'état qu'il
 * OBSERVE chez le fournisseur, et non celui qu'il a demandé. Sans cela, un
 * enregistrement lancé depuis le bouton natif de Jitsi produisait une vidéo que
 * le LMS refusait en 404 (cf. `useVisioRecordingMirror`).
 */
const visioStore = useVisioStore()
const container = ref(null)
useZoneDesCommandes(container) // #881 : les toasts se posent sous les commandes de la salle
const room = useJitsiRoom()
const mirror = useVisioRecordingMirror({ getSeanceId: () => visioStore.activeSeanceId })

// #673 - l'enseignant commande l'enregistrement SANS quitter la salle (cf. useRoomRecording). L'autorite vient du
// SERVEUR, via la configuration de salle : la meme valeur decide du statut de moderateur dans le jeton.
const enregistrement = useRoomRecording({
  isRecording: room.isRecording,
  isJoined: room.isJoined,
  startRecording: room.startRecording,
  stopRecording: room.stopRecording,
  canManageRecording: () => visioStore.roomConfig?.canManageRecording === true,
})

// #897 : le modérateur, et lui seul, fait appliquer la politique servie ; son panneau n'existe que pendant l'enregistrement.
const consignes = useConsignesDeCaptation({
  executer: room.executer,
  getSeanceId: () => visioStore.activeSeanceId,
  estModerateur: () => visioStore.roomConfig?.canManageRecording === true,
})

// L'observation est posée AVANT le montage : un enregistrement déjà en cours à l'entrée doit être reflété, pas manqué.
room.on('recordingStatusChanged', (payload) => {
  void mirror.onProviderStatus(payload)
  void consignes.surStatut(payload)
})
room.on('videoConferenceLeft', () => visioStore.handleRoomLeft())
room.on('readyToClose', () => visioStore.handleRoomLeft())

/** Mode retenu pour la salle en cours. `null` = l'ecran de choix est affiche. */
const modeChoisi = ref(null)

function demarrer(mode) {
  modeChoisi.value = mode
}

/**
 * Refus d'entrer : la participation est DEJA ecrite cote serveur par
 * `POST /seances/{id}/join`. Sans compensation, l'apprenant resterait marque
 * present a une seance qu'il a explicitement refuse de rejoindre — et cette
 * ligne alimente les rapports de presence.
 */
async function annuler() {
  await visioStore.leaveVisio()
}

/**
 * `flush: 'post'` est indispensable : le conteneur n'existe dans le DOM
 * qu'après le rendu déclenché par `roomConfig`. Sans lui, `parentNode` serait
 * `null` et le montage échouerait à chaque fois.
 */
watch(
  () => [visioStore.roomConfig, modeChoisi.value],
  async ([config, mode]) => {
    room.dispose()
    mirror.reset()
    consignes.reset()
    // Desenregistrer AVANT toute tentative : sinon, entre le demontage et le
    // remontage, le bouton commanderait une instance Jitsi detruite.
    visioStore.registerRoomCommands(null)
    // Tant qu'aucun mode n'est choisi, on ne monte RIEN : c'est ce qui rend
    // l'ecran de choix opposable plutot que decoratif.
    if (!config || !mode) return

    try {
      await room.mount({
        ...config,
        parentNode: container.value,
        configOverwrite: jitsiConfigForMode(mode),
      })
      // Publiees seulement APRES un montage reussi : un ordre ne vise jamais une
      // instance Jitsi detruite. Monter l'iframe ne fait pas encore REJOINDRE la
      // conference : c'est `useJitsiRoom` qui refuse le demarrage avant
      // `videoConferenceJoined` (#416).
      visioStore.registerRoomCommands({
        startRecording: room.startRecording,
        stopRecording: room.stopRecording,
      })
    } catch (error) {
      // Le message passe par un toast, JAMAIS par un élément de ce composant :
      // la compensation ci-dessous remet `roomConfig` à null, donc le `v-if`
      // démonte tout — un message rendu ici ne serait jamais lu.
      notifyVisioError(error, "Impossible d'ouvrir la salle de visioconférence")
      // La participation est déjà écrite côté serveur : sans compensation,
      // l'utilisateur resterait présent à une séance qu'il ne suit pas.
      await visioStore.leaveVisio()
    }
  },
  { flush: 'post' },
)

/**
 * Reprise apres un rechargement complet de page (R8) : le SERVEUR fait autorite sur la participation en cours, aucune
 * persistance client (`visioParticipationCleanup.js`). `joinVisio` revérifie l'autorisation et obtient un jeton frais :
 * une visio terminee entre-temps ne se rouvre pas.
 */
// #796 : la fenêtre de départ (les deux chemins de sortie ; remplace la confirmation de #582).
const choixDeDepart = ref(null)

onMounted(async () => {
  // Ce composant est monte a la RACINE, donc aussi sur l'ecran de connexion.
  // Interroger le serveur sans jeton produirait un 401 a chaque chargement de
  // page, pour tout visiteur non connecte.
  const auth = useAuthStore()
  if (!auth.token) return
  // Back #1096 : le supradmin plateforme n'appartient à aucun établissement. La porte du serveur lui refuse
  // `visio/active` (403 no_institution, voulu : une visio de séance est du contenu pédagogique, lot P5).
  if (isSupradmin(auth.currentUser)) return

  try {
    const response = await lmsService.getActiveVisioParticipation()
    const seanceId = response?.data?.seance_id
    if (seanceId) await visioStore.joinVisio(seanceId)
  } catch (error) {
    // Une reprise impossible ne doit JAMAIS empecher l'application de demarrer.
    console.error('[VisioRoom] Reprise de la participation impossible:', error)
  }
})

// Une salle fermee doit redemander le mode a la prochaine entree : le contexte
// reseau de l'apprenant a pu changer entre deux cours.
watch(() => visioStore.roomConfig, (config) => { if (!config) modeChoisi.value = null })

onBeforeUnmount(() => {
  visioStore.registerRoomCommands(null)
  room.dispose()
})
</script>

<style scoped>
.visio-room {
  position: fixed;
  inset: 0;
  z-index: 9997;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
}

.visio-room__bar {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.6rem 1rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-primary);
  color: var(--text-primary);
}

.visio-room__title {
  font-weight: 600;
}

.visio-room__recording {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  font-size: 0.85rem;
  background: var(--color-danger-bg);
  color: var(--color-danger-text);
  border: 1px solid var(--color-danger-border);
}

/*
 * Le bouton d'enregistrement (#673). Discret au repos, franchement rouge en
 * captation : pendant qu'une salle enregistre, l'etat doit se lire sans
 * chercher. `margin-left: auto` reste sur « Quitter », qui garde sa place a
 * l'extremite de la barre.
 */
.visio-room__record {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border: 1px solid var(--color-danger-border);
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.85rem;
  padding: 0.4rem 0.9rem;
  background: transparent;
  color: var(--color-danger-text);
}
.visio-room__record--active {
  background: var(--color-danger);
  color: var(--bg-primary);
  border-color: var(--color-danger);
}
.visio-room__record:disabled {
  opacity: 0.6;
  cursor: progress;
}
.visio-room__leave {
  margin-left: auto;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
  padding: 0.5rem 1rem;
  background: var(--color-danger);
  color: var(--bg-primary);
}

.visio-room__frame {
  flex: 1;
  min-height: 0;
}

.visio-room__frame :deep(iframe) {
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
