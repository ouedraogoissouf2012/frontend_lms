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
    <BarreDeLaSalle
      :enregistrement-en-cours="room.isRecording.value"
      :peut-commander="enregistrement.peutCommander.value"
      :enregistre="enregistrement.enregistre.value"
      :desactive="enregistrement.enCours.value || !enregistrement.pret.value"
      :libelle="enregistrement.libelle.value"
      @basculer="enregistrement.basculer"
      @quitter="choixDeDepart?.quitterLeCours()"
    />

    <PresenceNonSuivie />
    <ModerationEnSalle
      v-if="consignes.actives.value"
      :seance-id="visioStore.activeSeanceId"
      :phrases="consignes.phrases.value"
      :pouvant-parler="consignes.apprenantsPouvantParler.value"
      :salle="salle"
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
import { estGestion } from '@/utils/consentementVisio'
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
import BarreDeLaSalle from '@/components/visio/BarreDeLaSalle.vue'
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
// SERVEUR, via la configuration de salle : `canManageRecording` est ce que `recording/start` accorde (l'enseignant
// proprietaire, #1918). Ce n'est PAS le statut de moderateur : la gestion de l'ecole modere sans enregistrer (#903).
const enregistrement = useRoomRecording({
  isRecording: room.isRecording,
  isJoined: room.isJoined,
  startRecording: room.startRecording,
  stopRecording: room.stopRecording,
  canManageRecording: () => visioStore.roomConfig?.canManageRecording === true,
})

// #897 : le modérateur, et lui seul, fait appliquer la politique servie ; son panneau n'existe que pendant l'enregistrement.
// #903 : le modérateur est celui que le jeton dit modérateur (`is_moderator`), gestion comprise. Les ordres Jitsi sont
// idempotents : l'enseignant et la gestion qui les appliquent tous deux posent le même état de la salle.
const consignes = useConsignesDeCaptation({
  executer: room.executer,
  getSeanceId: () => visioStore.activeSeanceId,
  estModerateur: () => visioStore.roomConfig?.estModerateur === true,
})

// #912 : ce que le panneau « Donner la parole » demande à la salle — ses participants, et l'ordre `askToUnmute`.
const salle = { participants: room.participants, executer: room.executer }

// L'observation est posée AVANT le montage : un enregistrement déjà en cours à l'entrée doit être reflété, pas manqué.
room.on('recordingStatusChanged', (payload) => {
  void mirror.onProviderStatus(payload)
  void consignes.surStatut(payload)
})
room.on('videoConferenceLeft', () => visioStore.handleRoomLeft())
room.on('readyToClose', () => visioStore.handleRoomLeft())

/** Mode retenu pour la salle en cours. `null` = l'ecran de choix est affiche. */
const modeChoisi = ref(null)

/**
 * lms_backend#1926 : la gestion ne modère qu'avec sa Captation, que le serveur lit à l'entrée. Le premier `join` est
 * parti avant la fenêtre : pour elle, un NOUVEAU `join` (le choix de la fenêtre déjà déposé) rend la clé qui reflète ce
 * choix, AVANT le montage. Son échec se compense comme celui du montage : la participation est déjà écrite.
 */
async function demarrer(mode) {
  if (!estGestion(useAuthStore().currentUser)) {
    try {
      await visioStore.rafraichirLaCle()
    } catch (error) {
      notifyVisioError(error, "Impossible d'ouvrir la salle de visioconférence")
      await visioStore.leaveVisio()
      return
    }
  }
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
