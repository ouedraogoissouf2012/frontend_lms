<template>
  <Modal :model-value="ouvert" title="Ajouter un enseignant" size="formulaire" class="enseignant-ajout" @close="$emit('fermer')">
    <!-- #869 (ENS01) : la fenêtre de création de compte, rôle Enseignant présélectionné. Elle naît à chaque ouverture :
         aucune saisie d'une ouverture précédente ne reparaît. -->
    <CompteCreation
      v-if="ouvert"
      en-fenetre
      :role-initial="ROLES.ENSEIGNANT"
      @cree="$emit('cree', $event)"
      @incertain="$emit('incertain')"
      @affecter="$emit('affecter', $event)"
      @fermer="$emit('fermer')"
    />
  </Modal>
</template>

<script setup>
/**
 * #869 (recette du 22/12, ENS01 à ENS03) — « Ajouter un enseignant », depuis la page des enseignants : la fenêtre de
 * création de compte (CompteCreation, celle de « Nouvel utilisateur ») avec le rôle Enseignant présélectionné. Les
 * événements remontent tels quels : `cree` (le compte relu), `incertain`, `affecter` (le compte, ENS03), `fermer`.
 */
import Modal from '@/components/ui/Modal.vue'
import CompteCreation from '@/components/admin/CompteCreation.vue'
import { ROLES } from '@/constants/roles'

defineProps({ ouvert: { type: Boolean, default: false } })
defineEmits(['cree', 'incertain', 'affecter', 'fermer'])
</script>
