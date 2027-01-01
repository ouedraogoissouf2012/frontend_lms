<template>
  <div class="enseignant-card" :class="{ 'carte-en-evidence': enEvidence }" @click="$emit('view', enseignant)">
    <!-- Avatar & Header -->
    <div class="enseignant-header">
      <div class="enseignant-avatar">
        <span>{{ getInitials(enseignant) }}</span>
      </div>
      <div class="enseignant-info">
        <h3 class="enseignant-name">{{ enseignant.nom }} {{ enseignant.prenom }}</h3>
        <p class="enseignant-email">{{ enseignant.email || 'Adresse e-mail non disponible' }}</p>
      </div>
    </div>

    <!-- Enseignant Details -->
    <div class="enseignant-details">
      <!-- #869 (ENS08) : les affectations dites UNE fois, accordées (« 3 matières · 1 classe »). -->
      <div class="detail-row" data-test="resume-affectations">
        <i class="fa fa-book detail-icon" aria-hidden="true"></i>
        <span class="detail-label">Affectations</span>
        <span class="detail-value">{{ resumeDesAffectations(enseignant) }}</span>
      </div>

      <!-- #869 (ENS07) : le COMPTE (invitation activée ou non) n'est pas l'affectation. Non mesuré : rien n'est dit. -->
      <div v-if="statutDuCompte" class="detail-row" data-test="statut-compte">
        <i class="fa fa-envelope detail-icon" aria-hidden="true"></i>
        <span class="detail-label">Compte</span>
        <span class="tag" :class="statutDuCompte.classe">{{ statutDuCompte.texte }}</span>
      </div>

      <!-- Téléphone -->
      <div v-if="enseignant.telephone" class="detail-row">
        <span class="detail-icon">☎</span>
        <span class="detail-label">Téléphone:</span>
        <span class="detail-value">{{ enseignant.telephone }}</span>
      </div>


    </div>

    <!-- #869 (ENS08) : « Gérer les affectations » près de « Voir détails » ; il n'ouvre pas la fiche. -->
    <div class="carte-actions">
      <button type="button" class="view-details-btn">
        <span>Voir détails</span>
        <span class="arrow" aria-hidden="true">→</span>
      </button>
      <button v-if="gerable" type="button" class="carte-affecter" data-test="gerer-affectations" @click.stop="$emit('affecter', enseignant)">
        Gérer les affectations
      </button>
    </div>
  </div>
</template>

<script setup>
/**
 * Carte d'un enseignant dans la grille AdminEnseignants (#G1 ≤300). Présentation
 * pure : reçoit l'enseignant en prop, émet `view` au clic. Les comptages utilisent
 * la logique métier pure (#28) ; le formatage des initiales vient de formatters.
 *
 * #869 : le résumé des affectations (une fois), le statut du COMPTE (`activation_en_attente`, null = non mesuré), et
 * « Gérer les affectations » (`gerable`), qui émet `affecter`. `enEvidence` : le compte qu'on vient de créer.
 */
import { computed } from 'vue'
import { getInitials } from '@/utils/formatters'
import { resumeDesAffectations } from '@/utils/affectations'
import { LIBELLE_INVITATION_EN_ATTENTE } from '@/utils/invitationDuResponsable'

const props = defineProps({
  enseignant: { type: Object, required: true },
  gerable: { type: Boolean, default: false },
  enEvidence: { type: Boolean, default: false },
})
defineEmits(['view', 'affecter'])

const statutDuCompte = computed(() => {
  const attente = props.enseignant.activation_en_attente
  if (attente === true) return { texte: LIBELLE_INVITATION_EN_ATTENTE, classe: 'tag-attente' }
  if (attente === false) return { texte: 'Compte activé', classe: 'tag-active' }
  return null
})
</script>

<style scoped lang="scss">
.enseignant-card {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-xl);
  padding: var(--spacing-lg);
  cursor: pointer;
  transition: all var(--transition-fast);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.enseignant-card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-lg);
  border-color: var(--primary-color);
}

/* Enseignant Header */
.enseignant-header {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  padding-bottom: var(--spacing-md);
  border-bottom: 1px solid var(--border-primary);
}

.enseignant-avatar {
  width: 48px;
  height: 48px;
  min-width: 48px;
  border-radius: var(--radius-full);
  background: var(--primary-gradient);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: var(--font-size-lg);
  color: white;
}

.enseignant-info {
  flex: 1;
  overflow: hidden;
}

.enseignant-name {
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 var(--spacing-xs) 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.enseignant-email {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Enseignant Details */
.enseignant-details {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.detail-row {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  font-size: var(--font-size-sm);
}

.detail-icon {
  font-size: 1rem;
  width: 20px;
  text-align: center;
  color: var(--text-secondary);
}

.detail-label {
  color: var(--text-secondary);
  min-width: 80px;
}

.detail-value {
  color: var(--text-primary);
  font-weight: 500;
  flex: 1;
}

.carte-en-evidence {
  outline: 3px solid var(--primary-color);
  outline-offset: 2px;
}

.tag {
  padding: var(--spacing-xs) var(--spacing-md);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: 500;
}

.tag-attente {
  background: var(--warning-bg);
  color: var(--warning-text);
}

.tag-active {
  background: var(--success-bg);
  color: var(--success-text);
}

.carte-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  margin-top: var(--spacing-sm);
  padding-top: var(--spacing-sm);
  border-top: 1px solid var(--border-primary);
}

.carte-actions > button {
  flex: 1;
}

.carte-affecter {
  padding: var(--spacing-md);
  border: 1px solid var(--primary-color);
  border-radius: var(--radius-lg);
  background: transparent;
  color: var(--primary-color);
  font-weight: 600;
  cursor: pointer;
}

/* View Details Button */
.view-details-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacing-md);
  background: var(--hover-bg);
  border: none;
  border-radius: var(--radius-lg);
  color: var(--text-primary);
  font-weight: 500;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.view-details-btn:hover {
  background: var(--blue-500);
  color: white;
  transform: translateY(-2px);
}

:global(.dark) .view-details-btn:hover {
  background: var(--primary-gradient);
}

.arrow {
  font-size: 1.25rem;
}
</style>
