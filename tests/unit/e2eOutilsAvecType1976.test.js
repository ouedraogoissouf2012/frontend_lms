/**
 * lms_backend#1976 (E01, étape 3) : le serveur EXIGE le type d'établissement d'une demande d'ouverture. Les outils E2E
 * qui déposent une demande par l'API doivent donc le porter, sinon :
 * - e2e/ecole-lms.ps1 (le montage de l'école de TOUT le parcours E2E) reçoit une 422 et la CI E2E s'arrête ;
 * - e2e/parcours-demandes.mjs ne peut plus déposer B, la demande SANS type qui prouve « Non renseigné ».
 *
 * B reste sans type : c'est une demande ANTÉRIEURE (déposée avant le 01/01/2027, en mode tolérant), l'état réel des
 * demandes anciennes en production. Elle est donc posée en base par e2e/demande-anterieure.php, depuis les champs de
 * e2e/demandes.mjs (source unique), et non plus par l'API.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEMANDES } from '../../e2e/demandes.mjs'

const lire = (chemin) => readFileSync(resolve(process.cwd(), chemin), 'utf8')
const TYPES = ['universite_ou_grande_ecole', 'superieur_prive', 'lycee_ou_college', 'centre_de_formation_professionnelle', 'autre']

describe('#1976 — le montage de l’école E2E dépose une demande AVEC son type', () => {
  it('l’étape « 1 demande » de ecole-lms.ps1 porte un type de la liste', () => {
    const ps = lire('e2e/ecole-lms.ps1')
    const debut = ps.indexOf("Appeler '1 demande' 'POST' '/school-requests'")
    expect(debut).toBeGreaterThan(-1)
    const bloc = ps.slice(debut, ps.indexOf('-Attendus 201', debut))
    const type = bloc.match(/type_etablissement\s*=\s*'([a-z_]+)'/)?.[1]
    expect(TYPES).toContain(type)
    expect(bloc).not.toMatch(/type_etablissement_precision/)
  })
})

describe('#1976 — la demande B, sans type, est une demande ANTÉRIEURE posée en base', () => {
  it('B reste sans type ; A en porte un', () => {
    expect(DEMANDES.B).not.toHaveProperty('type_etablissement')
    expect(TYPES).toContain(DEMANDES.A.type_etablissement)
  })

  it('le parcours dépose A par l’API, jamais B', () => {
    const parcours = lire('e2e/parcours-demandes.mjs')
    expect(parcours).toMatch(/await deposer\(DEMANDES\.A\)/)
    expect(parcours).not.toMatch(/deposer\(DEMANDES\.B\)/)
  })

  it('le pas E2E exporte B depuis demandes.mjs et la pose en base AVANT le parcours', () => {
    const flux = lire('.github/workflows/e2e.yml')
    const debut = flux.indexOf("- name: Demandes d'ouverture (#779")
    expect(debut).toBeGreaterThan(-1)
    const etape = flux.slice(debut, flux.indexOf('- name: ', debut + 10))
    const exporter = etape.indexOf('DEMANDES.B')
    const poser = etape.indexOf('en_e2e php "$PWD/mesure/e2e/demande-anterieure.php" "$PWD/back" "$PWD/sortie/demande-anterieure.json"')
    const parcourir = etape.indexOf('parcours-demandes.mjs')
    expect(exporter).toBeGreaterThan(-1)
    expect(poser).toBeGreaterThan(exporter)
    expect(parcourir).toBeGreaterThan(poser)
    expect(etape).toContain('sortie/demande-anterieure.json')
  })

  it('demande-anterieure.php refuse la production et une demande qui porte un type', () => {
    const php = lire('e2e/demande-anterieure.php')
    expect(php).toMatch(/environment\('production'\)/)
    expect(php).toMatch(/type_etablissement/)
    expect(php).toMatch(/SchoolRegistrationRequest/)
    expect(php).toMatch(/exit\(1\)/)
  })
})
