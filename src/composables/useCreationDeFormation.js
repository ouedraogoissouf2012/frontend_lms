import { computed, ref } from 'vue'
import { trainingSessionsService } from '@/services/trainingSessions'
import { repartirErreurs } from '@/utils/erreursDuServeur'
import { elaguerCommeLeServeur } from '@/utils/texteCommeLeServeur'

/** La règle du titre (StoreProgramRequest : `required|string|max:191`), affichée sous le champ. */
export const REGLE_TITRE = 'Obligatoire ; 191 caractères au plus.'
export const RAISON_SANS_TITRE = 'Donnez un titre pour créer la formation.'
const ECHEC = 'La création de la formation a échoué.'
const SANS_ERREUR = Object.freeze({ titre: '', description: '' })

/**
 * #783 — créer une formation (son programme), selon R1 à R3 de src/components/ui/README.md :
 * - R1 : sans titre (une fois élagué comme au serveur), rien ne part ; la raison est dite ;
 * - R2 : un 422 sur un champ sous ce champ, le reste dans l'alerte de la section, jamais en haut de la page ;
 * - R3 : la réussite se dit dans la section, en nommant la formation RELUE du serveur, avec l'étape suivante.
 * Le texte vient du front, jamais du message du serveur.
 *
 * @param {{ onCreee?: (programme: { id: number, titre: string, version: number }) => unknown }} options
 */
export function useCreationDeFormation({ onCreee } = {}) {
  const titre = ref('')
  const description = ref('')
  const erreurs = ref(SANS_ERREUR)
  const alerte = ref('')
  const annonce = ref('')
  const occupe = ref(false)

  const raison = computed(() => (elaguerCommeLeServeur(titre.value) === '' ? RAISON_SANS_TITRE : ''))
  const creable = computed(() => raison.value === '' && !occupe.value)

  /** @returns {Promise<boolean>} true si le serveur a créé la formation */
  async function creer() {
    if (!creable.value) return false
    erreurs.value = SANS_ERREUR
    alerte.value = ''
    annonce.value = ''
    occupe.value = true
    try {
      const response = await trainingSessionsService.createProgram({ titre: titre.value, description: description.value })
      const creee = response?.data ?? null
      const nom = typeof creee?.titre === 'string' && creee.titre ? creee.titre : elaguerCommeLeServeur(titre.value)
      annonce.value = `Formation « ${nom} » créée. Étape suivante : créez une période pour cette formation, ci-dessous.`
      titre.value = ''
      description.value = ''
      await onCreee?.(creee)
      return true
    } catch (err) {
      const { parChamp, reste } = repartirErreurs(err?.fieldErrors, { titre: 'titre', description: 'description' })
      erreurs.value = Object.freeze({ titre: parChamp.titre ?? '', description: parChamp.description ?? '' })
      const surUnChamp = Boolean(parChamp.titre || parChamp.description)
      alerte.value = reste || (surUnChamp ? '' : err?.userMessage || ECHEC)
      return false
    } finally {
      occupe.value = false
    }
  }

  return { titre, description, erreurs, alerte, annonce, occupe, raison, creable, creer }
}
