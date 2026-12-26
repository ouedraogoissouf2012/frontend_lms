import api from './api'
import { endpoints } from './endpoints'
import { FUSEAUX, OUI_NON_DES_RAPPELS, PREMIERS_RAPPELS, SECONDS_RAPPELS } from '@/constants/rappelsDeLEcole'

/**
 * Les réglages de l'école de l'appelant (lms_backend#1936, R3) : ses rappels de séance (`GET|PUT
 * /lms/rappels/reglages`) et son fuseau horaire (`GET|PUT /lms/ecole/fuseau`).
 *
 * Chaque appel rend la valeur RELUE par le serveur, jamais celle qu'on a demandée. Une réponse hors contrat (clé
 * absente, valeur hors des listes fermées) est un refus définitif : réessayer ne la réparera pas (estPannePassagere).
 */

const contratRompu = () => Object.assign(new Error('Réponse du serveur hors contrat.'), { definitif: true })
const dansLaListe = (liste, minutes) => liste.some((option) => option.minutes === minutes)

/**
 * @param {{ data?: Record<string, unknown> }} corps
 * @returns {{ actifs: boolean, premier_rappel_minutes: number, second_rappel_minutes: number, apprenants: boolean,
 *   enseignant: boolean, facultatives: boolean }}
 */
function rappelsLus(corps) {
  const lu = corps?.data
  if (!lu || OUI_NON_DES_RAPPELS.some((cle) => typeof lu[cle] !== 'boolean')) throw contratRompu()
  if (!dansLaListe(PREMIERS_RAPPELS, lu.premier_rappel_minutes)) throw contratRompu()
  if (!dansLaListe(SECONDS_RAPPELS, lu.second_rappel_minutes)) throw contratRompu()
  return {
    actifs: lu.actifs,
    premier_rappel_minutes: lu.premier_rappel_minutes,
    second_rappel_minutes: lu.second_rappel_minutes,
    apprenants: lu.apprenants,
    enseignant: lu.enseignant,
    facultatives: lu.facultatives,
  }
}

/** @param {{ data?: { zone?: unknown } }} corps @returns {string} */
function zoneLue(corps) {
  const zone = corps?.data?.zone
  if (!FUSEAUX.some((fuseau) => fuseau.zone === zone)) throw contratRompu()
  return /** @type {string} */ (zone)
}

export async function lireLesRappelsDeLEcole() {
  return rappelsLus(await api.get(endpoints.reglagesDeLEcole.rappels))
}

/** @param {ReturnType<typeof rappelsLus>} reglages */
export async function reglerLesRappelsDeLEcole(reglages) {
  return rappelsLus(await api.put(endpoints.reglagesDeLEcole.rappels, { ...reglages }))
}

/** @returns {Promise<string>} */
export async function lireLeFuseauDeLEcole() {
  return zoneLue(await api.get(endpoints.reglagesDeLEcole.fuseau))
}

/** @param {string} zone @returns {Promise<string>} */
export async function reglerLeFuseauDeLEcole(zone) {
  return zoneLue(await api.put(endpoints.reglagesDeLEcole.fuseau, { zone }))
}
