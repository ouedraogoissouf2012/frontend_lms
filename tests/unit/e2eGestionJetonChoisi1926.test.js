/**
 * lms_backend#1926 — les constats purs du parcours E2E « la gestion entre avec le jeton de son choix »
 * (e2e/gestion-jeton-choisi.mjs), et son pas dans le flux. Un constat n'est vert que sur ce qui a été LU : le jeton
 * MONTÉ (le dernier reçu par l'espion), jamais celui de l'entrée.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { FAUX_JITSI_ESPION } from '../../e2e/parler-en-salle.mjs'
import {
  PHRASE_GESTION, constater, constatsGestion, lectureDesOutils, lectureDuJeton, resumeGestion,
} from '../../e2e/gestion-jeton-choisi.mjs'

const COCHE = { phrase: PHRASE_GESTION, jeton: 'moderator=true', outils: 'panneau de modération' }
const DECOCHE = { phrase: PHRASE_GESTION, jeton: 'moderator=false', outils: 'aucun outil de modération' }

/** Un jeton au format JWT (entête, charge, signature), le claim `moderator` en chaîne comme le serveur le signe. */
const jeton = (moderateur) => ['entete', Buffer.from(JSON.stringify({ context: { user: { id: '7', moderator: moderateur } } })).toString('base64url'), 'sig'].join('.')

describe('lectureDuJeton', () => {
  it('lit le claim du DERNIER jeton monté', () => {
    expect(lectureDuJeton([jeton('false'), jeton('true')])).toBe('moderator=true')
    expect(lectureDuJeton([jeton('true'), jeton('false')])).toBe('moderator=false')
  })
  it('aucun jeton, ou illisible : jamais un rôle inventé', () => {
    expect(lectureDuJeton([])).toBe('aucun jeton monté')
    expect(lectureDuJeton(undefined)).toBe('aucun jeton monté')
    expect(lectureDuJeton(['pas-un-jeton'])).toBe('jeton illisible')
  })
})

describe('lectureDesOutils', () => {
  it('le panneau, ou aucun outil', () => {
    expect(lectureDesOutils(1)).toBe('panneau de modération')
    expect(lectureDesOutils(0)).toBe('aucun outil de modération')
  })
})

describe('constater', () => {
  it('grand : Captation cochée, modérateur et panneau ; téléphone : décochée, simple participant sans outil', () => {
    expect(constater(constatsGestion('grand'), { ...COCHE, phrase: `Captation … ${PHRASE_GESTION}` }).every((c) => c.vert)).toBe(true)
    expect(constater(constatsGestion('telephone'), DECOCHE).every((c) => c.vert)).toBe(true)
  })

  it('le front d’avant (le jeton de l’entrée, sans nouveau join) : le jeton et les outils rougissent', () => {
    const grand = constater(constatsGestion('grand'), { ...COCHE, jeton: 'moderator=false', outils: 'aucun outil de modération' })
    expect(grand.map((c) => c.vert)).toEqual([true, false, false])
    const telephone = constater(constatsGestion('telephone'), { ...DECOCHE, jeton: 'moderator=true', outils: 'panneau de modération' })
    expect(telephone.map((c) => c.vert)).toEqual([true, false, false])
  })

  it('sans la phrase de la gestion : rouge', () => {
    expect(constater(constatsGestion('grand'), { ...COCHE, phrase: 'Captation' })[0].vert).toBe(false)
  })
})

describe('resumeGestion', () => {
  it('vert seulement si chaque taille est lue et verte', () => {
    const ok = { taille: 'grand', echec: null, constats: constater(constatsGestion('grand'), COCHE) }
    expect(resumeGestion([ok]).vert).toBe(true)
    expect(resumeGestion([ok]).markdown).toContain('(lms_backend#1926)')
    expect(resumeGestion([]).vert).toBe(false)
    expect(resumeGestion([{ ...ok, echec: 'la fenêtre n’a pas paru' }]).vert).toBe(false)
  })
})

describe('l’espion consigne chaque jeton monté', () => {
  it('window.__jetonsJitsi', () => {
    const fenetre = {}
    new Function('window', 'document', FAUX_JITSI_ESPION)(fenetre, { createElement: () => ({ style: {}, remove() {} }) })
    new fenetre.JitsiMeetExternalAPI('visio.test', { parentNode: { appendChild() {} }, jwt: 'a.b.c' })
    new fenetre.JitsiMeetExternalAPI('visio.test', { parentNode: { appendChild() {} }, jwt: 'd.e.f' })
    expect(fenetre.__jetonsJitsi).toEqual(['a.b.c', 'd.e.f'])
  })
})

describe('le pas du flux E2E', () => {
  it('monte la séance, joue le parcours, publie le résumé et les sorties, avant #871-b et le relevé des connexions', () => {
    const flux = readFileSync(resolve(__dirname, '../../.github/workflows/e2e.yml'), 'utf8')
    const pas = 'en_e2e node "$PWD/outils/parcours-gestion-jeton-choisi.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/gestion-jeton-choisi-seance.json" "$PWD/sortie"'
    expect(flux).toContain('en_e2e php "$PWD/mesure/e2e/gestion-jeton-choisi.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/gestion-jeton-choisi-seance.json"')
    expect(flux).toContain(pas)
    expect(flux).toContain('cat sortie/gestion-jeton-choisi.md')
    expect(flux).toContain('sortie/gestion-jeton-choisi.json')
    // #871-b reste le pas qui précède immédiatement le relevé #894 (e2eFicheEtVisio871b) : celui-ci passe avant lui.
    expect(flux.indexOf(pas)).toBeLessThan(flux.indexOf('- name: La fiche de classe et la programmation en visio disent la seance (#871-b'))
    expect(flux.indexOf(pas)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
  })
})
