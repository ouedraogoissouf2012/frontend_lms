<template>
  <DashboardLayout>
    <div class="enrolment-codes-container">
      <div class="header-section">
        <div class="header-content">
          <h1 class="page-title">Classes et codes d'inscription</h1>
          <p class="page-subtitle">Créez vos classes, réglez leur capacité, puis dictez le code d'une classe : l'élève le saisit pour la rejoindre.</p>
          <!-- #867-a (CL12) : le nombre de classes de la sélection, tel que le serveur le compte (absent : rien). -->
          <p v-if="total != null" class="nombre-de-classes">{{ total }} classe{{ total > 1 ? 's' : '' }}</p>
        </div>
        <div class="header-actions">
          <button ref="boutonNouvelle" type="button" class="btn-nouvelle" @click="ouvrir">Nouvelle classe</button>
          <button type="button" class="refresh-btn" :disabled="loading" @click="load()">Actualiser</button>
        </div>
      </div>

      <!-- Régions présentes DÈS le montage et JAMAIS masquées (une région hors de l'arbre
           d'accessibilité n'est pas annoncée) : seule la classe « banner » suit le contenu. -->
      <p class="annonce" :class="{ banner: error }" role="alert">{{ error }}</p>
      <p class="annonce" :class="{ banner: notice }" role="status" aria-live="polite">{{ notice }}</p>
      <ClasseCreeeAnnonce :classe="classeCreee" />

      <!-- #632, #867-a (UX01, CL12) : créer une classe dans une FENÊTRE sur la liste ; la liste est relue après une
           création, ou une création incertaine. -->
      <NouvelleClasseFenetre v-model="fenetreOuverte" @creee="surCreee" @incertaine="load()" />

      <!-- #657 : sans périodes lisibles, la classe garde sa période ; le choix attend une actualisation. -->
      <p v-if="erreurPeriodes" class="annonce banner">{{ ERROR_MESSAGES.periodesIndisponibles }}</p>
      <!-- #659 : actives par défaut ; changer un filtre relit la page 1. -->
      <ClassesLocalesFiltres v-model:statut="filtres.statut" v-model:places="filtres.places" @update:statut="filtrer" @update:places="filtrer" />
      <ContentLoader v-if="loading" text="Chargement des classes..." />
      <!-- #867-a (CL05) : l'erreur se dit dans l'alerte ci-dessus ; « Réessayer » sur une panne passagère seulement. -->
      <p v-else-if="error && classes.length === 0">
        <button v-if="peutReessayer" type="button" class="refresh-btn" @click="load()">Réessayer</button>
      </p>
      <ClassesEtatVide v-else-if="etatVide" :etat="etatVide" peut-creer @creer="ouvrir" @effacer="effacerFiltres" />

      <EnrolmentCodeCard
        v-for="c in classes"
        :key="c.id"
        :classe="c"
        :busy="estOccupee(c.id)"
        @emettre="emettre(c)"
        @retirer="retirer(c)"
        :periodes="periodes"
        @capacite="majCapacite(c.id, $event)"
        @periode="majPeriode(c.id, $event)"
        @ligne="majLigne"
        @incertaine="load()"
      />

      <p v-if="lastPage > 1">
        <button type="button" class="refresh-btn" :disabled="page <= 1" @click="load(page - 1)">Précédent</button>
        Page {{ page }} / {{ lastPage }}
        <button type="button" class="refresh-btn" :disabled="page >= lastPage" @click="load(page + 1)">Suivant</button>
      </p>
    </div>
  </DashboardLayout>
</template>

<script setup>
/**
 * Classes et codes d'inscription des classes locales (#391, #632). Réservé au personnel ET à un
 * établissement qui tient sa propre liste (route gardée par `peutInscrireLocalement`).
 * La logique vit dans useEnrolmentCodes ; chaque classe est rendue par EnrolmentCodeCard.
 */
import { onMounted } from 'vue'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import EnrolmentCodeCard from '@/components/admin/EnrolmentCodeCard.vue'
import NouvelleClasseFenetre from '@/components/admin/NouvelleClasseFenetre.vue'
import ClasseCreeeAnnonce from '@/components/admin/ClasseCreeeAnnonce.vue'
import ClassesEtatVide from '@/components/admin/ClassesEtatVide.vue'
import { useNouvelleClasse } from '@/composables/useNouvelleClasse'
import ClassesLocalesFiltres from '@/components/admin/ClassesLocalesFiltres.vue'
import { useEnrolmentCodes } from '@/composables/useEnrolmentCodes'
import { usePeriodesRecevables } from '@/composables/usePeriodesRecevables'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

defineOptions({ name: 'AdminEnrolmentCodes' })

const {
  classes, loading, error, notice, page, lastPage, total, etatVide, peutReessayer, filtres, estOccupee,
  load, filtrer, effacerFiltres, majLigne, emettre, retirer, majCapacite, majPeriode,
} = useEnrolmentCodes()
// #867-a : la fenêtre « Nouvelle classe » ; un succès relit la liste (la page 1, où paraît la classe créée).
const { fenetreOuverte, classeCreee, boutonNouvelle, ouvrir, surCreee } = useNouvelleClasse(() => load(1))
const { periodes, erreur: erreurPeriodes, charger: chargerPeriodes } = usePeriodesRecevables()

onMounted(() => {
  load()
  chargerPeriodes()
})
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-shared';

/* #778 : aucune largeur maximale — un formulaire occupe toute la largeur de la page. */
.enrolment-codes-container {
  padding: var(--spacing-xl);
}

.annonce {
  margin: 0;
}

.header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  align-items: flex-start;
}

.nombre-de-classes {
  margin: var(--spacing-xs, 0.25rem) 0 0;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-nouvelle {
  padding: var(--spacing-sm) var(--spacing-md);
  border: none;
  border-radius: var(--radius-md);
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  font-weight: 600;
  cursor: pointer;
}

.banner {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-md);
}
</style>
