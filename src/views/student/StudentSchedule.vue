<template>
  <DashboardLayout>
    <div class="schedule-container">
      <!-- Header -->
      <div class="page-header">
        <div class="header-content">
          <i class="material-icons page-icon">calendar_month</i>
          <div>
            <h1 class="page-title">Mon Emploi du Temps</h1>
            <p class="page-subtitle">Consultez vos cours et évaluations sur le calendrier</p>
          </div>
        </div>
      </div>

      <!-- Universal Calendar Component -->
      <UniversalCalendar
        user-role="student"
        :connecte="connecte"
        @event-action="handleEventAction"
      />
    </div>
  </DashboardLayout>
</template>

<script setup>
import { provide } from 'vue'
import { useRouter } from 'vue-router'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import UniversalCalendar from '@/components/calendar/UniversalCalendar.vue'
import { lmsService } from '@/services/lms'
import { CLE_ENTREE_EN_VISIO, useEntreeEnVisio } from '@/composables/useEntreeEnVisio'
import { useScheduleConnexion } from '@/composables/useScheduleConnexion'
import { useStartEvaluation } from '@/composables/useStartEvaluation'
import { routeVersLAction } from '@/utils/ficheDeSeance'

const router = useRouter()
const { currentUser, connecte } = useScheduleConnexion()
const entree = useEntreeEnVisio({ nomParDefaut: 'Etudiant', nom: () => currentUser.value?.name })
provide(CLE_ENTREE_EN_VISIO, entree.etat)
const { ouvrirEvaluation } = useStartEvaluation()

async function handleEventAction({ type, data }) {
  console.log('[StudentSchedule] Action:', type, data)

  switch (type) {
    // #883 : l'entrée passe par useEntreeEnVisio ; son attente et son refus se lisent sous le bouton du pied
    // d'événement (injection), plus dans un toast.
    case 'joinVisio':
      await entree.entrer(data)
      break

    // La même porte que « Mes évaluations » : reprise d'une copie en cours, résultats d'une copie
    // rendue, sinon démarrage par le serveur (copie créée, motif d'un refus).
    case 'startEvaluation':
      await ouvrirEvaluation(data)
      break

    case 'hideSeance':
      try {
        await lmsService.hideSeance(data.id)
      } catch (error) {
        console.error('[StudentSchedule] Erreur masquage séance:', error)
      }
      break

    case 'viewDetails':
      router.push(`/seances/${data.id}`)
      break

    // #861 : une séance touchée dans la liste (téléphone) ouvre sa fiche sur « Rejoindre le cours ».
    case 'ouvrirFiche':
      router.push(routeVersLAction(data.id))
      break

    default:
      console.warn('[StudentSchedule] Action non gérée:', type)
  }
}
</script>

<style scoped>
.schedule-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0;
}

.page-header {
  margin-bottom: 2rem;
}

.header-content {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.page-icon {
  font-size: 2.5rem;
  line-height: 1;
  flex-shrink: 0;
  color: var(--color-info-strong);
}

.page-title {
  font-size: 1.875rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.page-subtitle {
  font-size: 1rem;
  color: var(--text-secondary);
  margin: 0.25rem 0 0 0;
}

@media (max-width: 768px) {
  .schedule-container {
    padding: 0;
  }

  .page-title {
    font-size: 1.5rem;
  }

  .page-icon {
    font-size: 2rem;
    color: var(--color-info-strong);
  }
}
</style>
