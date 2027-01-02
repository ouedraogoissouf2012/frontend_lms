<template>
  <details
    class="fiche-semaine"
    :class="{ 'fiche-semaine--courante': etat === 'en_cours' }"
    :open="etat === 'en_cours'"
    data-test="fiche-semaine"
    :data-etat="etat"
  >
    <summary class="semaine-tete">
      <span class="semaine-nom">Semaine {{ plage }}</span>
      <FichePuces :puces="pucesDeTete" />
      <span class="semaine-resume">{{ resume }}</span>
      <i class="fa fa-chevron-right semaine-chevron" aria-hidden="true"></i>
    </summary>
    <ul v-if="visibles.length" class="semaine-lignes">
      <FicheLigne v-for="e in visibles" :key="`${e.genre}-${e.id}`" :element="e" :fuseau="fuseau" :aujourdhui="aujourdhui" :lecteur="lecteur" />
    </ul>
    <p v-else class="semaine-vide">{{ elements.length ? 'Rien pour ce filtre cette semaine.' : 'Aucune séance ni évaluation cette semaine.' }}</p>
  </details>
</template>

<script setup>
/**
 * #913 (F3) : une semaine du programme. La semaine en cours est ouverte ; les autres sont repliées avec leur
 * résumé, et le nombre d'éléments manqués reste visible replié.
 * #913 (F5a) : la portée de l'enseignant (« Mes séances ») choisit les lignes ET le résumé de la semaine.
 */
import { computed } from 'vue'
import FicheLigne from './FicheLigne.vue'
import FichePuces from './FichePuces.vue'
import { plageDeJours } from '@/utils/ficheDeClasseTemps'
import { manquesDeLaSemaine, passeLeFiltre, resumeDeLaSemaine } from '@/utils/ficheDeClasseSemaines'
import { passeLaPortee } from '@/utils/ficheDeClasseChiffres'

const props = defineProps({
  semaine: { type: Object, required: true },
  etat: { type: String, required: true },
  elements: { type: Array, required: true },
  fuseau: { type: String, required: true },
  aujourdhui: { type: String, default: null },
  filtre: { type: String, default: 'tout' },
  lecteur: { type: String, default: 'apprenant' },
  portee: { type: String, default: 'classe' },
})

const ETATS = Object.freeze({
  terminee: { ton: 'mute', texte: 'Terminée' },
  en_cours: { ton: 'info', texte: 'En cours' },
  a_venir: { ton: 'mute', texte: 'À venir' },
})

const plage = computed(() => plageDeJours(props.semaine.debut, props.semaine.fin))
const dansLaPortee = computed(() => props.elements.filter((e) => passeLaPortee(e, props.portee)))
const visibles = computed(() => dansLaPortee.value.filter((e) => passeLeFiltre(e, props.filtre)))
const resume = computed(() => resumeDeLaSemaine(dansLaPortee.value))
const pucesDeTete = computed(() => {
  const manquees = manquesDeLaSemaine(props.elements)
  return [ETATS[props.etat], ...(manquees ? [{ ton: 'err', texte: `${manquees} ${manquees > 1 ? 'manquées' : 'manquée'}` }] : [])]
})
</script>

<style scoped>
.fiche-semaine {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 0.75rem;
  box-shadow: var(--card-shadow);
  overflow: hidden;
}

.fiche-semaine--courante { border-color: var(--primary-color); }

.semaine-tete {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem 0.75rem;
  padding: 0.8rem 2.75rem 0.8rem 1rem;
  cursor: pointer;
  list-style: none;
}

.semaine-tete::-webkit-details-marker { display: none; }
.semaine-tete:focus-visible { outline: 2px solid var(--border-focus); outline-offset: -2px; }
.semaine-nom { color: var(--text-primary); font-size: 0.9375rem; font-weight: 700; }
.semaine-resume { flex-basis: 100%; color: var(--text-tertiary); font-size: 0.8rem; }

.semaine-chevron {
  position: absolute;
  top: 1.05rem;
  right: 1rem;
  color: var(--text-tertiary);
  transition: transform 0.2s;
}

.fiche-semaine[open] .semaine-chevron { transform: rotate(90deg); }

.semaine-lignes {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--border-primary);
}

.semaine-vide {
  margin: 0;
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--border-primary);
  color: var(--text-tertiary);
  font-size: 0.8125rem;
}

@media (prefers-reduced-motion: reduce) {
  .semaine-chevron { transition: none; }
}
</style>
