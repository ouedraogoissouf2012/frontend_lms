<template>
  <section v-if="classes.length || erreur" class="mes-classes" aria-labelledby="mes-classes-titre" data-test="mes-classes">
    <h2 id="mes-classes-titre" class="mes-classes-titre">Mes classes</h2>
    <p v-if="erreur" class="mes-classes-erreur">{{ erreur }}</p>
    <ul v-else class="mes-classes-liste">
      <li v-for="c in classes" :key="c.id">
        <router-link :to="{ name: 'student-classe-fiche', params: { id: String(c.id) } }" class="mes-classes-lien">
          <span class="mes-classes-nom">{{ c.libelle }}</span>
          <span class="mes-classes-suite" aria-hidden="true">Programme <i class="fa fa-chevron-right"></i></span>
        </router-link>
      </li>
    </ul>
  </section>
</template>

<script setup>
/**
 * #913 (F3) : « Mes classes » dans Mes Cours : les classes de l'apprenant (`GET /lms/eleve/classes`), chacune menant
 * à sa fiche (programme semaine par semaine). Rien ne s'affiche tant que le serveur n'a rendu aucune classe.
 */
import { onMounted } from 'vue'
import { useMesClassesDApprenant } from '@/composables/useMesClassesDApprenant'

const { classes, erreur, charger } = useMesClassesDApprenant()

onMounted(charger)
</script>

<style scoped>
.mes-classes { display: grid; gap: 0.75rem; margin-bottom: 1.5rem; }
.mes-classes-titre { margin: 0; color: var(--text-primary); font-size: 1.125rem; font-weight: 700; }
.mes-classes-erreur { margin: 0; color: var(--text-secondary); font-size: 0.875rem; }

.mes-classes-liste {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mes-classes-lien {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 3rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--card-border);
  border-radius: 0.75rem;
  background: var(--card-bg);
  box-shadow: var(--card-shadow);
  color: var(--text-primary);
  text-decoration: none;
}

.mes-classes-lien:hover { border-color: var(--primary-color); }
.mes-classes-lien:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
.mes-classes-nom { min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.mes-classes-suite { flex: none; color: var(--primary-color); font-size: 0.8125rem; font-weight: 600; }

@media (max-width: 768px) {
  .mes-classes-liste { grid-template-columns: 1fr; }
}
</style>
