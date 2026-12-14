<template>
  <div class="seance-creee-suite" data-test="seance-creee-suite">
    <!-- R3 : le succès se dit là où le focus continue ; la région existe dès le montage. -->
    <p ref="statut" class="suite-statut" role="status" tabindex="-1" data-test="suite-statut">{{ annonce }}</p>

    <label class="suite-case">
      <input v-model="activerLaVisio" type="checkbox" name="activer-visio" :disabled="envoi" />
      Activer la visio maintenant
    </label>
    <p v-if="mention" class="suite-mention" data-test="suite-mention">{{ mention }}</p>

    <div class="suite-actions">
      <button
        v-if="demarrable" type="button" class="btn-primary" data-test="suite-demarrer" :disabled="envoi"
        @click="surDemarrer"
      >
        <i class="fa fa-play" aria-hidden="true"></i> {{ envoi ? 'Ouverture de la salle…' : 'Démarrer la visio' }}
      </button>
      <button
        type="button" :class="demarrable ? 'btn-secondary' : 'btn-primary'" data-test="suite-terminer" :disabled="envoi"
        @click="surTerminer"
      >
        Terminer
      </button>
    </div>
    <!-- R2 : le refus du serveur se lit sous les boutons qui l'ont déclenché, dans la fenêtre. -->
    <p v-if="erreur" class="suite-erreur" role="alert" data-test="suite-erreur">{{ erreur }}</p>
  </div>
</template>

<script setup>
/**
 * #794 (remarque n° 11) — l'étape « Séance créée » du dialogue « Nouvelle séance » : la suite s'enchaîne au lieu de
 * renvoyer à la liste. Logique dans `useSuiteDeLaSeance`. Émet `terminee` (retour à la liste) ou `demarree` (la salle
 * est ouverte) ; le dialogue se ferme alors, et l'écran met la séance en évidence.
 */
import { ref, computed, onMounted } from 'vue'
import { useSuiteDeLaSeance } from '@/composables/useSuiteDeLaSeance'
import { formatDateWeekday, formatTime } from '@/utils/formatters'

const props = defineProps({
  seance: { type: Object, required: true },
})
const emit = defineEmits(['terminee', 'demarree'])

const { activerLaVisio, envoi, erreur, demarrable, mention, terminer, demarrer } = useSuiteDeLaSeance({
  getSeance: () => props.seance,
})

const statut = ref(null)
onMounted(() => statut.value?.focus())

const annonce = computed(() => {
  const nom = `Séance « ${props.seance.titre ?? ''} » créée`
  const debut = new Date(props.seance.date_seance ?? '')
  if (Number.isNaN(debut.getTime())) return `${nom}.`
  return `${nom} pour le ${formatDateWeekday(debut)} à ${formatTime(debut)}.`
})

async function surTerminer() {
  if (await terminer()) emit('terminee')
}

async function surDemarrer() {
  if (await demarrer()) emit('demarree')
}
</script>

<style scoped>
.seance-creee-suite {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.suite-statut {
  margin: 0;
  padding: 0.75rem 1rem;
  border-left: 4px solid var(--color-success);
  border-radius: 0.5rem;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
}

.suite-statut:focus {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.suite-case {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-primary);
  cursor: pointer;
}

.suite-mention {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.suite-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.75rem;
}

.suite-erreur {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-danger);
  text-align: right;
}

.btn-primary,
.btn-secondary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 1.1rem;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary {
  border: none;
  background: var(--primary-color);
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
