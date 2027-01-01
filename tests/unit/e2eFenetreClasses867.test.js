/**
 * #867-a — les constats purs du parcours « créer une classe sans quitter la liste » (e2e/fenetre-classes.mjs), et son
 * pas dans le flux E2E.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { constater } from '../../e2e/page-utilisateurs.mjs'
import { ETAPES_867, TAILLES_867, constatsFenetre, groupesDansLOrdre, resumeFenetre } from '../../e2e/fenetre-classes.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')

const BON = {
  liste: { boutonAuDessus: true },
  fenetre: { dialogueNomme: true, focusDedans: true, listeDerriere: true },
  echap: { ferme: true, focusRendu: true },
  refus: { fenetreOuverte: true, saisieGardee: true, messageSousLeCode: true },
  envoi: { posts: 1, fermee: true, annonce: true, voirLaClasse: true, dansLaListe: true },
  codes: { ordre: true, aucunFormulaire: true },
  etats: { aucunResultat: true, effacer: true, sansClasse: true, creerPremiere: true, erreur: true, reessayerRelit: true },
}

describe('#867-a — les constats du parcours', () => {
  it('1920 et 390, les deux tailles de la recette', () => {
    expect(TAILLES_867.map((t) => [t.nom, t.width])).toEqual([['grand', 1920], ['telephone', 390]])
  })

  it('tout lu comme attendu : VERT', () => {
    const constats = constater(constatsFenetre(), BON)
    expect(constats.every((c) => c.vert)).toBe(true)
    expect(constats).toHaveLength(22)
  })

  it('DEUX POST pour un double clic : ROUGE, avec la valeur lue', () => {
    const constats = constater(constatsFenetre(), { ...BON, envoi: { ...BON.envoi, posts: 2 } })
    expect(constats.filter((c) => !c.vert)).toEqual([expect.objectContaining({ libelle: expect.stringContaining('un POST'), lu: '2' })])
  })

  it('AUCUN POST (la fenêtre n’envoie rien) : ROUGE aussi', () => {
    expect(constater(constatsFenetre(), { ...BON, envoi: { ...BON.envoi, posts: 0 } }).some((c) => !c.vert)).toBe(true)
  })

  it('rien lu (écran d’avant : ni bouton, ni fenêtre) : chaque constat est ROUGE', () => {
    expect(constater(constatsFenetre(), {}).every((c) => !c.vert)).toBe(true)
  })

  it('le focus non rendu après Échap est ROUGE', () => {
    const constats = constater(constatsFenetre(), { ...BON, echap: { ferme: true, focusRendu: false } })
    expect(constats.filter((c) => !c.vert).map((c) => c.libelle)).toEqual(['après Échap, le focus revient à « Nouvelle classe »'])
  })
})

describe('#867-a — l’ordre de l’écran des codes (en-tête, filtres, liste)', () => {
  const b = (y, height = 20) => ({ x: 0, y, width: 100, height })

  it('en-tête au-dessus des filtres, filtres au-dessus de la liste : vrai, même bouton à droite du titre', () => {
    expect(groupesDansLOrdre([[b(10, 40), b(55), b(12, 36)], [b(100)], [b(160)]])).toBe(true)
  })

  it('un formulaire ou des filtres AVANT l’en-tête, ou la liste avant les filtres : faux', () => {
    expect(groupesDansLOrdre([[b(10), b(200)], [b(100)], [b(160)]])).toBe(false)
    expect(groupesDansLOrdre([[b(10)], [b(160)], [b(100)]])).toBe(false)
  })

  it('une boîte absente ou vide : faux (rien n’a été trouvé)', () => {
    expect(groupesDansLOrdre([[b(10), null], [b(100)], [b(160)]])).toBe(false)
    expect(groupesDansLOrdre([[b(10)], [{ x: 0, y: 100, width: 0, height: 0 }]])).toBe(false)
    expect(groupesDansLOrdre([[b(10)]])).toBe(false)
  })
})

describe('#867-a — le résumé', () => {
  it('un échec du parcours est ROUGE avec sa raison ; les captures sont nommées', () => {
    const { markdown, vert } = resumeFenetre([{ taille: 'grand', echec: 'connexion refusée : x', constats: [] }])
    expect(vert).toBe(false)
    expect(markdown).toContain('- ROUGE : connexion refusée : x')
    expect(markdown).toContain(`{${ETAPES_867.join(',')}}_{grand,telephone}_{clair,sombre}.png`)
  })

  it('aucun résultat : jamais VERT', () => {
    expect(resumeFenetre([]).vert).toBe(false)
  })
})

describe('#867-a — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Creer une classe sans quitter la liste (#867-a'

  it('joué même si un parcours précédent a rougi, avant le relevé #894', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // Un pas peut suivre avant le relevé ; le pas se lit jusqu'au suivant (modèle de #871-b).
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: Creer une classe sans quitter la liste \(#867-a[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-fenetre-classes.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/fenetre-classes.md')
    expect(flux).toContain('sortie/fenetre-classes.json')
  })

  it('le parcours simule SEULEMENT la lecture de la liste des classes locales, jamais le POST', () => {
    const parcours = lire('e2e/parcours-fenetre-classes.mjs')
    expect(parcours).toContain("requete.method() === 'GET'")
    expect(parcours.match(/page\.route\(/g)).toHaveLength(1)
    expect(parcours).toContain("!new URL(requete.url()).pathname.includes('/proxy/')")
  })
})
