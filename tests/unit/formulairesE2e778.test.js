// @vitest-environment node
/**
 * #778 : la mesure E2E de la largeur des formulaires (e2e/formulaires.mjs) — son inventaire et son verdict.
 * La mesure dans la page (mesurerLesFormulaires) n'est jugeable qu'au rendu réel : jsdom ne calcule aucune largeur.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { ECRANS, TAILLES, cheminConcret, nomDeCapture, resumeMarkdown, verdictDeMesure } from '../../e2e/formulaires.mjs'

const RACINE = resolve(__dirname, '../..')
const ROUTES = readdirSync(resolve(RACINE, 'src/router/routes')).map((f) => readFileSync(resolve(RACINE, 'src/router/routes', f), 'utf8')).join('\n')

const mesure = (champs = {}) => ({ formulaire: 'form.f', largeurPx: 1600, part: 100, bornes: [], champs: [], ...champs })

describe('#778 — inventaire des écrans mesurés', () => {
  it('des identifiants uniques, donc des captures qui ne s’écrasent pas', () => {
    const ids = ECRANS.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('chaque chemin est une route du routeur (un écran renommé fait rougir ici, pas en silence)', () => {
    // `:classe` est le paramètre `:id` de la route ; une route à motif s'écrit `:id(\\d+)` dans le routeur.
    const absents = ECRANS.map((e) => e.chemin.replace(/:classe\b/, ':id'))
      .filter((c) => !ROUTES.includes(`'${c}'`) && !ROUTES.includes(`'${c.replace(':id', ':id(\\\\d+)')}'`))
    expect(absents).toEqual([])
  })

  it('un écran non testé dit pourquoi', () => {
    expect(ECRANS.filter((e) => 'nonTeste' in e).every((e) => e.nonTeste.length > 20)).toBe(true)
  })

  it('deux tailles : grand écran et téléphone ; une capture par écran et par taille', () => {
    expect(TAILLES.map((t) => [t.nom, t.width])).toEqual([['grand', 1920], ['telephone', 390]])
    expect(nomDeCapture({ id: 'connexion' }, TAILLES[1])).toBe('formulaires/connexion_telephone.png')
  })

  it('le chemin concret prend la classe du jeu, et rien d’inventé', () => {
    expect(cheminConcret({ chemin: '/classes/local/:classe' }, { classes: [12] })).toBe('/classes/local/12')
    expect(cheminConcret({ chemin: '/classes/local/:classe' }, { classes: [] })).toBeNull()
    expect(cheminConcret({ chemin: '/login' }, {})).toBe('/login')
  })
})

describe('#778 — verdict d’une mesure', () => {
  it('VERT sans borne ; la part de la page n’est pas jugée (rembourrage d’une carte)', () => {
    expect(verdictDeMesure({}, [mesure({ part: 86 })])).toEqual({ verdict: 'VERT', defaut: null })
  })

  it('ROUGE sur une borne d’un ancêtre ou d’un champ, avec la mesure', () => {
    const v = verdictDeMesure({}, [mesure({
      bornes: [{ element: 'div.carte', maxWidth: '448px', limitePx: 448, placePx: 1888 }],
      champs: [{ element: 'input.capacite-saisie', maxWidth: '10rem', limitePx: 160, placePx: 400 }],
    })])
    expect(v.verdict).toBe('ROUGE')
    expect(v.defaut).toContain('div.carte borné à 448px (max-width: 448px) sur 1888px')
    expect(v.defaut).toContain('champ input.capacite-saisie borné à 160px')
  })

  it('aucun formulaire visible : ROUGE, sauf écran facultatif (NON TESTÉ, raison écrite)', () => {
    expect(verdictDeMesure({}, []).verdict).toBe('ROUGE')
    expect(verdictDeMesure({ facultatif: 'si une absence existe' }, [])).toEqual({ verdict: 'NON TESTÉ', defaut: 'aucun formulaire affiché (si une absence existe)' })
  })

  it('le résumé compte les verdicts et garde une ligne par mesure', () => {
    const md = resumeMarkdown([
      { ecran: 'connexion', taille: 'grand', verdict: 'VERT', parts: '100', capture: 'formulaires/connexion_grand.png' },
      { ecran: 'activation', taille: 'grand', verdict: 'NON TESTÉ', defaut: 'jeton' },
    ])
    expect(md).toContain('1 VERT, 0 ROUGE, 1 NON TESTÉ')
    expect(md.split('\n').filter((l) => l.startsWith('| connexion') || l.startsWith('| activation'))).toHaveLength(2)
  })

  it('un geste contourné (bouton couvert au téléphone) est dit dans le résumé, même quand l’écran est VERT', () => {
    const md = resumeMarkdown([
      { ecran: 'enseignant-forum', taille: 'telephone', verdict: 'VERT', parts: '100', remarque: 'bouton « Nouvelle discussion » couvert par nav.bottom-nav : ouvert par événement' },
    ])
    expect(md).toContain('remarque : bouton « Nouvelle discussion » couvert par nav.bottom-nav : ouvert par événement')
  })
})
