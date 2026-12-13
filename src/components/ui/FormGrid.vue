<template>
  <div class="form-grid" :style="style">
    <slot />
  </div>
</template>

<script setup>
/**
 * #778 — la grille des champs d'un formulaire : il occupe toute la largeur de sa page (remarque n° 1 du test du
 * 12/12). `colonnes` colonnes en grand écran, qui se partagent TOUTE la largeur ; une seule au téléphone, sans media
 * query : la grille suit la largeur de son conteneur, donc elle vaut aussi dans une modale.
 *
 * Un champ qui doit tenir toute la ligne (zone de texte, groupe de cases) porte la classe `form-grid__pleine`.
 * Les marges verticales des enfants directs sont neutralisées : seul l'écart de la grille espace les champs.
 * Un champ court (nombre, date) n'a aucune largeur à lui : il prend UNE cellule, comme les autres — même seul, il ne
 * s'étire pas sur toute la ligne (les pistes vides sont gardées : `auto-fill`, pas `auto-fit`).
 */
import { computed } from 'vue'

defineOptions({ name: 'FormGrid' })

const props = defineProps({
  /** Nombre maximal de colonnes en grand écran. */
  colonnes: { type: Number, default: null, validator: (n) => Number.isInteger(n) && n >= 1 && n <= 6 },
  /** Largeur minimale d'une colonne, une longueur CSS simple et positive (18rem, 200px, 20ch). */
  colonneMin: { type: String, default: null, validator: (v) => /^\d+(?:\.\d+)?(?:rem|px|ch|em)$/.test(v) },
})

const style = computed(() => {
  const s = {}
  if (props.colonnes) s['--form-grid-colonnes'] = String(props.colonnes)
  if (props.colonneMin) s['--form-grid-colonne-min'] = props.colonneMin
  return Object.keys(s).length ? s : undefined
})
</script>

<style scoped>
.form-grid {
  /* Valeurs par défaut, définies ICI : les props `colonnes` et `colonneMin` les remplacent par le style en ligne de
     l'élément, qui l'emporte sur cette règle. Chaque grille définit les siennes : une grille imbriquée n'hérite pas
     des valeurs de sa parente. */
  --form-grid-colonnes: 3;
  --form-grid-colonne-min: 18rem;
  --form-grid-ecart: var(--spacing-lg);

  display: grid;
  /* Une piste fait au moins la colonne minimale ET au moins 1/colonnes de la ligne : exactement `colonnes` colonnes
     quand la place le permet, moins sinon ; min(100%, …) : au téléphone, une seule colonne. */
  grid-template-columns: repeat(
    auto-fill,
    minmax(
      min(
        100%,
        max(
          var(--form-grid-colonne-min),
          calc((100% - (var(--form-grid-colonnes) - 1) * var(--form-grid-ecart)) / var(--form-grid-colonnes))
        )
      ),
      1fr
    )
  );
  gap: var(--spacing-md) var(--form-grid-ecart);
  align-items: start;
  inline-size: 100%;
}

.form-grid > :slotted(.form-grid__pleine) {
  grid-column: 1 / -1;
}

/* L'écart de la grille fait foi : une marge verticale héritée d'un écran (`.form-group { margin-bottom }`, `mb-4`)
   s'ajouterait à lui et doublerait l'espacement. Classe doublée : la règle d'un écran (`.form-group[data-v-…]`) a la
   même spécificité que `.form-grid > [data-v-…-s]`, et l'ordre d'injection des feuilles ne doit pas trancher. */
.form-grid.form-grid > :slotted(*) {
  margin-block: 0;
}
</style>
