/**
 * #781 — après « Valider », l'écran dit si le lien est parti et à qui (remarque n° 4 du test de bout en bout du 12/12 :
 * « Comment savoir que le lien est parti ? Cet écran nous met dans l'ambiguïté. »).
 *
 * Le module pur qui traduit l'état RÉEL de l'envoi (lms#1882, `activation_envoi{etat, le}`, et l'adresse
 * `activation_envoyee_a` de la validation) en textes. Les textes sont construits sur ces champs structurés, jamais sur
 * le message du serveur (D1 de l'ARRÊT 1).
 *
 * `envoye` veut dire « remis au service d'envoi » : l'écran dit « envoyé », jamais « reçu ».
 */
import { describe, it, expect } from 'vitest'
import { annonceDeLaValidation, envoiEnListe, envoiAcheve } from '@/utils/envoiDuLien'
import { LE, DATE } from '../helpers/demandesOuverture781'

const ADRESSE = 'aicha.kone@ecole.test'
const DEMANDEUR = Object.freeze({ nom: 'Aïcha Koné', email: 'aicha.kone@ecole.test' })

const annonce = (adresse, etat, le = null) =>
  annonceDeLaValidation({ ecole: 'Institut Horizon', adresse, envoi: { etat, le }, demandeur: DEMANDEUR })

describe('#781 — annonceDeLaValidation : ce que dit l’encadré, selon l’état réel de l’envoi', () => {
  it('le titre nomme l’école ouverte, quel que soit l’envoi', () => {
    for (const [adresse, etat] of [[ADRESSE, 'en_file'], [ADRESSE, 'envoye'], [ADRESSE, 'echec'], [null, null]]) {
      expect(annonce(adresse, etat).titre).toBe('École « Institut Horizon » ouverte.')
    }
  })

  it('en file : le courriel part, à cette adresse ; le lien n’est que de secours ; « Terminer »', () => {
    const a = annonce(ADRESSE, 'en_file')

    expect(a.ligne).toBe(`Lien d'activation en cours d'envoi par courriel à ${ADRESSE}.`)
    expect(a.parCourriel).toBe(true)
    expect(a.libelleDuLien).toBe("Lien de secours, à transmettre seulement si le courriel n'arrive pas.")
    expect(a.bouton).toBe('Terminer')
    expect(a.raison).toBe("Pour valider une autre demande, cliquez d'abord « Terminer » : le lien de secours ne sera plus affiché.")
  })

  it('envoyé : dit l’adresse et l’heure, jamais « reçu », et dit quoi faire s’il n’arrive pas', () => {
    const a = annonce(ADRESSE, 'envoye', LE)

    expect(a.ligne).toBe(`Lien d'activation envoyé par courriel à ${ADRESSE} le ${DATE}.`)
    expect(a.conseil).toBe("S'il n'arrive pas, utilisez le lien de secours.")
    expect(`${a.ligne} ${a.conseil}`).not.toMatch(/reçu/i)
    expect(a.parCourriel).toBe(true)
    expect(a.bouton).toBe('Terminer')
  })

  it('envoyé sans date : la phrase reste juste, sans date inventée', () => {
    expect(annonce(ADRESSE, 'envoye', null).ligne).toBe(`Lien d'activation envoyé par courriel à ${ADRESSE}.`)
  })

  it('échec : l’échec est dit, le lien passe au premier plan, à transmettre soi-même au demandeur', () => {
    const a = annonce(ADRESSE, 'echec', LE)

    expect(a.ligne).toBe(`L'envoi du courriel à ${ADRESSE} a échoué. Transmettez vous-même le lien ci-dessous à Aïcha Koné.`)
    expect(a.parCourriel).toBe(false)
    expect(a.libelleDuLien).toBe("Lien d'activation, affiché une seule fois.")
    expect(a.bouton).toBe("J'ai transmis le lien")
    expect(a.raison).toBe("Pour valider une autre demande, cliquez d'abord « J'ai transmis le lien » : le lien ne sera plus affiché.")
  })

  it('sans canal de courriel (adresse nulle) : rien ne part, il faut transmettre le lien, et à qui', () => {
    const a = annonce(null, null)

    expect(a.ligne).toBe("Aucun courriel n'est envoyé. Transmettez vous-même le lien ci-dessous à Aïcha Koné (aicha.kone@ecole.test).")
    expect(a.conseil).toBe('')
    expect(a.parCourriel).toBe(false)
    expect(a.bouton).toBe("J'ai transmis le lien")
  })

  it('une adresse sans état connu : l’écran ne prétend pas que le courriel est parti', () => {
    const a = annonce(ADRESSE, null)

    expect(a.ligne).toBe(`Lien d'activation adressé par courriel à ${ADRESSE} ; l'état de l'envoi n'est pas connu.`)
    expect(a.parCourriel).toBe(false)
    expect(a.bouton).toBe("J'ai transmis le lien")
  })

  it('aucun texte ne promet ce qui est devenu faux : le lien peut être renvoyé (#1883), « réémis » n’est plus dit', () => {
    for (const [adresse, etat] of [[ADRESSE, 'en_file'], [ADRESSE, 'envoye'], [ADRESSE, 'echec'], [null, null]]) {
      expect(Object.values(annonce(adresse, etat, LE)).join(' ')).not.toMatch(/réémis/i)
    }
  })
})

describe('#781 — envoiEnListe : l’état de l’envoi sur une ligne des demandes traitées, SANS adresse (D3)', () => {
  it('chaque état se dit en clair, d’une seule phrase, avec sa date quand le serveur la donne', () => {
    expect(envoiEnListe({ etat: 'envoye', le: LE })).toBe(`Lien d'activation : envoyé le ${DATE}`)
    expect(envoiEnListe({ etat: 'en_file', le: LE })).toBe("Lien d'activation : en file d'envoi")
    expect(envoiEnListe({ etat: 'echec', le: LE })).toBe(`Lien d'activation : échec de l'envoi le ${DATE}`)
    expect(envoiEnListe({ etat: null, le: null })).toBe("Lien d'activation : pas de courriel, lien remis à la main")
  })

  it('sans date, aucune date n’est inventée', () => {
    expect(envoiEnListe({ etat: 'envoye', le: null })).toBe("Lien d'activation : envoyé")
    expect(envoiEnListe({ etat: 'echec', le: null })).toBe("Lien d'activation : échec de l'envoi")
  })

  it('un envoi absent ou un état inconnu ne devient jamais « envoyé »', () => {
    expect(envoiEnListe(undefined)).toBe("Lien d'activation : pas de courriel, lien remis à la main")
    expect(envoiEnListe({ etat: 'livre', le: LE })).toBe("Lien d'activation : état de l'envoi inconnu")
  })

  // Relecture de la supervision : « Pas de courriel : lien… » après « Lien d'activation : » faisait deux deux-points
  // et une majuscule au milieu de la phrase.
  it('dans tous les états : un seul deux-points, et la suite en minuscule', () => {
    const etats = [
      { etat: 'envoye', le: LE }, { etat: 'envoye', le: null }, { etat: 'en_file', le: LE }, { etat: 'echec', le: LE },
      { etat: 'echec', le: null }, { etat: null, le: null }, undefined, { etat: 'livre', le: LE },
    ]
    for (const envoi of etats) {
      const ligne = envoiEnListe(envoi)
      expect(ligne.split(' : ')).toHaveLength(2)
      expect(ligne.split(' : ')[1]).toMatch(/^[a-zà-ÿ]/)
    }
  })
})

describe('#781 — envoiAcheve : quand cesser de relire l’état', () => {
  it('envoyé et échec sont définitifs ; en file, sans état ou inconnu ne le sont pas', () => {
    expect(envoiAcheve({ etat: 'envoye' })).toBe(true)
    expect(envoiAcheve({ etat: 'echec' })).toBe(true)
    expect(envoiAcheve({ etat: 'en_file' })).toBe(false)
    expect(envoiAcheve({ etat: null })).toBe(false)
    expect(envoiAcheve(undefined)).toBe(false)
  })
})
