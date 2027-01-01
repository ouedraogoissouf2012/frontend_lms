<template>
  <div class="a-la-une" :class="`a-la-une--${aLaUne.genre}`" data-test="fiche-a-la-une">
    <div class="une-tete">
      <FichePuces v-if="direct" :puces="[{ ton: 'direct', texte: 'En direct' }]" />
      <span v-else class="une-etiquette">Prochaine séance</span>
      <span class="une-heure">{{ quand }}</span>
    </div>
    <div class="une-titre">{{ titre }}</div>
    <div v-if="meta" class="une-meta">{{ meta }}</div>
    <div v-if="connectes" class="une-meta" data-test="fiche-a-la-une-connectes">{{ connectes }}</div>
    <router-link
      :to="{ name: 'seance-details', params: { id: String(aLaUne.seance.id) } }"
      class="une-bouton"
      :class="{ 'une-bouton--direct': direct }"
    >
      <i v-if="direct" class="fa fa-video-camera" aria-hidden="true"></i>
      {{ direct ? 'Rejoindre la visio' : 'Fiche de séance' }}
    </router-link>
    <p v-if="ensuite" class="une-ensuite">Ensuite : {{ ensuite }}</p>
  </div>
</template>

<script setup>
/**
 * #913 (F3) : la séance à la une de la fiche : celle EN DIRECT (l'action la plus urgente, sans défilement), sinon la
 * prochaine. « Rejoindre » mène à la fiche de séance, qui porte déjà le parcours d'entrée (#859).
 */
import { computed } from 'vue'
import FichePuces from './FichePuces.vue'
import { decalageDuFuseau, heureDansLeFuseau, jourCourt, jourDansLeFuseau } from '@/utils/ficheDeClasseTemps'
import { chiffresDeSeance } from '@/utils/ficheDeClasseChiffres'

const props = defineProps({
  aLaUne: { type: Object, required: true },
  fuseau: { type: String, required: true },
})

const direct = computed(() => props.aLaUne.genre === 'direct')
const s = computed(() => props.aLaUne.seance)
const heure = (iso) => heureDansLeFuseau(iso, props.fuseau)
const jour = (iso) => jourCourt(jourDansLeFuseau(iso, props.fuseau))

const quand = computed(() => {
  const fin = `${heure(s.value.fin)} ${decalageDuFuseau(props.fuseau, s.value.fin)}`
  return direct.value ? `depuis ${heure(s.value.debut)} · jusqu’à ${fin}` : `${jour(s.value.debut)} · ${heure(s.value.debut)} – ${fin}`
})

const titre = computed(() => s.value.titre || (s.value.matiere ? `Séance de ${s.value.matiere}` : 'Séance'))
const meta = computed(() => [s.value.matiere, s.value.enseignant].filter(Boolean).join(' · '))
// #913 (F5a) : pour le personnel qui en a les chiffres, les connectés de la séance en direct.
const connectes = computed(() => (direct.value ? chiffresDeSeance(s.value, props.fuseau).find((c) => c.cle === 'connectes')?.texte ?? null : null))

const ensuite = computed(() => {
  const e = props.aLaUne.ensuite
  if (!e) return null
  return `${jour(e.debut)} à ${heure(e.debut)} · ${e.titre || e.matiere || 'Séance'}`
})
</script>

<style scoped>
.a-la-une {
  display: grid;
  gap: 0.5rem;
  padding: 1rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.75rem;
  background: var(--bg-secondary);
}

.a-la-une--direct { border-color: var(--error-border); background: var(--error-bg); }
.une-tete { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
.une-etiquette { color: var(--text-tertiary); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.une-heure { color: var(--text-secondary); font-size: 0.8rem; font-variant-numeric: tabular-nums; }
.une-titre { color: var(--text-primary); font-size: 1.05rem; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
.une-meta { color: var(--text-secondary); font-size: 0.8125rem; }

.une-bouton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--btn-secondary-bg);
  color: var(--btn-secondary-text);
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: none;
}

.une-bouton--direct { background: var(--btn-primary-bg); color: var(--btn-primary-text); border-color: transparent; }
.une-bouton:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
.une-ensuite { margin: 0; padding-top: 0.5rem; border-top: 1px solid var(--border-primary); color: var(--text-secondary); font-size: 0.8rem; }
</style>
