/**
 * #781 — les parties PURES du parcours E2E de la page des demandes d'ouverture (e2e/demandes.mjs) : ce que le parcours
 * contrôle de l'encadré après « Valider », de l'identifiant de l'école, et de la section « Demandes traitées ».
 *
 * Sous E2E, le serveur n'a pas de canal de courriel (`MAIL_MAILER=log`, e2e.yml) : l'encadré dit donc qu'aucun courriel
 * ne part. Les états « en file », « envoyé » et « échec » sont tenus par les tests unitaires ; un « envoyé » réel en
 * E2E est front#812.
 */
import { describe, it, expect } from 'vitest'
import {
  DEFAUT_IDENTIFIANT_AFFICHE, DEMANDES, ETATS, IDENTIFIANT_HORS_REGLE, MOTIF_VALIDE, REGLE_IDENTIFIANT_AFFICHEE,
  controlerLEncadre, controlerLIdentifiantBloque, controlerUneTraitee,
} from '../../e2e/demandes.mjs'
import { defautDeLIdentifiant } from '../../src/utils/identifiantEcole.js'

const B = DEMANDES.B
const ENCADRE_JUSTE = Object.freeze({
  titre: `École « ${B.nom_ecole} » ouverte.`,
  statut: `Aucun courriel n'est envoyé. Transmettez vous-même le lien ci-dessous à ${B.nom_demandeur} (${B.email_demandeur}).`,
  texte: "Lien d'activation, affiché une seule fois. Copier le lien J'ai transmis le lien",
  boutons: ['Copier le lien', "J'ai transmis le lien"],
})

describe('#781 — l’encadré après « Valider », sans canal de courriel', () => {
  it('juste : l’école ouverte, aucun courriel, le demandeur nommé, « J’ai transmis le lien »', () => {
    expect(controlerLEncadre({ ...ENCADRE_JUSTE, demande: B })).toBe(null)
  })

  it('le message figé d’avant #781 est un défaut, et il est dit', () => {
    const defaut = controlerLEncadre({
      titre: '',
      statut: 'École ouverte. Transmettez le lien : il ne sera plus affiché.',
      texte: 'Ce lien ne sera plus affiché. Copiez-le maintenant. … il ne peut pas être réémis.',
      boutons: ['Copier le lien', "J'ai transmis le lien"],
      demande: B,
    })

    expect(defaut).toContain('aucun titre')
    expect(defaut).toContain('« École ouverte. Transmettez le lien : il ne sera plus affiché. »')
    expect(defaut).toContain('alarme « Copiez-le maintenant »')
    expect(defaut).toContain('« réémis »')
  })

  it('sans « J’ai transmis le lien », l’encadré ne se ferme pas : défaut', () => {
    expect(controlerLEncadre({ ...ENCADRE_JUSTE, boutons: ['Copier le lien', 'Terminer'], demande: B }))
      .toContain("aucun bouton « J'ai transmis le lien »")
  })
})

describe('#781 (D5) — un identifiant hors règle ne part pas', () => {
  it('l’identifiant hors règle en est vraiment un : majuscule et espace', () => {
    expect(IDENTIFIANT_HORS_REGLE).toMatch(/[A-Z]/)
    expect(IDENTIFIANT_HORS_REGLE).toMatch(/ /)
  })

  it('le défaut cherché à l’écran est celui que l’application dit de cet identifiant', () => {
    expect(defautDeLIdentifiant(IDENTIFIANT_HORS_REGLE)).toContain(DEFAUT_IDENTIFIANT_AFFICHE)
  })

  it('juste : le clic a atteint « Valider », inactif, aucune validation envoyée, la règle et le défaut affichés', () => {
    expect(controlerLIdentifiantBloque({ atteint: true, inactif: true, appels: 0, regle: true, defaut: true })).toBe(null)
  })

  it('un clic qui n’atteint pas « Valider » ne prouve rien : défaut, même sans appel', () => {
    // Avant : le voile de la fenêtre de refus, encore en fondu, prenait le clic forcé ; « 0 appel » ne disait rien.
    expect(controlerLIdentifiantBloque({ atteint: false, inactif: true, appels: 0, regle: true, defaut: true }))
      .toBe('le clic n’a pas atteint « Valider » : rien n’est prouvé')
  })

  it('chaque manque est dit', () => {
    expect(controlerLIdentifiantBloque({ atteint: true, inactif: false, appels: 1, regle: false, defaut: false }))
      .toBe(`« Valider » reste actif ; 1 validation(s) envoyée(s) au serveur ; aucune règle sous l'identifiant (« ${REGLE_IDENTIFIANT_AFFICHEE} ») ; le défaut n'est pas dit (« ${DEFAUT_IDENTIFIANT_AFFICHE} »)`)
  })
})

describe('#781 (D3) — une ligne des demandes traitées', () => {
  const VALIDEE = `${B.nom_ecole}\n${B.nom_demandeur}\nValidée le 14 décembre 2026 à 1 h 42\nLien d'activation : pas de courriel, lien remis à la main`

  it('juste : l’école, la décision et sa date, le détail attendu, sans adresse', () => {
    expect(controlerUneTraitee({ lignes: [VALIDEE], ecole: B.nom_ecole, decision: 'Validée', detail: "Lien d'activation : pas de courriel, lien remis à la main" }))
      .toBe(null)
  })

  it('une demande absente de la section est un défaut', () => {
    expect(controlerUneTraitee({ lignes: [], ecole: B.nom_ecole, decision: 'Validée', detail: 'x' }))
      .toBe(`« ${B.nom_ecole} » absente des demandes traitées`)
  })

  it('une décision sans date, un détail manquant ou une adresse affichée sont des défauts', () => {
    const fautive = `${B.nom_ecole}\n${B.email_demandeur}\nValidée`
    const defaut = controlerUneTraitee({ lignes: [fautive], ecole: B.nom_ecole, decision: 'Validée', detail: 'pas de courriel' })

    expect(defaut).toContain('« Validée le … » absent')
    expect(defaut).toContain('« pas de courriel » absent')
    expect(defaut).toContain('adresse affichée')
  })

  it('une refusée dit son motif', () => {
    const refusee = `${DEMANDES.A.nom_ecole}\n${DEMANDES.A.nom_demandeur}\nRefusée le 14 décembre 2026 à 1 h 42\nMotif : ${MOTIF_VALIDE}`
    expect(controlerUneTraitee({ lignes: [refusee], ecole: DEMANDES.A.nom_ecole, decision: 'Refusée', detail: MOTIF_VALIDE })).toBe(null)
  })
})

describe('#781 — les captures', () => {
  it('six états, dans l’ordre du parcours, les mêmes avant et après', () => {
    expect(ETATS).toEqual(['liste', 'refus', 'identifiant', 'lien', 'refus_reussi', 'traitees_refusees'])
  })
})
