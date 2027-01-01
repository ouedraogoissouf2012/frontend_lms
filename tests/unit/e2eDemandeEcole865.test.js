// @vitest-environment node
/**
 * #865 — les verdicts PURS ajoutés au parcours E2E de /ouvrir-une-ecole (e2e/ouvrir-une-ecole.mjs, point (e)) : chacun
 * vu VERT sur la mesure de la page attendue et ROUGE sur celle de la page de #847 (titre « Ouvrir une école », code
 * d'école en facultatif, ancien exemple, aucun conseil avant l'envoi) ou sur un défaut précis ; puis le câblage du
 * parcours et son pas dans le flux E2E.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ATTENDU_865, CHAMPS_FACULTATIFS, REPONSE_422, TELEPHONE_422, controlerLaCharge, controlerLaDemande, saisieValide,
} from '../../e2e/ouvrir-une-ecole.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const TITRE = 'Demander un espace pour mon école'
const CONSEIL = 'Rien reçu ? Regardez dans les courriers indésirables avant de refaire une demande.'

// La page attendue, telle que le parcours la lit avant l'envoi.
const ATTENDUE = Object.freeze({
  titres: [TITRE],
  facultatifs: { expanded: 'false', zoneCachee: true, libelle: 'Ajouter un téléphone (facultatif)', champs: ['telephone_demandeur'] },
  exemple: 'Par exemple : BTS informatique, deux classes de première année…',
  textes: [{ texte: 'Comment ça se passe' }, { texte: CONSEIL }],
})
// La page de #847, celle de dev avant #865.
const PAGE_847 = Object.freeze({
  titres: ['Ouvrir une école'],
  facultatifs: { expanded: 'false', zoneCachee: true, libelle: "Ajouter un téléphone ou un code d'école (facultatif)", champs: ['telephone_demandeur', 'slug_souhaite'] },
  exemple: 'Par exemple : Licence informatique et BTS gestion, en ligne',
  textes: [{ texte: 'Comment ça se passe' }],
})

describe('#865 — ce que le parcours attend', () => {
  it('les textes de la recette, écrits en clair, figés', () => {
    expect(ATTENDU_865).toEqual({ titre: TITRE, bouton: 'Ajouter un téléphone (facultatif)', exemple: ATTENDUE.exemple, conseil: CONSEIL })
    expect(Object.isFrozen(ATTENDU_865)).toBe(true)
    expect(CHAMPS_FACULTATIFS).toEqual(['telephone_demandeur'])
  })

  it('la 422 simulée accuse le téléphone, avec un numéro que le client laisse partir (40 caractères au plus)', () => {
    expect(REPONSE_422.errors).toEqual({ telephone_demandeur: ['Ce numéro de téléphone est refusé.'] })
    expect([...TELEPHONE_422].length).toBeLessThanOrEqual(40)
  })
})

describe('#865 — (e) avant l’envoi', () => {
  it('VERT : la page attendue', () => {
    expect(controlerLaDemande(ATTENDUE)).toBeNull()
  })

  it('ROUGE : la page de #847, sur chacun des cinq points', () => {
    const defaut = controlerLaDemande(PAGE_847)
    expect(defaut).toMatch(/titre visible : « Ouvrir une école »/)
    expect(defaut).toMatch(/bouton : « Ajouter un téléphone ou un code d'école \(facultatif\) »/)
    expect(defaut).toMatch(/champs facultatifs : telephone_demandeur, slug_souhaite/)
    expect(defaut).toMatch(/exemple des formations : « Par exemple : Licence/)
    expect(defaut).toMatch(/pas de conseil sur les courriers indésirables/)
  })

  it('ROUGE : deux titres visibles, aucun titre, aucun bouton, aucun exemple, le conseil noyé dans un autre texte', () => {
    expect(controlerLaDemande({ ...ATTENDUE, titres: [TITRE, TITRE] })).toMatch(/titre visible/)
    expect(controlerLaDemande({ ...ATTENDUE, titres: [] })).toMatch(/titre visible : aucun/)
    expect(controlerLaDemande({ ...ATTENDUE, facultatifs: null })).toMatch(/aucun bouton aria-expanded/)
    expect(controlerLaDemande({ ...ATTENDUE, exemple: null })).toMatch(/exemple des formations : « aucun »/)
    expect(controlerLaDemande({ ...ATTENDUE, textes: [{ texte: `${CONSEIL} Autre chose.` }] })).toMatch(/pas de conseil/)
  })
})

describe('#865 — (e) le corps du vrai POST', () => {
  const saisie = saisieValide('clair')

  it('VERT : les seuls champs saisis, valeur pour valeur', () => {
    expect(controlerLaCharge({ ...saisie }, saisie)).toBeNull()
  })

  it('ROUGE : slug_souhaite renvoyé, un champ manquant ou changé, aucun POST lu', () => {
    expect(controlerLaCharge({ ...saisie, slug_souhaite: 'institut-superieur' }, saisie)).toMatch(/clés envoyées : .*slug_souhaite/)
    const sansFormations = { ...saisie }
    delete sansFormations.usage_prevu
    expect(controlerLaCharge(sansFormations, saisie)).toMatch(/clés envoyées/)
    expect(controlerLaCharge({ ...saisie, nom_ecole: 'Autre' }, saisie)).toMatch(/nom_ecole : « Autre »/)
    expect(controlerLaCharge(null, saisie)).toBe('aucune demande POST lue')
    expect(controlerLaCharge([], saisie)).toBe('aucune demande POST lue')
  })
})

describe('#865 — le parcours et son pas dans le flux E2E', () => {
  it('le parcours juge (e) avant l’envoi, relit le corps du POST, et accuse le téléphone dans la 422', () => {
    const parcours = lire('e2e/parcours-ouvrir-une-ecole.mjs')
    expect(parcours).toContain("if (etat !== 'envoyee') noter(")
    expect(parcours).toContain('controlerLaDemande(mesure)')
    expect(parcours).toContain('controlerLaCharge(corps, saisie)')
    expect(parcours).toContain("controlerLesErreurs(mesure, ['telephone_demandeur']")
    expect(parcours).not.toContain('slug_souhaite')
  })

  it('joué même si un parcours précédent a rougi, avant le relevé #894', () => {
    const flux = lire('.github/workflows/e2e.yml')
    const NOM = '- name: Demander un espace pour mon école, maquette Proposition 2 (#847, #865'
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // Le pas se lit jusqu'au suivant (modèle de #913).
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: Demander un espace pour mon école, maquette Proposition 2 \(#847, #865[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-ouvrir-une-ecole.mjs" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/ouvrir-une-ecole.md')
    expect(flux).toContain('sortie/ouvrir-une-ecole.json')
  })
})
