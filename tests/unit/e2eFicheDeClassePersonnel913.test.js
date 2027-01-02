/**
 * #913 (F5a, lms_backend#1983) — les constats purs du parcours E2E « l'onglet Programme de la fiche de classe, vue du
 * personnel » (e2e/fiche-de-classe-personnel.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; un
 * pourcentage, une ligne de collègue sous « Mes séances », un chiffre de collègue montré à l'enseignant, une présence
 * affichée dans une école KLASSCI, un lien d'apprenant sont rouges.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ATTENDUS, CONSTATS, constater, resumeFicheDuPersonnel } from '../../e2e/fiche-de-classe-personnel.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const ligne = (chiffres, plus = {}) => ({ titre: 't', chiffres, reserve: false, geste: null, ...plus })

const SIENNE = ['1 présent sur 4', ATTENDUS.ouverture]
const A_VENIR = [`${ATTENDUS.rappels} : lun. 4 janv. à 00:00 · ${ATTENDUS.coupes}`]
const ABSENTS = ['Bakary Absent E2E ouvert le lun. 28 déc.', 'Chantal Absente E2E pas encore ouvert', 'Drissa Excusé E2E · absence justifiée pas encore ouvert']
const SERVEUR = (collegue) => ({
  sienne: { presents: 1, absents: [{}, {}, {}], ouvert_par: 2 },
  evSienne: { rendus: 2, a_corriger: 1, moyenne_sur_20: 14 },
  collegue,
})

const formateur = () => ({
  onglet: true, reponse: { statut: 200, lecteur: 'formateur' },
  attendu: { lecteur: 'formateur', sienne: 11, evSienne: 21 },
  serveur: SERVEUR(null),
  lignes: {
    sienne: ligne(SIENNE, { geste: { texte: 'Fiche de séance', href: '/seances/11' } }),
    collegue: null,
    aVenir: ligne(A_VENIR, { geste: { texte: 'Fiche de séance', href: '/seances/13' } }),
    evSienne: ligne(ATTENDUS.copies, { geste: { texte: 'Corriger (1)', href: '/teacher/evaluations/21/corrections' } }),
    evCollegue: null,
  },
  absents: ABSENTS,
  portee: { boutons: ['Mes séances', 'Toute la classe'], presse: 'Mes séances' },
  liens: ['/seances/11', '/seances/13', '/teacher/evaluations/21/corrections'],
  pourcent: false,
  classe: { collegue: ligne([], { reserve: true }), evCollegue: ligne([], { reserve: true }), presse: 'Toute la classe' },
  largeur: { document: 390, fenetre: 390 }, debordePage: false,
})

const gestion = () => ({
  onglet: true, reponse: { statut: 200, lecteur: 'gestion' },
  attendu: { lecteur: 'gestion', sienne: 11, evSienne: 21 },
  serveur: SERVEUR({ presents: 1 }),
  lignes: {
    sienne: ligne(SIENNE, { geste: { texte: 'Fiche de séance', href: '/seances/11' } }),
    collegue: ligne(['1 présent sur 4'], { geste: { texte: 'Fiche de séance', href: '/seances/12' } }),
    aVenir: ligne(A_VENIR),
    evSienne: ligne(ATTENDUS.copies),
    evCollegue: ligne(['0 copie rendue sur 4']),
  },
  absents: ABSENTS,
  portee: { boutons: [], presse: null },
  liens: ['/seances/11', '/seances/12'],
  pourcent: false,
  largeur: { document: 390, fenetre: 390 }, debordePage: false,
})

const klassci = () => ({
  onglet: true, reponse: { statut: 200, lecteur: 'formateur' },
  attendu: { lecteur: 'formateur' },
  serveur: { passee: { effectif: 3, connectes: null, presents: null, absents: null, ouvert_par: null } },
  lignes: { passee: ligne([]) },
  portee: { boutons: ['Mes séances', 'Toute la classe'], presse: 'Mes séances' },
  liens: [], pourcent: false,
  largeur: { document: 390, fenetre: 390 }, debordePage: false,
})

const rouges = (qui, taille, lu) => constater(qui, taille, lu).filter((c) => !c.vert).map((c) => c.libelle)

describe('#913 F5a — les constats du parcours du personnel', () => {
  it('l’écran attendu, pour chacun des trois comptes et aux deux tailles : tout est vert', () => {
    for (const taille of ['grand', 'telephone']) {
      expect(rouges('lms-formateur', taille, formateur())).toEqual([])
      expect(rouges('lms-gestion', taille, gestion())).toEqual([])
      expect(rouges('klassci-formateur', taille, klassci())).toEqual([])
    }
    // Chaque compte a ses constats : aucun n'est vide.
    expect(constater('lms-formateur', 'grand', formateur()).length).toBeGreaterThanOrEqual(10)
    expect(constater('klassci-formateur', 'telephone', klassci()).length).toBe(4)
  })

  it('rien de lu n’est jamais vert', () => {
    for (const qui of ['lms-formateur', 'lms-gestion', 'klassci-formateur']) {
      for (const taille of ['grand', 'telephone']) {
        const c = constater(qui, taille, {})
        expect(c.length).toBeGreaterThan(0)
        expect(c.every((x) => !x.vert)).toBe(true)
      }
    }
  })

  it('aucun onglet, ou une autre réponse que 200 : rouge', () => {
    expect(rouges('lms-formateur', 'grand', { ...formateur(), onglet: false })).toContain('La fiche de classe offre l’onglet « Programme » au personnel')
    expect(rouges('lms-gestion', 'grand', { ...gestion(), reponse: { statut: 403, lecteur: null } }).length).toBeGreaterThan(1)
  })

  it('un pourcentage de présence, une ligne de collègue sous « Mes séances », un lien d’apprenant : rouge', () => {
    expect(rouges('lms-formateur', 'grand', { ...formateur(), pourcent: true })).toEqual(['La présence de la séance terminée, en nombres et sans pourcentage'])
    const avecCollegue = formateur()
    avecCollegue.lignes.collegue = ligne([])
    expect(rouges('lms-formateur', 'grand', avecCollegue)).toEqual(['« Mes séances » par défaut : les lignes du collègue n’y sont pas'])
    expect(rouges('lms-formateur', 'grand', { ...formateur(), liens: ['/student/lessons/3?chapitre=4'] })).toEqual(['Les gestes de l’enseignant : corriger ses copies, ouvrir sa fiche de séance'])
  })

  it('un chiffre de collègue montré à l’enseignant, ou caché à la gestion : rouge', () => {
    const montre = formateur()
    montre.classe.collegue = ligne(['1 présent sur 4'], { reserve: false })
    expect(rouges('lms-formateur', 'grand', montre)).toEqual(['« Toute la classe » : les lignes du collègue, sans leurs chiffres'])
    const cache = gestion()
    cache.lignes.collegue = ligne([], { reserve: true })
    expect(rouges('lms-gestion', 'grand', cache)).toEqual(['La gestion voit toute la classe, chiffres compris, sans choix de portée'])
    expect(rouges('lms-formateur', 'grand', { ...formateur(), serveur: SERVEUR({ presents: 1 }) })).toEqual(['Les chiffres du serveur sont ceux du jeu'])
  })

  it('les absents : un nom manquant, une ouverture ou une justification oubliée : rouge', () => {
    const titre = 'La liste des absents se déplie : qui a ouvert l’enregistrement'
    expect(rouges('lms-formateur', 'grand', { ...formateur(), absents: ABSENTS.slice(0, 2) })).toEqual([titre])
    expect(rouges('lms-formateur', 'grand', { ...formateur(), absents: [ABSENTS[1], ABSENTS[1], ABSENTS[2]] })).toEqual([titre])
    expect(rouges('lms-formateur', 'grand', { ...formateur(), absents: [ABSENTS[0], ABSENTS[1], 'Drissa Excusé E2E pas encore ouvert'] })).toEqual([titre])
  })

  it('école KLASSCI : une présence affichée ou rendue par le serveur : rouge', () => {
    const titre = 'École KLASSCI : ses chiffres, sans aucune présence ni « 0 % »'
    expect(rouges('klassci-formateur', 'grand', { ...klassci(), lignes: { passee: ligne(['0 présent sur 3']) } })).toEqual([titre])
    expect(rouges('klassci-formateur', 'grand', { ...klassci(), serveur: { passee: { presents: 0, absents: [] } } })).toEqual([titre])
    expect(rouges('klassci-formateur', 'grand', { ...klassci(), pourcent: true })).toEqual([titre])
    expect(rouges('klassci-formateur', 'grand', { ...klassci(), serveur: { passee: null } })).toEqual([titre])
  })

  it('à 390, un défilement de côté : rouge', () => {
    expect(rouges('lms-gestion', 'telephone', { ...gestion(), largeur: { document: 520, fenetre: 390 } })).toEqual(['À 390 px, aucun défilement de côté'])
    // La page défile dans `.content-area` (DashboardLayout) : un débordement là est rouge, même document à 390 (#870).
    expect(rouges('lms-formateur', 'telephone', { ...formateur(), debordePage: true })).toEqual(['À 390 px, aucun défilement de côté'])
    expect(rouges('klassci-formateur', 'telephone', { ...klassci(), debordePage: undefined })).toEqual(['À 390 px, aucun défilement de côté'])
  })

  it('chaque constat dit ce qu’il attend', () => {
    for (const c of CONSTATS) {
      expect(c.libelle).toBeTruthy()
      expect(c.attendu).toBeTruthy()
      expect(c.qui.length).toBeGreaterThan(0)
    }
  })

  it('le résumé : ROUGE sans résultat, sur un échec ou un constat rouge ; VERT sinon', () => {
    expect(resumeFicheDuPersonnel([]).vert).toBe(false)
    const vert = [{ qui: 'École LMS — enseignant — grand', echec: null, constats: constater('lms-formateur', 'grand', formateur()) }]
    expect(resumeFicheDuPersonnel(vert).vert).toBe(true)
    expect(resumeFicheDuPersonnel([{ ...vert[0], echec: 'x' }]).vert).toBe(false)
    expect(resumeFicheDuPersonnel([{ qui: 'x', echec: null, constats: constater('lms-formateur', 'grand', {}) }]).markdown).toContain('ROUGE')
  })
})

describe('#913 F5a — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: L onglet Programme de la fiche de classe, personnel (#913 F5a'

  it('joué même si un parcours précédent a rougi, juste avant le relevé #894 (qui reste le dernier parcours)', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    expect(suivant).toBe(releve)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: L onglet Programme de la fiche de classe, personnel \(#913 F5a[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/fiche-de-classe-personnel.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/jeu-klassci.json" "$PWD/sortie/fiche-personnel-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-fiche-de-classe-personnel.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/jeu-klassci.json" "$PWD/sortie/fiche-personnel-prepare.json" "$PWD/sortie"')
    expect(flux).toContain('cat sortie/fiche-personnel.md')
    expect(flux).toContain('sortie/fiche-personnel.json')
    expect(flux).toContain('sortie/fiche-personnel-prepare.json')
  })

  it('le jeu refuse la production et ne rejoue pas une base déjà jouée', () => {
    const jeu = lire('e2e/fiche-de-classe-personnel.php')
    expect(jeu).toContain("if (app()->environment('production'))")
    expect(jeu).toContain('déjà montée : base déjà jouée')
  })
})
