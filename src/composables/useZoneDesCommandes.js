import { onBeforeUnmount, watch } from 'vue'

/** La variable CSS de la racine que lit ToastContainer. */
export const VARIABLE_ZONE_DES_COMMANDES = '--salle-commandes-bas'

/**
 * #881 — où finissent les commandes de la salle de visio, pour que les toasts se posent DESSOUS.
 *
 * La salle recouvre tout l'écran ; en haut, ses commandes : la barre (« Quitter le cours »), le bandeau « Votre
 * présence n'est plus suivie. » et son bouton « Revenir dans le cours », le panneau du modérateur. Le cadre de la
 * visio commence juste après elles : son haut EST la fin de la zone des commandes. Au téléphone, les toasts (posés à
 * 70 px du haut) recouvraient le bandeau et Revenir.
 *
 * La valeur est publiée dans une variable CSS de la racine, `--salle-commandes-bas`, que `ToastContainer` lit. Le
 * cadre change de place quand un bandeau paraît ou disparaît : il est observé (ResizeObserver, et le redimensionnement
 * de la fenêtre). La variable est retirée quand la salle se ferme ou se démonte : hors salle, les toasts reprennent
 * leur place.
 *
 * @param {import('vue').Ref<HTMLElement|null>} cadre le cadre de la visio
 */
export function useZoneDesCommandes(cadre) {
  const racine = () => document.documentElement
  let observateur = null

  function mesurer() {
    const el = cadre.value
    if (!el) {
      racine().style.removeProperty(VARIABLE_ZONE_DES_COMMANDES)
      return
    }
    // Le nom en clair : la garde lint:proprietes reconnaît ainsi la définition de la variable.
    racine().style.setProperty('--salle-commandes-bas', `${Math.ceil(el.getBoundingClientRect().top)}px`)
  }

  function arreter() {
    observateur?.disconnect()
    observateur = null
    window.removeEventListener('resize', mesurer)
  }

  watch(cadre, (el) => {
    arreter()
    mesurer()
    if (!el) return
    window.addEventListener('resize', mesurer)
    if (typeof ResizeObserver === 'function') {
      observateur = new ResizeObserver(mesurer)
      observateur.observe(el)
    }
  }, { flush: 'post', immediate: true })

  onBeforeUnmount(() => {
    arreter()
    racine().style.removeProperty(VARIABLE_ZONE_DES_COMMANDES)
  })
}
