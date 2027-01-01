/**
 * #913 (F3, lms_backend#1975) — les constats purs du parcours E2E « la fiche de classe de l'apprenant »
 * (e2e/fiche-de-classe.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; une assiduité affichée dans une
 * école KLASSCI, une facultative dans les manques, un lien d'enregistrement vers le mauvais chapitre sont rouges.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CONSTATS, PUCES_D_ASSIDUITE, constater, heureAttendue, resumeFicheDeClasse } from '../../e2e/fiche-de-classe.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const SUIVIE = 'Fiche E2E 913 : séance suivie'
const MANQUEE = 'Fiche E2E 913 : séance manquée'
const EVAL = 'Fiche E2E 913 : évaluation manquée'
const ligne = (puces, plus = {}) => ({ puces, heure: '11:00 – 13:00 GMT+1', facultatif: false, raison: false, ...plus })

const commun = () => ({
  lien: true, adresse: '/student/classes/77', reponse: { statut: 200, lecteur: 'apprenant', periode: null },
  titre: 'Fiche de classe E2E 913', fuseau: 'Heures affichées : heure de Cotonou (GMT+1)', periodeAffichee: false,
  largeur: { document: 390, fenetre: 390 },
})

/** L'écran attendu de l'école LMS, aux deux tailles (les gestes de chaque taille compris). */
const LMS = () => ({
  ...commun(),
  lignes: {
    suivie: ligne(['Suivie', 'Enregistrement disponible']),
    manquee: ligne(['Manquée', 'Enregistrement disponible']),
    non_diffusee: ligne(['Suivie', 'Non diffusé'], { raison: true }),
    facultative: ligne(['Non suivie'], { facultatif: true }),
    a_venir: ligne(['À venir']),
    eval_manquee: ligne(['Manquée']),
    eval_a_venir: ligne(['À venir']),
  },
  serveur: {
    suivie: { statut: 'terminee', assiduite: 'suivie', enregistrement: 'disponible', ouvert: false },
    manquee: { statut: 'terminee', assiduite: 'manquee', enregistrement: 'disponible', ouvert: false },
    non_diffusee: { statut: 'terminee', assiduite: 'suivie', enregistrement: 'non_diffuse', ouvert: null },
    facultative: { statut: 'terminee', assiduite: 'non_suivie', enregistrement: null, ouvert: null },
    a_venir: { statut: 'a_venir', assiduite: null, enregistrement: null, ouvert: null },
  },
  manques: [MANQUEE, EVAL],
  manquesGenres: ['seance', 'evaluation'],
  pucesDesSeances: ['Suivie'],
  enregistrement: { adresse: '/student/lessons/5?chapitre=9', chapitre: 'Enregistrement E2E 913 : séance manquée' },
  ouvert: { serveur: true, geste: 'Revoir l’enregistrement' },
  ficheDeSeance: { adresse: '/seances/41', titre: true },
  attendu: {
    id: 77, libelle: 'Fiche de classe E2E 913', decalage: 'GMT+1', heureAVenir: '11:00 – 13:00', manques: [MANQUEE, EVAL], evaluationManquee: EVAL,
    adresseManquee: '/student/lessons/5?chapitre=9', chapitreManquee: 'Enregistrement E2E 913 : séance manquée',
    adresseAVenir: '/seances/41', adresseSuivie: '/student/lessons/5?chapitre=9', chapitreSuivie: 'Enregistrement E2E 913 : séance manquée',
  },
})

const KLASSCI = () => ({
  ...commun(),
  adresse: '/student/classes/9101', titre: '6e A', fuseau: 'Heures affichées : heure d’Abidjan (GMT)',
  lignes: { passee: ligne(['Terminée']), a_venir: ligne(['À venir'], { heure: '10:00 – 12:00 GMT' }), eval_manquee: ligne(['Manquée']) },
  serveur: { passee: { statut: 'terminee', assiduite: null, enregistrement: null, ouvert: null } },
  manques: ['Fiche K E2E 913 : évaluation manquée'],
  manquesGenres: ['evaluation'],
  pucesDesSeances: ['Terminée', 'À venir'],
  attendu: { id: 9101, libelle: '6e A', decalage: 'GMT', heureAVenir: '10:00 – 12:00', evaluationManquee: 'Fiche K E2E 913 : évaluation manquée' },
})

const rouges = (lu) => lu.filter((c) => !c.vert).map((c) => c.libelle)
const libelle = (ou) => CONSTATS.find((c) => c.ou === ou).libelle

describe('#913 F3 — les constats du parcours', () => {
  it('l’écran attendu : tout est vert, dans chaque volet et à chaque taille', () => {
    for (const taille of ['grand', 'telephone']) {
      expect(rouges(constater('lms', taille, LMS()))).toEqual([])
      expect(rouges(constater('klassci', taille, KLASSCI()))).toEqual([])
    }
    expect(constater('lms', 'grand', LMS())).toHaveLength(8)
    expect(constater('lms', 'telephone', LMS())).toHaveLength(9)
    expect(constater('klassci', 'grand', KLASSCI())).toHaveLength(7)
    expect(constater('klassci', 'telephone', KLASSCI())).toHaveLength(8)
  })

  it('l’écran de dev (aucune « Mes classes ») : chaque constat est rouge', () => {
    const avant = { lien: false, attendu: { id: 77 } }
    for (const [volet, taille] of [['lms', 'grand'], ['lms', 'telephone'], ['klassci', 'grand'], ['klassci', 'telephone']]) {
      expect(constater(volet, taille, avant).every((c) => !c.vert)).toBe(true)
    }
  })

  it('rien de lu n’est jamais vert, et le dit', () => {
    const vide = constater('lms', 'telephone', {})
    expect(vide.every((c) => !c.vert)).toBe(true)
    expect(vide.every((c) => c.lu === 'rien de lu')).toBe(true)
  })

  it('une facultative dans les manques, ou l’ordre inversé : rouge', () => {
    expect(rouges(constater('lms', 'grand', { ...LMS(), manques: [MANQUEE, 'Fiche E2E 913 : permanence facultative', EVAL] }))).toEqual([libelle('manques')])
    expect(rouges(constater('lms', 'grand', { ...LMS(), manques: [EVAL, MANQUEE] }))).toEqual([libelle('manques')])
  })

  it('l’enregistrement ouvert sur le PREMIER chapitre, ou sans le chapitre demandé : rouge', () => {
    const premier = { ...LMS(), enregistrement: { adresse: '/student/lessons/5?chapitre=9', chapitre: 'Introduction E2E 913 : séance manquée' } }
    expect(rouges(constater('lms', 'grand', premier))).toEqual([libelle('enregistrement')])
    const sansChapitre = { ...LMS(), enregistrement: { adresse: '/student/lessons/5', chapitre: 'Enregistrement E2E 913 : séance manquée' } }
    expect(rouges(constater('lms', 'grand', sansChapitre))).toEqual([libelle('enregistrement')])
    expect(rouges(constater('lms', 'grand', { ...LMS(), ouvert: { serveur: true, geste: 'Voir l’enregistrement' } }))).toEqual([libelle('ouvert')])
  })

  it('un statut de l’écran qui contredit le serveur, ou un serveur qui ne rend pas le jeu : rouge', () => {
    const l = LMS()
    expect(rouges(constater('lms', 'grand', { ...l, lignes: { ...l.lignes, facultative: ligne(['Manquée'], { facultatif: true }) } }))).toEqual([libelle('statuts')])
    expect(rouges(constater('lms', 'grand', { ...l, lignes: { ...l.lignes, non_diffusee: ligne(['Suivie', 'Non diffusé']) } }))).toEqual([libelle('statuts')])
    expect(rouges(constater('lms', 'grand', { ...l, serveur: { ...l.serveur, non_diffusee: { ...l.serveur.non_diffusee, enregistrement: 'disponible' } } }))).toEqual([libelle('statuts')])
  })

  it('école KLASSCI : une assiduité affichée, une période, une séance dans les manques : rouge', () => {
    for (const p of PUCES_D_ASSIDUITE) {
      expect(rouges(constater('klassci', 'grand', { ...KLASSCI(), pucesDesSeances: ['Terminée', p] }))).toEqual([libelle('sansAssiduite')])
    }
    expect(rouges(constater('klassci', 'grand', { ...KLASSCI(), periodeAffichee: true }))).toEqual([libelle('sansPeriode')])
    expect(rouges(constater('klassci', 'grand', { ...KLASSCI(), manquesGenres: ['seance', 'evaluation'] }))).toEqual([libelle('manquesEvaluations')])
  })

  it('l’heure de l’école, calculée dans son fuseau ; un défilement de côté au téléphone : rouge', () => {
    expect(heureAttendue('2027-01-20T10:00:00Z', '2027-01-20T12:00:00Z', 'Africa/Lagos')).toBe('11:00 – 13:00')
    expect(heureAttendue('2027-01-20T10:00:00Z', '2027-01-20T12:00:00Z', 'Africa/Abidjan')).toBe('10:00 – 12:00')
    expect(rouges(constater('lms', 'grand', { ...LMS(), fuseau: 'Heures affichées : heure d’Abidjan (GMT)' }))).toEqual([libelle('entete')])
    expect(rouges(constater('klassci', 'telephone', { ...KLASSCI(), largeur: { document: 412, fenetre: 390 } }))).toEqual([libelle('largeur')])
  })

  it('le résumé : un échec de parcours, ou aucun résultat, est rouge', () => {
    const vert = resumeFicheDeClasse([{ qui: 'École LMS — grand', constats: constater('lms', 'grand', LMS()) }])
    expect(vert.vert).toBe(true)
    expect(vert.markdown).toContain('Verdict : VERT')
    const echec = resumeFicheDeClasse([{ qui: 'École LMS — grand', echec: 'connexion refusée', constats: constater('lms', 'grand', LMS()) }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : connexion refusée')
    expect(resumeFicheDeClasse([]).vert).toBe(false)
  })
})

describe('#913 F3 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: La fiche de classe de l apprenant, deux volets (#913 F3'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 (qui reste le dernier parcours)', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // Un pas peut suivre avant le relevé (#871-d) ; le pas se lit jusqu'au suivant (modèle de #871-b et #913).
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    expect(suivant).toBeLessThanOrEqual(releve)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: La fiche de classe de l apprenant, deux volets \(#913 F3[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/fiche-de-classe.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/jeu-klassci.json" "$PWD/sortie/fiche-de-classe-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-fiche-de-classe.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/jeu-klassci.json" "$PWD/sortie/fiche-de-classe-prepare.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/fiche-de-classe.md')
    expect(flux).toContain('sortie/fiche-de-classe.json')
  })
})
