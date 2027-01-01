// @vitest-environment node
/**
 * #865 T53 (recette du 22/12, décision du user du 01/01/2027) — l'indicatif du téléphone de /ouvrir-une-ecole, module
 * PUR src/utils/indicatifsPays.js : TOUS les pays, +225 par défaut, la recherche, la composition du numéro envoyé sans
 * doubler un préfixe saisi.
 *
 * La table des indicatifs est recopiée de libphonenumber-js (dépendance de DÉVELOPPEMENT seulement, version figée) :
 * le test la compare pays par pays à la bibliothèque, pour qu'une mise à jour qui change un indicatif rougisse ici
 * au lieu de partir en silence. Les textes attendus sont écrits EN CLAIR.
 */
import { getCountries, getCountryCallingCode } from 'libphonenumber-js/min'
import metadata from 'libphonenumber-js/metadata.min.json'
import { describe, expect, it } from 'vitest'
import {
  INDICATIFS, PAYS_PAR_DEFAUT, PAYS_PRINCIPAL, composerTelephone, lireIndicatif, listeDesPays, paysDuNumero,
  rechercherPays, remplacerIndicatif,
} from '@/utils/indicatifsPays'

describe('#865 T53 — la table : tous les pays, recopiée de libphonenumber-js', () => {
  it('les mêmes pays, le même indicatif, pays par pays', () => {
    const attendu = Object.fromEntries(getCountries().map((c) => [c, getCountryCallingCode(c)]))
    expect(Object.keys(attendu).length).toBeGreaterThanOrEqual(240)
    expect(INDICATIFS).toEqual(attendu)
    expect(Object.isFrozen(INDICATIFS)).toBe(true)
  })

  it('le pays principal de chaque indicatif partagé (+1 : États-Unis, +7 : Russie…) est celui de la bibliothèque', () => {
    const partages = Object.entries(metadata.country_calling_codes).filter(([, pays]) => pays.length > 1)
    expect(PAYS_PRINCIPAL).toEqual(Object.fromEntries(partages.map(([code, pays]) => [code, pays[0]])))
  })

  it('+225 par défaut : la Côte d’Ivoire', () => {
    expect(PAYS_PAR_DEFAUT).toBe('CI')
    expect(INDICATIFS.CI).toBe('225')
  })
})

describe('#865 T53 — la liste, nommée en français et triée', () => {
  const liste = listeDesPays()

  it('chaque pays : son code, son nom français, son indicatif ; dans l’ordre alphabétique français', () => {
    expect(liste).toHaveLength(Object.keys(INDICATIFS).length)
    expect(liste.find((p) => p.code === 'CI')).toEqual({ code: 'CI', nom: 'Côte d’Ivoire', indicatif: '225' })
    expect(liste.find((p) => p.code === 'BF')).toEqual({ code: 'BF', nom: 'Burkina Faso', indicatif: '226' })
    const noms = liste.map((p) => p.nom)
    expect(noms).toEqual([...noms].sort(new Intl.Collator('fr').compare))
    expect(noms[0]).toBe('Afghanistan')
  })

  it('un nom introuvable retombe sur le code du pays, jamais sur un vide', () => {
    expect(listeDesPays('fr', () => undefined).find((p) => p.code === 'CI').nom).toBe('CI')
  })
})

describe('#865 T53 — la recherche', () => {
  const liste = listeDesPays()
  const codes = (requete) => rechercherPays(liste, requete).map((p) => p.code)

  it('par le nom, sans accents ni apostrophe, en minuscules ou non', () => {
    expect(codes('burk')).toEqual(['BF'])
    expect(codes('cote d ivoire')).toEqual(['CI'])
    expect(codes("Côte d'Ivoire")).toEqual(['CI'])
    expect(codes('SÉNÉGAL')).toEqual(['SN'])
  })

  it('par l’indicatif, avec ou sans « + » ou « 00 » ; par le code du pays', () => {
    expect(codes('+226')).toEqual(['BF'])
    expect(codes('00225')).toEqual(['CI'])
    expect(codes('225')).toEqual(['CI'])
    expect(codes('22')).toEqual(expect.arrayContaining(['CI', 'BF', 'ML', 'SN', 'TG', 'BJ', 'NE', 'GN', 'MR', 'GM']))
    expect(codes('ci')).toContain('CI')
  })

  it('vide : tous les pays ; rien qui corresponde : aucun', () => {
    expect(rechercherPays(liste, '   ')).toHaveLength(liste.length)
    expect(codes('zzzz')).toEqual([])
  })
})

describe('#865 T53 — le numéro envoyé : l’indicatif devant, jamais doublé', () => {
  it('lireIndicatif : un indicatif connu après « + » ou « 00 », sinon rien', () => {
    expect(lireIndicatif('+225 07 00 00 00 00')).toEqual({ indicatif: '225', reste: ' 07 00 00 00 00' })
    expect(lireIndicatif('002250700000000')).toEqual({ indicatif: '225', reste: '0700000000' })
    expect(lireIndicatif('+1 212 555 0100')).toEqual({ indicatif: '1', reste: ' 212 555 0100' })
    expect(lireIndicatif('07 00 00 00 00')).toBeNull()
    expect(lireIndicatif('+999 1')).toBeNull()
    expect(lireIndicatif('')).toBeNull()
  })

  it('composerTelephone : le pays choisi devant un numéro national', () => {
    expect(composerTelephone('CI', '07 00 00 00 00')).toBe('+225 07 00 00 00 00')
    expect(composerTelephone('BF', '  70 00 00 00 ')).toBe('+226 70 00 00 00')
    expect(composerTelephone(undefined, '07 00 00 00 00')).toBe('+225 07 00 00 00 00')
    expect(composerTelephone('XX', '07 00 00 00 00')).toBe('+225 07 00 00 00 00')
  })

  it('composerTelephone : un préfixe saisi n’est pas doublé ; « 00 » devient « + »', () => {
    expect(composerTelephone('CI', '+225 07 00 00 00 00')).toBe('+225 07 00 00 00 00')
    expect(composerTelephone('CI', '00225 07 00 00 00 00')).toBe('+225 07 00 00 00 00')
    expect(composerTelephone('CI', '+33 6 12 34 56 78')).toBe('+33 6 12 34 56 78')
    expect(composerTelephone('CI', '+999 12')).toBe('+999 12')
  })

  it('composerTelephone : rien de saisi, rien envoyé', () => {
    expect(composerTelephone('CI', '')).toBe('')
    expect(composerTelephone('CI', '   ')).toBe('')
    expect(composerTelephone('CI', undefined)).toBe('')
  })

  it('paysDuNumero : le bouton suit un indicatif saisi, sans quitter un pays qui partage cet indicatif', () => {
    expect(paysDuNumero('+33 6 12', 'CI')).toBe('FR')
    expect(paysDuNumero('00226 70', 'CI')).toBe('BF')
    expect(paysDuNumero('+1 514 555', 'CA')).toBe('CA')
    expect(paysDuNumero('+1 212 555', 'CI')).toBe('US')
    expect(paysDuNumero('07 00 00', 'BF')).toBeNull()
  })

  it('remplacerIndicatif : choisir un pays remplace l’indicatif saisi, et seulement lui', () => {
    expect(remplacerIndicatif('+33 6 12 34 56 78', 'CI')).toBe('+225 6 12 34 56 78')
    expect(remplacerIndicatif('0033 6 12', 'BF')).toBe('+226 6 12')
    expect(remplacerIndicatif('07 00 00 00 00', 'BF')).toBe('07 00 00 00 00')
  })
})
