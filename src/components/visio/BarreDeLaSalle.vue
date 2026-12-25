<template>
  <div class="visio-room__bar">
    <span class="visio-room__title">Visioconférence en cours</span>
    <span v-if="enregistrementEnCours" class="visio-room__recording">
      <i class="fa fa-circle" aria-hidden="true"></i> Enregistrement en cours
    </span>
    <!-- #900 : les commandes forment un groupe ; au téléphone, il prend sa propre ligne (voir la feuille). -->
    <div class="visio-room__commandes">
      <button
        v-if="peutCommander"
        type="button"
        class="visio-room__record"
        :class="{ 'visio-room__record--active': enregistre }"
        :disabled="desactive"
        @click="$emit('basculer')"
      >
        <i class="fa fa-circle" aria-hidden="true"></i> {{ libelle }}
      </button>
      <!-- #796 : qui peut terminer la séance choisit d'abord (ChoixDeDepart) ; les autres sortent. -->
      <button type="button" class="visio-room__leave" @click="$emit('quitter')">
        Quitter le cours
      </button>
    </div>
  </div>
</template>

<script setup>
/**
 * #900 — la barre du haut de la salle de visio (sortie de VisioRoom, qui la nourrit).
 *
 * Au téléphone, la barre portait tout sur une seule ligne : le titre, « Enregistrement en cours », « Arrêter
 * l'enregistrement » et « Quitter le cours ». Les boutons étaient écrasés, leurs textes coupés, « Quitter » sorti de
 * l'écran. Sous 640 px, la barre passe à la ligne : les commandes prennent leur propre ligne, pleine largeur, une part
 * égale chacune, au moins 44 px de haut (cible tactile), leur texte libre d'aller à la ligne. Au grand écran, rien ne
 * change.
 *
 * Le composant n'a pas d'état : l'enregistrement (useRoomRecording) et le départ (ChoixDeDepart) restent dans la salle.
 */
defineProps({
  /** L'enregistrement observé chez le fournisseur (useJitsiRoom.isRecording). */
  enregistrementEnCours: { type: Boolean, default: false },
  /** L'autorité du serveur sur l'enregistrement (configuration de salle). */
  peutCommander: { type: Boolean, default: false },
  enregistre: { type: Boolean, default: false },
  desactive: { type: Boolean, default: false },
  libelle: { type: String, default: '' },
})

defineEmits(['basculer', 'quitter'])
</script>

<style scoped>
.visio-room__bar {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.6rem 1rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-primary);
  color: var(--text-primary);
}

.visio-room__title {
  font-weight: 600;
}

.visio-room__recording {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  font-size: 0.85rem;
  background: var(--color-danger-bg);
  color: var(--color-danger-text);
  border: 1px solid var(--color-danger-border);
}

/* « Quitter » garde sa place à l'extrémité de la barre : le groupe des commandes y est poussé. */
.visio-room__commandes {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-left: auto;
}

/*
 * Le bouton d'enregistrement (#673). Discret au repos, franchement rouge en
 * captation : pendant qu'une salle enregistre, l'etat doit se lire sans
 * chercher.
 */
.visio-room__record {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border: 1px solid var(--color-danger-border);
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.85rem;
  padding: 0.4rem 0.9rem;
  background: transparent;
  color: var(--color-danger-text);
}
/* #887 : un bouton plein porte du blanc sur rouge-700 (6,47:1), le même dans les deux thèmes ; le texte
   --bg-primary sur rouge-500 donnait 3,76:1 en clair. */
.visio-room__record--active {
  background: var(--red-700);
  color: var(--white);
  border-color: var(--red-700);
}
.visio-room__record:disabled {
  opacity: 0.6;
  cursor: progress;
}
.visio-room__leave {
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
  padding: 0.5rem 1rem;
  background: var(--red-700);
  color: var(--bg-primary);
}

/* #900 : au téléphone, deux lignes — le titre et l'état, puis les commandes, lisibles et touchables. */
@media (max-width: 640px) {
  .visio-room__bar {
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    padding: 0.5rem 0.75rem;
  }

  .visio-room__commandes {
    flex-basis: 100%;
    gap: 0.5rem;
    margin-left: 0;
  }

  .visio-room__commandes > button {
    flex: 1 1 0;
    min-width: 0;
    min-height: 44px;
    justify-content: center;
    text-align: center;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
