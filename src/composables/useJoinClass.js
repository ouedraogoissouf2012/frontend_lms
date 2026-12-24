import { ref } from 'vue'
import { enrolmentCodesService } from '@/services/enrolmentCodes'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { ISSUE } from '@/constants/rejoindreClasse'

/**
 * Normalise une saisie de code pour l'envoi : majuscules, sans espaces. Le serveur
 * reste juge du format (4 à 12 caractères) : rien n'est refusé ici.
 * @param {unknown} saisie
 * @returns {string}
 */
export function normaliserCode(saisie) {
  return String(saisie ?? '').replace(/\s+/g, '').toUpperCase()
}

/**
 * L'issue d'une réponse réussie de POST /me/inscriptions (RejoindreParCodeController) :
 *   - 200 (`dejaInscrit`, relevé par le service) : déjà inscrit ;
 *   - 201 `validation: 'validee'` : rejointe ; 201 `validation: 'en_attente'` : en attente de l'école (#856).
 * Toute autre `validation` n'est PAS crue (fail-secure) : dire « rejoint » à un apprenant dont l'accès attend l'école
 * était le défaut d'origine. Rend null dans ce cas.
 */
function issueDeLaReponse(response) {
  if (response?.dejaInscrit === true) return ISSUE.dejaInscrit
  const validation = response?.data?.validation
  if (validation === 'validee') return ISSUE.rejointe
  if (validation === 'en_attente') return ISSUE.enAttente
  return null
}

/** Le libellé de la classe rendu par le serveur, nettoyé ; null s'il manque (le titre retombe sur un texte du front). */
function libelleDeLaReponse(response) {
  const libelle = response?.data?.classe?.libelle
  return typeof libelle === 'string' && libelle.trim() !== '' ? libelle.trim() : null
}

/**
 * Les motifs que le catalogue dit pour le PERSONNEL, redits ici pour l'apprenant (#880). `class_archived` y demande
 * « Désarchivez-la d'abord », une action réservée au personnel : les écrans du personnel gardent ce texte, seul celui-ci
 * le remplace. Même mécanisme, en sens inverse, que `useTransfertDEleve` (POUR_LA_GESTION).
 */
const POUR_L_APPRENANT = Object.freeze({
  class_archived: 'rejoindreClasseArchivee',
})

/**
 * « Rejoindre une classe » côté apprenant (#391, #856) : POST /me/inscriptions { code }.
 *
 * `result` vaut `{ issue, libelle }` : les textes sont ceux du FRONT (src/constants/rejoindreClasse.js), jamais celui
 * du serveur (C43). Les refus passent par le catalogue (motifs ADR-906-01) ; le 404 reçoit un message propre, car
 * « ressource introuvable » n'aide pas l'apprenant.
 */
export function useJoinClass() {
  const code = ref('')
  const submitting = ref(false)
  const error = ref('')
  // N6 : vrai seulement pour une erreur de SAISIE (vide, code inconnu, format), pas
  // pour une panne, un quota ou une inscription non active : le champ n'y est pour rien.
  const saisieInvalide = ref(false)
  const result = ref(null)

  async function rejoindre() {
    // Le bouton reste focalisable pendant l'envoi (aria-disabled) : la garde est ici.
    if (submitting.value) return false
    const saisie = normaliserCode(code.value)
    if (saisie === '') {
      // `required` ne bloque pas une saisie faite d'espaces : sans ceci, rien ne se passait.
      result.value = null
      error.value = ERROR_MESSAGES.codeVide
      saisieInvalide.value = true
      return false
    }
    submitting.value = true
    error.value = ''
    saisieInvalide.value = false
    result.value = null
    try {
      const response = await enrolmentCodesService.rejoindre(saisie)
      const issue = issueDeLaReponse(response)
      if (issue === null) {
        error.value = ERROR_MESSAGES.unknown
        return false
      }
      result.value = { issue, libelle: libelleDeLaReponse(response) }
      return true
    } catch (err) {
      const status = err?.response?.status
      error.value = status === 404
        ? ERROR_MESSAGES.codeInconnu
        : (ERROR_MESSAGES[POUR_L_APPRENANT[err?.response?.data?.reason]] || err?.userMessage || ERROR_MESSAGES.unknown)
      saisieInvalide.value = status === 404 || status === 422 || err?.response?.data?.reason === 'enrolment_pending'
      return false
    } finally {
      submitting.value = false
    }
  }

  /** « Rejoindre une autre classe » : la saisie repart de zéro. */
  function recommencer() {
    code.value = ''
    error.value = ''
    saisieInvalide.value = false
    result.value = null
  }

  return { code, submitting, error, saisieInvalide, result, rejoindre, recommencer }
}
