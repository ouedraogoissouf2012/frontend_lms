/**
 * #889 — la fiche de séance affichait à la fois « La visio ouvrira 15 minutes avant le cours » et « COURS EN DIRECT »
 * (une visio démarrée par l'enseignant avant l'heure : `status = active`, `window.has_started` encore faux). Un seul
 * état doit s'afficher, lu dans l'état RÉEL de la visio que rend le serveur : son `status` d'abord, la fenêtre horaire
 * ensuite. Quatre états : programmée, ouverte, en direct, terminée.
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SeanceDetailsVisio from '@/components/seances/SeanceDetailsVisio.vue'
import { ETATS_DE_LA_VISIO, etatDeLaVisio } from '@/utils/etatDeLaVisio'

const OUVRIRA = 'La visio ouvrira 15 minutes avant le cours'
const OUVERTE = 'Fenêtre visio active'
const EN_DIRECT = 'COURS EN DIRECT'
const FERMEE = 'Fenêtre visio fermée'
const TOUS = [OUVRIRA, OUVERTE, EN_DIRECT, FERMEE]

const PROGRAMMEE = { enabled: true, status: 'programmee', window: { can_start: false, has_started: false, is_in_window: false } }
const DANS_LA_FENETRE = { enabled: true, status: 'programmee', window: { can_start: true, has_started: false, is_in_window: true, is_accessible: true } }
// Le cas de la capture : démarrée par l'enseignant AVANT l'heure (le serveur dit `active`, l'horloge « pas commencé »).
const EN_DIRECT_AVANT_L_HEURE = { enabled: true, status: 'active', window: { can_start: true, has_started: false, is_in_window: true } }
const EN_DIRECT_PENDANT = { enabled: true, status: 'active', window: { can_start: true, has_started: true, is_in_window: true } }
const TERMINEE = { enabled: true, status: 'terminee', window: { can_start: false, has_started: true, has_ended: true } }

const etatsLus = (texte) => TOUS.filter((e) => texte.includes(e))

function monter(visio, role) {
  return mount(SeanceDetailsVisio, {
    props: { visio, seance: { heure_debut: '08:00' }, isTeacher: role === 'enseignant', isStudent: role === 'etudiant' },
  })
}

describe('#889 — etatDeLaVisio : le statut du serveur d’abord, la fenêtre ensuite', () => {
  it.each([
    ['programmée', PROGRAMMEE, ETATS_DE_LA_VISIO.PROGRAMMEE],
    ['ouverte (dans la fenêtre, pas démarrée)', DANS_LA_FENETRE, ETATS_DE_LA_VISIO.OUVERTE],
    ['en direct, démarrée avant l’heure', EN_DIRECT_AVANT_L_HEURE, ETATS_DE_LA_VISIO.EN_DIRECT],
    ['en direct, pendant le cours', EN_DIRECT_PENDANT, ETATS_DE_LA_VISIO.EN_DIRECT],
    ['terminée', TERMINEE, ETATS_DE_LA_VISIO.TERMINEE],
  ])('%s', (_nom, visio, attendu) => {
    expect(etatDeLaVisio(visio)).toBe(attendu)
  })

  it('une fenêtre passée sans statut terminé reste terminée ; rien du tout, programmée', () => {
    expect(etatDeLaVisio({ status: 'programmee', window: { has_started: true, has_ended: true } })).toBe(ETATS_DE_LA_VISIO.TERMINEE)
    expect(etatDeLaVisio({})).toBe(ETATS_DE_LA_VISIO.PROGRAMMEE)
    expect(etatDeLaVisio(null)).toBe(ETATS_DE_LA_VISIO.PROGRAMMEE)
  })
})

describe('#889 — la fiche n’affiche qu’UN état, pour l’apprenant comme pour l’enseignant', () => {
  it.each([
    ['programmée', PROGRAMMEE, OUVRIRA],
    ['ouverte', DANS_LA_FENETRE, OUVERTE],
    ['en direct, démarrée avant l’heure (la capture de #889)', EN_DIRECT_AVANT_L_HEURE, EN_DIRECT],
    ['en direct, pendant le cours', EN_DIRECT_PENDANT, EN_DIRECT],
    ['terminée', TERMINEE, FERMEE],
  ])('%s', (_nom, visio, attendu) => {
    for (const role of ['etudiant', 'enseignant']) {
      expect(etatsLus(monter(visio, role).text()), role).toEqual([attendu])
    }
  })
})
