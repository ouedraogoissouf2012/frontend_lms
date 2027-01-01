<template>
  <div class="empty-state">
    <template v-if="etat === 'sans-classe'">
      <h3 class="empty-title">Aucune classe pour le moment</h3>
      <p class="empty-message">
        {{ peutCreer ? 'Créez la première classe de votre établissement.' : 'Aucune classe n’est encore enregistrée pour votre établissement.' }}
      </p>
      <button v-if="peutCreer" type="button" class="btn-empty" @click="$emit('creer', $event)">Créer ma première classe</button>
    </template>
    <template v-else>
      <h3 class="empty-title">Aucun résultat</h3>
      <p class="empty-message">Aucune classe ne correspond à ces filtres.</p>
      <button type="button" class="btn-empty" @click="$emit('effacer')">Effacer les filtres</button>
    </template>
  </div>
</template>

<script setup>
/**
 * Les états vides d'une liste de classes (#867-a, recette du 22/12 : CL01, CL05), DISTINCTS :
 * - `sans-classe` : l'école n'a aucune classe ; « Créer ma première classe » quand l'école peut en créer ;
 * - `aucun-resultat` : des classes existent, aucune ne passe ces filtres ; « Effacer les filtres ».
 * L'erreur de chargement n'est PAS un état vide : chaque écran la dit avec « Réessayer ».
 */
defineProps({
  etat: { type: String, required: true, validator: (v) => ['sans-classe', 'aucun-resultat'].includes(v) },
  peutCreer: { type: Boolean, default: false },
})

defineEmits(['creer', 'effacer'])
</script>

<style scoped>
.empty-state {
  text-align: center;
  padding: 3rem 2rem;
}

.empty-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.75rem;
}

.empty-message {
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 2rem;
}

.btn-empty {
  padding: 0.75rem 1.5rem;
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  border: none;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-empty:hover {
  background: var(--btn-primary-hover);
}
</style>
