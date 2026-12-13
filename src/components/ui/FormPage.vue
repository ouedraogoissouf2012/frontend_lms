<template>
  <component :is="variante === 'publique' ? 'div' : 'section'" class="form-page" :class="`form-page--${variante}`">
    <!-- La fente `chapeau` se lit entre le titre et le sous-titre (p. ex. « Votre compte enseignant à l'école X »). -->
    <header v-if="variante === 'publique'" class="form-page__bandeau">
      <h1 v-if="titre" ref="titreEl" class="form-page__titre" tabindex="-1">{{ titre }}</h1>
      <div v-if="$slots.chapeau" class="form-page__chapeau"><slot name="chapeau" /></div>
      <p v-if="sousTitre" class="form-page__sous-titre">{{ sousTitre }}</p>
    </header>
    <header v-else-if="titre || sousTitre || $slots.chapeau" class="form-page__entete">
      <h1 v-if="titre" ref="titreEl" class="form-page__titre" tabindex="-1">{{ titre }}</h1>
      <div v-if="$slots.chapeau" class="form-page__chapeau"><slot name="chapeau" /></div>
      <p v-if="sousTitre" class="form-page__sous-titre">{{ sousTitre }}</p>
    </header>

    <div class="form-page__corps">
      <slot />
    </div>

    <!-- La zone d'actions : le message est COLLÉ aux actions (un retour se lit près du bouton qui l'a provoqué), et
         l'action dangereuse est tenue à part des autres. Un bouton d'envoi placé ici vise son formulaire par `form=`. -->
    <footer v-if="$slots.actions || $slots.danger || $slots.message" class="form-page__actions">
      <div v-if="$slots.danger" class="form-page__danger"><slot name="danger" /></div>
      <div class="form-page__principales"><slot name="actions" /></div>
      <p class="form-page__message" role="status" aria-live="polite"><slot name="message" /></p>
    </footer>
  </component>
</template>

<script setup>
import { ref } from 'vue'

/**
 * #778 — le gabarit d'une page de formulaire : il occupe TOUTE la largeur de la page (remarque n° 1 du test de bout en
 * bout du 12/12 : « un formulaire étroit manque de professionnalisme »). Aucune largeur maximale, ici ni chez l'écran
 * qui l'emploie : la garde tests/unit/formulairesPleineLargeur.test.js rougit sinon.
 *
 * - `page` : une page de l'application (dans DashboardLayout), titre et sous-titre en tête ;
 * - `publique` : une page d'accès (connexion, demande d'école…), un bandeau de marque au-dessus du formulaire, qui
 *   occupe toute la largeur de la fenêtre au lieu d'une carte étroite au centre.
 *
 * Les champs se rangent dans une FormGrid. L'écran garde son <form> et son comportement : le gabarit ne fait que
 * la mise en page.
 */
defineOptions({ name: 'FormPage' })

defineProps({
  variante: { type: String, default: 'page', validator: (v) => ['page', 'publique'].includes(v) },
  titre: { type: String, default: '' },
  sousTitre: { type: String, default: '' },
})

// #779 (D17) : quand le bouton cliqué disparaît (une demande refusée quitte la liste), le focus revient au titre de la
// page, jamais sur <body>. `tabindex="-1"` le rend focalisable par script, sans l'ajouter au parcours au clavier.
const titreEl = ref(null)
defineExpose({ focaliserTitre: () => titreEl.value?.focus() })
</script>

<style scoped>
.form-page {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-lg);
  inline-size: 100%;
  color: var(--text-primary);
}

.form-page__entete {
  display: grid;
  gap: var(--spacing-xs);
}

.form-page__titre {
  margin: 0;
  font-size: 1.875rem;
  font-weight: 700;
  line-height: 1.2;
}

.form-page__sous-titre {
  margin: 0;
  color: var(--text-secondary);
}

/* Le chapeau prend la couleur de son en-tête (blanc dans le bandeau) ; ses paragraphes n'ajoutent aucune marge. */
.form-page__chapeau :slotted(p) {
  margin: 0;
}

.form-page__corps {
  display: grid;
  gap: var(--spacing-md);
  inline-size: 100%;
}

/* Page d'accès : toute la fenêtre ; la marque en bandeau, le formulaire dessous, sur toute la largeur. */
.form-page--publique {
  gap: 0;
  min-block-size: 100vh;
  background: var(--bg-secondary);
}

.form-page--publique .form-page__bandeau {
  display: grid;
  gap: var(--spacing-xs);
  padding: var(--spacing-xl) var(--spacing-2xl);
  background: linear-gradient(135deg, var(--blue-500), var(--blue-700));
  color: var(--white);
}

.form-page--publique .form-page__titre {
  font-size: 2.25rem;
}

.form-page--publique .form-page__sous-titre {
  color: inherit;
  opacity: 0.9;
}

.form-page--publique .form-page__corps {
  padding: var(--spacing-xl) var(--spacing-2xl);
  background: var(--card-bg);
  border-block-end: 1px solid var(--border-primary);
}

.form-page__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-md);
}

.form-page__danger {
  display: flex;
  gap: var(--spacing-sm);
  padding-inline-end: var(--spacing-md);
  border-inline-end: 1px solid var(--border-primary);
}

.form-page__principales {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}

.form-page__message {
  flex: 1 1 16rem;
  margin: 0;
  color: var(--text-secondary);
}

@media (max-width: 640px) {
  .form-page--publique .form-page__bandeau,
  .form-page--publique .form-page__corps {
    padding: var(--spacing-lg);
  }

  .form-page__danger {
    padding-inline-end: 0;
    border-inline-end: 0;
  }
}
</style>
