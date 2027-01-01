<template>
  <section v-if="manques.length" class="fiche-manques" aria-labelledby="fiche-manques-titre" data-test="fiche-manques">
    <div class="manques-tete">
      <i class="fa fa-exclamation-triangle" aria-hidden="true"></i>
      <div>
        <h2 id="fiche-manques-titre">Ce que vous avez manqué</h2>
        <p>{{ compte }} sur les semaines affichées.</p>
      </div>
    </div>
    <ul class="manques-liste">
      <li v-for="m in lus" :key="`${m.genre}-${m.id}`" class="manque" data-test="fiche-manque">
        <div class="manque-quoi">
          <strong data-test="fiche-manque-titre">{{ m.titre }}</strong>
          <span>{{ m.quand }}</span>
        </div>
        <FichePuces :puces="m.puces" />
        <div class="manque-geste">
          <router-link
            v-if="m.geste"
            :to="m.geste.to"
            class="manque-bouton"
            :class="{ 'manque-bouton--accent': m.geste.accent }"
            :data-geste="m.geste.genre"
          ><i class="fa fa-play" aria-hidden="true"></i> {{ m.geste.texte }}</router-link>
          <small v-else-if="m.raison">{{ m.raison }}</small>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup>
/**
 * #913 (F3) : « Ce que vous avez manqué », les séances que l'apprenant n'a pas suivies (une facultative n'en est
 * jamais une : le serveur la dit `non_suivie`) et les évaluations manquées, du plus récent au plus ancien. Le bloc
 * disparaît quand il n'y a rien. Sans assiduité rendue par le serveur, seules les évaluations y sont.
 */
import { computed } from 'vue'
import FichePuces from './FichePuces.vue'
import { heureDansLeFuseau, jourCourt, jourDansLeFuseau } from '@/utils/ficheDeClasseTemps'
import { gesteDeSeance, pucesDEvaluation, pucesDeSeance, raisonDuMasquage } from '@/utils/ficheDeClasseStatuts'

const props = defineProps({
  manques: { type: Array, required: true },
  fuseau: { type: String, required: true },
})

const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`

const compte = computed(() => {
  const seances = props.manques.filter((m) => m.genre === 'seance').length
  const evaluations = props.manques.length - seances
  return [seances && pluriel(seances, 'séance', 'séances'), evaluations && pluriel(evaluations, 'évaluation', 'évaluations')]
    .filter(Boolean).join(' et ')
})

const lus = computed(() => props.manques.map((m) => {
  const seance = m.genre === 'seance'
  const geste = seance ? gesteDeSeance(m) : null
  return {
    ...m,
    titre: m.titre || (seance ? `Séance de ${m.matiere ?? 'la classe'}` : 'Évaluation'),
    quand: [m.matiere, `${jourCourt(jourDansLeFuseau(m.instant, props.fuseau))} à ${heureDansLeFuseau(m.instant, props.fuseau)}`].filter(Boolean).join(' · '),
    puces: seance ? pucesDeSeance(m) : pucesDEvaluation(m),
    geste: geste?.genre === 'enregistrement' ? geste : null,
    raison: seance ? raisonDuMasquage(m) : null,
  }
}))
</script>

<style scoped>
.fiche-manques {
  display: grid;
  gap: 0.75rem;
  padding: 1rem 1.125rem;
  border: 1px solid var(--warning-border);
  border-radius: 0.75rem;
  background: var(--warning-bg);
}

.manques-tete { display: flex; gap: 0.625rem; align-items: flex-start; color: var(--warning-text); }
.manques-tete h2 { margin: 0; font-size: 1rem; font-weight: 700; }
.manques-tete p { margin: 0; color: var(--text-secondary); font-size: 0.8125rem; }
.manques-liste { display: grid; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }

.manque {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 14rem 12rem;
  gap: 0.75rem;
  align-items: center;
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--card-border);
  border-radius: 0.625rem;
  background: var(--card-bg);
}

.manque-quoi { display: grid; gap: 0.0625rem; min-width: 0; }
.manque-quoi strong { color: var(--text-primary); font-size: 0.875rem; font-weight: 600; overflow-wrap: anywhere; }
.manque-quoi span { color: var(--text-tertiary); font-size: 0.8rem; }
.manque-geste { display: flex; justify-content: flex-end; }
.manque-geste small { color: var(--text-tertiary); font-size: 0.75rem; text-align: right; }

.manque-bouton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 2.25rem;
  padding: 0.4rem 0.8rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--btn-secondary-bg);
  color: var(--btn-secondary-text);
  font-size: 0.8125rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.manque-bouton--accent { background: var(--btn-primary-bg); color: var(--btn-primary-text); border-color: transparent; }
.manque-bouton:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }

@media (max-width: 48rem) {
  .manque { grid-template-columns: 1fr; gap: 0.5rem; }
  .manque-geste { justify-content: stretch; }
  .manque-bouton { width: 100%; min-height: 2.75rem; }
  .manque-geste small { text-align: left; }
}
</style>
