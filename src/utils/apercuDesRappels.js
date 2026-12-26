/**
 * L'aperçu des envois de la carte « Rappels de séance » (lms_backend#1936, R4) : une fonction PURE de la saisie du
 * formulaire, pour une séance d'exemple. Elle ne lit ni le serveur ni l'horloge, et n'envoie rien : elle montre à
 * l'admin, avant d'enregistrer, quand partiraient les courriels.
 *
 * L'heure de la séance est celle de l'école, dans son fuseau : les envois se calculent donc en heure de l'école, et le
 * fuseau ne change que le nom de cette heure. Les calculs passent par les accesseurs UTC, pour ne jamais dépendre du
 * fuseau du navigateur.
 */

const JOURS = Object.freeze(['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'])
const MOIS = Object.freeze([
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
])

/** La séance d'exemple : le jeudi 21 janvier 2027 à 10:00, heure de l'école. */
export const SEANCE_D_EXEMPLE = Object.freeze({ debut: Date.UTC(2027, 0, 21, 10, 0) })

export const TEXTES_APERCU = Object.freeze({
  desactives: 'Rappels désactivés pour toute l’école : aucun courriel ne part.',
  sansDestinataire: 'Aucun destinataire coché : aucun courriel ne part.',
  sansRappel: 'Aucun rappel choisi : aucun courriel ne part.',
  avecFacultatives: 'Les séances facultatives sont incluses.',
  sansFacultatives: 'Les séances facultatives ne reçoivent aucun rappel.',
})

const deuxChiffres = (n) => String(n).padStart(2, '0')

/** « jeudi 21 janvier à 10:00 » ; « 1er » pour le premier du mois. */
export function dateDeLApercu(instant) {
  const d = new Date(instant)
  const jour = d.getUTCDate()
  return `${JOURS[d.getUTCDay()]} ${jour === 1 ? '1er' : jour} ${MOIS[d.getUTCMonth()]}`
    + ` à ${deuxChiffres(d.getUTCHours())}:${deuxChiffres(d.getUTCMinutes())}`
}

/**
 * @param {{ actifs: boolean, premier_rappel_minutes: number, second_rappel_minutes: number, apprenants: boolean,
 *   enseignant: boolean, facultatives: boolean }} saisie
 * @param {string} heure le nom de l'heure de l'école (« heure d’Abidjan (GMT) »)
 * @param {{ debut: number }} [seance]
 * @returns {{ aucun: ?string, envois: string[], destinataires: string, facultatives: string }}
 */
export function apercuDesEnvois(saisie, heure, seance = SEANCE_D_EXEMPLE) {
  const vide = (aucun) => ({ aucun, envois: [], destinataires: '', facultatives: '' })
  if (!saisie.actifs) return vide(TEXTES_APERCU.desactives)
  const qui = [saisie.apprenants && 'aux apprenants', saisie.enseignant && 'à l’enseignant'].filter(Boolean)
  if (qui.length === 0) return vide(TEXTES_APERCU.sansDestinataire)
  const delais = [saisie.premier_rappel_minutes, saisie.second_rappel_minutes]
    .filter((minutes) => minutes > 0)
    .sort((a, b) => b - a)
  if (delais.length === 0) return vide(TEXTES_APERCU.sansRappel)
  return {
    aucun: null,
    envois: delais.map((minutes) => `Le ${dateDeLApercu(seance.debut - minutes * 60000)}, ${heure}`),
    destinataires: `Envoyé ${qui.join(' et ')}, sauf aux personnes qui ont coupé leurs rappels.`,
    facultatives: saisie.facultatives ? TEXTES_APERCU.avecFacultatives : TEXTES_APERCU.sansFacultatives,
  }
}
