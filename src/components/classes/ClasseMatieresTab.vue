<template>
  <div>
    <div v-if="matieres && matieres.length > 0" class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Matière</th>
            <th v-if="afficheEnseignants" class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Enseignant</th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          <tr v-for="matiere in matieres" :key="matiere.id" class="hover:bg-gray-50" :data-matiere="matiere.id">
            <td class="px-6 py-4 whitespace-nowrap">
              <div class="text-sm font-medium text-gray-900">{{ matiere.nom }}</div>
            </td>
            <td v-if="afficheEnseignants" class="px-6 py-4" data-test="enseignant-de-la-ligne">
              <div class="text-sm text-gray-900" v-if="matiere.enseignants && matiere.enseignants.length > 0">
                <div v-for="(ens, idx) in matiere.enseignants" :key="idx" class="flex items-center gap-1">
                  <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  {{ ens.nom }}
                </div>
              </div>
              <!-- Le programme LOCAL dit « aucun » par une liste vide : la gestion le lit comme un fait. -->
              <div v-else-if="gerable" class="text-sm text-gray-500">Sans enseignant</div>
            </td>
            <td class="px-6 py-4 text-sm font-medium">
              <!-- #870 (ENS11) : les actions de la ligne, sur la ligne. -->
              <div class="ligne-matiere-actions">
                <button v-if="gerable" type="button" class="text-green-600 hover:text-green-900" data-test="changer-enseignant" @click="$emit('changer', matiere)">Changer d’enseignant</button>
                <!-- #944 : le coefficient de la classe, hors de la liste (ENS12), en fenêtre. -->
                <button v-if="gerable" type="button" class="text-green-600 hover:text-green-900" data-test="coefficient-de-classe" @click="$emit('coefficient', matiere)">Coefficient dans cette classe</button>
                <button v-if="gerable" type="button" class="text-green-600 hover:text-green-900" data-test="retirer-de-la-classe" @click="$emit('retirer', matiere)">Retirer de cette classe</button>
                <button type="button" class="text-green-600 hover:text-green-900" @click="$emit('view-matiere', matiere.id)">Voir détails →</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <!-- #870 (ENS09) : une classe sans matière le dit ainsi ; la gestion a « Ajouter des matières » à côté du titre. -->
    <div v-else class="text-center py-12 text-gray-500">
      <p>Cette classe n’a pas encore de matière.</p>
    </div>
  </div>
</template>

<script setup>
/**
 * Onglet Matières de ClasseDetails (#H9 ≤300). Présentation pure : table des
 * matières ; émet `view-matiere` au clic sur « Voir détails ». Le style (table,
 * badges, couleurs) est centralisé dans la vue parente via `:deep()`.
 *
 * La colonne « Enseignant » n'apparaît QUE si la charge utile la porte (le programme
 * de la gestion porte `enseignants`) : la gestion (`gerable`) la voit toujours,
 * une liste vide s'y lit « Sans enseignant ». Jamais « Non assigné » sans mesure.
 *
 * #870 (recette du 22/12) : ENS11 — « Changer d'enseignant » et « Retirer de cette
 * classe » sur la ligne (émis `changer`, `retirer`), pour la gestion seulement ;
 * ENS12 — ni code ni coefficient : la liste garde ce qui sert au cours en ligne. #944 : le coefficient PROPRE à la
 * classe se lit et se change par « Coefficient dans cette classe » (émis `coefficient`), en fenêtre.
 */
import { computed } from 'vue'

const props = defineProps({
  matieres: { type: Array, default: () => [] },
  gerable: { type: Boolean, default: false },
})

const afficheEnseignants = computed(() => props.gerable
  || props.matieres.some((m) => Array.isArray(m?.enseignants) && m.enseignants.length > 0))
defineEmits(['view-matiere', 'changer', 'coefficient', 'retirer'])
</script>


<style scoped>
.ligne-matiere-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm) var(--spacing-md);
}
</style>
