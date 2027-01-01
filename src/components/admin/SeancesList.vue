<template>
  <div class="seances-grid">
    <!-- #794 : la séance qu'on vient de créer porte le repère (style global) ; `data-seance-id` la fait retrouver. -->
    <div
      v-for="seance in seances" :key="seance.id" class="seance-card"
      :class="{ 'seance-en-evidence': seance.id === idEnEvidence }" :data-seance-id="seance.id"
    >
      <div class="seance-header">
        <div class="seance-title-group">
          <VideoCameraIcon class="seance-icon" />
          <h3 class="seance-title" :title="`Séance: ${seance.matiere?.nom || VALEUR_ABSENTE.matiere}`">
            {{ seance.matiere?.nom || 'Matière inconnue' }}
          </h3>
          <SeanceTypeBadge :type="seance.type_seance" />
          <SeanceFacultativeBadge :facultative="seance.facultative" />
        </div>
        <span
          :class="['status-badge', `status-${getSeanceStatus(seance)}`]"
          :title="`Statut: ${getSeanceStatusLabel(seance)}`"
        >
          {{ getSeanceStatusLabel(seance) }}
        </span>
      </div>

      <div class="seance-body">
        <div class="info-row" :title="`Classe: ${seance.classe?.name || VALEUR_ABSENTE.classe}`">
          <BuildingLibraryIcon class="info-icon" />
          <span class="info-text">{{ seance.classe?.name || VALEUR_ABSENTE.classe }}</span>
        </div>

        <div class="info-row" :title="`Enseignant: ${seance.enseignant?.nom || VALEUR_ABSENTE.enseignant} ${seance.enseignant?.prenom || ''}`">
          <UserIcon class="info-icon" />
          <span class="info-text">
            {{ seance.enseignant?.nom || VALEUR_ABSENTE.enseignant }} {{ seance.enseignant?.prenom || '' }}
          </span>
        </div>
        <!-- #871-d : le compte du responsable attend son activation ; rien sinon. -->
        <InvitationEnAttente :enseignant="seance.enseignant" />

        <div class="info-row" :title="`Date: ${formatDate(seance.date_debut)}`">
          <CalendarIcon class="info-icon" />
          <span class="info-text">{{ formatDate(seance.date_debut) }}</span>
        </div>

        <div class="info-row" :title="`Heure: ${formatTime(seance.date_debut)} - ${formatTime(seance.date_fin)}`">
          <ClockIcon class="info-icon" />
          <span class="info-text">
            {{ formatTime(seance.date_debut) }} - {{ formatTime(seance.date_fin) }}
            <em v-if="finEstimee(seance)" class="fin-estimee">(fin estimée)</em>
          </span>
        </div>
      </div>

      <div class="seance-footer">
        <!-- #871 : la fiche de la séance, par un LIEN (souris, clavier), visio programmée ou non : « Détails » ne
             faisait rien, et une séance sans visio ne s'ouvrait pas d'ici. -->
        <router-link
          :to="`/seances/${seance.id}`"
          class="action-btn primary"
          title="Ouvrir la fiche de la séance"
        >
          <EyeIcon class="w-4 h-4" />
          Détails
        </router-link>
        <button
          v-if="!seance.visio_enabled"
          @click="$emit('enable-visio', seance)"
          class="action-btn secondary"
          title="Activer la visioconférence"
        >
          <VideoCameraIcon class="w-4 h-4" />
          Activer Visio
        </button>
        <!-- lms_backend#1121 : « Modifier », seulement si le serveur le permet (`can_be_edited`). -->
        <SeanceEditAction :seance="seance" @updated="$emit('updated', $event)" />
        <!-- #719 : l'appel, seulement si le serveur l'offre à ce lecteur (`can_take_attendance`). -->
        <SeanceAppelAction :seance="seance" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'
import { formatDateLong, formatTime as fmtTime } from '@/utils/formatters'
/**
 * Grille des cartes de séances d'AdminSeances (#G1 ≤300). Présentation pure :
 * reçoit la liste `seances` en prop, calcule le statut/les libellés et formate
 * date/heure pour l'affichage, et émet `enable-visio` ; « Détails » est un lien vers la fiche (#871).
 */
import {
  CalendarIcon,
  VideoCameraIcon,
  BuildingLibraryIcon,
  UserIcon,
  ClockIcon,
  EyeIcon
} from '@heroicons/vue/24/outline'
import { statutSeance, libelleStatutSeance, finEstimee } from '@/utils/seanceStatut'
import SeanceTypeBadge from '@/components/seances/SeanceTypeBadge.vue'
import SeanceFacultativeBadge from '@/components/seances/SeanceFacultativeBadge.vue'
import SeanceEditAction from '@/components/seances/SeanceEditAction.vue'
import SeanceAppelAction from '@/components/seances/SeanceAppelAction.vue'
import InvitationEnAttente from '@/components/seances/InvitationEnAttente.vue'

defineProps({
  seances: { type: Array, default: () => [] },
  // #794 : la séance qu'on vient de créer, mise en évidence au retour à la liste.
  idEnEvidence: { type: [Number, String], default: null },
})

// `updated` : une séance modifiée (lms_backend#1121), la séance relue.
defineEmits(['enable-visio', 'updated'])

// Lecture honnête : la règle partagée (visio d'abord ; jamais « Terminée » sur une fin estimée).
function getSeanceStatus(seance) {
  return statutSeance(seance)
}

function getSeanceStatusLabel(seance) {
  return libelleStatutSeance(getSeanceStatus(seance))
}

// #283 : délèguent aux formatters canoniques ; #855 : replis dits en français.
function formatDate(dateString) {
  return formatDateLong(dateString, { fallback: VALEUR_ABSENTE.dateNonFixee })
}

function formatTime(dateString) {
  return fmtTime(dateString, { fallback: VALEUR_ABSENTE.heureNonFixee })
}
</script>

<style scoped>
/* Seances Grid */
.seances-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: var(--spacing-lg);
  margin-bottom: var(--spacing-xl);
}

.seance-card {
  background: var(--card-bg);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  box-shadow: var(--shadow-sm);
  transition: all 0.2s;
}

.seance-card:hover {
  box-shadow: var(--shadow-md);
  transform: translateY(-2px);
}

.seance-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--spacing-md);
  padding-bottom: var(--spacing-md);
  border-bottom: 1px solid var(--border-primary);
}

.seance-title-group {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  flex: 1;
  min-width: 0;
}

.seance-icon {
  width: 1.5rem;
  height: 1.5rem;
  color: var(--primary-color);
  flex-shrink: 0;
}

.seance-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.status-badge {
  padding: 0.25rem 0.75rem;
  border-radius: var(--radius-full);
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

.status-active {
  background: var(--success-bg);
  color: var(--success-text);
}

.status-scheduled {
  background: var(--info-bg);
  color: var(--info-text);
}

.status-completed {
  background: var(--gray-100);
  color: var(--gray-500);
}

.seance-body {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
  margin-bottom: var(--spacing-md);
}

.info-row {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.info-icon {
  width: 1rem;
  height: 1rem;
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.info-text {
  font-size: 0.875rem;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.seance-footer {
  display: flex;
  gap: var(--spacing-sm);
  padding-top: var(--spacing-md);
  border-top: 1px solid var(--border-primary);
}

.action-btn {
  flex: 1;
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--radius-md);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-sm);
  text-decoration: none;
}

.action-btn.primary {
  background: var(--color-info-strong);
  color: white;
  border: none;
}

.action-btn.primary:hover {
  background: var(--color-primary-dark);
}

.action-btn.secondary {
  background: var(--bg-primary);
  color: var(--text-primary);
  border: 1px solid var(--border-primary);
}

.action-btn.secondary:hover {
  background: var(--bg-hover);
  border-color: var(--primary-color);
}

/* Responsive */
@media (max-width: 768px) {
  .seances-grid {
    grid-template-columns: 1fr;
  }
}
</style>
