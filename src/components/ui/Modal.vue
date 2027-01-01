<template>
  <Teleport :to="teleportTo" :disabled="!teleport">
    <transition :name="transitionName">
      <div
        v-if="visible"
        class="modal-overlay"
        :class="overlayClass"
        @click.self="handleOverlayClick"
      >
        <!-- $attrs sur le conteneur visible (inheritAttrs:false), après le rôle : class/id/aria-*/data-* traversent.
             #563 : un dialogue modal, nommé par son titre. -->
        <!-- #867-a : tabindex -1, la fenêtre peut recevoir le focus quand elle n'a aucun élément focalisable. -->
        <div
          ref="conteneur"
          class="modal-container"
          :class="[`modal-${normalizedSize}`, containerClass]"
          role="dialog" aria-modal="true" :aria-labelledby="title ? idTitre : undefined" tabindex="-1"
          v-bind="$attrs"
        >
          <div
            v-if="$slots.header || title || showClose"
            class="modal-header"
            :class="headerClass"
          >
            <!-- Slot header custom ; sinon title optionnelle. Le ✕ reste TOUJOURS rendu (hors slot). -->
            <slot name="header">
              <h3 v-if="title" :id="idTitre" class="modal-title">{{ title }}</h3>
            </slot>
            <button v-if="showClose" class="modal-close-btn" aria-label="Fermer" :aria-disabled="occupe ? 'true' : undefined" @click="close">✕</button>
          </div>
          <div class="modal-body" :class="bodyClass">
            <slot></slot>
          </div>
          <div class="modal-footer" :class="footerClass" v-if="$slots.footer">
            <slot name="footer"></slot>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch, useId } from 'vue'
import { useFocusDeFenetre } from '@/composables/useFocusDeFenetre'

defineOptions({
  name: 'Modal',
  // Les attributs non déclarés (class, aria-*, data-*) vont sur .modal-container, pas la racine transition.
  inheritAttrs: false
})

const emit = defineEmits(['update:modelValue', 'close'])
const idTitre = `modal-titre-${useId()}` // #563 : l'id du titre, qui nomme le dialogue

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: '' },
  size: {
    type: String,
    default: 'md',
    // #778 : `formulaire` — toute la largeur de la fenêtre, pour une modale qui porte un formulaire.
    validator: (v) => ['sm', 'md', 'lg', 'xl', 'formulaire', 'medium'].includes(v)
  },
  showClose: {
    type: Boolean,
    default: true
  },
  closeOnOverlay: {
    type: Boolean,
    default: true
  },
  closeOnEsc: {
    type: Boolean,
    default: true
  },
  teleport: {
    type: Boolean,
    default: false
  },
  teleportTo: {
    type: String,
    default: 'body'
  },
  transitionName: {
    type: String,
    default: 'modal-fade'
  },
  overlayClass: {
    type: [String, Array, Object],
    default: ''
  },
  containerClass: {
    type: [String, Array, Object],
    default: ''
  },
  headerClass: {
    type: [String, Array, Object],
    default: ''
  },
  bodyClass: {
    type: [String, Array, Object],
    default: ''
  },
  footerClass: {
    type: [String, Array, Object],
    default: ''
  },
  // #867-a : un envoi est en vol ; ni Échap, ni ✕, ni la surimpression ne ferment (sa réponse ne se perd pas).
  occupe: {
    type: Boolean,
    default: false
  }
})

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

// Normalise l'alias 'medium' -> 'md' et retombe sur 'md' si valeur inattendue.
const normalizedSize = computed(() => {
  if (props.size === 'medium') return 'md'
  return ['sm', 'md', 'lg', 'xl', 'formulaire'].includes(props.size) ? props.size : 'md'
})

function close() {
  if (!visible.value || props.occupe) return
  visible.value = false
  emit('close')
}

function handleOverlayClick() {
  if (props.closeOnOverlay) {
    close()
  }
}

// #867-a : le focus entre, reste dans la fenêtre et revient au bouton qui l'a ouverte ; Échap (fenêtre du dessus).
const conteneur = ref(null)
useFocusDeFenetre({
  visible,
  conteneur,
  surEchap: () => {
    if (props.closeOnEsc) close()
  }
})

watch(
  visible,
  (newVal) => {
    if (typeof document === 'undefined') return
    document.body.style.overflow = newVal ? 'hidden' : ''
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  document.body.style.overflow = ''
})
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9998;
  padding: 1rem;
}

.modal-container {
  box-sizing: border-box;
  background: var(--card-bg);
  border-radius: 0.75rem;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
  max-width: 500px;
  width: 100%;
  max-height: 90vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border-primary);
}

.modal-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.modal-close-btn {
  background: transparent;
  border: none;
  font-size: 1.5rem;
  cursor: pointer;
  color: var(--text-secondary);
  padding: 0.25rem;
  line-height: 1;
  transition: color 0.2s;
}

.modal-close-btn:hover {
  color: var(--text-primary);
}

.modal-body {
  padding: 1.5rem;
  overflow-y: auto;
  flex: 1;
}

.modal-footer {
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--border-primary);
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
}

/* Animation */
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.3s ease;
}

.modal-fade-enter-active .modal-container,
.modal-fade-leave-active .modal-container {
  transition: transform 0.3s ease;
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

.modal-fade-enter-from .modal-container,
.modal-fade-leave-to .modal-container {
  transform: scale(0.9);
}

/* Responsive */
@media (max-width: 768px) {
  .modal-overlay {
    align-items: flex-end;
    padding: 0.75rem 0.75rem 0;
  }

  .modal-container {
    max-height: calc(100vh - 0.75rem);
    border-radius: 0.75rem 0.75rem 0 0;
    margin-top: 0;
  }

  .modal-header {
    align-items: flex-start;
    gap: 0.75rem;
    padding: 1rem;
  }

  .modal-body {
    padding: 1rem;
  }

  .modal-footer {
    padding: 0.75rem 1rem;
    flex-direction: column;
    align-items: stretch;
  }
}
</style>

<!-- Les tailles, chargées APRÈS le bloc principal : elles l'emportent sur la largeur de base, et la largeur au téléphone
     l'emporte sur elles (même spécificité : l'ordre fait foi). -->
<style scoped src="./modalTailles.css"></style>
