<template>
  <Modal v-model="isOpen" title="Générer un Rapport PDF" size="formulaire">
    <form @submit.prevent="handleGenerate" class="report-form">
      <!-- Type de rapport -->
      <!-- #778 : la modale occupe toute la largeur ; ses champs se rangent en grille. -->
      <FormGrid>
        <div class="form-group">
          <label for="report-type" class="form-label">
            Type de rapport <span class="required">*</span>
          </label>
          <select id="report-type" v-model="form.type" name="type" class="form-select" required :disabled="enCours">
            <option value="">-- Sélectionner --</option>
            <option value="attendance">Rapport de Présences</option>
            <option value="grades">Rapport de Notes</option>
            <option value="activity">Rapport d'Activité Système</option>
          </select>
        </div>

        <!-- Période -->
        <div class="form-group">
          <label for="report-date-start" class="form-label">Date de début</label>
          <input
            id="report-date-start"
            v-model="form.date_start"
            name="date_start"
            type="date"
            class="form-input"
            :max="form.date_end || today"
            :disabled="enCours"
          />
        </div>

        <div class="form-group">
          <label for="report-date-end" class="form-label">Date de fin</label>
          <input
            id="report-date-end"
            v-model="form.date_end"
            name="date_end"
            type="date"
            class="form-input"
            :min="form.date_start"
            :max="today"
            :disabled="enCours"
          />
        </div>

        <!-- Classe : le rapport de présences seulement, par l'id LOCAL (lms_backend#1709). -->
        <div v-if="form.type === 'attendance'" class="form-group">
          <label for="report-classe" class="form-label">Classe</label>
          <select
            id="report-classe"
            v-model="form.classe_id"
            name="classe_id"
            class="form-select"
            :disabled="enCours || etatClasses !== 'pret'"
          >
            <option value="">Toutes les classes</option>
            <option v-for="classe in classes" :key="classe.id" :value="classe.id">
              {{ classe.libelle }}
            </option>
          </select>
          <p v-if="etatClasses === 'echec'" class="field-hint">{{ ERROR_MESSAGES.classesIndisponibles }}</p>
        </div>
      </FormGrid>

      <!-- Régions présentes dès l'ouverture : seul leur texte change. -->
      <div role="alert" :class="{ 'error-message': error }">{{ error ?? '' }}</div>
      <div role="status" :class="{ 'info-box': avancement }">{{ avancement }}</div>
    </form>

    <template #footer>
      <BaseButton variant="secondary" @click="handleCancel">
        {{ enCours ? 'Fermer' : 'Annuler' }}
      </BaseButton>
      <BaseButton variant="primary" :loading="enCours" :disabled="!form.type || enCours" @click="handleGenerate">
        Générer PDF
      </BaseButton>
    </template>
  </Modal>
</template>

<script setup>
/**
 * Génération d'un rapport PDF global (D10, spec #991) : la demande est
 * ASYNCHRONE ; `useReportGeneration` la suit jusqu'au fichier. Cette fenêtre ne
 * garde que le formulaire et l'annonce de l'avancement.
 *
 * « Classe » (présences) : l'id LOCAL rendu par `useClassesDeLEtablissement`
 * (lms_backend#1709 ; pourquoi cette source, dans son service — D41). Si les
 * classes ne se chargent pas, le choix reste « Toutes les classes » et l'écran le dit.
 *
 * Filtres retirés : « Matière » (aucune route ne l'accepte) et « Type d'activité »
 * (accepté par le serveur mais sans effet sur le contenu, spec #991 : le choix est
 * retiré jusqu'à ce que le serveur l'applique). Le choix d'une évaluation pour les
 * notes est une suite.
 */
import { ref, watch, computed } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { toast } from '@/composables/useToast'
import { useReportGeneration } from '@/composables/useReportGeneration'
import { useClassesDeLEtablissement } from '@/composables/useClassesDeLEtablissement'
import { filtresDuRapport } from '@/constants/reports'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true
  }
})

const emit = defineEmits(['update:modelValue', 'generated'])

const isOpen = ref(props.modelValue)
const { etat, error, generer, annuler } = useReportGeneration()
const { etat: etatClasses, classes, charger: chargerClasses } = useClassesDeLEtablissement()

const today = computed(() => new Date().toISOString().split('T')[0])

const AVANCEMENT = Object.freeze({
  envoi: 'Envoi de la demande…',
  attente: "Rapport en file d'attente…",
  generation: 'Génération en cours…',
  telechargement: 'Téléchargement du PDF…',
})
const avancement = computed(() => AVANCEMENT[etat.value] ?? '')
const enCours = computed(() => etat.value in AVANCEMENT)

const form = ref(formulaireVide())

function formulaireVide() {
  const lastMonth = new Date()
  lastMonth.setMonth(lastMonth.getMonth() - 1)
  return {
    type: '',
    date_start: lastMonth.toISOString().split('T')[0],
    date_end: today.value,
    classe_id: ''
  }
}

// Les classes ne sont lues que pour le rapport qui les filtre.
watch(() => form.value.type, (type) => {
  if (type === 'attendance') chargerClasses()
})

watch(() => props.modelValue, (newVal) => {
  isOpen.value = newVal
  if (newVal) {
    form.value = formulaireVide()
  } else {
    // Fermer arrête le suivi : plus aucune requête vers le serveur.
    annuler()
  }
})

watch(isOpen, (newVal) => {
  emit('update:modelValue', newVal)
  // Fermée de l'intérieur (Échap, clic hors fenêtre) : même arrêt du suivi.
  if (!newVal) annuler()
})

async function handleGenerate() {
  if (!form.value.type || enCours.value) return

  await generer(form.value.type, filtresDuRapport(form.value.type, form.value))

  if (etat.value === 'termine') {
    toast.success('Rapport PDF téléchargé')
    emit('generated')
    isOpen.value = false
  }
}

function handleCancel() {
  isOpen.value = false
}
</script>

<style scoped>
.report-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding: 0.5rem 0;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.required {
  color: var(--red-500);
}

.form-input,
.form-select {
  padding: 0.75rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  font-size: 1rem;
  color: var(--text-primary);
  background: var(--card-bg);
  transition: border-color 0.2s;
}

.form-input:focus,
.form-select:focus {
  outline: none;
  border-color: var(--blue-500);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.field-hint {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.error-message {
  padding: 0.75rem;
  background: var(--error-bg);
  color: var(--red-600);
  border-radius: 0.5rem;
  font-size: 0.875rem;
}

.info-box {
  padding: 0.75rem;
  background: var(--info-bg);
  border-left: 4px solid var(--blue-500);
  border-radius: 0.5rem;
}

.info-box p {
  margin: 0;
  font-size: 0.875rem;
  color: var(--info-text);
}
</style>
