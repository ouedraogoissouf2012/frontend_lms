import { ref } from 'vue'
import { activateAccount, apercuDActivation } from '@/services/activation'
import { normalizeError } from '@/services/errorHandler'

export function useActivation() {
  const loading = ref(false)
  const error = ref('')
  const notice = ref('')
  // #614 : le lien ne vaut plus (410). Lu sur le STATUT, jamais sur le texte : l'écran retire alors le formulaire
  // et propose « Mot de passe oublié ».
  const lienInvalide = ref(false)
  // #788 : l'école et le rôle du compte que le lien ouvre (`{ ecole, role }`), lus à l'ouverture ; `null` tant qu'ils
  // ne sont pas lus. Un lien mort (410) est dit AVANT que la personne tape son mot de passe.
  const apercu = ref(null)

  /**
   * Lit l'aperçu du lien, sans le consommer. Seul un 410 retire le formulaire ; tout autre échec (réseau, 429) laisse
   * la page telle qu'avant #788 : la personne peut encore activer, l'activation tranchera.
   */
  async function lireLApercu(token) {
    try {
      const reponse = await apercuDActivation(token)
      apercu.value = reponse?.data ?? null
    } catch (err) {
      if (normalizeError(err).category === 'gone') lienInvalide.value = true
    }
  }

  async function submit({ token, password, password_confirmation }) {
    loading.value = true
    error.value = ''
    notice.value = ''
    lienInvalide.value = false
    try {
      await activateAccount({ token, password, password_confirmation })
      notice.value = 'Votre mot de passe est enregistré. Vous pouvez vous connecter.'
      return true
    } catch (err) {
      lienInvalide.value = normalizeError(err).category === 'gone'
      error.value = err.userMessage || 'La demande a échoué.'
      return false
    } finally {
      loading.value = false
    }
  }

  return { loading, error, notice, lienInvalide, apercu, lireLApercu, submit }
}
