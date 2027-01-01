import { nextTick, onBeforeUnmount, watch } from 'vue'

/**
 * Le focus d'une fenêtre modale (#867-a, recette du 22/12, UX01) : le comportement commun de TOUTES les fenêtres.
 * - À l'ouverture, le focus entre dans la fenêtre : un élément `[autofocus]`, sinon le premier élément focalisable du
 *   corps, sinon le premier de la fenêtre, sinon la fenêtre elle-même. Un focus déjà placé dedans par le contenu est gardé.
 * - Tab et Maj+Tab restent dans la fenêtre (piège du focus) ; un focus sorti y est ramené au Tab suivant.
 * - À la fermeture (ou au démontage d'une fenêtre ouverte), le focus revient à l'élément qui l'avait AVANT l'ouverture,
 *   s'il est encore dans la page — sauf si la page a déjà placé le focus ailleurs, hors de la fenêtre.
 * - Fenêtres empilées : seule celle du DESSUS répond à Échap et à Tab (une confirmation ouverte sur une fenêtre ne
 *   ferme pas les deux).
 */

// Les fenêtres ouvertes, de la plus ancienne à celle du dessus. Partagée par toutes les instances (une même page).
const pile = []

const FOCALISABLES = [
  'a[href]', 'area[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
  'textarea:not([disabled])', 'iframe', '[contenteditable="true"]', '[tabindex]:not([tabindex="-1"])',
].join(', ')

/** Visible pour le clavier : ni masqué (`hidden`, `inert`), ni rendu invisible (quand le navigateur sait le dire). */
const atteignable = (el) => !el.closest('[hidden], [inert]') && !(typeof el.checkVisibility === 'function' && !el.checkVisibility())

/** Les éléments focalisables d'une racine, dans l'ordre du document. */
export const focalisables = (racine) => [...racine.querySelectorAll(FOCALISABLES)].filter(atteignable)

/**
 * @param {{ visible: import('vue').Ref<boolean>, conteneur: import('vue').Ref<HTMLElement|null>, surEchap: (e: KeyboardEvent) => void }} options
 */
export function useFocusDeFenetre({ visible, conteneur, surEchap }) {
  const fenetre = Object.freeze({})
  let ouvreur = null

  const auDessus = () => pile[pile.length - 1] === fenetre

  function pieger(e) {
    const racine = conteneur.value
    if (!racine) return
    const liste = focalisables(racine)
    if (!liste.length) {
      e.preventDefault()
      racine.focus()
      return
    }
    const actif = document.activeElement
    const dedans = actif !== racine && racine.contains(actif)
    if (e.shiftKey && (!dedans || actif === liste[0])) {
      e.preventDefault()
      liste[liste.length - 1].focus()
    } else if (!e.shiftKey && (!dedans || actif === liste[liste.length - 1])) {
      e.preventDefault()
      liste[0].focus()
    }
  }

  function surTouche(e) {
    if (!auDessus()) return
    if (e.key === 'Escape') surEchap(e)
    else if (e.key === 'Tab') pieger(e)
  }

  function entrer() {
    const racine = conteneur.value
    if (!racine || racine.contains(document.activeElement)) return
    const corps = racine.querySelector('.modal-body') ?? racine
    const cible = racine.querySelector('[autofocus]') ?? focalisables(corps)[0] ?? focalisables(racine)[0] ?? racine
    cible.focus()
  }

  function ouvrir() {
    const actif = document.activeElement
    ouvreur = actif instanceof HTMLElement && actif !== document.body ? actif : null
    pile.push(fenetre)
    document.addEventListener('keydown', surTouche)
    nextTick(entrer)
  }

  function fermer() {
    const rang = pile.indexOf(fenetre)
    if (rang === -1) return
    pile.splice(rang, 1)
    document.removeEventListener('keydown', surTouche)
    const cible = ouvreur
    ouvreur = null
    const actif = document.activeElement
    const focusPerdu = !actif || actif === document.body || Boolean(conteneur.value?.contains(actif))
    if (focusPerdu && cible?.isConnected) cible.focus()
  }

  watch(visible, (ouverte, avant) => {
    if (typeof document === 'undefined') return
    if (ouverte) ouvrir()
    else if (avant) fermer()
  }, { immediate: true })

  onBeforeUnmount(fermer)
}
