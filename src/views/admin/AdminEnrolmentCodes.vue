<template>
  <DashboardLayout>
    <div class="enrolment-codes-container">
      <div class="header-section">
        <div class="header-content">
          <h1 class="page-title">Classes et codes d'inscription</h1>
          <p class="page-subtitle">Créez vos classes, réglez leur capacité, puis dictez le code d'une classe : l'élève le saisit pour la rejoindre.</p>
        </div>
        <button type="button" class="refresh-btn" :disabled="loading" @click="load()">Actualiser</button>
      </div>

      <!-- Régions présentes DÈS le montage et JAMAIS masquées (une région hors de l'arbre
           d'accessibilité n'est pas annoncée) : seule la classe « banner » suit le contenu. -->
      <p class="annonce" :class="{ banner: error }" role="alert">{{ error }}</p>
      <p class="annonce" :class="{ banner: notice }" role="status" aria-live="polite">{{ notice }}</p>

      <!-- #632 : créer une classe ; la liste est relue après une création, ou une création incertaine. -->
      <ClasseCreation @creee="load()" @incertaine="load()" />

      <!-- #657 : sans périodes lisibles, la classe garde sa période ; le choix attend une actualisation. -->
      <p v-if="erreurPeriodes" class="annonce banner">{{ ERROR_MESSAGES.periodesIndisponibles }}</p>
      <!-- #659 : actives par défaut ; changer un filtre relit la page 1. -->
      <ClassesLocalesFiltres v-model:statut="filtres.statut" v-model:places="filtres.places" @update:statut="filtrer" @update:places="filtrer" />
      <ContentLoader v-if="loading" text="Chargement des classes..." />
      <p v-else-if="classes.length === 0 && !error">Aucune classe locale pour le moment.</p>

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
import ClasseCreation from '@/components/admin/ClasseCreation.vue'
import ClassesLocalesFiltres from '@/components/admin/ClassesLocalesFiltres.vue'
import { useEnrolmentCodes } from '@/composables/useEnrolmentCodes'
import { usePeriodesRecevables } from '@/composables/usePeriodesRecevables'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

defineOptions({ name: 'AdminEnrolmentCodes' })

const {
  classes, loading, error, notice, page, lastPage, filtres, estOccupee, load, filtrer, majLigne, emettre, retirer, majCapacite, majPeriode,
} = useEnrolmentCodes()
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

.banner {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-md);
}
</style>
