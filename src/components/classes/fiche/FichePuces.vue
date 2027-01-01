<template>
  <span class="fiche-puces" data-test="fiche-puces">
    <span
      v-for="p in puces"
      :key="p.texte"
      class="fiche-puce"
      :class="`fiche-puce--${p.ton}`"
      data-test="fiche-puce"
    >
      <span v-if="p.ton === 'direct'" class="fiche-puce-point" aria-hidden="true"></span>
      <i v-else-if="ICONES[p.ton]" :class="['fa', ICONES[p.ton]]" aria-hidden="true"></i>
      {{ p.texte }}
    </span>
  </span>
</template>

<script setup>
/**
 * #913 (F3) : les puces d'état d'un élément de la fiche de classe (`ficheDeClasseStatuts`). Le ton porte la
 * couleur, par les jetons du thème (clair et sombre) ; le texte porte le sens, jamais la couleur seule.
 */
defineProps({
  puces: { type: Array, required: true },
})

const ICONES = Object.freeze({ ok: 'fa-check', rec: 'fa-play', 'rec-off': 'fa-lock' })
</script>

<style scoped>
.fiche-puces {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  align-items: center;
}

.fiche-puce {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.125rem 0.6rem;
  border-radius: 999px;
  border: 1px solid transparent;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}

.fiche-puce .fa {
  font-size: 0.7rem;
}

.fiche-puce--ok { background: var(--success-bg); color: var(--success-text); border-color: var(--success-border); }
.fiche-puce--err { background: var(--error-bg); color: var(--error-text); border-color: var(--error-border); }
.fiche-puce--warn { background: var(--warning-bg); color: var(--warning-text); border-color: var(--warning-border); }
.fiche-puce--info { background: var(--info-bg); color: var(--info-text); border-color: var(--info-border); }
.fiche-puce--mute { background: var(--bg-tertiary); color: var(--text-secondary); border-color: var(--border-primary); }
.fiche-puce--rec { background: transparent; color: var(--primary-color); border-color: var(--primary-color); }
.fiche-puce--rec-off { background: transparent; color: var(--text-tertiary); border-color: var(--border-secondary); border-style: dashed; }
.fiche-puce--direct { background: var(--error-bg); color: var(--error-text); border-color: var(--error-border); }

.fiche-puce-point {
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: var(--error-text);
  animation: fiche-pouls 1.4s ease-in-out infinite;
}

@keyframes fiche-pouls {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

@media (prefers-reduced-motion: reduce) {
  .fiche-puce-point { animation: none; }
}
</style>
