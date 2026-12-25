/**
 * #897 — les constats purs du parcours E2E « parler en salle » (e2e/parler-en-salle.mjs), et son pas dans le flux.
 * Un constat n'est vert que sur ce qui a été LU : une commande de trop, un bouton de trop ou une phrase absente le
 * rendent rouge.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CONSIGNES_APPLIQUEES, CONSIGNES_DEFAITES, FAUX_JITSI_ESPION, PAROLE_DONNEE, PHRASE_MICROS, PHRASE_SUIVI,
  REFUS_DIFFUSION, boutonsAttendus, constater, constatsParler, lectureDesBoutons, lectureDesCommandes,
  lectureDesDemandesDeMicro, resumeParler, salleSimulee,
} from '../../e2e/parler-en-salle.mjs'

const NOMS = { A: 'Eleve 1 E2E', B: 'Eleve 2 E2E', C: 'Eleve 3 E2E' }
const appel = (nom, ...args) => ({ nom, args })
const CONFORME = {
  appliquees: CONSIGNES_APPLIQUEES,
  panneau: `${PHRASE_MICROS} ${PHRASE_SUIVI}`,
  boutons: boutonsAttendus(NOMS),
  donnee: PAROLE_DONNEE,
  micro: 'askToUnmute(jitsi-C)',
  refus: REFUS_DIFFUSION,
  defaites: CONSIGNES_DEFAITES,
}

describe('lectureDesCommandes', () => {
  it('ne lit que la modération et le suivi, dans l’ordre, arguments compris', () => {
    const appels = [appel('startRecording', { mode: 'file' }), appel('toggleModeration', true, 'audio'),
      appel('toggleModeration', true, 'video'), appel('setFollowMe', true, true)]
    expect(lectureDesCommandes(appels)).toBe(CONSIGNES_APPLIQUEES)
  })
  it('aucun appel : une lecture vide', () => {
    expect(lectureDesCommandes([])).toBe('')
    expect(lectureDesCommandes(undefined)).toBe('')
  })
})

describe('lectureDesBoutons et boutonsAttendus', () => {
  it('le bouton pour A et C, pas pour B, triés par nom', () => {
    expect(boutonsAttendus(NOMS)).toBe('Eleve 1 E2E : bouton ; Eleve 2 E2E : sans bouton ; Eleve 3 E2E : bouton')
  })
  it('lit chaque ligne', () => {
    expect(lectureDesBoutons([{ nom: 'X', bouton: false }])).toBe('X : sans bouton')
  })
})

describe('constater', () => {
  it('le parcours conforme : huit constats verts', () => {
    const c = constater(constatsParler(NOMS), CONFORME)
    expect(c).toHaveLength(8)
    expect(c.every((x) => x.vert)).toBe(true)
  })

  it('le front d’avant #897 (aucun ordre, aucun panneau) : tout est rouge', () => {
    const c = constater(constatsParler(NOMS), { appliquees: '', panneau: '', boutons: '', donnee: '', refus: '', defaites: '', micro: '' })
    expect(c.every((x) => !x.vert)).toBe(true)
  })

  it('une commande de trop rougit (égalité exacte)', () => {
    const c = constater(constatsParler(NOMS), { ...CONFORME, appliquees: `${CONSIGNES_APPLIQUEES} | toggleModeration(true,desktop)` })
    expect(c.find((x) => x.libelle.startsWith('démarrage : la politique')).vert).toBe(false)
  })

  it('un bouton pour l’apprenant qui n’a pas consenti rougit', () => {
    const boutons = lectureDesBoutons([{ nom: NOMS.A, bouton: true }, { nom: NOMS.B, bouton: true }, { nom: NOMS.C, bouton: true }])
    const c = constater(constatsParler(NOMS), { ...CONFORME, boutons })
    expect(c.find((x) => x.libelle.startsWith('le bouton')).vert).toBe(false)
  })

  it('lit l’espace insécable comme une espace', () => {
    const c = constater([{ libelle: 'x', ou: 'a', attendu: 'a : b' }], { a: 'a\u00a0: b' })
    expect(c[0].vert).toBe(true)
  })
})

describe('resumeParler', () => {
  it('vert seulement si chaque taille est lue et verte', () => {
    const ok = { taille: 'grand', echec: null, constats: constater(constatsParler(NOMS), CONFORME) }
    expect(resumeParler([ok]).vert).toBe(true)
    expect(resumeParler([]).vert).toBe(false)
    expect(resumeParler([{ ...ok, echec: 'connexion refusée' }]).vert).toBe(false)
    expect(resumeParler([{ ...ok, constats: [] }]).vert).toBe(false)
  })
})

describe('#912 — la salle simulée et les demandes de micro', () => {
  const APPRENANTS = { A: { id: 11, nom: 'Eleve 1 E2E' }, C: { id: 13, nom: 'Eleve 3 E2E' } }

  it('la forme de getRoomsInfo() : un participant par apprenant, son compte en chaîne dans userContext.id', () => {
    const participants = salleSimulee(APPRENANTS).rooms[0].participants
    expect(salleSimulee(APPRENANTS).rooms[0].isMainRoom).toBe(true)
    expect(participants.slice(1)).toEqual([
      { id: 'jitsi-A', role: 'participant', displayName: 'Eleve 1 E2E', userContext: { id: '11', name: 'Eleve 1 E2E' } },
      { id: 'jitsi-C', role: 'participant', displayName: 'Eleve 3 E2E', userContext: { id: '13', name: 'Eleve 3 E2E' } },
    ])
  })

  it('ne lit que askToUnmute, arguments compris', () => {
    const appels = [{ nom: 'toggleModeration', args: [true, 'audio'] }, { nom: 'askToUnmute', args: ['jitsi-C'] }]
    expect(lectureDesDemandesDeMicro(appels)).toBe('askToUnmute(jitsi-C)')
    expect(lectureDesDemandesDeMicro(undefined)).toBe('')
  })

  it('le front d’avant #912 (aucune demande, phrase de repli) : deux constats rouges', () => {
    const avant = { ...CONFORME, micro: '', donnee: 'Parole donnée. Activez son micro dans la liste des participants de la salle.' }
    const rouges = constater(constatsParler(NOMS), avant).filter((x) => !x.vert)
    expect(rouges).toHaveLength(2)
  })

  it('une demande de micro pour l’apprenant refusé rougit (égalité exacte)', () => {
    const c = constater(constatsParler(NOMS), { ...CONFORME, micro: 'askToUnmute(jitsi-C) | askToUnmute(jitsi-A)' })
    expect(c.find((x) => x.libelle.startsWith('le micro de C')).vert).toBe(false)
  })
})

describe('le faux Jitsi espion', () => {
  it('consigne les commandes et laisse émettre un événement', () => {
    const fenetre = {}
    new Function('window', 'document', FAUX_JITSI_ESPION)(fenetre, {
      createElement: () => ({ style: {}, remove() {} }),
    })
    const salle = new fenetre.JitsiMeetExternalAPI('visio.test', { parentNode: { appendChild() {} } })
    const recus = []
    salle.addListener('recordingStatusChanged', (c) => recus.push(c))
    salle.executeCommand('toggleModeration', true, 'audio')
    fenetre.__emettreJitsi('recordingStatusChanged', { on: true })
    expect(fenetre.__appelsJitsi).toEqual([{ nom: 'toggleModeration', args: [true, 'audio'] }])
    expect(recus).toEqual([{ on: true }])
  })

  it('#912 : getRoomsInfo() rend la salle posée par le parcours, une salle vide sinon', async () => {
    const fenetre = {}
    new Function('window', 'document', FAUX_JITSI_ESPION)(fenetre, {
      createElement: () => ({ style: {}, remove() {} }),
    })
    const salle = new fenetre.JitsiMeetExternalAPI('visio.test', { parentNode: { appendChild() {} } })
    expect(await salle.getRoomsInfo()).toEqual({ rooms: [] })
    fenetre.__salleJitsi = salleSimulee({ C: { id: 13, nom: 'Eleve 3 E2E' } })
    expect(await salle.getRoomsInfo()).toBe(fenetre.__salleJitsi)
  })
})

describe('le pas du flux E2E', () => {
  it('monte le jeu, joue le parcours, publie le résumé et les sorties', () => {
    const flux = readFileSync(resolve(__dirname, '../../.github/workflows/e2e.yml'), 'utf8')
    expect(flux).toContain('en_e2e php "$PWD/mesure/e2e/parler-en-salle.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/parler-en-salle-seances.json"')
    expect(flux).toContain('en_e2e node "$PWD/outils/parcours-parler-en-salle.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/parler-en-salle-seances.json" "$PWD/sortie"')
    expect(flux).toContain('cat sortie/parler-en-salle.md')
    expect(flux).toContain('sortie/parler-en-salle.json')
  })
})
