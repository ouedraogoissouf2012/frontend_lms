<template>
  <div class="users-table-wrapper">
    <table class="users-table">
      <thead>
        <tr>
          <th @click="$emit('sort', 'name')" class="sortable">
            Nom
            <i v-if="sortField === 'name'" :class="sortAsc ? 'fa fa-sort-up' : 'fa fa-sort-down'"></i>
          </th>
          <th @click="$emit('sort', 'email')" class="sortable">
            Email
            <i v-if="sortField === 'email'" :class="sortAsc ? 'fa fa-sort-up' : 'fa fa-sort-down'"></i>
          </th>
          <th @click="$emit('sort', 'role')" class="sortable">
            Rôle
            <i v-if="sortField === 'role'" :class="sortAsc ? 'fa fa-sort-up' : 'fa fa-sort-down'"></i>
          </th>
          <th>Classe</th>
          <th>Statut</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="user in users"
          :key="user._uid"
          class="user-row"
          :class="{ 'ligne-en-evidence': enEvidence(user) }"
          @click="$emit('select', user)"
        >
          <td>
            <div class="user-name-cell">
              <div class="user-avatar" :class="'avatar-' + user.role">
                <span>{{ getInitials(user) }}</span>
              </div>
              <span class="user-name">{{ user.name }}</span>
            </div>
          </td>
          <td class="user-email">{{ user.email || 'Non disponible' }}</td>
          <td>
            <span class="role-badge" :class="'role-' + user.role">{{ getRoleLabel(user.role) }}</span>
          </td>
          <td class="user-classe">{{ user.classe_nom || '-' }}</td>
          <td class="user-statut" data-test="statut-activation">{{ statutDActivation(user) }}</td>
          <td>
            <button class="action-btn" @click.stop="$emit('select', user)">
              <i class="fa fa-eye"></i>
            </button>
            <!-- front#664 : la fiche d'un élève, par son id LOCAL ; sans id local, elle ne s'ouvre pas. -->
            <router-link
              v-if="user.role === 'etudiant' && user.lms_id"
              :to="`/eleves/${user.lms_id}`"
              class="action-btn action-fiche"
              data-test="fiche-eleve"
              :aria-label="`Fiche de ${user.name}`"
              @click.stop
            >
              <i class="fa fa-id-card-o" aria-hidden="true"></i>
            </router-link>
          </td>
        </tr>
      </tbody>
    </table>

    <div class="pagination" v-if="totalPages > 1">
      <button class="page-btn" :disabled="currentPage === 1" @click="currentPage = 1">
        <i class="fa fa-angle-double-left"></i>
      </button>
      <button class="page-btn" :disabled="currentPage === 1" @click="currentPage--">
        <i class="fa fa-angle-left"></i>
      </button>
      <span class="page-info">
        Page {{ currentPage }} / {{ totalPages }}
        <span class="page-total">({{ filteredCount }} utilisateurs)</span>
      </span>
      <button class="page-btn" :disabled="currentPage === totalPages" @click="currentPage++">
        <i class="fa fa-angle-right"></i>
      </button>
      <button class="page-btn" :disabled="currentPage === totalPages" @click="currentPage = totalPages">
        <i class="fa fa-angle-double-right"></i>
      </button>
    </div>
  </div>
</template>

<script setup>
/**
 * Table des utilisateurs d'AdminUsers (#G1 ≤300) : en-têtes triables (emit sort),
 * lignes cliquables (emit select), pagination (v-model currentPage). Présentation
 * pure ; getInitials/getRoleLabel sont des utils purs partagés.
 */
import { getInitials } from '@/utils/formatters'
import { getRoleLabel } from '@/utils/userRoles'

/** #788 : le statut d'activation d'un compte ; « — » quand il n'est pas mesuré (jamais « Actif » par défaut). */
const statutDActivation = (user) => {
  if (user.activation_en_attente === true) return 'En attente d’activation'
  if (user.activation_en_attente === false) return 'Actif'
  return '—'
}

const currentPage = defineModel('currentPage', { type: Number, default: 1 })

const props = defineProps({
  users: { type: Array, default: () => [] },
  // #787 : le courriel du compte que la page vient de créer (en minuscules), ou '' ; sa ligne est mise en évidence.
  courrielEnEvidence: { type: String, default: '' },
  sortField: { type: String, default: 'name' },
  sortAsc: { type: Boolean, default: true },
  totalPages: { type: Number, default: 1 },
  filteredCount: { type: Number, default: 0 },
})
defineEmits(['sort', 'select'])

const enEvidence = (user) => props.courrielEnEvidence !== '' && String(user.email ?? '').toLowerCase() === props.courrielEnEvidence
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-badges';

.users-table-wrapper {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-xl);
  overflow: hidden;
}

.users-table {
  width: 100%;
  border-collapse: collapse;
}

.users-table thead {
  background: var(--bg-secondary);
}

.users-table th {
  padding: 14px 16px;
  text-align: left;
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px solid var(--border-primary);
  white-space: nowrap;
}

.users-table th.sortable {
  cursor: pointer;
  user-select: none;
}

.users-table th.sortable:hover {
  color: var(--text-primary);
}

.users-table th i {
  margin-left: 4px;
  font-size: 0.7rem;
}

.users-table td {
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-primary);
  font-size: var(--font-size-sm);
  color: var(--text-primary);
}

.user-row {
  cursor: pointer;
  transition: background var(--transition-fast);
}

.user-row:hover {
  background: var(--hover-bg);
}

/* #787 : le compte que la page vient de créer. */
.user-row.ligne-en-evidence {
  background: var(--bg-hover);
  outline: 3px solid var(--primary-color);
  outline-offset: -3px;
}

.user-name-cell {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.user-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 700;
  color: white;
  flex-shrink: 0;
}

.user-name {
  font-weight: 500;
  white-space: nowrap;
}

.user-email {
  color: var(--text-secondary);
}

.user-classe {
  color: var(--text-secondary);
}

.action-btn {
  padding: 6px 10px;
  background: transparent;
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.action-fiche {
  display: inline-block;
  margin-left: 0.375rem;
}

.action-btn:hover {
  background: var(--hover-bg);
  color: var(--primary-color);
  border-color: var(--primary-color);
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-lg);
  border-top: 1px solid var(--border-primary);
}

.page-btn {
  padding: 8px 12px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.page-btn:hover:not(:disabled) {
  background: var(--hover-bg);
  border-color: var(--primary-color);
}

.page-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.page-info {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  padding: 0 var(--spacing-md);
}

.page-total {
  color: var(--text-tertiary);
}

@media (max-width: 768px) {
  .users-table th:nth-child(4),
  .users-table td:nth-child(4) {
    display: none;
  }
}
</style>
