<template>
  <!-- Région présente DÈS le montage (une région ajoutée plus tard n'est pas annoncée) ; seul son contenu change. -->
  <div class="classe-creee" :class="{ banner: classe }" role="status" aria-live="polite">
    <template v-if="classe">
      <p class="classe-creee-titre">
        Classe « {{ classe.libelle }} » créée.
        <router-link :to="{ name: 'classe-details-local', params: { id: classe.id } }">Voir la classe</router-link>
      </p>
      <!-- #868-a (CL10) : le code émis avec la classe, en lecture seule (sélectionnable), et sa copie. -->
      <div v-if="code" class="classe-creee-code">
        <label :for="idCode">Code d’inscription</label>
        <input :id="idCode" ref="champCode" :value="code" data-test="code-cree" type="text" readonly>
        <button type="button" class="classe-creee-copier" @click="copier">Copier le code</button>
        <span class="classe-creee-copie">{{ retourCopie }}</span>
      </div>
    </template>
  </div>
</template>

<script setup>
/**
 * #867-a (décision du 23/12) : après une création en fenêtre, l'écran dit la classe créée et propose « Voir la classe »
 * (la fiche d'une classe LOCALE : seule une école autonome crée une classe).
 *
 * #868-a (recette CL10) : quand le code d'inscription a été émis avec la classe (`code_inscription`, lms_backend#1988),
 * l'annonce le montre, avec « Copier le code ». L'écran dit ce que la copie a réellement fait (utils/copierTexte).
 */
import { computed, ref, useId, watch } from 'vue'
import { copierTexte } from '@/utils/copierTexte'

const props = defineProps({
  classe: { type: Object, default: null },
})

const idCode = `code-cree-${useId().replace(/[^\w-]/g, '-')}`
const champCode = ref(null)
const retourCopie = ref('')
const code = computed(() => (typeof props.classe?.code_inscription === 'string' && props.classe.code_inscription) || null)

// Une nouvelle classe efface le retour de la copie précédente.
watch(() => props.classe, () => { retourCopie.value = '' })

const RETOURS = Object.freeze({
  copie: 'Code copié.',
  selectionne: 'Copie automatique impossible : le code est sélectionné, faites Ctrl+C.',
  absent: 'Copie impossible : le code n’est plus affiché.',
})

async function copier() {
  const valeur = code.value
  if (!valeur) return
  retourCopie.value = RETOURS[await copierTexte(valeur, () => champCode.value)]
}
</script>

<style scoped>
.classe-creee {
  margin: 0;
}

.classe-creee-titre {
  margin: 0;
}

.banner {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-md);
  color: var(--text-primary);
}

.banner a {
  margin-left: var(--spacing-sm);
  font-weight: 600;
  color: var(--primary-color);
}

.classe-creee-code {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm);
  margin-top: var(--spacing-sm);
}

.classe-creee-code label {
  font-weight: 600;
}

.classe-creee-code input {
  padding: var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  letter-spacing: 0.05em;
}

.classe-creee-copier {
  padding: var(--spacing-sm) var(--spacing-md);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
}

.classe-creee-copier:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 2px;
}

.classe-creee-copie {
  color: var(--text-secondary);
}
</style>
