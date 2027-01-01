/**
 * #865 T53 (recette du 22/12, décision du user du 01/01/2027) — l'indicatif du téléphone de /ouvrir-une-ecole : TOUS
 * les pays, avec recherche, « +225 » (Côte d'Ivoire) par défaut. Module PUR (aucune dépendance à Vue ni au réseau),
 * testé dans tests/unit/indicatifsPays865.test.js.
 *
 * La table recopie les indicatifs E.164 de libphonenumber-js (métadonnées « min »), dépendance de DÉVELOPPEMENT à
 * version figée : le test la compare pays par pays à la bibliothèque, qui n'entre donc pas dans le paquet servi
 * (≈ 3 Ko ici contre ≈ 80 Ko de métadonnées). Les noms des pays viennent du navigateur (Intl.DisplayNames), en
 * français : aucune liste de noms à tenir à jour.
 *
 * Le numéro envoyé : l'indicatif du pays choisi, une espace, le numéro tel que saisi. Un indicatif déjà saisi après
 * « + » ou « 00 » n'est jamais doublé (« 00 » devient « + ») ; c'est lui qui compte, et le bouton le suit. Le serveur
 * (StoreSchoolRegistrationRequest) n'accepte que 40 caractères : la règle du client compte donc l'indicatif.
 */

export const PAYS_PAR_DEFAUT = 'CI'

/** Code ISO 3166-1 du pays → son indicatif, sans « + » (245 pays et territoires). */
export const INDICATIFS = Object.freeze({
  AC: '247', AD: '376', AE: '971', AF: '93', AG: '1', AI: '1', AL: '355', AM: '374', AO: '244', AR: '54',
  AS: '1', AT: '43', AU: '61', AW: '297', AX: '358', AZ: '994', BA: '387', BB: '1', BD: '880', BE: '32',
  BF: '226', BG: '359', BH: '973', BI: '257', BJ: '229', BL: '590', BM: '1', BN: '673', BO: '591', BQ: '599',
  BR: '55', BS: '1', BT: '975', BW: '267', BY: '375', BZ: '501', CA: '1', CC: '61', CD: '243', CF: '236',
  CG: '242', CH: '41', CI: '225', CK: '682', CL: '56', CM: '237', CN: '86', CO: '57', CR: '506', CU: '53',
  CV: '238', CW: '599', CX: '61', CY: '357', CZ: '420', DE: '49', DJ: '253', DK: '45', DM: '1', DO: '1',
  DZ: '213', EC: '593', EE: '372', EG: '20', EH: '212', ER: '291', ES: '34', ET: '251', FI: '358', FJ: '679',
  FK: '500', FM: '691', FO: '298', FR: '33', GA: '241', GB: '44', GD: '1', GE: '995', GF: '594', GG: '44',
  GH: '233', GI: '350', GL: '299', GM: '220', GN: '224', GP: '590', GQ: '240', GR: '30', GT: '502', GU: '1',
  GW: '245', GY: '592', HK: '852', HN: '504', HR: '385', HT: '509', HU: '36', ID: '62', IE: '353', IL: '972',
  IM: '44', IN: '91', IO: '246', IQ: '964', IR: '98', IS: '354', IT: '39', JE: '44', JM: '1', JO: '962',
  JP: '81', KE: '254', KG: '996', KH: '855', KI: '686', KM: '269', KN: '1', KP: '850', KR: '82', KW: '965',
  KY: '1', KZ: '7', LA: '856', LB: '961', LC: '1', LI: '423', LK: '94', LR: '231', LS: '266', LT: '370',
  LU: '352', LV: '371', LY: '218', MA: '212', MC: '377', MD: '373', ME: '382', MF: '590', MG: '261', MH: '692',
  MK: '389', ML: '223', MM: '95', MN: '976', MO: '853', MP: '1', MQ: '596', MR: '222', MS: '1', MT: '356',
  MU: '230', MV: '960', MW: '265', MX: '52', MY: '60', MZ: '258', NA: '264', NC: '687', NE: '227', NF: '672',
  NG: '234', NI: '505', NL: '31', NO: '47', NP: '977', NR: '674', NU: '683', NZ: '64', OM: '968', PA: '507',
  PE: '51', PF: '689', PG: '675', PH: '63', PK: '92', PL: '48', PM: '508', PR: '1', PS: '970', PT: '351',
  PW: '680', PY: '595', QA: '974', RE: '262', RO: '40', RS: '381', RU: '7', RW: '250', SA: '966', SB: '677',
  SC: '248', SD: '249', SE: '46', SG: '65', SH: '290', SI: '386', SJ: '47', SK: '421', SL: '232', SM: '378',
  SN: '221', SO: '252', SR: '597', SS: '211', ST: '239', SV: '503', SX: '1', SY: '963', SZ: '268', TA: '290',
  TC: '1', TD: '235', TG: '228', TH: '66', TJ: '992', TK: '690', TL: '670', TM: '993', TN: '216', TO: '676',
  TR: '90', TT: '1', TV: '688', TW: '886', TZ: '255', UA: '380', UG: '256', US: '1', UY: '598', UZ: '998',
  VA: '39', VC: '1', VE: '58', VG: '1', VI: '1', VN: '84', VU: '678', WF: '681', WS: '685', XK: '383',
  YE: '967', YT: '262', ZA: '27', ZM: '260', ZW: '263',
})

/** Le pays retenu quand un indicatif partagé est saisi (« +1 » : les États-Unis), celui de libphonenumber-js. */
export const PAYS_PRINCIPAL = Object.freeze({
  1: 'US', 7: 'RU', 39: 'IT', 44: 'GB', 47: 'NO', 61: 'AU', 212: 'MA', 262: 'RE', 290: 'SH', 358: 'FI', 590: 'GP', 599: 'CW',
})

const CONNUS = new Set(Object.values(INDICATIFS))

/**
 * Les pays, nommés dans la langue donnée et triés dans son ordre alphabétique. Un nom introuvable retombe sur le code.
 * @param {string} [langue]
 * @param {(code: string) => string|undefined} [nommer] le nom d'un code ; par défaut Intl.DisplayNames
 * @returns {{ code: string, nom: string, indicatif: string }[]}
 */
export function listeDesPays(langue = 'fr', nommer = nommeurParDefaut(langue)) {
  const ordre = new Intl.Collator(langue).compare
  return Object.entries(INDICATIFS)
    .map(([code, indicatif]) => ({ code, nom: nommer(code) || code, indicatif }))
    .sort((a, b) => ordre(a.nom, b.nom))
}

function nommeurParDefaut(langue) {
  try {
    const noms = new Intl.DisplayNames([langue], { type: 'region' })
    return (code) => noms.of(code)
  } catch {
    return () => undefined
  }
}

/** Minuscules, sans accents ; apostrophes, tirets et blancs ramenés à une espace. */
export function normaliser(texte) {
  return String(texte ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s'’`-]+/g, ' ')
    .trim()
}

/**
 * Les pays qui répondent à la recherche : par l'indicatif quand elle n'est faite que de chiffres (« + » ou « 00 »
 * devant admis), sinon par le nom ou le code du pays. Vide : tous.
 */
export function rechercherPays(liste, requete) {
  const brute = String(requete ?? '').replace(/\s+/g, '')
  if (!brute) return liste
  const chiffres = /^(?:\+|00)?(\d+)$/.exec(brute)
  if (chiffres) return liste.filter((p) => p.indicatif.startsWith(chiffres[1]))
  const cherche = normaliser(requete)
  return liste.filter((p) => p.code.toLowerCase() === cherche || normaliser(p.nom).includes(cherche))
}

/**
 * L'indicatif connu saisi en tête du numéro, après « + » ou « 00 », et ce qui le suit (tel quel). Les indicatifs
 * E.164 ne sont jamais le début l'un de l'autre : le premier qui correspond est le seul.
 * @returns {null|{ indicatif: string, reste: string }}
 */
export function lireIndicatif(saisie) {
  const texte = String(saisie ?? '').trim()
  const marque = texte.startsWith('+') ? '+' : texte.startsWith('00') ? '00' : ''
  if (!marque) return null
  const chiffres = /^\d{1,3}/.exec(texte.slice(marque.length))?.[0] ?? ''
  for (let n = 1; n <= chiffres.length; n++) {
    const indicatif = chiffres.slice(0, n)
    if (CONNUS.has(indicatif)) return { indicatif, reste: texte.slice(marque.length + n) }
  }
  return null
}

/** Le numéro envoyé. Rien de saisi : rien (le champ facultatif ne part pas). */
export function composerTelephone(pays, saisie) {
  const texte = String(saisie ?? '').trim()
  if (!texte) return ''
  const saisi = lireIndicatif(texte)
  if (saisi) return `+${saisi.indicatif}${saisi.reste}`
  if (texte.startsWith('+')) return texte
  return `+${INDICATIFS[pays] ?? INDICATIFS[PAYS_PAR_DEFAUT]} ${texte}`
}

/** Le pays que le bouton doit dire quand un indicatif est saisi ; le pays actuel s'il partage cet indicatif. */
export function paysDuNumero(saisie, paysActuel) {
  const saisi = lireIndicatif(saisie)
  if (!saisi) return null
  if (INDICATIFS[paysActuel] === saisi.indicatif) return paysActuel
  return PAYS_PRINCIPAL[saisi.indicatif] ?? Object.keys(INDICATIFS).find((code) => INDICATIFS[code] === saisi.indicatif)
}

/** Choisir un pays remplace l'indicatif saisi en tête du numéro, et seulement lui. */
export function remplacerIndicatif(saisie, pays) {
  const saisi = lireIndicatif(saisie)
  return saisi ? `+${INDICATIFS[pays]}${saisi.reste}` : String(saisie ?? '')
}
