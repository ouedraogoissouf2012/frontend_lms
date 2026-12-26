import { computed, ref } from 'vue'
import {
  lireLeFuseauDeLEcole, lireLesRappelsDeLEcole, reglerLeFuseauDeLEcole, reglerLesRappelsDeLEcole,
} from '@/services/reglagesDeLEcole'
import { toast } from '@/composables/useToast'
import { estPannePassagere } from '@/utils/pannePassagere'

/**
 * La carte « Rappels de séance » des Paramètres de la gestion (lms_backend#1936, R4) : les rappels de l'école et son
 * fuseau horaire, lus et écrits sur le SERVEUR.
 *
 * - `serveur` vaut `null` tant que le serveur n'a pas répondu : la carte reste désactivée, aucune valeur n'est
 *   inventée. Une lecture en échec le dit ; « Réessayer » n'est offert que sur une panne passagère.
 * - `saisie` est la copie que le formulaire modifie ; « Enregistrer » n'envoie que la section modifiée (rappels,
 *   fuseau, ou les deux). Chaque réponse remplace la saisie par la valeur RELUE par le serveur.
 * - Rien n'est annoncé comme enregistré sans l'être : une écriture refusée garde la saisie (encore modifiée, donc
 *   « Enregistrer » reste offert) et l'erreur est dite.
 */
export const TEXTES_REGLAGES = Object.freeze({
  lectureImpossible: 'Les réglages des rappels de l’école n’ont pas pu être lus.',
  ecritureImpossible: 'Les réglages des rappels n’ont pas été enregistrés. Réessayez.',
  enregistres: 'Réglages des rappels enregistrés.',
})

const memesRappels = (a, b) => Object.keys(a).every((cle) => a[cle] === b[cle])

export function useReglagesDeLEcole() {
  const serveur = ref(null)
  const saisie = ref(null)
  const enCours = ref(false)
  const erreurDeLecture = ref(null)
  const peutReessayer = ref(false)

  const rappelsModifies = computed(() => !!serveur.value && !memesRappels(saisie.value.rappels, serveur.value.rappels))
  const fuseauModifie = computed(() => !!serveur.value && saisie.value.zone !== serveur.value.zone)
  const modifie = computed(() => rappelsModifies.value || fuseauModifie.value)

  async function charger() {
    erreurDeLecture.value = null
    peutReessayer.value = false
    try {
      const [rappels, zone] = await Promise.all([lireLesRappelsDeLEcole(), lireLeFuseauDeLEcole()])
      serveur.value = { rappels, zone }
      saisie.value = { rappels: { ...rappels }, zone }
    } catch (e) {
      erreurDeLecture.value = e?.userMessage || TEXTES_REGLAGES.lectureImpossible
      peutReessayer.value = estPannePassagere(e)
    }
  }

  /** Une section écrite : le serveur et la saisie prennent la valeur relue. */
  function retenir(section, relue) {
    serveur.value = { ...serveur.value, [section]: relue }
    saisie.value = { ...saisie.value, [section]: section === 'rappels' ? { ...relue } : relue }
  }

  async function enregistrer() {
    if (enCours.value || !modifie.value) return
    enCours.value = true
    const ecritures = []
    if (rappelsModifies.value) {
      ecritures.push(reglerLesRappelsDeLEcole(saisie.value.rappels).then((relue) => retenir('rappels', relue)))
    }
    if (fuseauModifie.value) {
      ecritures.push(reglerLeFuseauDeLEcole(saisie.value.zone).then((relue) => retenir('zone', relue)))
    }
    try {
      const refus = (await Promise.allSettled(ecritures)).find((issue) => issue.status === 'rejected')
      if (refus) toast.error(refus.reason?.userMessage || TEXTES_REGLAGES.ecritureImpossible)
      else toast.success(TEXTES_REGLAGES.enregistres)
    } finally {
      enCours.value = false
    }
  }

  return { serveur, saisie, enCours, erreurDeLecture, peutReessayer, modifie, charger, enregistrer }
}
