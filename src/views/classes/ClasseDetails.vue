<template>
  <DashboardLayout>
    <div class="classe-details">
      <!-- Header avec nom de la classe -->
      <ClasseDetailsHeader
        :classe="classe"
        :loading="loading"
        :etudiants-count="rosterVisible ? (etudiants?.length || 0) : null"
        :matieres-count="matieres?.length || 0"
        :evaluations-count="compteurEvaluations"
        @back="goBack"
      />

      <!-- Loading -->
      <ContentLoader v-if="loading" text="Chargement de la classe..." />

      <!-- Error -->
      <div v-else-if="error" class="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
        <p class="text-red-900 font-medium">{{ error }}</p>
        <button
          v-if="canRetry"
          @click="loadClasseDetails"
          class="mt-4 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition"
        >
          Réessayer
        </button>
      </div>

      <!-- Tabs -->
      <div v-else class="tabs-container">
        <!-- Tab Headers -->
        <ClasseTabsNav :tabs="tabs" :active-tab="activeTab" @select="activeTab = $event" />

        <!-- Tab Content -->
        <div class="p-6">
          <!-- Onglet Matières -->
          <div v-if="activeTab === 'matieres'">
            <!-- #654, #660 : composer, modifier et réduire le programme : école qui tient son catalogue ET personnel de
                 gestion (admin, coordinateur). #870 : la liste d'abord, les actions sur la ligne, en fenêtre. -->
            <ProgrammeGestion v-if="peutComposerProgramme" :classe-id="Number(classeId)" :programme="matieres" @relire="relireLaClasse" @view-matiere="viewMatiere" />
            <ClasseMatieresTab v-else :matieres="matieres" @view-matiere="viewMatiere" />
          </div>

          <!-- Onglet Étudiants -->
          <div v-if="activeTab === 'etudiants'">
            <ClasseEtudiantsTab :etudiants="etudiants" :classe-id="Number(classeId)" :peut-transferer="peutComposerProgramme" :fiche-ouvrable="espaceLocal" @transfere="loadClasseDetails" />
          </div>

          <!-- Onglet Évaluations -->
          <div v-if="activeTab === 'evaluations'">
            <ClasseEvaluationsTab :evaluations="evaluations" @view-evaluation="viewEvaluation" />
          </div>

          <!-- Onglet Planning -->
          <div v-if="activeTab === 'planning'">
            <ClassePlanningTab :emploi-temps="emploiTemps" />
          </div>
          <!-- Onglet Résultats (#683) : chargé à sa première activation, puis gardé. -->
          <ClasseProgrammeTab v-if="tabs.some((t) => t.id === 'programme')" v-show="activeTab === 'programme'" :actif="activeTab === 'programme'" :classe-id="idEspaceSource" />
          <ClasseResultatsTab v-show="activeTab === 'resultats'" :actif="activeTab === 'resultats'" :classe-id="idEspaceSource" />
          <AnnonceAClasse v-if="activeTab === 'annonce'" :classe-id="idEspaceSource" />
        </div>
      </div>

      <!-- Séances à venir (30 jours) -->
      <ClasseUpcomingSeances v-if="!loading && !error" :seances="seances" @refresh="loadSeances" />
    </div>
  </DashboardLayout>
</template>

<script setup>
/**
 * Détails d’une classe (#H9 ≤300). Orchestrateur : la donnée et la logique
 * vivent dans useClasseDetails ; la vue assemble l’en-tête, la barre d’onglets
 * et les onglets/sections présentationnels. Le chrome partagé des onglets
 * (tables/badges/couleurs Tailwind) reste centralisé ici et atteint les enfants
 * via :deep() — source unique, parité exacte avec l’ancienne portée scoped.
 */
import { computed } from 'vue'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import ClasseDetailsHeader from '@/components/classes/ClasseDetailsHeader.vue'
import ClasseTabsNav from '@/components/classes/ClasseTabsNav.vue'
import ClasseMatieresTab from '@/components/classes/ClasseMatieresTab.vue'
import ClasseEtudiantsTab from '@/components/classes/ClasseEtudiantsTab.vue'
import ClasseEvaluationsTab from '@/components/classes/ClasseEvaluationsTab.vue'
import ClassePlanningTab from '@/components/classes/ClassePlanningTab.vue'
import ClasseUpcomingSeances from '@/components/classes/ClasseUpcomingSeances.vue'
import ClasseResultatsTab from '@/components/classes/ClasseResultatsTab.vue'
import ClasseProgrammeTab from '@/components/classes/ClasseProgrammeTab.vue'
import AnnonceAClasse from '@/components/classes/AnnonceAClasse.vue'
import { useClasseDetails } from '@/composables/useClasseDetails'
import ProgrammeGestion from '@/components/classes/ProgrammeGestion.vue'
import { useAuthStore } from '@/stores/auth'
import { hasRole, ROLES } from '@/constants/roles'

const {
  loading, error, canRetry, activeTab, classe, matieres, etudiants, evaluations, rosterVisible,
  emploiTemps, seances, tabs, compteurEvaluations, idEspaceSource, classeId, espaceLocal,
  loadClasseDetails, relireLaClasse, loadSeances, viewMatiere, viewEvaluation, goBack,
} = useClasseDetails()

const auth = useAuthStore()
// La capacité est celle de l'ÉCOLE (vraie pour tous ses comptes) : le rôle reprend la garde serveur `gestion`.
const peutComposerProgramme = computed(() => auth.peutGererCatalogueLocal && hasRole(auth.user, [ROLES.ADMIN, ROLES.COORDINATEUR]))
</script>

<style scoped>
/* Container */
.classe-details {
  padding: 2rem;
}
/* Tabs Container */
.tabs-container {
  background: var(--bg-primary);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  border-radius: 1rem;
  margin-bottom: 2rem;
}
/* Loading & Error States */
div[class*="bg-red-50"] {
  background: var(--red-50) !important;
  border: 1px solid var(--error-border);
  border-radius: 0.75rem;
  padding: 1.5rem;
  text-align: center;
}
button[class*="bg-red-600"] {
  background: var(--red-600) !important;
  color: white !important;
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
  margin-top: 1rem;
}
button[class*="bg-red-600"]:hover {
  background: var(--red-700) !important;
}
/* ============================================================
   Chrome partage des onglets/sections — rendu dans les
   sous-composants extraits. Conserve ici (source unique) et
   applique aux enfants via :deep(), VERBATIM de l ancienne portee.
   ============================================================ */
/* Tables */
:deep(table) {
  width: 100%;
  border-collapse: collapse;
  background: var(--bg-primary) !important;
}
:deep(thead) {
  background: var(--bg-secondary) !important;
}
:deep(thead tr) {
  background: var(--bg-secondary) !important;
}
:deep(th) {
  padding: 0.75rem 1.5rem;
  text-align: left;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary) !important;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: var(--bg-secondary) !important;
}
:deep(tbody) {
  background: var(--bg-primary) !important;
}
:deep(tbody tr) {
  background: var(--bg-primary) !important;
}
:deep(td) {
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--border-primary) !important;
  color: var(--text-primary) !important;
  background: var(--bg-primary) !important;
}
/* Force all table text to respect theme */
:deep(table td),
:deep(table td *:not(.active-badge):not([class*="bg-"])) {
  color: var(--text-primary) !important;
}
:deep(table th),
:deep(table th *) {
  color: var(--text-secondary) !important;
}
/* Override any Tailwind bg classes in table */
:deep(table thead[class*="bg-gray"]) {
  background: var(--bg-secondary) !important;
}
:deep(table tbody[class*="bg-white"]) {
  background: var(--bg-primary) !important;
}
:deep(table tr[class*="bg-white"]) {
  background: var(--bg-primary) !important;
}
:deep(tbody tr:hover) {
  /* Hover disabled */
}
/* Badge styles */
:deep(span[class*="bg-blue-100"]) {
  background: var(--blue-100) !important;
  color: var(--info-text) !important;
  padding: 0.25rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}
:deep(span[class*="bg-green-100"]) {
  background: var(--success-bg) !important;
  color: var(--success-text) !important;
  padding: 0.25rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}
:deep(span[class*="bg-purple-100"]) {
  background: var(--purple-100) !important;
  color: var(--purple-800) !important;
  padding: 0.25rem 0.5rem;
  border-radius: 0.375rem;
  font-size: 0.75rem;
}
:deep(span[class*="bg-gray-100"]) {
  background: var(--bg-secondary) !important;
  color: var(--text-secondary) !important;
  padding: 0.25rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}
:deep(span[class*="bg-yellow-100"]) {
  background: var(--warning-bg) !important;
  color: var(--amber-800) !important;
}
/* Cards & Borders */
:deep(div[class*="border-gray-200"]) {
  border: 1px solid var(--border-primary) !important;
  border-radius: 0.75rem;
  padding: 1rem;
  transition: all 0.2s;
}
:deep(div[class*="border-gray-200"]:hover) {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}
/* Text Colors */
:deep(.text-gray-900),
:deep(div[class*="text-gray-900"]) {
  color: var(--text-primary) !important;
}
:deep(.text-gray-600),
:deep(div[class*="text-gray-600"]) {
  color: var(--text-secondary) !important;
}
:deep(.text-gray-500),
:deep(div[class*="text-gray-500"]) {
  color: var(--text-secondary) !important;
}
:deep(.text-gray-400),
:deep(span[class*="text-gray-400"]) {
  color: var(--text-tertiary) !important;
}
/* Force green color for active tabs (override Tailwind text-green-600) */
:deep(button[class*="text-green-600"]),
:deep(.text-green-600) {
  color: var(--emerald-500) !important;
}
/* Buttons */
:deep(button[class*="text-green-600"]) {
  color: var(--emerald-500) !important;
  background: none;
  border: none;
  cursor: pointer;
  font-weight: 500;
  transition: color 0.2s;
}
:deep(button[class*="text-green-600"]:hover) {
  color: var(--emerald-600) !important;
}
/* Seances Card */
:deep(div[class*="bg-white shadow rounded-lg"]) {
  background: var(--bg-primary) !important;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  border-radius: 1rem;
  padding: 1.5rem;
}
/* Responsive */
@media (max-width: 768px) {
  .classe-details {
    padding: 1rem;
  }
}
</style>
