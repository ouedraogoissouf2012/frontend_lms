<template>
  <div class="seance-card" :class="{ 'seance-en-evidence': enEvidence }" :data-seance-id="seance.id">
    <!-- #794 : la séance qu'on vient de créer porte le repère (style global) ; `data-seance-id` la fait retrouver. -->
    <div class="seance-header">
      <!-- Infos séance -->
      <div class="seance-info">
        <h3 class="seance-title">
          {{ seance.matiere?.libelle || seance.matiere?.nom || 'Matière non définie' }}
        </h3>
        <SeanceTypeBadge :type="seance.type_seance" />
        <SeanceFacultativeBadge :facultative="seance.facultative" />

        <div class="seance-details">
          <div class="detail-item" :title="`Date: ${formatDate(seance.programmation?.date)}`">
            <span class="detail-icon">◷</span>
            <div>
              <p class="detail-label">Date</p>
              <p class="detail-value">{{ formatDate(seance.programmation?.date) }}</p>
            </div>
          </div>

          <div class="detail-item" :title="`Horaire: ${formatTime(seance.programmation?.heure_debut)} - ${formatTime(seance.programmation?.heure_fin)}`">
            <i class="fa fa-clock-o detail-icon"></i>
            <div>
              <p class="detail-label">Horaire</p>
              <p class="detail-value">{{ formatTime(seance.programmation?.heure_debut) }} - {{ formatTime(seance.programmation?.heure_fin) }} <em v-if="finEstimee(seance)" class="fin-estimee">(fin estimée)</em></p>
            </div>
          </div>

          <div class="detail-item" :title="`Classe: ${seance.classe?.libelle || seance.classe?.nom || 'Non assignée'}`">
            <i class="fa fa-building detail-icon"></i>
            <div>
              <p class="detail-label">Classe</p>
              <p class="detail-value">{{ seance.classe?.libelle || seance.classe?.nom || 'Non assignée' }}</p>
            </div>
          </div>

          <div class="detail-item" :title="`Salle: ${seance.salle || 'Non spécifiée'}`">
            <i class="fa fa-diamond detail-icon"></i>
            <div>
              <p class="detail-label">Salle</p>
              <p class="detail-value">{{ seance.salle || 'Non spécifiée' }}</p>
            </div>
          </div>

          <!-- #947 : l'enseignant responsable, comme sur les cartes de la gestion (SeancesList). -->
          <div class="detail-item" :title="`Enseignant responsable : ${nomDuResponsable}`">
            <i class="fa fa-user detail-icon" aria-hidden="true"></i>
            <div>
              <p class="detail-label">Responsable</p>
              <p class="detail-value" data-test="responsable-de-seance">{{ nomDuResponsable }}</p>
            </div>
          </div>
        </div>
        <!-- #947 (#871-d) : le compte du responsable attend son activation ; rien sinon. Pleine largeur sous la grille,
             comme l'en-tête de la fiche de la séance : dans la colonne d'un détail, l'explication serait trop étroite. -->
        <InvitationEnAttente :enseignant="seance.enseignant" />
      </div>

      <!-- Toggle Visio -->
      <div class="seance-action">
        <button
          @click="$emit('toggle', seance)"
          :class="[
            'toggle-visio-btn',
            seance.visio_enabled ? 'visio-active' : 'visio-inactive'
          ]"
          :title="seance.visio_enabled ? 'Désactiver la visioconférence' : 'Activer la visioconférence'"
        >
          <i class="fa fa-dot-circle-o btn-icon"></i>
          <span v-if="seance.visio_enabled">Visio activée</span>
          <span v-else>Activer visio</span>
        </button>
        <!-- lms_backend#1121 : « Modifier », seulement si le serveur le permet (`can_be_edited`). -->
        <SeanceEditAction :seance="seance" @updated="$emit('updated', $event)" />
        <!-- #719 : l'appel, seulement si le serveur l'offre à ce lecteur (`can_take_attendance`). -->
        <SeanceAppelAction :seance="seance" />
      </div>
    </div>

    <!-- Options visio -->
    <CoordinatorVisioPanel
      v-if="seance.visio_enabled"
      :seance="seance"
      @show-participants="$emit('show-participants', $event)"
      @join="$emit('join', $event)"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'
import { formatTime as fmtTime } from '@/utils/formatters'
import { finEstimee } from '@/utils/seanceStatut'
/**
 * Carte d'une séance côté coordinateur (#H6 ≤300) : infos (date/horaire/classe/
 * salle, responsable et, #947, l'invitation en attente de ce dernier), bouton d'activation visio et panneau visio
 * (CoordinatorVisioPanel) quand la visio est activée. Présentation pure extraite VERBATIM ; émet
 * `toggle`, `show-participants`, `join`, et `updated` (lms_backend#1121). `formatDate`/`formatTime` redéfinis
 * localement (copie verbatim) pour l'indépendance du composant.
 */
import CoordinatorVisioPanel from '@/components/seances/CoordinatorVisioPanel.vue'
import SeanceEditAction from '@/components/seances/SeanceEditAction.vue'
import SeanceAppelAction from '@/components/seances/SeanceAppelAction.vue'
import SeanceTypeBadge from '@/components/seances/SeanceTypeBadge.vue'
import SeanceFacultativeBadge from '@/components/seances/SeanceFacultativeBadge.vue'
import InvitationEnAttente from '@/components/seances/InvitationEnAttente.vue'

const props = defineProps({
  seance: { type: Object, required: true },
  // #794 : la séance qu'on vient de créer, mise en évidence au retour à la liste.
  enEvidence: { type: Boolean, default: false }
})

defineEmits(['toggle', 'show-participants', 'join', 'updated'])

// #947 : le nom puis le prénom, comme la carte de « Séances » ; le serveur rend le nom complet dans `nom`, et « Non
// assigné » sans enseignant (SeanceIdentite). Un nom absent se dit par la valeur du catalogue, jamais par un vide.
const nomDuResponsable = computed(() => {
  const { nom, prenom } = props.seance.enseignant ?? {}
  return [nom, prenom].filter((part) => typeof part === 'string' && part.trim() !== '').join(' ')
    || VALEUR_ABSENTE.enseignant
})

// #283 : délègue au formatter canonique (repli local conservé).
const formatTime = (isoTimestamp) => fmtTime(isoTimestamp, { fallback: VALEUR_ABSENTE.heureNonFixee })

const formatDate = (date) => {
  if (!date) return 'Non défini'
  return new Date(date).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}
</script>

<style scoped>
/* Seance Card */
.seance-card {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: 0.75rem;
  padding: 1.5rem;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  transition: all 0.2s;
}

.seance-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.seance-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1.5rem;
}

.seance-info {
  flex: 1;
}

.seance-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 1rem 0;
}

.seance-details {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 1rem;
}

.detail-item {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.detail-icon {
  font-size: 1rem;
  line-height: 1;
  color: var(--primary-color);
  flex-shrink: 0;
  margin-top: 0.25rem;
}

.detail-label {
  font-size: 0.75rem;
  color: var(--text-secondary);
  margin: 0 0 0.25rem 0;
}

.detail-value {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary);
  margin: 0;
}

/* Toggle Visio Button */
.seance-action {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.5rem;
}

.toggle-visio-btn {
  padding: 0.75rem 1.25rem;
  border: none;
  border-radius: 0.5rem;
  font-weight: 500;
  font-size: 0.875rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  transition: all 0.2s;
}

.btn-icon {
  font-size: 1.125rem;
  line-height: 1;
}

.visio-active {
  background: var(--purple-100);
  color: var(--violet-600);
}

.visio-active:hover {
  background: var(--purple-200);
}

.visio-inactive {
  background: var(--hover-bg);
  color: var(--text-secondary);
}

.visio-inactive:hover {
  background: var(--gray-200);
  color: var(--text-primary);
}

/* Responsive */
@media (max-width: 768px) {
  .seance-header {
    flex-direction: column;
  }

  .seance-details {
    grid-template-columns: 1fr;
  }
}
</style>
