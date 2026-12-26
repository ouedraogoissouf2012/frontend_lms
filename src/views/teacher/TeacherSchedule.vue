<template>
  <DashboardLayout>
    <div class="schedule-container">
      <!-- Header -->
      <div class="page-header">
        <div class="header-content">
          <i class="material-icons page-icon">calendar_month</i>
          <div>
            <h1 class="page-title">Emploi du Temps</h1>
            <p class="page-subtitle">Gerez vos seances et evaluations sur le calendrier</p>
          </div>
        </div>
      </div>

      <!-- Universal Calendar Component -->
      <UniversalCalendar
        ref="calendarRef"
        user-role="teacher"
        :connecte="connecte"
        @event-action="handleEventAction"
      />
    </div>
  </DashboardLayout>
</template>

<script setup>
import { provide, ref } from 'vue'
import { useRouter } from 'vue-router'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import UniversalCalendar from '@/components/calendar/UniversalCalendar.vue'
import { lmsService } from '@/services/lms'
import { CLE_ENTREE_EN_VISIO, useEntreeEnVisio } from '@/composables/useEntreeEnVisio'
import { useScheduleConnexion } from '@/composables/useScheduleConnexion'
import { notifyVisioError } from '@/services/visioFeedback'
import { routeVersLAction } from '@/utils/ficheDeSeance'

const router = useRouter()
const calendarRef = ref(null)
const { currentUser, connecte } = useScheduleConnexion()
const entree = useEntreeEnVisio({ nomParDefaut: 'Enseignant', nom: () => currentUser.value?.name })
provide(CLE_ENTREE_EN_VISIO, entree.etat)

async function handleEventAction({ type, data }) {
  console.log('[TeacherSchedule] Action:', type, data)

  switch (type) {
    // #883 : l'entrée et le démarrage passent par useEntreeEnVisio ; leur attente et leur refus se lisent sous le
    // bouton du pied d'événement (injection), plus dans un toast.
    case 'joinVisio':
      await entree.entrer(data)
      break

    case 'startVisio':
      // #906 : le calendrier est relu après CHAQUE démarrage tenté, comme « Mes séances » : un démarrage réussi suivi
      // d'une entrée refusée doit montrer la séance en direct ; la fenêtre restée ouverte relit alors son événement.
      await entree.demarrer(data)
      await calendarRef.value?.refreshEvents?.()
      break

    case 'activateVisio':
      // Activer la visio pour une seance (sans la demarrer)
      try {
        await lmsService.activateVisio(data.id)
        console.log('[TeacherSchedule] Visio activee:', data.id)
        if (calendarRef.value?.refreshEvents) {
          await calendarRef.value.refreshEvents()
        }
      } catch (error) {
        console.error('[TeacherSchedule] Erreur activation visio:', error)
        notifyVisioError(error, 'Erreur lors de l\'activation de la visio')
      }
      break

    case 'viewEvaluationResults':
      // Voir les resultats d'une evaluation
      router.push(`/teacher/evaluations/${data.id}/results`)
      break

    case 'editEvaluation':
      // Modifier une evaluation (si pas encore soumise)
      router.push(`/teacher/evaluations/${data.id}/edit`)
      break

    case 'viewDetails':
      // Voir les details d'une seance
      router.push(`/seances/${data.id}`)
      break

    // #861 : une séance touchée dans la liste (téléphone) ouvre sa fiche sur son action (démarrer, rejoindre).
    case 'ouvrirFiche':
      router.push(routeVersLAction(data.id))
      break

    case 'endVisio':
      // Terminer la visio
      try {
        await lmsService.endVisio(data.id)
        console.log('[TeacherSchedule] Visio terminee:', data.id)
        // Rafraichir le calendrier pour mettre a jour le statut
        if (calendarRef.value?.refreshEvents) {
          await calendarRef.value.refreshEvents()
        }
      } catch (error) {
        console.error('[TeacherSchedule] Erreur fin visio:', error)
        notifyVisioError(error, 'Erreur lors de la terminaison de la visio')
      }
      break

    case 'viewParticipants':
      // Voir les participants - rediriger vers la page de presence
      router.push(`/attendance/seances/${data.id}`)
      break

    case 'exportAttendance':
      // Exporter la presence - rediriger vers la page avec option export
      router.push(`/attendance/seances/${data.id}?export=true`)
      break

    default:
      console.warn('[TeacherSchedule] Action non geree:', type)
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
</style>
