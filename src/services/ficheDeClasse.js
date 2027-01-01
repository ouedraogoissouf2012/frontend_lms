import api from './api'
import { endpoints } from './endpoints'
import { invalidResponseError } from './errorHandler'

/**
 * #913 (F3) : la fiche de classe (lms_backend#1975).
 *
 * - `lireMesClasses()` : `GET /lms/eleve/classes`, les classes de l'apprenant, chacune par l'identifiant que la
 *   fiche accepte (espace source de l'école).
 * - `lireFicheDeClasse(id)` : `GET /lms/classes/{id}/programme`, l'en-tête et le programme semaine par semaine.
 *   Sans plage, le serveur choisit (la sous-période en cours, sinon de −8 à +4 semaines).
 *
 * Une réponse qui n'a pas la forme du contrat est REFUSÉE ici plutôt qu'affichée comme une classe vide.
 */
export async function lireMesClasses() {
  const corps = await api.get(endpoints.ficheDeClasse.mesClasses)
  const classes = corps?.data
  if (!Array.isArray(classes) || !classes.every((c) => Number.isInteger(c?.id) && typeof c?.libelle === 'string')) {
    throw invalidResponseError('classes de l’apprenant', corps)
  }
  return classes
}

const estUneFiche = (f) => f && typeof f === 'object'
  && Number.isInteger(f.classe?.id) && typeof f.classe?.libelle === 'string'
  && typeof f.lecteur === 'string' && typeof f.fuseau === 'string'
  && Array.isArray(f.enseignants) && Array.isArray(f.semaines)
  && f.semaines.every((s) => typeof s?.debut === 'string' && Array.isArray(s?.seances) && Array.isArray(s?.evaluations))

export async function lireFicheDeClasse(id, { du = '', au = '' } = {}) {
  const params = du && au ? { du, au } : {}
  const corps = await api.get(endpoints.ficheDeClasse.programme(id), { params })
  if (!estUneFiche(corps?.data)) throw invalidResponseError('fiche de classe', corps)
  return corps.data
}
