<template>
  <DashboardLayout>
    <div class="admin-enseignants-container">
      <!-- Header Section -->
      <div class="header-section">
        <div class="header-content">
          <h1 class="page-title">Gestion des Enseignants</h1>
          <p class="page-subtitle">Liste complète des enseignants et leurs affectations</p>
          <!-- #869 (ENS04) : ce que cette page ne suit pas, et où se lit ce qui est suivi. -->
          <p v-if="sourceLocale" class="page-subtitle" data-test="ce-qui-est-suivi">
            Les heures prévues et le taux de réalisation par matière ne sont pas suivis dans cette école. Les heures faites
            en visio se lisent dans <RouterLink to="/admin/heures-enseignants">Heures des enseignants</RouterLink>, les
            séances programmées dans <RouterLink :to="cheminDesSeances">Séances</RouterLink>.
          </p>
        </div>
        <!-- #869 (ENS01) : pas `.header-actions`, que la règle mobile globale empile et étire (comme #787). -->
        <div class="enseignants-actions">
          <BaseButton v-if="auth.peutInscrireLocalement" data-test="ajouter-enseignant" @click="ouvrirAjout">{{ AJOUTER }}</BaseButton>
          <button @click="loadEnseignants(true)" class="refresh-btn" :disabled="loading">
            <i class="fa fa-refresh btn-icon"></i>
            <span class="btn-text">Actualiser</span>
          </button>
        </div>
      </div>

      <EnseignantsStatsCards
        :enseignants="nbEnseignants"
        :total-matieres="totalMatieres"
        :total-classes="totalClasses"
        :affectes="enseignantsAffectes"
        :comptes-actives="comptesActives"
        :suivi-des-comptes="sourceLocale"
      />

      <!-- Loading State -->
      <ContentLoader v-if="loading" text="Chargement des enseignants..." />

      <!-- Error State -->
      <div v-else-if="error" class="error-state">
        <div class="error-icon"><i class="fa fa-exclamation-triangle"></i></div>
        <h3 class="error-title">Erreur de Chargement</h3>
        <p class="error-message">{{ error }}</p>
        <button v-if="canRetry" @click="loadEnseignants" class="retry-btn">Réessayer</button>
      </div>

      <!-- Empty State -->
      <div v-else-if="enseignants.length === 0" class="empty-state">
        <i class="fa fa-user empty-icon"></i>
        <h3 class="empty-title">Aucun Enseignant</h3>
        <p v-if="auth.peutInscrireLocalement" class="empty-message">Ajoutez le premier : il recevra une invitation par e-mail.</p>
        <p v-else class="empty-message">Aucun enseignant n'a été trouvé dans le système.</p>
        <BaseButton v-if="auth.peutInscrireLocalement" class="empty-action" data-test="ajouter-premier-enseignant" @click="ouvrirAjout">{{ AJOUTER }}</BaseButton>
      </div>

      <!-- #673 : filtres statut et spécialité, sur la valeur rendue (comme le filtre serveur). -->
      <div v-else class="enseignants-filtres">
        <div class="filtres-champs">
          <label>
            Statut
            <select v-model="filtreStatut" data-champ="filtre-statut">
              <option value="">Tous</option>
              <option value="en_activite">En activité</option>
              <option value="inactif">Inactif</option>
            </select>
          </label>
          <label>
            Spécialité
            <select v-model="filtreSpecialite" data-champ="filtre-specialite">
              <option value="">Toutes</option>
              <option v-for="s in specialites" :key="s" :value="s">{{ s }}</option>
            </select>
          </label>
        </div>
        <p v-if="!enseignantsFiltres.length" class="empty-message">Aucun enseignant ne correspond à ces filtres.</p>
        <div v-else class="enseignants-grid">
          <EnseignantCard
            v-for="enseignant in enseignantsFiltres"
            :key="enseignant.id"
            :enseignant="enseignant"
            :gerable="gerable"
            :en-evidence="enEvidence(enseignant)"
            @view="selectEnseignant"
            @affecter="ouvrirAffectations"
          />
        </div>
      </div>

      <EnseignantDetailModal :enseignant="selectedEnseignant" @close="closeModal" @affecter="ouvrirAffectations" />
      <EnseignantAjout :ouvert="ajoutOuvert" @cree="apresCreation" @incertain="loadEnseignants(true)" @affecter="affecterLeCompte" @fermer="fermerAjout" />
      <EnseignantAffectations :enseignant="enAffectation" :enseignants="enseignants" @enregistre="loadEnseignants(true)" @fermer="fermerAffectations" />
    </div>
  </DashboardLayout>
</template>

<script setup>
/**
 * Gestion des enseignants (admin). Orchestrateur (#G1 ≤300) : la donnée et la
 * logique vivent dans useAdminEnseignants ; l'UI est composée de
 * EnseignantsStatsCards, EnseignantCard et EnseignantDetailModal.
 */
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import EnseignantsStatsCards from '@/components/admin/EnseignantsStatsCards.vue'
import EnseignantCard from '@/components/admin/EnseignantCard.vue'
import EnseignantDetailModal from '@/components/admin/EnseignantDetailModal.vue'
import EnseignantAjout from '@/components/admin/EnseignantAjout.vue'
import EnseignantAffectations from '@/components/admin/EnseignantAffectations.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useAdminEnseignants } from '@/composables/useAdminEnseignants'
import { useGestionDesEnseignants } from '@/composables/useGestionDesEnseignants'
import { capaciteAccordee } from '@/composables/useNavigation'
import { useAuthStore } from '@/stores/auth'
import { ROLES } from '@/constants/roles'
import { computed, ref } from 'vue'
import { filtrerEnseignants, specialitesDe } from '@/utils/enseignants'

const {
  enseignants, loading, error, canRetry, sourceLocale, selectedEnseignant,
  nbEnseignants, totalMatieres, totalClasses, enseignantsAffectes, comptesActives,
  loadEnseignants, selectEnseignant, closeModal,
} = useAdminEnseignants()

// #869 : ajouter un enseignant (ENS01, ENS03) et gérer ses affectations (ENS05, ENS06). Les affectations s'écrivent au
// programme des classes : la porte du serveur est `peutGererCatalogueLocal` (comme la fiche, #673).
const AJOUTER = 'Ajouter un enseignant'
const auth = useAuthStore()
const gerable = computed(() => capaciteAccordee('peutGererCatalogueLocal'))
const cheminDesSeances = computed(() => (auth.user?.role === ROLES.COORDINATEUR ? '/coordinateur/seances' : '/admin/seances'))
const {
  ajoutOuvert, enAffectation, courrielEnEvidence, ouvrirAjout, fermerAjout, apresCreation, affecterLeCompte,
  ouvrirAffectations, fermerAffectations,
} = useGestionDesEnseignants({ enseignants, recharger: () => loadEnseignants(true), fermerFiche: closeModal })
const enEvidence = (e) => courrielEnEvidence.value !== '' && String(e?.email ?? '').toLowerCase() === courrielEnEvidence.value

// #673 : filtrés sur la liste chargée, dont les compteurs restent ceux de TOUTE l'école.
const filtreStatut = ref('')
const filtreSpecialite = ref('')
const specialites = computed(() => specialitesDe(enseignants.value))
const enseignantsFiltres = computed(() => filtrerEnseignants(enseignants.value, { statut: filtreStatut.value, specialite: filtreSpecialite.value }))
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-shared';

.admin-enseignants-container {
  padding: var(--spacing-xl);
  max-width: 1400px;
  margin: 0 auto;
}

.btn-icon {
  font-size: 1.25rem;
}

/* #869 : « Ajouter un enseignant » à côté d'« Actualiser », sur une ligne, aux deux tailles. */
.enseignants-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--spacing-sm); }
.empty-action { margin-top: var(--spacing-lg); }

/* Error State */
.error-state {
  text-align: center;
  padding: var(--spacing-3xl);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-xl);
}

.error-icon {
  font-size: 4rem;
  margin-bottom: var(--spacing-lg);
}

.error-title {
  font-size: var(--font-size-2xl);
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 var(--spacing-sm) 0;
}

.error-message {
  color: var(--text-secondary);
  margin: 0 0 var(--spacing-lg) 0;
}

.retry-btn {
  padding: var(--spacing-md) var(--spacing-xl);
  background: var(--primary-gradient);
  border: none;
  border-radius: var(--radius-lg);
  color: white;
  font-weight: 600;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.retry-btn:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-lg);
}

/* Empty State */
.empty-state {
  text-align: center;
  padding: var(--spacing-3xl);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-xl);
}

.empty-icon {
  font-size: 4rem;
  opacity: 0.5;
  margin-bottom: var(--spacing-lg);
}

.empty-title {
  font-size: var(--font-size-2xl);
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 var(--spacing-sm) 0;
}

.empty-message {
  color: var(--text-secondary);
  margin: 0;
}

/* Enseignants Grid */
.enseignants-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: var(--spacing-lg);
}

/* Overrides sombres des badges de la modale détail (parité : escapés du scope
   via :global, ils ciblent EnseignantDetailModal rendu dans cette vue). */
:global(.dark) .badge-filiere {
  background: rgba(59, 130, 246, 0.2);
  color: var(--info-text);
}

:global(.dark) .badge-niveau {
  background: rgba(251, 191, 36, 0.2);
  color: var(--warning-text);
}

/* Responsive */
@media (max-width: 768px) {
  .admin-enseignants-container {
    padding: var(--spacing-lg);
  }

  .header-section {
    flex-direction: column;
    align-items: stretch;
  }

  .enseignants-grid {
    grid-template-columns: 1fr;
  }
}

/* #869 : au téléphone, « Actualiser » garde son nom (lecteur d'écran) mais montre son icône seule : les deux boutons
   tiennent sur une ligne. */
@media (max-width: 480px) {
  .enseignants-actions .btn-text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
}

/* #869 (ENS04) : les écrans qui mesurent se voient comme des liens. */
[data-test='ce-qui-est-suivi'] a { color: var(--primary-color); text-decoration: underline; }
.enseignants-filtres {
  display: grid;
  gap: var(--spacing-md);
}

.filtres-champs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
  color: var(--text-primary);
}

.filtres-champs select {
  display: block;
  padding: var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
}
</style>
