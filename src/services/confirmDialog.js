import { createApp, h, ref } from 'vue'
import Modal from '@/components/ui/Modal.vue'

const buttonBase = {
  border: 'none',
  borderRadius: '6px',
  cursor: 'pointer',
  fontWeight: '600',
  padding: '0.7rem 1rem',
}

const variants = {
  primary: { background: 'var(--blue-600, #2563eb)', color: 'white' },
  danger: { background: 'var(--red-600, #dc2626)', color: 'white' },
}

/**
 * #871-b (VIS02/VIS04) : `details`, facultatif, montre ce que l'on confirme (libellé, valeur) sous le message, en
 * liste de définitions. Sans lui, la fenêtre ne change pas.
 * @param {?Array<{ libelle: string, valeur: string }>} details
 * @returns {?import('vue').VNode}
 */
function listeDesDetails(details) {
  if (!Array.isArray(details) || details.length === 0) return null
  return h('dl', { class: 'confirm-details', style: { margin: '0.75rem 0 0' } }, details.flatMap((d) => [
    h('dt', { style: { fontWeight: '600', marginTop: '0.5rem' } }, d.libelle),
    h('dd', { style: { margin: 0 } }, d.valeur),
  ]))
}

export function confirmDialog({
  title = 'Confirmation',
  message,
  details = null,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  variant = 'primary',
} = {}) {
  if (typeof document === 'undefined') return Promise.resolve(false)

  return new Promise((resolve) => {
    const mountNode = document.createElement('div')
    document.body.appendChild(mountNode)

    let app
    let settled = false

    const finish = (value) => {
      if (settled) return
      settled = true
      resolve(value)
      app?.unmount()
      mountNode.remove()
    }

    const Root = {
      setup() {
        const open = ref(true)
        const close = (value) => {
          open.value = false
          finish(value)
        }

        return () => h(
          Modal,
          {
            modelValue: open.value,
            'onUpdate:modelValue': (value) => {
              if (!value) close(false)
            },
            title,
            size: 'sm',
            teleport: true,
            closeOnOverlay: false,
            onClose: () => close(false),
          },
          {
            default: () => [
              h('p', { style: { margin: 0, lineHeight: '1.6' } }, message || ''),
              listeDesDetails(details),
            ],
            footer: () => [
              h('button', {
                type: 'button',
                style: {
                  ...buttonBase,
                  background: 'var(--bg-secondary, #f3f4f6)',
                  color: 'var(--text-primary, #111827)',
                },
                onClick: () => close(false),
              }, cancelLabel),
              h('button', {
                type: 'button',
                style: { ...buttonBase, ...(variants[variant] || variants.primary) },
                onClick: () => close(true),
              }, confirmLabel),
            ],
          },
        )
      },
    }

    app = createApp(Root)
    app.mount(mountNode)
  })
}
