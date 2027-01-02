<template>
  <section class="fiche-entete" :aria-labelledby="integree ? undefined : 'fiche-titre'" :aria-label="integree ? 'La classe en bref' : undefined">
    <div class="entete-grille" :class="{ 'entete-grille--sans-cote': !aLaUne }">
      <div class="entete-principal">
        <template v-if="!integree">
          <p class="entete-surtitre">Classe</p>
          <h1 id="fiche-titre" class="entete-titre">{{ fiche.classe.libelle }}</h1>
        </template>
        <div class="entete-faits">
          <span v-if="fiche.periode" data-test="fiche-periode">
            <i class="fa fa-calendar" aria-hidden="true"></i> {{ periode }}
          </span>
          <span><i class="fa fa-users" aria-hidden="true"></i> {{ effectif }}</span>
          <span data-test="fiche-fuseau"><i class="fa fa-globe" aria-hidden="true"></i> Heures affichées : {{ heureAffichee }}</span>
        </div>
        <p v-if="rangDeLaSemaine" class="entete-rang">Semaine {{ rangDeLaSemaine.rang }} sur {{ rangDeLaSemaine.total }}</p>
      </div>
      <aside v-if="aLaUne" class="entete-cote">
        <FicheALaUne :a-la-une="aLaUne" :fuseau="fiche.fuseau" />
      </aside>
      <div class="entete-details">
        <template v-if="charge.length">
          <p class="entete-sous-titre" role="heading" aria-level="2">Charge par semaine</p>
          <div class="entete-charge" data-test="fiche-charge">
            <div v-for="c in charge" :key="c.texte" class="charge-item">
              <strong>{{ c.valeur }}</strong><span>{{ c.texte }}</span>
            </div>
          </div>
          <p v-if="fiche.charge.estimee" class="entete-note">Estimée : une séance sans fin connue compte pour 2 h.</p>
        </template>

        <template v-if="fiche.enseignants.length">
          <p class="entete-sous-titre" role="heading" aria-level="2">Enseignants</p>
          <ul class="entete-enseignants">
            <li v-for="e in fiche.enseignants" :key="e.id" class="enseignant">
              <span class="enseignant-initiales" aria-hidden="true">{{ initiales(e.nom) }}</span>
              <span class="enseignant-texte">
                <strong>{{ e.nom }}</strong>
                <span>{{ e.matieres.join(', ') }}</span>
              </span>
            </li>
          </ul>
        </template>
      </div>
    </div>
  </section>
</template>

<script setup>
/**
 * #913 (F3) : l'en-tête de la fiche de classe : son nom, sa période (école créée depuis le LMS ; aucune dans une
 * école qui ne la tient pas, jamais fabriquée), son effectif, l'heure de l'école, la charge par semaine, les enseignants (leurs
 * initiales : aucune photo n'existe côté serveur), et la séance à la une.
 */
import { computed } from 'vue'
import FicheALaUne from './FicheALaUne.vue'
import { jourCourt } from '@/utils/ficheDeClasseTemps'
import { chargeEnClair, initiales } from '@/utils/ficheDeClasseSemaines'

const props = defineProps({
  fiche: { type: Object, required: true },
  heureAffichee: { type: String, required: true },
  rangDeLaSemaine: { type: Object, default: null },
  aLaUne: { type: Object, default: null },
  // #913 (F5a) : dans l'onglet « Programme » de la page de la classe, qui porte déjà son titre : ni surtitre ni h1.
  integree: { type: Boolean, default: false },
})

const periode = computed(() => {
  const p = props.fiche.periode
  const sous = p?.sous_periode
  if (sous) return `${sous.libelle} · du ${jourCourt(sous.debut)} au ${jourCourt(sous.fin)}`
  if (p?.debut && p?.fin) return `${p.libelle} · du ${jourCourt(p.debut)} au ${jourCourt(p.fin)}`
  return p?.libelle ?? ''
})

const effectif = computed(() => {
  const n = props.fiche.classe.effectif
  return `${n} ${n > 1 ? 'apprenants' : 'apprenant'}`
})

const charge = computed(() => chargeEnClair(props.fiche.charge))
</script>

<style scoped>
.fiche-entete {
  container: entete / inline-size;
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 0.75rem;
  box-shadow: var(--card-shadow);
}

.entete-grille {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20rem;
  grid-template-areas: "titre cote" "details cote";
  gap: 0.75rem 1.5rem;
  padding: 1.5rem;
}

.entete-grille--sans-cote { grid-template-columns: minmax(0, 1fr); grid-template-areas: "titre" "details"; }

.entete-principal { grid-area: titre; display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
.entete-details { grid-area: details; display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
.entete-surtitre { margin: 0; color: var(--text-tertiary); font-size: 0.75rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
.entete-titre { margin: 0; color: var(--text-primary); font-size: 1.875rem; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
.entete-faits { display: flex; flex-wrap: wrap; gap: 0.375rem 1.125rem; color: var(--text-secondary); font-size: 0.85rem; }
.entete-faits > span { display: inline-flex; align-items: baseline; gap: 0.4rem; }
.entete-rang { margin: 0; color: var(--text-secondary); font-size: 0.8rem; font-variant-numeric: tabular-nums; }
.entete-note { margin: 0; color: var(--text-tertiary); font-size: 0.75rem; }

.entete-sous-titre {
  margin: 0.25rem 0 0;
  color: var(--text-tertiary);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.entete-charge { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 0.625rem; max-width: 40rem; }

.charge-item {
  display: grid;
  gap: 0.0625rem;
  min-width: 0;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--bg-secondary);
}

.charge-item strong { color: var(--text-primary); font-size: 1.05rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.charge-item span { color: var(--text-tertiary); font-size: 0.75rem; }

.entete-enseignants {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.enseignant {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  min-width: 0;
  padding: 0.5rem 0.625rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.625rem;
  background: var(--bg-primary);
}

.enseignant-initiales {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  background: var(--info-bg);
  color: var(--info-text);
  font-size: 0.8rem;
  font-weight: 700;
}

.enseignant-texte { display: grid; min-width: 0; }
.enseignant-texte strong { color: var(--text-primary); font-size: 0.8125rem; font-weight: 600; overflow-wrap: anywhere; }
.enseignant-texte span { color: var(--text-tertiary); font-size: 0.75rem; overflow-wrap: anywhere; }
.entete-cote { grid-area: cote; align-self: start; display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }

@container entete (max-width: 52rem) {
  .entete-grille { grid-template-columns: 1fr; grid-template-areas: "titre" "cote" "details"; padding: 1.125rem; }
  .entete-grille--sans-cote { grid-template-areas: "titre" "details"; }
}

@container entete (max-width: 30rem) {
  .entete-grille { gap: 1rem; padding: 1rem; }
  .entete-titre { font-size: 1.5rem; }
  .entete-charge { grid-template-columns: 1fr; }
}
</style>
