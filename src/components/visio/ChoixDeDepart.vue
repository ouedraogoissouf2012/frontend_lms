<template>
  <Modal
    v-model="ouvert" :title="terminee ? 'Séance terminée' : 'Quitter le cours'" size="md"
    data-test="choix-depart" @close="surFermeture"
  >
    <div v-if="!terminee" class="depart">
      <p class="depart-question">
        <template v-if="!peutRester">Vous avez quitté la salle. </template>Voulez-vous terminer la séance pour tous les
        participants ?
      </p>
      <p class="depart-explication" data-test="depart-explication">{{ explication }}</p>

      <div class="depart-actions">
        <button v-if="peutRester" type="button" class="btn-secondary" data-test="depart-rester" :disabled="envoi" @click="rester">
          Rester dans le cours
        </button>
        <button type="button" class="btn-secondary" data-test="depart-quitter" :disabled="envoi" @click="quitterSeulement">
          Quitter seulement
        </button>
        <button type="button" class="btn-primary" data-test="depart-terminer" :disabled="envoi" @click="terminerPourTous">
          {{ envoi ? 'Fin de la séance…' : 'Terminer la séance pour tous' }}
        </button>
      </div>
      <!-- R2 : le refus du serveur se lit sous les boutons, dans la fenêtre ; rien ne sort. -->
      <p v-if="erreur" class="depart-erreur" role="alert" data-test="depart-erreur">{{ erreur }}</p>
    </div>

    <div v-else class="depart">
      <p class="depart-termine" role="status" data-test="depart-termine">Visio terminée pour tous les participants.</p>
      <!-- L'étape suivante, seulement si le serveur sert l'appel à ce lecteur (GET /appel en 200). -->
      <SeanceAppelAction v-if="appelServi" :seance="{ id: seanceId, can_take_attendance: true }" />
      <div class="depart-actions">
        <button type="button" class="btn-secondary" data-test="depart-fermer" @click="fermer">Fermer</button>
      </div>
    </div>
  </Modal>
</template>

<script setup>
/**
 * #796 (remarque n° 12) — la fenêtre de départ de la salle, sur ses deux chemins (logique : `useChoixDeDepart`).
 * Montée par `VisioRoom`, hors de la salle elle-même : elle survit à la sortie, pour dire la fin et l'étape suivante.
 * Expose `quitterLeCours`, que le bouton « Quitter le cours » de la salle appelle.
 */
import Modal from '@/components/ui/Modal.vue'
import SeanceAppelAction from '@/components/seances/SeanceAppelAction.vue'
import { useChoixDeDepart } from '@/composables/useChoixDeDepart'

const {
  ouvert, seanceId, envoi, erreur, terminee, appelServi, explication, peutRester,
  quitterLeCours, terminerPourTous, quitterSeulement, rester, fermer,
} = useChoixDeDepart()

/** Le ✕ ou Échap : sur le chemin du bouton, rester ; après un raccrochage ou la fin, simplement fermer. */
function surFermeture() {
  if (!terminee.value && peutRester.value) rester()
  else fermer()
}

defineExpose({ quitterLeCours })
</script>

<style scoped>
.depart {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.depart-question {
  margin: 0;
  font-weight: 600;
  color: var(--text-primary);
}

.depart-explication {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.depart-termine {
  margin: 0;
  padding: 0.75rem 1rem;
  border-left: 4px solid var(--color-success);
  border-radius: 0.5rem;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
}

.depart-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.75rem;
}

.depart-erreur {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-danger);
  text-align: right;
}

.btn-primary,
.btn-secondary {
  padding: 0.6rem 1.1rem;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary {
  border: none;
  background: var(--color-danger);
  color: var(--white);
}

.btn-secondary {
  border: 1px solid var(--border-primary);
  background: transparent;
  color: var(--text-primary);
}

.btn-primary:disabled,
.btn-secondary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
