import { computed, ref } from 'vue'
import { couperParLien, reactiverParLien } from '@/services/preferencesDeNotification'

/**
 * La page du lien « Ne plus recevoir les rappels de séance » d'un courriel (lms_backend#1936, décision P9).
 *
 * Elle n'écrit RIEN à son ouverture : un antivirus de messagerie qui ouvre le lien, même en exécutant la page, ne
 * coupe pas les rappels. La personne clique « Désactiver les rappels de séance » : c'est ce clic qui poste. Le
 * désabonnement en un clic des messageries passe, lui, par l'en-tête `List-Unsubscribe-Post` (RFC 8058), sans page.
 *
 * La signature et l'échéance du lien sont renvoyées telles quelles ; le serveur les juge. Un lien incomplet ne part
 * même pas : il est dit invalide.
 */
export const TEXTES_DESABONNEMENT = Object.freeze({
  lienInvalide: 'Ce lien n’est plus valide : il a expiré, ou il est incomplet. Vous pouvez couper vos rappels de séance dans vos Paramètres, après connexion.',
  compteIntrouvable: 'Ce lien ne correspond à aucun compte.',
  erreur: 'Votre choix n’a pas été enregistré. Réessayez.',
})

/** `attente` → `coupes` ⇄ `reactives` ; `lienInvalide` et `compteIntrouvable` sont des fins. */
export function useDesabonnementParLien(compte, requete) {
  const lien = { expires: requete?.expires, signature: requete?.signature }
  const complet = typeof lien.expires === 'string' && lien.expires !== ''
    && typeof lien.signature === 'string' && lien.signature !== '' && /^\d+$/.test(String(compte ?? ''))
  const etat = ref(complet ? 'attente' : 'lienInvalide')
  const enCours = ref(false)
  const erreur = ref(null)

  async function agir(appel, etatAtteint) {
    if (enCours.value) return
    enCours.value = true
    erreur.value = null
    try {
      await appel(compte, lien)
      etat.value = etatAtteint
    } catch (e) {
      const statut = e?.response?.status
      if (statut === 403) etat.value = 'lienInvalide'
      else if (statut === 404) etat.value = 'compteIntrouvable'
      else erreur.value = e?.userMessage || TEXTES_DESABONNEMENT.erreur
    } finally {
      enCours.value = false
    }
  }

  return {
    etat,
    enCours,
    erreur,
    peutAgir: computed(() => ['attente', 'coupes', 'reactives'].includes(etat.value)),
    desactiver: () => agir(couperParLien, 'coupes'),
    reactiver: () => agir(reactiverParLien, 'reactives'),
  }
}
