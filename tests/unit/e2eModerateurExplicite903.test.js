/**
 * #903 — les constats purs du parcours E2E « le coordinateur modère sans enregistrer » (e2e/moderateur-explicite.mjs),
 * et son pas dans le flux. Un constat n'est vert que sur ce qui a été LU : un bouton « Enregistrer » qui paraît, un
 * ordre de trop ou un panneau absent le rendent rouge.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CONSIGNES_APPLIQUEES, PHRASE_MICROS, PHRASE_SUIVI, lectureDesBoutons } from '../../e2e/parler-en-salle.mjs'
import {
  JOIN_ATTENDU, boutonsAttendus, constater, constatsModerateur, lectureDuBoutonEnregistrer, lectureDuJoin,
  resumeModerateur,
} from '../../e2e/moderateur-explicite.mjs'

const NOMS = { A: 'Eleve 1 E2E', B: 'Eleve 2 E2E' }
const CONFORME = {
  join: JOIN_ATTENDU,
  appliquees: CONSIGNES_APPLIQUEES,
  panneau: `${PHRASE_MICROS} ${PHRASE_SUIVI}`,
  boutons: boutonsAttendus(NOMS),
  enregistrer: 'absent',
}
const constat = (lectures, debut) => constater(constatsModerateur(NOMS), lectures).find((c) => c.libelle.startsWith(debut))

describe('les lectures', () => {
  it('join : le statut et le droit, tels que le serveur les rend', () => {
    expect(lectureDuJoin({ is_moderator: true, can_manage_recording: false })).toBe(JOIN_ATTENDU)
    expect(lectureDuJoin({ can_manage_recording: false })).toBe('is_moderator=undefined, can_manage_recording=false')
  })
  it('le bouton d’enregistrement : absent, ou son libellé', () => {
    expect(lectureDuBoutonEnregistrer([])).toBe('absent')
    expect(lectureDuBoutonEnregistrer(['Enregistrer le cours'])).toBe('présent : Enregistrer le cours')
  })
  it('le bouton pour A seul, trié par nom', () => {
    expect(boutonsAttendus(NOMS)).toBe('Eleve 1 E2E : bouton ; Eleve 2 E2E : sans bouton')
  })
})

describe('constater', () => {
  it('le parcours conforme : six constats verts', () => {
    const c = constater(constatsModerateur(NOMS), CONFORME)
    expect(c).toHaveLength(6)
    expect(c.every((x) => x.vert)).toBe(true)
  })

  it('le front d’avant #903 (modérateur lu dans le droit d’enregistrer) : aucun ordre, aucun panneau, rouge', () => {
    const avant = { ...CONFORME, appliquees: '', panneau: '', boutons: '' }
    const c = constater(constatsModerateur(NOMS), avant)
    expect(c.filter((x) => !x.vert).map((x) => x.libelle)).toHaveLength(4)
  })

  it('un serveur sans is_moderator rougit le constat du join', () => {
    expect(constat({ ...CONFORME, join: lectureDuJoin({ can_manage_recording: false }) }, 'le serveur').vert).toBe(false)
  })

  it('un bouton « Enregistrer le cours » pour le coordinateur rougit', () => {
    expect(constat({ ...CONFORME, enregistrer: lectureDuBoutonEnregistrer(['Enregistrer le cours']) }, 'aucun bouton').vert)
      .toBe(false)
  })

  it('une salle jamais ouverte ne rend pas « absent » vert : rien n’a été lu', () => {
    expect(constat({}, 'aucun bouton').vert).toBe(false)
  })

  it('un bouton pour l’apprenant qui n’a pas consenti rougit', () => {
    const boutons = lectureDesBoutons([{ nom: NOMS.A, bouton: true }, { nom: NOMS.B, bouton: true }])
    expect(constat({ ...CONFORME, boutons }, '« Donner la parole »').vert).toBe(false)
  })
})

describe('resumeModerateur', () => {
  it('vert seulement si chaque taille est lue et verte', () => {
    const ok = { taille: 'grand', echec: null, constats: constater(constatsModerateur(NOMS), CONFORME) }
    expect(resumeModerateur([ok]).vert).toBe(true)
    expect(resumeModerateur([ok]).markdown).toContain('(#903)')
    expect(resumeModerateur([]).vert).toBe(false)
    expect(resumeModerateur([{ ...ok, echec: 'connexion refusée' }]).vert).toBe(false)
  })
})

describe('le pas du flux E2E', () => {
  it('monte la séance, joue le parcours, publie le résumé et les sorties, avant le relevé des connexions', () => {
    const flux = readFileSync(resolve(__dirname, '../../.github/workflows/e2e.yml'), 'utf8')
    const pas = 'en_e2e node "$PWD/outils/parcours-moderateur-explicite.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/moderateur-explicite-seance.json" "$PWD/sortie"'
    expect(flux).toContain('en_e2e php "$PWD/mesure/e2e/moderateur-explicite.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/moderateur-explicite-seance.json"')
    expect(flux).toContain(pas)
    expect(flux).toContain('cat sortie/moderateur-explicite.md')
    expect(flux).toContain('sortie/moderateur-explicite.json')
    expect(flux.indexOf(pas)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
  })
})
