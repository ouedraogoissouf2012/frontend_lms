/**
 * lms_backend#1936 (R4) — les constats purs du parcours E2E « la carte des rappels de l'école »
 * (e2e/rappels-ecole.mjs), leurs textes recopiés du produit, et le pas dans le flux. Sans carte, sans PUT relu, sans
 * rechargement relu, ou avec une écriture du coordinateur, rien n'est vert.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  BOUTON, CHEMIN_FUSEAU, CHEMIN_RAPPELS, CHOIX, DEPART, ENVOI_ATTENDU, PARAMETRES, TOAST_ENREGISTRES,
  constaterLAdmin, constaterLaConsultation, resumer,
} from '../../e2e/rappels-ecole.mjs'
import { endpoints } from '@/services/endpoints'
import { TEXTES_REGLAGES } from '@/composables/useReglagesDeLEcole'
import { apercuDesEnvois } from '@/utils/apercuDesRappels'
import { FUSEAUX } from '@/constants/rappelsDeLEcole'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const verts = (constats) => constats.length > 0 && constats.every((c) => c.vert)

const OUVERTURE = Object.freeze({ carte: true, serveur: DEPART, ecran: DEPART, desactives: false, bouton: true, debordement: 0 })
const RELU = Object.freeze({ ...OUVERTURE, serveur: CHOIX, ecran: CHOIX })
const GESTE = Object.freeze({
  apercu: `Aperçu des envois ${ENVOI_ATTENDU}`,
  rappels: { statut: 200, relu: { premier: CHOIX.premier, second: CHOIX.second } },
  fuseau: { statut: 200, relu: CHOIX.zone },
  toast: TOAST_ENREGISTRES,
})
const ADMIN = Object.freeze({ attendu: DEPART, ouverture: OUVERTURE, geste: GESTE, relu: RELU })
const CONSULTATION = Object.freeze({
  attendu: CHOIX, ouverture: { ...RELU, desactives: true, bouton: false }, ecritures: [],
})

describe('constaterLAdmin', () => {
  it('tout lu comme il faut : vert, du départ au rechargement', () => {
    expect(verts(constaterLAdmin(ADMIN))).toBe(true)
  })
  it('à la seconde taille, la relecture du choix suffit', () => {
    expect(verts(constaterLAdmin({ attendu: CHOIX, ouverture: RELU }))).toBe(true)
  })
  it('une carte absente n’est jamais verte', () => {
    expect(verts(constaterLAdmin({ ...ADMIN, ouverture: { carte: false } }))).toBe(false)
  })
  it.each([
    ['le serveur ne lit pas le départ', { ouverture: { ...OUVERTURE, serveur: CHOIX } }],
    ['les listes ne disent pas le serveur', { ouverture: { ...OUVERTURE, ecran: { ...DEPART, zone: 'Africa/Lagos' } } }],
    ['des champs désactivés', { ouverture: { ...OUVERTURE, desactives: null } }],
    ['pas de bouton', { ouverture: { ...OUVERTURE, bouton: false } }],
    ['l’écran déborde', { ouverture: { ...OUVERTURE, debordement: 12 } }],
    ['un PUT refusé', { geste: { ...GESTE, rappels: { statut: 403, relu: null } } }],
    ['un fuseau relu à l’ancienne valeur', { geste: { ...GESTE, fuseau: { statut: 200, relu: 'Africa/Abidjan' } } }],
    ['aucun toast', { geste: { ...GESTE, toast: null } }],
    ['un aperçu muet', { geste: { ...GESTE, apercu: 'Aperçu des envois' } }],
    ['le rechargement relit l’ancien réglage', { relu: { ...RELU, serveur: DEPART } }],
    ['la carte absente au rechargement', { relu: { carte: false } }],
  ])('%s : rouge', (_cas, changement) => {
    expect(verts(constaterLAdmin({ ...ADMIN, ...changement }))).toBe(false)
  })
})

describe('constaterLaConsultation', () => {
  it('le coordinateur lit le choix de son admin, champs désactivés, sans bouton, sans écriture : vert', () => {
    expect(verts(constaterLaConsultation(CONSULTATION))).toBe(true)
  })
  it.each([
    ['des champs réglables', { ouverture: { ...CONSULTATION.ouverture, desactives: false } }],
    ['un bouton offert', { ouverture: { ...CONSULTATION.ouverture, bouton: true } }],
    ['une écriture partie', { ecritures: ['PUT /api/lms/ecole/fuseau'] }],
    ['des écritures non relevées', { ecritures: null }],
    ['l’ancien réglage lu', { ouverture: { ...CONSULTATION.ouverture, serveur: DEPART, ecran: DEPART } }],
  ])('%s : rouge', (_cas, changement) => {
    expect(verts(constaterLaConsultation({ ...CONSULTATION, ...changement }))).toBe(false)
  })
})

describe('resumer', () => {
  const vert = { qui: 'a', echec: null, constats: [{ libelle: 'x', vert: true, lu: 'y' }] }
  it('tout vert : VERT ; un échec, un compte sans constat, ou aucun résultat : ROUGE', () => {
    expect(resumer([vert]).vert).toBe(true)
    expect(resumer([vert, { qui: 'b', echec: 'connexion refusée', constats: [] }]).vert).toBe(false)
    expect(resumer([{ qui: 'c', echec: null, constats: [] }]).vert).toBe(false)
    expect(resumer([]).vert).toBe(false)
  })
})

describe('les textes recopiés du produit', () => {
  it('chemins, toast, bouton et aperçu : ceux du produit', () => {
    expect(endpoints.reglagesDeLEcole.rappels).toBe(CHEMIN_RAPPELS)
    expect(endpoints.reglagesDeLEcole.fuseau).toBe(CHEMIN_FUSEAU)
    expect(TEXTES_REGLAGES.enregistres).toBe(TOAST_ENREGISTRES)
    expect(lire('src/components/admin/SettingsRappelsDeLEcole.vue')).toContain(`${BOUTON}\n`)
    const gmt1 = FUSEAUX.find((f) => f.zone === CHOIX.zone).heure
    const saisie = {
      actifs: true, premier_rappel_minutes: CHOIX.premier, second_rappel_minutes: CHOIX.second,
      apprenants: true, enseignant: true, facultatives: true,
    }
    expect(apercuDesEnvois(saisie, gmt1).envois[0]).toBe(ENVOI_ATTENDU)
    expect(lire('src/router/routes/admin.routes.js')).toContain(`path: '${PARAMETRES}'`)
  })
})

describe('lms_backend#1936 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: La carte des rappels de l ecole (lms_backend#1936, chromium, sous e2e)'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(flux.indexOf(NOM)).toBeGreaterThan(-1)
    expect(etape).toMatch(/^- name: La carte des rappels de l ecole[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/rappels-ecole.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/jeu-klassci.json" "$PWD/sortie/rappels-ecole-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-rappels-ecole.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/jeu-klassci.json" "$PWD/sortie/rappels-ecole-prepare.json" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux).toContain('cat sortie/rappels-ecole.md')
    expect(flux).toContain('sortie/rappels-ecole.json')
  })
})
