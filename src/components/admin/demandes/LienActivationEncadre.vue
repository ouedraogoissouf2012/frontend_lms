<template>
  <!-- L'annonce vit dans une région présente DÈS le montage et jamais masquée ; la boîte du lien, elle, n'existe
       qu'avec un lien (des contrôles n'ont rien à faire dans une région annoncée). -->
  <div class="lien-zone" :class="{ 'lien-box': lienActivation }">
    <p class="annonce" role="status" aria-live="polite">{{ message }}</p>
    <p v-if="validationEnVol" id="raison-en-vol" class="lien-raison">
      Une validation est en cours : attendez son lien d'activation avant d'en valider une autre.
    </p>
    <template v-if="lienActivation">
      <p id="lien-avertissement" class="lien-warn">Ce lien ne sera plus affiché. Copiez-le maintenant.</p>
      <div class="lien-ligne">
        <input
          ref="champLien"
          :value="lienActivation"
          readonly
          class="lien-input"
          aria-label="Lien d'activation"
          aria-describedby="lien-avertissement"
        >
        <div class="lien-actions">
          <BaseButton variant="primary" @click="copier">Copier le lien</BaseButton>
          <BaseButton variant="secondary" @click="$emit('transmis')">J'ai transmis le lien</BaseButton>
        </div>
      </div>
      <p id="raison-validation" class="lien-raison">
        Les autres demandes ne peuvent pas être validées tant que ce lien n'est pas marqué
        transmis : valider l'effacerait, et il ne peut pas être réémis.
      </p>
    </template>
  </div>
</template>

<script setup>
/**
 * #779 — l'encadré du lien d'activation, extrait de la page des demandes d'ouverture. Les comportements et les textes
 * sont ceux d'avant (#410, #418) : le lien est affiché une seule fois, « J'ai transmis le lien » le ferme, et la copie
 * a deux chemins. Seule la présentation change : un encadré, le champ et ses actions sur une ligne.
 *
 * Les identifiants `raison-en-vol` et `raison-validation` sont lus par le « Valider » d'une carte (aria-describedby).
 */
import { ref, toRef } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { toast } from '@/composables/useToast'

const props = defineProps({
  /** Le lien, tant qu'il n'est pas marqué transmis ; '' sinon. */
  lienActivation: { type: String, default: '' },
  /** L'annonce de la validation, lue par la région status. */
  message: { type: String, default: '' },
  /** Une validation est en vol : la raison est affichée, pour le « Valider » qui la cite. */
  validationEnVol: { type: Boolean, default: false },
})
defineEmits(['transmis'])

// Le chemin de copie, déplacé tel quel, lit `lienActivation.value` et `champLien.value`.
const lienActivation = toRef(props, 'lienActivation')
const champLien = ref(null)

/** D17 : après une validation, le focus va au champ du lien. */
function focaliserLien() {
  champLien.value?.focus()
}
defineExpose({ focaliserLien })

/**
 * Copie le lien d'activation, et le DIT — dans tous les cas (#410).
 *
 * Ce bouton porte un secret affiché une seule fois, jamais réaffiché, et qui ne
 * peut pas être réémis : `ActivationTokenService::emettre()` n'est appelé qu'à
 * la validation, et le back refuse de rejouer une demande déjà tranchée
 * (`SchoolRequestDecisionService:195`). C'est le pire endroit du produit pour un
 * échec muet — or la version précédente se taisait trois fois : aucune
 * confirmation de succès, un garde qui ne faisait RIEN quand le presse-papier
 * était absent, et un `await` non gardé dont le rejet partait en silence.
 *
 * DEUX chemins de copie, parce qu'un seul ne couvre pas le cas qui nous occupe.
 * Le second n'est pas une consigne donnée à l'utilisateur : il copie vraiment.
 */
async function copier() {
  // Capturé AVANT l'attente : la boîte peut se fermer pendant que le presse-papier répond.
  const lien = lienActivation.value
  if (!lien) return

  const issue = (await ecrireDansLePressePapier(lien)) ? 'copie' : copierParSelection()
  if (issue === 'copie') {
    toast.success('Lien copié. Transmettez-le maintenant : il ne sera plus affiché.')
  } else if (issue === 'selectionne') {
    // La sélection posée par `copierParSelection` demeure : il reste une touche à presser.
    toast.warning('Copie automatique impossible. Le lien est sélectionné : faites Ctrl+C.')
  } else {
    // #418 : le champ a disparu, rien n'est sélectionné. Le dire, sans l'affirmer.
    toast.error("Copie impossible : le lien n'est plus affiché. S'il n'a pas été transmis, il ne peut pas être réaffiché.")
  }
}

/**
 * Chemin moderne. Répond « est-ce copié ? » — et rien d'autre.
 *
 * Deux échecs y convergent : `navigator.clipboard` est absent hors contexte
 * sécurisé (origine `http://`, adresse IP), et `writeText` REJETTE quand la
 * permission est refusée ou que le document n'a pas le focus.
 *
 * @param {string} texte
 * @returns {Promise<boolean>}
 */
async function ecrireDansLePressePapier(texte) {
  if (!navigator.clipboard) return false

  try {
    await navigator.clipboard.writeText(texte)

    return true
  } catch {
    return false
  }
}

/**
 * Chemin de repli : sélectionner le champ, puis `execCommand('copy')`.
 *
 * `execCommand` est déprécié, mais c'est la SEULE voie qui copie encore là où
 * `navigator.clipboard` n'existe pas — et ce cas est réel, pas théorique.
 * MESURÉ dans un Chrome réel sur un contexte non sécurisé (`isSecureContext`
 * faux, `navigator.clipboard` indéfini) : `execCommand('copy')` rend `true`, et
 * un Ctrl+V authentique recolle ensuite le lien au caractère près. Ce n'est donc
 * pas un geste symbolique, le texte atteint bien le presse-papier du système.
 *
 * La sélection est posée AVANT la copie et laissée en place : si `execCommand`
 * échoue à son tour, l'utilisateur n'a plus qu'un Ctrl+C à faire. Le champ est
 * en lecture seule, le sélectionner ne risque aucune modification.
 *
 * @returns {'copie' | 'selectionne' | 'absent'} « absent » : le champ n'existe plus, RIEN
 *   n'est sélectionné (#418 : l'écran affirmait le contraire).
 */
function copierParSelection() {
  const champ = champLien.value
  if (!champ) return 'absent'

  champ.focus()
  champ.select()

  try {
    return document.execCommand('copy') ? 'copie' : 'selectionne'
  } catch {
    return 'selectionne'
  }
}
</script>

<style scoped>
.lien-zone {
  display: grid;
  gap: var(--spacing-sm);
}

.lien-box {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-inline-start: 4px solid var(--primary-color);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
}

.annonce,
.lien-raison,
.lien-warn {
  margin: 0;
}

.lien-raison {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}

.lien-warn {
  color: var(--color-danger-text);
  font-weight: 600;
}

.lien-ligne {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  align-items: center;
}

.lien-input {
  flex: 1 1 20rem;
  min-inline-size: 0;
  padding: var(--spacing-sm);
  color: var(--text-primary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  font-family: ui-monospace, monospace;
}

.lien-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}
</style>
