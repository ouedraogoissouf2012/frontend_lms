/**
 * #784 — les cinq dates d'une période et leur ordre (ADR-711-04), jugés AVANT l'envoi comme le serveur les juge
 * (DatesOrdonneesDeLaPeriode.php) : chaque date est comparée à la PRÉCÉDENTE RENSEIGNÉE, l'égalité est permise, une date
 * vide est ignorée. Comparer à la seule voisine laisserait passer `opens > starts` dès que `closes` est vide.
 *
 * Le serveur rend chaque date en `YYYY-MM-DD` (PeriodeEnVue, toDateString), comme un champ `type="date"` : l'ordre de
 * ces chaînes est celui des jours. Une seule source pour créer (#784) et modifier (#658) une période.
 */

/**
 * Les cinq dates, dans l'ordre chronologique, et leur libellé à l'écran. #785 : chacune dit de quoi elle parle
 * (« Début » : début de quoi ?). L'issue écrivait « certificat » ; #820 (D4) a fixé « attestation » partout.
 */
export const DATES_DE_PERIODE = Object.freeze([
  ['enrollment_opens_at', 'Ouverture des inscriptions'],
  ['enrollment_closes_at', 'Clôture des inscriptions'],
  ['starts_on', 'Début'], // FALSIFICATION 785 (a retirer)
  ['ends_on', 'Fin'], // FALSIFICATION 785 (a retirer)
  ['certificate_available_at', 'Mise à disposition de l\'attestation'],
])

/** Comment chaque date se nomme dans une phrase. */
const NOMS = Object.freeze({
  enrollment_opens_at: 'l\'ouverture des inscriptions',
  enrollment_closes_at: 'la clôture des inscriptions',
  starts_on: 'le début des cours',
  ends_on: 'la fin des cours',
  certificate_available_at: 'l\'attestation',
})

export const REGLE_DES_DATES = 'Les dates se suivent dans cet ordre : ouverture des inscriptions, clôture des inscriptions, '
  + 'début des cours, fin des cours, attestation. Une date peut rester vide ; deux dates peuvent tomber le même jour.'

const CLES = DATES_DE_PERIODE.map(([cle]) => cle)
const renseignee = (valeur) => typeof valeur === 'string' && valeur !== ''
const capitale = (texte) => texte.charAt(0).toUpperCase() + texte.slice(1)

/**
 * La date renseignée la plus proche AVANT `cle`, ou null.
 * @returns {{ cle: string, valeur: string } | null}
 */
function precedenteRenseignee(valeurs, cle) {
  for (let i = CLES.indexOf(cle) - 1; i >= 0; i--) {
    const valeur = valeurs?.[CLES[i]]
    if (renseignee(valeur)) return { cle: CLES[i], valeur }
  }

  return null
}

/**
 * Ce qui ne va pas dans l'ordre des dates, sous le champ fautif.
 * @param {Record<string, string|null|undefined>} valeurs les dates, par clé du serveur
 * @returns {Record<string, string>} un message par date qui précède la précédente renseignée ; {} si tout va
 */
export function defautsDesDates(valeurs) {
  const defauts = {}
  for (const cle of CLES) {
    const valeur = valeurs?.[cle]
    if (!renseignee(valeur)) continue
    const precedente = precedenteRenseignee(valeurs, cle)
    if (precedente && valeur < precedente.valeur) {
      defauts[cle] = `${capitale(NOMS[cle])} ne peut pas précéder ${NOMS[precedente.cle]}.`
    }
  }

  return defauts
}

/** La borne `min` du calendrier de `cle` : la date précédente renseignée, ou ''. */
export function borneMin(valeurs, cle) {
  return precedenteRenseignee(valeurs, cle)?.valeur ?? ''
}
