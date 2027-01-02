<template>
  <section class="fiche-programme" aria-labelledby="fiche-programme-titre" data-test="fiche-programme">
    <div class="programme-tete">
      <div>
        <h2 id="fiche-programme-titre" class="programme-titre">Programme semaine par semaine</h2>
        <p class="programme-note">Heures affichées : {{ heureAffichee }}</p>
      </div>
      <div v-if="formateur" class="programme-filtres" role="group" aria-label="Portée du programme" data-test="fiche-portee">
        <button
          v-for="p in PORTEES"
          :key="p.valeur"
          type="button"
          :aria-pressed="portee === p.valeur"
          @click="emit('update:portee', p.valeur)"
        >{{ p.libelle }}</button>
      </div>
      <div v-else class="programme-filtres" role="group" aria-label="Filtrer le programme">
        <button
          v-for="f in FILTRES"
          :key="f.valeur"
          type="button"
          :aria-pressed="filtre === f.valeur"
          @click="emit('update:filtre', f.valeur)"
        >{{ f.libelle }}</button>
      </div>
    </div>
    <template v-for="item in semaines" :key="item.genre === 'semaine' ? item.semaine.debut : item.genre">
      <FicheSemaine
        v-if="item.genre === 'semaine'"
        :semaine="item.semaine"
        :etat="item.etat"
        :elements="item.elements"
        :fuseau="fuseau"
        :aujourdhui="aujourdhui"
        :filtre="formateur ? 'tout' : filtre"
        :lecteur="lecteur"
        :portee="formateur ? portee : 'classe'"
      />
      <p v-else-if="item.genre === 'plus-tot'" class="programme-plus-tot" data-test="fiche-plus-tot">
        {{ item.nombre }} semaines sans séance ni évaluation · {{ plageDeJours(item.du, item.au) }}
      </p>
      <div v-else class="programme-plus-tard" data-test="fiche-plus-tard">
        <i class="fa fa-calendar" aria-hidden="true"></i>
        <p>
          <strong>{{ item.nombre }} semaines à venir · {{ plageDeJours(item.du, item.au) }}</strong><br>
          Le programme s’affiche au fur et à mesure que les enseignants planifient leurs séances.
        </p>
      </div>
    </template>
  </section>
</template>

<script setup>
/**
 * #913 (F3) : le programme semaine par semaine de la fiche de classe, filtrable (tout, séances, évaluations,
 * facultatif). Aucune légende : chaque puce dit son état en toutes lettres, et une légende fixe nommerait des états
 * que le serveur ne rend pas dans toutes les écoles (« Suivie », « Manquée »). Les semaines viennent de
 * `semainesAAfficher` (état, éléments, semaines vides à venir regroupées).
 * #913 (F5a) : l'enseignant de la classe (`lecteur` formateur) choisit la portée, « Mes séances » ou « Toute la
 * classe », à la place du filtre (maquette validée le 25/12) ; la gestion garde le filtre : elle a tout.
 */
import { computed } from 'vue'
import FicheSemaine from './FicheSemaine.vue'
import { PORTEES } from '@/utils/ficheDeClasseChiffres'
import { FILTRES } from '@/utils/ficheDeClasseSemaines'
import { plageDeJours } from '@/utils/ficheDeClasseTemps'

const props = defineProps({
  semaines: { type: Array, required: true },
  fuseau: { type: String, required: true },
  heureAffichee: { type: String, required: true },
  aujourdhui: { type: String, default: null },
  filtre: { type: String, default: 'tout' },
  lecteur: { type: String, default: 'apprenant' },
  portee: { type: String, default: 'miennes' },
})

const emit = defineEmits(['update:filtre', 'update:portee'])
const formateur = computed(() => props.lecteur === 'formateur')
</script>

<style scoped>
.fiche-programme {
  container: programme / inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}

.programme-tete {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.programme-tete > * { min-width: 0; }
.programme-titre { margin: 0; color: var(--text-primary); font-size: 1.25rem; font-weight: 700; }
.programme-note { margin: 0.125rem 0 0; color: var(--text-tertiary); font-size: 0.8rem; }

.programme-filtres {
  display: inline-flex;
  gap: 0.125rem;
  max-width: 100%;
  padding: 0.2rem;
  overflow-x: auto;
  scrollbar-width: none;
  background: var(--bg-tertiary);
  border: 1px solid var(--border-primary);
  border-radius: 0.625rem;
}

.programme-filtres::-webkit-scrollbar { display: none; }

.programme-filtres button {
  flex: none;
  min-height: 2.25rem;
  padding: 0.35rem 0.75rem;
  border: 0;
  border-radius: 0.45rem;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.programme-filtres button[aria-pressed="true"] {
  background: var(--card-bg);
  color: var(--primary-color);
  box-shadow: var(--card-shadow);
}

.programme-filtres button:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 1px; }

.programme-plus-tot {
  margin: 0;
  padding: 0.625rem 1rem;
  border: 1px dashed var(--border-secondary);
  border-radius: 0.75rem;
  color: var(--text-tertiary);
  font-size: 0.8125rem;
}

.programme-plus-tard {
  display: flex;
  gap: 0.625rem;
  align-items: flex-start;
  padding: 0.875rem 1rem;
  border: 1px dashed var(--border-secondary);
  border-radius: 0.75rem;
  color: var(--text-secondary);
  font-size: 0.8125rem;
}

.programme-plus-tard p { margin: 0; }
.programme-plus-tard strong { color: var(--text-primary); }
</style>
