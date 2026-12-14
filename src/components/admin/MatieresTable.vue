<template>
  <div class="modern-table-container">
    <!-- #786 : au téléphone, une carte par matière (mobile/_table-en-cartes.css) ; les rôles explicites gardent la
         sémantique de tableau quand `display` change, `data-libelle` porte le texte de l'en-tête de la colonne. -->
    <table class="modern-table table-en-cartes" role="table">
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader">Matière</th>
          <th v-if="avecFilieres" role="columnheader">Filière(s)</th>
          <th v-if="avecNiveaux" role="columnheader">Niveaux d’étude</th>
          <th role="columnheader">Coefficient</th>
          <th role="columnheader">Actions</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <tr
          v-for="matiere in matieres"
          :key="matiere.id"
          :data-matiere-id="matiere.id"
          :class="{ 'ligne-en-evidence': idEnEvidence != null && matiere.id === idEnEvidence }"
          role="row"
        >
          <td class="matiere-cell" role="cell">
            <div class="matiere-indicator" :style="{ backgroundColor: matiere.couleur || '#6366f1' }"></div>
            <span class="matiere-text">{{ matiere.nom }}</span>
          </td>
          <td v-if="avecFilieres" role="cell" data-libelle="Filière(s)">
            <div class="text-content">
              <span v-for="(filiere, idx) in getMatiereFilieres(matiere)" :key="idx" class="list-item">
                {{ filiere }}
              </span>
              <span v-if="getMatiereFilieres(matiere).length === 0" class="empty-value">-</span>
            </div>
          </td>
          <td v-if="avecNiveaux" role="cell" data-libelle="Niveaux d’étude">
            <div class="text-content">
              <span v-for="(niveau, idx) in getMatiereNiveaux(matiere)" :key="idx" class="list-item">
                {{ niveau }}
              </span>
              <span v-if="getMatiereNiveaux(matiere).length === 0" class="empty-value">-</span>
            </div>
          </td>
          <td class="centered-cell" role="cell" data-libelle="Coefficient">{{ matiere.coefficient || '-' }}</td>
          <td class="actions-cell" role="cell">
            <button @click="$emit('view', matiere)" class="icon-btn" title="Voir détails">
              <EyeIcon class="icon" />
            </button>
            <!-- #660 : seulement une matière qui porte ses valeurs brutes (`edition`, matière locale), et seulement pour
                 qui gère le catalogue (`modifiable`). Un texte, pas une icône seule : le geste se lit. -->
            <button
              v-if="modifiable && matiere.edition"
              type="button"
              class="text-btn"
              data-test="modifier-matiere"
              :aria-label="`Modifier la matière ${matiere.nom}`"
              @click="$emit('modifier', matiere)"
            ><PencilSquareIcon class="icon" aria-hidden="true" />Modifier</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
/**
 * Tableau des matières d'AdminMatieres (#G1 ≤300). Présentation pure : reçoit la
 * liste filtrée en prop, dérive filières/niveaux via la logique pure
 * (@/utils/matieres) et émet `view` au clic sur l'icône détails. Aucun appel API.
 *
 * #786 : en-têtes en casse normale ; Filière(s) et Niveaux masqués quand AUCUNE ligne affichée n'en porte (école sans
 * filières) ; la ligne `idEnEvidence` (la matière que la page vient de créer) est mise en évidence.
 */
import { computed } from 'vue'
import { EyeIcon, PencilSquareIcon } from '@heroicons/vue/24/outline'
import { getMatiereFilieres, getMatiereNiveaux } from '@/utils/matieres'

const props = defineProps({
  matieres: { type: Array, default: () => [] },
  // #660 : l'appelant gère le catalogue de l'école (capacité peutGererCatalogueLocal).
  modifiable: { type: Boolean, default: false },
  // #786 : l'id de la matière à mettre en évidence (celle que la page vient de créer), ou null.
  idEnEvidence: { type: [Number, String], default: null },
})

const avecFilieres = computed(() => props.matieres.some((m) => getMatiereFilieres(m).length > 0))
const avecNiveaux = computed(() => props.matieres.some((m) => getMatiereNiveaux(m).length > 0))

defineEmits(['view', 'modifier'])
</script>

<style scoped>
/* Modern Table Container */
.modern-table-container {
  width: 100%;
  overflow-x: auto;
  margin-bottom: 2rem;
}

/* Modern Table */
.modern-table {
  width: 100%;
  border-collapse: collapse;
  background: var(--card-bg);
  border-radius: 0.5rem;
  overflow: hidden;
}

/* Table Header - Style bleu vif comme l'exemple */
.modern-table thead {
  background: linear-gradient(135deg, var(--brand-blue-400) 0%, var(--brand-blue-300) 100%);
}

.modern-table thead tr {
  background: transparent;
}

.modern-table th {
  padding: 1rem 1.25rem;
  text-align: left;
  font-weight: 700;
  font-size: 0.8125rem;
  color: var(--white);
  border: none;
  border-right: 1px solid rgba(255, 255, 255, 0.3);
}

.modern-table th:last-child {
  border-right: none;
}

/* Table Body */
.modern-table tbody tr {
  border-bottom: 1px solid var(--border-primary);
  transition: background-color 0.15s ease;
}

.modern-table tbody tr:hover {
  background: var(--hover-bg);
}

/* #786 : la matière que la page vient de créer. */
.modern-table tbody tr.ligne-en-evidence {
  background: var(--bg-hover);
  outline: 3px solid var(--primary-color);
  outline-offset: -3px;
}

.modern-table tbody tr:last-child {
  border-bottom: none;
}

.modern-table td {
  padding: 1.125rem 1.25rem;
  color: var(--text-primary);
  font-size: 0.875rem;
  vertical-align: middle;
  border-right: 1px solid var(--border-primary);
}

.modern-table td:last-child {
  border-right: none;
}

/* Matiere Cell avec indicateur de couleur */
.matiere-cell {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.matiere-indicator {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  flex-shrink: 0;
}

.matiere-text {
  font-weight: 600;
  color: var(--text-primary);
}

/* Text Content - pour les listes (filières, niveaux) */
.text-content {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.list-item {
  display: block;
  color: var(--text-primary);
  font-size: 0.875rem;
  line-height: 1.4;
}

.empty-value {
  color: var(--text-secondary);
  font-style: italic;
}

/* Centered Cell - pour les valeurs numériques */
.centered-cell {
  text-align: center;
  font-weight: 500;
  color: var(--text-primary);
}

/* Actions Cell */
.actions-cell {
  text-align: center;
}

.text-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--primary-color);
  border-radius: 0.375rem;
  background: transparent;
  color: var(--primary-color);
  font-weight: 600;
  cursor: pointer;
}

.text-btn:hover {
  background: var(--bg-hover);
}

.text-btn .icon {
  width: 1rem;
  height: 1rem;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  background: transparent;
  border: none;
  border-radius: 0.375rem;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
}

.icon-btn:hover {
  background: var(--hover-bg);
  color: var(--primary-color);
}

.icon-btn .icon {
  width: 1.125rem;
  height: 1.125rem;
}

/* Responsive */
@media (max-width: 1024px) {
  .modern-table th,
  .modern-table td {
    padding: 0.875rem 1rem;
    font-size: 0.8125rem;
  }
}
</style>
