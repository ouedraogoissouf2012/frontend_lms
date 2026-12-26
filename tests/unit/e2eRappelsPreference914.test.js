/**
 * front#914 — les constats purs du parcours E2E « les rappels de séance s'enregistrent sur le serveur, et le lien du
 * courriel attend un clic » (e2e/rappels-preference.mjs), et son pas dans le flux. Sans interrupteur, sans PUT, sans
 * page lue, ou avec une écriture à l'ouverture du lien, rien n'est vert.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CHEMIN_LIEN, CHEMIN_PREFERENCE, LIBELLES, LIEN, PARAMETRES, TOASTS,
  constaterLeLien, constaterLesParametres, resumer, texteDuToast,
} from '../../e2e/rappels-preference.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')

/** Un compte qui coupe ses rappels, tout lu comme il faut. */
const COUPE = Object.freeze({
  interrupteur: true,
  depart: true,
  ouverture: { serveur: true, coche: true },
  geste: { voulu: false, statut: 200, serveur: false, toast: TOASTS.desactives },
  relu: { serveur: false, coche: false },
  navigateur: [],
})
const avec = (modif) => ({ ...COUPE, ...modif })
const verts = (constats) => constats.every((c) => c.vert)

const CLIC_COUPE = Object.freeze({
  bouton: LIEN.desactiver, methode: 'POST', statut: 200, serveur: false, attendu: false,
  titre: LIEN.titreCoupes, titreAttendu: LIEN.titreCoupes,
})
const LIEN_LU = Object.freeze({ pageLue: true, ecrituresALOuverture: [], clics: [CLIC_COUPE] })

describe('les textes recopiés sont ceux du produit', () => {
  it('les libellés de l’interrupteur, par rôle', () => {
    expect(lire('src/components/student/SettingsNotifications.vue')).toContain(`>${LIBELLES.etudiant}<`)
    expect(lire('src/components/teacher/SettingsNotifications.vue')).toContain(`>${LIBELLES.enseignant}<`)
    expect(lire('src/components/admin/SettingsNotifications.vue')).toContain(`>${LIBELLES.coordinateur}<`)
  })
  it('les toasts, les boutons et les titres de la page du lien', () => {
    const rappels = lire('src/composables/useRappelsDeSeance.js')
    expect(rappels).toContain(`'${TOASTS.actives}'`)
    expect(rappels).toContain(`'${TOASTS.desactives}'`)
    const page = lire('src/views/RappelsDesabonnement.vue')
    for (const texte of [LIEN.desactiver, LIEN.reactiver, LIEN.titreCoupes, LIEN.titreReactives]) expect(page).toContain(texte)
  })
  it('les chemins des deux portes et des Paramètres', () => {
    const chemins = lire('src/services/endpointsNotifications.js')
    expect(chemins).toContain(`'${CHEMIN_PREFERENCE}'`)
    expect(chemins).toContain(`\`${CHEMIN_LIEN}\${compte}\``)
    expect(lire('src/router/routes/student.routes.js')).toContain(`path: '${PARAMETRES.etudiant}'`)
    expect(lire('src/router/routes/teacher.routes.js')).toContain(`path: '${PARAMETRES.enseignant}'`)
    expect(lire('src/router/routes/admin.routes.js')).toContain(`path: '${PARAMETRES.coordinateur}'`)
  })
})

describe('constaterLesParametres', () => {
  it('tout lu comme il faut : vert', () => {
    expect(verts(constaterLesParametres(COUPE, LIBELLES.etudiant))).toBe(true)
  })
  it('interrupteur absent (l’ancien libellé) : un seul constat, rouge', () => {
    const constats = constaterLesParametres({ interrupteur: false, depart: true }, LIBELLES.etudiant)
    expect(constats).toHaveLength(1)
    expect(constats[0].vert).toBe(false)
  })
  it('aucun PUT (gardé dans le navigateur) : le geste rougit, le toast et le navigateur aussi', () => {
    const lu = avec({
      geste: { voulu: false, statut: null, serveur: null, toast: null },
      relu: { serveur: true, coche: false },
      navigateur: ['teacherPreferences={"seanceReminders":false}'],
    })
    const constats = constaterLesParametres(lu, LIBELLES.enseignant)
    expect(constats.filter((c) => !c.vert).map((c) => c.libelle)).toEqual([
      expect.stringContaining('le geste part au serveur'),
      expect.stringContaining('le toast dit'),
      expect.stringContaining('après rechargement'),
      expect.stringContaining('navigateur'),
    ])
  })
  it('un interrupteur qui ne montre pas la valeur du serveur à l’ouverture : rouge', () => {
    expect(verts(constaterLesParametres(avec({ ouverture: { serveur: true, coche: false } }), LIBELLES.etudiant))).toBe(false)
  })
  it('un toast annoncé sans la valeur relue : rouge', () => {
    expect(verts(constaterLesParametres(avec({ geste: { ...COUPE.geste, toast: TOASTS.actives } }), LIBELLES.etudiant))).toBe(false)
  })
  it('un navigateur non relevé n’est pas vert', () => {
    expect(verts(constaterLesParametres(avec({ navigateur: null }), LIBELLES.etudiant))).toBe(false)
  })
  it('le toast suit la valeur', () => {
    expect(texteDuToast(true)).toBe(TOASTS.actives)
    expect(texteDuToast(false)).toBe(TOASTS.desactives)
  })
})

describe('constaterLeLien', () => {
  it('page lue, aucune écriture à l’ouverture, clic relu : vert', () => {
    expect(verts(constaterLeLien(LIEN_LU))).toBe(true)
  })
  it('une page qui poste à son ouverture : rouge', () => {
    const constats = constaterLeLien({ ...LIEN_LU, ecrituresALOuverture: ['POST /api/rappels/desabonnement/7'] })
    expect(constats[1].vert).toBe(false)
    expect(constats[1].lu).toContain('POST')
  })
  it('une page absente (404) n’est jamais verte, même sans écriture', () => {
    const constats = constaterLeLien({ pageLue: false, ecrituresALOuverture: [], clics: [] })
    expect(constats.every((c) => !c.vert)).toBe(true)
  })
  it('un clic refusé, ou relu à l’envers : rouge', () => {
    expect(verts(constaterLeLien({ ...LIEN_LU, clics: [{ ...CLIC_COUPE, statut: 403, serveur: null }] }))).toBe(false)
    expect(verts(constaterLeLien({ ...LIEN_LU, clics: [{ ...CLIC_COUPE, serveur: true }] }))).toBe(false)
    expect(verts(constaterLeLien({ ...LIEN_LU, clics: [{ ...CLIC_COUPE, titre: 'Rappels de séance' }] }))).toBe(false)
  })
  it('aucun clic joué : rouge', () => {
    expect(verts(constaterLeLien({ ...LIEN_LU, clics: [] }))).toBe(false)
  })
})

describe('resumer', () => {
  const vert = { qui: 'a', echec: null, constats: [{ libelle: 'x', vert: true, lu: 'y' }] }
  it('tout vert : VERT', () => {
    expect(resumer([vert]).vert).toBe(true)
  })
  it('un échec, un compte sans constat, ou aucun résultat : ROUGE', () => {
    expect(resumer([vert, { qui: 'b', echec: 'connexion refusée', constats: [] }]).vert).toBe(false)
    expect(resumer([{ qui: 'c', echec: null, constats: [] }]).vert).toBe(false)
    expect(resumer([]).vert).toBe(false)
  })
})

describe('#914 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Les rappels de seance enregistres sur le serveur (#914'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés, lien signé exclu', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(flux.indexOf(NOM)).toBeGreaterThan(-1)
    expect(etape).toMatch(/^- name: Les rappels de seance enregistres sur le serveur \(#914[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/rappels-preference.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/rappels-preference-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-rappels-preference.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/jeu-klassci.json" "$PWD/sortie/rappels-preference-prepare.json" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux).toContain('cat sortie/rappels-preference.md')
    expect(flux).toContain('sortie/rappels-preference.json')
    expect(flux).not.toMatch(/^\s+sortie\/rappels-preference-prepare\.json$/m)
  })
})
