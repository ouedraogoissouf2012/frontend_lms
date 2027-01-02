<template>
  <article class="code-card">
    <h2>{{ classe.libelle }} <span v-if="archivee" class="code-badge">Archivée</span></h2>
    <p class="code-etat">{{ libelleEtat }}</p>

    <!-- Le code se DICTE : affiché en clair, sélectionnable, jamais journalisé. Libellé
         VISIBLE (dt) : un aria-label posé sur un <p> est ignoré par les lecteurs d'écran. -->
    <dl v-if="code" class="code-bloc">
      <dt class="code-libelle">Code d'inscription</dt>
      <dd class="code-valeur">{{ code }}</dd>
    </dl>

    <!-- #868-a (CL11) : « Copier le code », À PART des gestes qui le changent ; l'écran dit ce que la copie a fait. -->
    <div v-if="code" class="code-copie">
      <button type="button" class="code-btn" @click="copier">Copier le code</button>
      <span class="code-copie-retour" role="status">{{ retourCopie }}</span>
    </div>

    <!-- #659 : une classe archivée n'émet plus de code (le serveur refuserait, 409 class_archived). -->
    <div v-if="!archivee" class="code-actions">
      <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier. -->
      <button type="button" class="code-btn" :aria-disabled="busy ? 'true' : 'false'" @click="!busy && $emit('emettre')">
        {{ peutRegenerer ? 'Régénérer' : 'Émettre un code' }}
      </button>
      <button v-if="code" type="button" class="code-btn is-danger" :aria-disabled="busy ? 'true' : 'false'" @click="!busy && $emit('retirer')">
        Retirer
      </button>
    </div>
    <!-- #868-a (CL11) : l'effet de chaque geste sur l'ancien code, dit AVANT le clic. -->
    <ul v-if="code && !archivee" class="code-effets">
      <li>Régénérer : l’ancien code cesse de fonctionner ; les élèves déjà inscrits restent inscrits.</li>
      <li>Retirer : plus aucun code n’ouvre la classe ; les élèves déjà inscrits restent inscrits.</li>
    </ul>

    <!-- #654 : la fiche de la classe, où se compose son programme. -->
    <router-link class="code-lien" :to="{ name: 'classe-details-local', params: { id: classe.id } }">{{ LIEN_FICHE }}</router-link>

    <!-- #631 : après les gestes du code, qu'elle ne bloque pas (busy ne concerne que le code). -->
    <ClasseCapacite :classe="classe" @regle="$emit('capacite', $event)" />

    <!-- #657 : la période de la classe ; les périodes recevables sont chargées une fois par l'écran. -->
    <ClassePeriode :classe="classe" :periodes="periodes" @rattachee="$emit('periode', $event)" />

    <!-- #659 : modifier, archiver, désarchiver ; la carte relaie la ligne rendue. -->
    <ClasseGestes :classe="classe" @ligne="$emit('ligne', $event)" @incertaine="$emit('incertaine')" />
  </article>
</template>

<script setup>
/**
 * Une classe locale et son code d'inscription (#391, ADR-803-03). Présentation pure :
 * reçoit la classe (forme de `GET /classes`), émet `emettre` / `retirer`. « Retirer »
 * n'est proposé que pour un code actif : sans code émis, le serveur répondrait 409 ; un code
 * déjà retiré serait re-retiré sans erreur, ce qui n'aurait pas de sens pour le personnel.
 * La capacité (#631) se règle ici aussi : elle borne les adhésions par code. La carte relaie en
 * `capacite` la valeur relue du serveur. La période (#657) aussi, relayée en `periode`.
 */
import { computed, ref, watch } from 'vue'
import { copierTexte } from '@/utils/copierTexte'
import ClasseCapacite from '@/components/admin/ClasseCapacite.vue'
import ClassePeriode from '@/components/admin/ClassePeriode.vue'
import ClasseGestes from '@/components/admin/ClasseGestes.vue'

const props = defineProps({
  classe: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  periodes: { type: Array, default: () => [] },
})

defineEmits(['emettre', 'retirer', 'capacite', 'periode', 'ligne', 'incertaine'])

const LIEN_FICHE = 'Ouvrir la classe'

const ETATS = Object.freeze({
  actif: 'Code actif',
  retire: 'Code retiré : personne ne peut plus rejoindre avec lui.',
  absent: 'Aucun code émis.',
  // Après un échec sans relecture possible : le code a peut-être changé côté serveur.
  inconnu: 'État du code inconnu : actualisez la liste avant de le dicter.',
})

const etat = computed(() => props.classe.code_inscription?.etat ?? 'absent')
const libelleEtat = computed(() => ETATS[etat.value] ?? ETATS.absent)
const code = computed(() => (etat.value === 'actif' ? props.classe.code_inscription?.valeur ?? null : null))
const peutRegenerer = computed(() => etat.value === 'actif' || etat.value === 'inconnu')
const archivee = computed(() => Boolean(props.classe.archivee_le))

// #868-a (CL11) : la copie du code, et son retour. Un code changé efface le retour de la copie précédente.
const retourCopie = ref('')
watch(code, () => { retourCopie.value = '' })
const RETOURS_COPIE = Object.freeze({
  copie: 'Code copié.',
  // Le code est affiché en clair dans la carte (non sélectionné automatiquement) : il reste à le copier à la main.
  selectionne: 'Copie automatique impossible : copiez le code affiché.',
  absent: 'Copie automatique impossible : copiez le code affiché.',
})
async function copier() {
  if (!code.value) return
  retourCopie.value = RETOURS_COPIE[await copierTexte(code.value, null)]
}
</script>

<style scoped>
.code-badge {
  font-size: 0.875rem;
  font-weight: 600;
  padding: 0 var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  color: var(--text-secondary);
}

.code-card {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-md);
}

.code-etat {
  color: var(--text-secondary);
}

.code-bloc {
  margin: var(--spacing-sm) 0;
}

.code-libelle {
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.code-valeur {
  margin-inline-start: 0;
  font-family: monospace;
  font-size: 1.5rem;
  letter-spacing: 0.2em;
  color: var(--text-primary);
  user-select: all;
  margin: var(--spacing-sm) 0;
}

.code-lien {
  justify-self: start;
  color: var(--color-info-strong);
  font-weight: 600;
}

.code-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
}

.code-btn {
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-primary);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
}

.code-btn.is-danger {
  border-color: var(--color-danger, var(--border-primary));
}

.code-btn[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}

.code-copie {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm);
}

.code-copie-retour {
  color: var(--text-secondary);
}

.code-effets {
  margin: 0;
  padding-left: var(--spacing-lg);
  color: var(--text-secondary);
  font-size: 0.875rem;
}
</style>
