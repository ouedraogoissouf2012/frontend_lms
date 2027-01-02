// @vitest-environment node
/**
 * #847 — décision du user (14/12, remarque 2 du test 2) : /ouvrir-une-ecole suit la maquette « Proposition 2 ».
 * Les règles du client RECOPIENT celles du serveur (lms, StoreSchoolRegistrationRequest) : nom, e-mail et école requis,
 * 191 caractères au plus ; téléphone 40 au plus ; formations de 10 à 2000. Le code d'école souhaité n'est plus demandé
 * (#865, décision du 23/12) : ce qui en dépend est vérifié dans tests/unit/demandeEcole865.test.js.
 * Le serveur retire les blancs (TrimStrings) et compte en caractères (mb_strlen) : le client aussi.
 * Une seule règle est PLUS stricte que le serveur, par la maquette : l'adresse sans fin (« direction@monecole »).
 * Les textes reprennent ceux de la maquette tels quels, apostrophe droite comprise.
 */
import { describe, expect, it } from 'vitest'
import {
  CHAMPS,
  MIN_FORMATIONS,
  chargeUtile,
  erreursDuServeur,
  longueur,
  resumeDesErreurs,
  validerChamp,
  validerLeFormulaire,
} from '@/utils/demandeEcole'

const x = (n, c = 'a') => c.repeat(n)
const VALIDE = Object.freeze({
  nom_demandeur: 'Awa Koné',
  email_demandeur: 'direction@monecole.ci',
  nom_ecole: "Institut Supérieur d'Abidjan",
  usage_prevu: 'Licence informatique et BTS gestion, en ligne',
  telephone_demandeur: '',
  type_etablissement: 'lycee_ou_college',
})
const SANS_FIN = 'Adresse incomplète : il manque la fin, par exemple « .ci » ou « .com ».'
const MAL_FORMEE = "Cette adresse n'est pas valide : elle doit ressembler à direction@monecole.ci."

describe("#847 — les champs, dans l'ordre de la maquette", () => {
  // #865 E01 (décision du user du 01/01/2027) : deux blocs, « Vos coordonnées » puis « Votre école » ; le téléphone,
  // seul facultatif, ferme le premier ; le type d'établissement et sa précision (« Autre » seulement) rejoignent l'école.
  it('les champs dans l’ordre des deux blocs, figés, avec leur libellé et leur nom court', () => {
    expect(Object.isFrozen(CHAMPS)).toBe(true)
    expect(CHAMPS.map((c) => [c.cle, c.libelle, c.court, c.facultatif])).toEqual([
      ['nom_demandeur', 'Votre nom', 'Votre nom', false],
      ['email_demandeur', 'Adresse e-mail professionnelle', 'Adresse e-mail', false],
      ['telephone_demandeur', 'Téléphone', 'Téléphone', true],
      ['nom_ecole', "Nom de l'école", "Nom de l'école", false],
      ['type_etablissement', "Type d'établissement", "Type d'établissement", false],
      ['type_etablissement_precision', "Précisez le type d'établissement", 'Précision du type', false],
      ['usage_prevu', 'Formations prévues', 'Formations prévues', false],
    ])
    expect(MIN_FORMATIONS).toBe(10)
  })
})

describe('#847 — longueur : comme le serveur, sans les blancs et en caractères', () => {
  it('retire les blancs des deux bouts', () => {
    expect(longueur('  Licence  ')).toBe(7)
    expect(longueur('')).toBe(0)
    expect(longueur(undefined)).toBe(0)
  })
  it('compte un caractère hors du plan de base pour UN (mb_strlen), pas pour deux', () => {
    expect(longueur('é😀')).toBe(2)
  })
})

describe('#847 — validerChamp : chaque borne du serveur', () => {
  it.each([
    ['nom_demandeur', 'Indiquez votre nom.'],
    ['email_demandeur', 'Indiquez votre adresse e-mail.'],
    ['nom_ecole', "Indiquez le nom de l'école."],
    ['usage_prevu', 'Décrivez les formations prévues, en 10 caractères au moins.'],
  ])('%s est requis, même rempli de blancs', (cle, message) => {
    expect(validerChamp(cle, '')).toBe(message)
    expect(validerChamp(cle, '   ')).toBe(message)
  })

  it.each(['nom_demandeur', 'nom_ecole'])('%s : 191 caractères passent, 192 non', (cle) => {
    expect(validerChamp(cle, x(191))).toBeNull()
    expect(validerChamp(cle, x(192))).toBe('191 caractères au plus.')
  })

  it('formations : 9 caractères refusés (texte de la maquette), 10 acceptés, 2000 acceptés, 2001 refusés', () => {
    expect(validerChamp('usage_prevu', 'Licence')).toBe('Décrivez-les en 10 caractères au moins.')
    expect(validerChamp('usage_prevu', x(9))).toBe('Décrivez-les en 10 caractères au moins.')
    expect(validerChamp('usage_prevu', x(10))).toBeNull()
    expect(validerChamp('usage_prevu', `  ${x(9)}  `)).toBe('Décrivez-les en 10 caractères au moins.')
    expect(validerChamp('usage_prevu', x(2000))).toBeNull()
    expect(validerChamp('usage_prevu', x(2001))).toBe('2000 caractères au plus : raccourcissez la description.')
  })

  it("e-mail : l'adresse sans fin porte le texte de la maquette", () => {
    expect(validerChamp('email_demandeur', 'direction@monecole')).toBe(SANS_FIN)
    expect(validerChamp('email_demandeur', 'direction@monecole.')).toBe(SANS_FIN)
  })

  it('e-mail : sans « @ », ou mal formée, dit comment corriger', () => {
    expect(validerChamp('email_demandeur', 'direction.monecole.ci')).toBe("Il manque « @ » : l'adresse ressemble à direction@monecole.ci.")
    for (const faux of ['@monecole.ci', 'direction@', 'a@b@monecole.ci', 'awa kone@monecole.ci', '.awa@monecole.ci', 'awa.@monecole.ci', 'a..b@monecole.ci']) {
      expect(validerChamp('email_demandeur', faux), faux).toBe(MAL_FORMEE)
    }
  })

  it('e-mail : une adresse bien formée passe, blancs retirés ; 191 caractères au plus', () => {
    expect(validerChamp('email_demandeur', ' direction@monecole.ci ')).toBeNull()
    expect(validerChamp('email_demandeur', 'awa.kone+ecole@mon-ecole.edu.ci')).toBeNull()
    expect(validerChamp('email_demandeur', `${x(182)}@ecole.ci`)).toBeNull()
    expect(validerChamp('email_demandeur', `${x(183)}@ecole.ci`)).toBe('191 caractères au plus.')
  })

  // #865 T53 : les 40 caractères du serveur comptent l'indicatif envoyé devant le numéro (« +225 » par défaut).
  it('téléphone : facultatif, 40 caractères au plus, indicatif compris', () => {
    expect(validerChamp('telephone_demandeur', '')).toBeNull()
    expect(validerChamp('telephone_demandeur', x(35, '1'))).toBeNull()
    expect(validerChamp('telephone_demandeur', x(36, '1'))).toBe('40 caractères au plus, indicatif compris.')
    expect(validerChamp('telephone_demandeur', `+${x(39, '1')}`)).toBeNull()
    expect(validerChamp('telephone_demandeur', `+${x(40, '1')}`)).toBe('40 caractères au plus, indicatif compris.')
  })

  it('une clé inconnue est une erreur de programmation, jamais un champ réputé valide', () => {
    expect(() => validerChamp('statut', 'validee')).toThrow(/statut/)
  })
})

describe('#847 — validerLeFormulaire', () => {
  it('un formulaire valide : aucune erreur', () => {
    expect(validerLeFormulaire(VALIDE)).toEqual({})
  })
  it("l'état « erreurs » de la maquette : l'e-mail et les formations, seulement", () => {
    expect(validerLeFormulaire({ ...VALIDE, email_demandeur: 'direction@monecole', usage_prevu: 'Licence' })).toEqual({
      email_demandeur: SANS_FIN,
      usage_prevu: 'Décrivez-les en 10 caractères au moins.',
    })
  })
  it('un formulaire vide : les 5 champs exigés, jamais les facultatifs ni la précision d’« Autre »', () => {
    expect(Object.keys(validerLeFormulaire({}))).toEqual(['nom_demandeur', 'email_demandeur', 'nom_ecole', 'type_etablissement', 'usage_prevu'])
  })
})

describe('#847 — chargeUtile : ce que reçoit le serveur', () => {
  it('les 5 champs, sans blancs ; les facultatifs vides ne partent pas', () => {
    expect(chargeUtile({ ...VALIDE, nom_demandeur: '  Awa Koné ', telephone_demandeur: '  ' })).toEqual({
      nom_demandeur: 'Awa Koné',
      email_demandeur: 'direction@monecole.ci',
      nom_ecole: "Institut Supérieur d'Abidjan",
      type_etablissement: 'lycee_ou_college',
      usage_prevu: 'Licence informatique et BTS gestion, en ligne',
    })
  })
  it('le téléphone rempli part, sans blancs ; aucune autre clé', () => {
    const charge = chargeUtile({ ...VALIDE, telephone_demandeur: ' +225 07 00 00 00 ', statut: 'validee' })
    expect(charge).toEqual(expect.objectContaining({ telephone_demandeur: '+225 07 00 00 00' }))
    expect(Object.keys(charge).sort()).toEqual(['email_demandeur', 'nom_demandeur', 'nom_ecole', 'telephone_demandeur', 'type_etablissement', 'usage_prevu'])
  })
})

describe('#847 — erreursDuServeur : une 422 rattachée à son champ', () => {
  it('le premier message de chaque champ connu ; les clés inconnues à part', () => {
    expect(erreursDuServeur({
      nom_ecole: ['Cette école a déjà une demande en cours.', 'second'],
      email_demandeur: ['Adresse refusée.'],
      statut: ['Interdit.'],
    })).toEqual({
      parChamp: { nom_ecole: 'Cette école a déjà une demande en cours.', email_demandeur: 'Adresse refusée.' },
      autres: ['Interdit.'],
    })
  })
  it('rien, ou une forme inattendue : rien de rattaché, jamais une exception', () => {
    expect(erreursDuServeur(null)).toEqual({ parChamp: {}, autres: [] })
    expect(erreursDuServeur({ nom_ecole: 'pas un tableau', nom_demandeur: [42] })).toEqual({ parChamp: {}, autres: [] })
  })
})

describe('#847 — resumeDesErreurs', () => {
  it('accorde le nombre, comme la maquette', () => {
    expect(resumeDesErreurs(2)).toBe("2 champs à corriger avant l'envoi")
    expect(resumeDesErreurs(1)).toBe("1 champ à corriger avant l'envoi")
  })
})
