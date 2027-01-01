/**
 * #867-b — les constats purs du parcours « créer une session sans quitter la liste » (e2e/fenetre-sessions.mjs), et son
 * pas dans le flux E2E.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { constater } from '../../e2e/page-utilisateurs.mjs'
import { ETAPES_867_B, TAILLES_867, constatsFenetreSessions, resumeFenetreSessions } from '../../e2e/fenetre-sessions.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')

const BON = {
  liste: { boutonsAuDessus: true, aucunFormulaire: true },
  formation: { dialogueNomme: true, fermee: true, annonce: true, dansLaListe: true, sessionPreselectionnee: true },
  fenetre: { dialogueNomme: true, focusDedans: true, listeDerriere: true },
  echap: { ferme: true, focusRendu: true },
  refus: { fenetreOuverte: true, saisieGardee: true, messageSousLeLibelle: true },
  envoi: { posts: 1, fermee: true, annonce: true, voirLaSession: true, enTete: true },
  etats: { sansSession: true, creerPremiere: true, archiveesMasquees: true, erreur: true, reessayerRelit: true },
}

describe('#867-b — les constats du parcours', () => {
  it('1920 et 390, les deux tailles de la recette', () => {
    expect(TAILLES_867.map((t) => [t.nom, t.width])).toEqual([['grand', 1920], ['telephone', 390]])
  })

  it('tout lu comme attendu : VERT, 25 constats', () => {
    const constats = constater(constatsFenetreSessions(), BON)
    expect(constats.every((c) => c.vert)).toBe(true)
    expect(constats).toHaveLength(25)
  })

  it('DEUX POST pour un double clic : ROUGE, avec la valeur lue ; AUCUN POST aussi', () => {
    const deux = constater(constatsFenetreSessions(), { ...BON, envoi: { ...BON.envoi, posts: 2 } })
    expect(deux.filter((c) => !c.vert)).toEqual([expect.objectContaining({ libelle: expect.stringContaining('un POST'), lu: '2' })])
    expect(constater(constatsFenetreSessions(), { ...BON, envoi: { ...BON.envoi, posts: 0 } }).some((c) => !c.vert)).toBe(true)
  })

  it('rien lu (écran d’avant : ni bouton, ni fenêtre) : chaque constat est ROUGE', () => {
    expect(constater(constatsFenetreSessions(), {}).every((c) => !c.vert)).toBe(true)
  })

  it('un formulaire ouvert au chargement, ou le focus non rendu après Échap : ROUGE, et lui seul', () => {
    const ouvert = constater(constatsFenetreSessions(), { ...BON, liste: { ...BON.liste, aucunFormulaire: false } })
    expect(ouvert.filter((c) => !c.vert).map((c) => c.libelle)).toEqual(['aucun formulaire n’est ouvert au chargement'])
    const focus = constater(constatsFenetreSessions(), { ...BON, echap: { ferme: true, focusRendu: false } })
    expect(focus.filter((c) => !c.vert).map((c) => c.libelle)).toEqual(['après Échap, le focus revient à « Nouvelle session »'])
  })
})

describe('#867-b — le résumé', () => {
  it('un échec du parcours est ROUGE avec sa raison ; les captures sont nommées', () => {
    const { markdown, vert } = resumeFenetreSessions([{ taille: 'telephone', echec: 'connexion refusée : x', constats: [] }])
    expect(vert).toBe(false)
    expect(markdown).toContain('### Créer une session sans quitter la liste (#867-b)')
    expect(markdown).toContain('- ROUGE : connexion refusée : x')
    expect(markdown).toContain(`captures/fenetre-sessions/{${ETAPES_867_B.join(',')}}_{grand,telephone}_{clair,sombre}.png`)
  })

  it('aucun résultat : jamais VERT ; tout vert : VERT', () => {
    expect(resumeFenetreSessions([]).vert).toBe(false)
    expect(resumeFenetreSessions([{ taille: 'grand', echec: null, constats: constater(constatsFenetreSessions(), BON) }]).vert).toBe(true)
  })
})

describe('#867-b — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Creer une session sans quitter la liste (#867-b'

  it('joué même si un parcours précédent a rougi, après #867-a et avant le relevé #894', () => {
    const debut = flux.indexOf(NOM)
    expect(debut).toBeGreaterThan(flux.indexOf('- name: Creer une classe sans quitter la liste (#867-a'))
    expect(debut).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    // Le pas se lit jusqu'au suivant (modèle de #871-b).
    const etape = flux.slice(debut, flux.indexOf('- name: ', debut + NOM.length))
    expect(etape).toMatch(/^- name: Creer une session sans quitter la liste \(#867-b[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-fenetre-sessions.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/fenetre-sessions.md')
    expect(flux).toContain('sortie/fenetre-sessions.json')
  })

  it('le parcours ne simule que la lecture de la liste et UN refus de création, rien d’autre', () => {
    const parcours = lire('e2e/parcours-fenetre-sessions.mjs')
    expect(parcours.match(/page\.route\(/g)).toHaveLength(2)
    expect(parcours).toContain('estLaCreation(route.request())')
    expect(parcours).toContain('{ times: 1 }')
    expect(parcours).toContain('estLaListe(route.request())')
    // APRÈS 53210505791 : un motif en « …/training-sessions$ » remplaçait la PAGE /admin/training-sessions elle-même.
    expect(parcours).toContain(String.raw`const API_SESSIONS = /\/api\/(?:v1\/)?training-sessions$/`)
    expect(parcours.match(/page\.route\(estLApi,/g)).toHaveLength(2)
  })
})
