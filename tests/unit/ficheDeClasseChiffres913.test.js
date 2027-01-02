/**
 * #913 (F5a) — ce que l'onglet « Programme » dit au PERSONNEL de chaque ligne (`src/utils/ficheDeClasseChiffres.js`),
 * lu dans la clé `chiffres` du serveur (lms_backend#1983) et jamais recalculé : présents en nombres (aucun
 * pourcentage, la règle de taux est celle du serveur), connectés, « ouvert par », rappels, absents, copies ; la portée
 * « Mes séances » est la règle du serveur (chiffres rendus au formateur sur SES lignes) ; les gestes du personnel.
 */
import { describe, it, expect } from 'vitest'
import {
  PORTEES, MENTION_RESERVEE, absentsDeLaSeance, chiffresDEvaluation, chiffresDeSeance, estAMoi, gesteDuPersonnel,
  passeLaPortee, reserveeAuCollegue, titreDesAbsents,
} from '@/utils/ficheDeClasseChiffres'
import { FICHE_FORMATEUR, FICHE_GESTION, FICHE_KLASSCI_FORMATEUR } from '../fixtures/api/ficheDeClassePersonnel'

const FUSEAU = 'Africa/Lagos'
const elements = (fiche) => fiche.semaines.flatMap((s) => [
  ...s.seances.map((e) => ({ ...e, genre: 'seance' })), ...s.evaluations.map((e) => ({ ...e, genre: 'evaluation' })),
])
const lu = (fiche, titre) => elements(fiche).find((e) => e.titre === titre)
const textes = (lignes) => lignes.map((l) => l.texte)

describe('#913 F5a — les chiffres d’une séance', () => {
  it('séance terminée : présents en nombres, « ouvert par » et ses absents, rappels et coupures', () => {
    expect(chiffresDeSeance(lu(FICHE_FORMATEUR, 'Cinétique'), FUSEAU)).toEqual([
      { cle: 'presents', texte: '27 présents sur 31' },
      { cle: 'ouverture', texte: 'Enregistrement ouvert par 9 apprenants, dont 2 absents sur 4' },
      { cle: 'rappels', texte: 'Rappels envoyés à 29 apprenants : dim. 3 janv. à 08:00, lun. 4 janv. à 07:45 · 2 apprenants ont coupé leurs rappels' },
    ])
  })

  it('aucun pourcentage : le taux de présence est une règle du serveur (absences justifiées), jamais refaite ici', () => {
    for (const fiche of [FICHE_FORMATEUR, FICHE_GESTION, FICHE_KLASSCI_FORMATEUR]) {
      for (const e of elements(fiche).filter((x) => x.genre === 'seance')) {
        expect(textes(chiffresDeSeance(e, FUSEAU)).join(' ')).not.toContain('%')
      }
    }
  })

  it('séance facultative : ses présents, dits facultatifs, sans absents', () => {
    const permanence = lu(FICHE_FORMATEUR, 'Permanence')
    expect(textes(chiffresDeSeance(permanence, FUSEAU))).toEqual(['5 présents sur 31 (séance facultative)'])
    expect(absentsDeLaSeance(permanence, FUSEAU)).toBeNull()
  })

  it('séance en direct : les connectés ; séance à venir : les rappels coupés sans envoi', () => {
    expect(textes(chiffresDeSeance(lu(FICHE_FORMATEUR, 'Suites'), FUSEAU))).toEqual([
      '26 connectés sur 31', 'Rappels envoyés à 29 apprenants : lun. 18 janv. à 09:00',
    ])
    expect(textes(chiffresDeSeance(lu(FICHE_FORMATEUR, 'Brassage'), FUSEAU))).toEqual(['Aucun rappel envoyé · 2 apprenants ont coupé leurs rappels'])
  })

  it('singulier : un présent, un apprenant, un absent', () => {
    const seance = {
      ...lu(FICHE_FORMATEUR, 'Cinétique'),
      chiffres: {
        effectif: 2, connectes: null, presents: 1, ouvert_par: 1,
        absents: [{ id: 1, nom: 'A', justifiee: false, ouvert_le: '2027-01-05T10:00:00Z' }],
        rappels: { destinataires: 1, coupes: 1, envois: [{ palier_minutes: 15, envoye_le: '2027-01-04T06:45:00Z' }] },
      },
    }
    expect(textes(chiffresDeSeance(seance, FUSEAU))).toEqual([
      '1 présent sur 2', 'Enregistrement ouvert par 1 apprenant, dont 1 absent sur 1',
      'Rappels envoyés à 1 apprenant : lun. 4 janv. à 07:45 · 1 apprenant a coupé ses rappels',
    ])
  })

  it('école KLASSCI : aucune présence (null), donc ni « présent » ni « 0 »', () => {
    const passee = lu(FICHE_KLASSCI_FORMATEUR, 'Séance passée')
    expect(chiffresDeSeance(passee, 'Africa/Abidjan')).toEqual([])
    expect(absentsDeLaSeance(passee, 'Africa/Abidjan')).toBeNull()
  })

  it('sans `chiffres` (ligne d’un collègue, apprenant) : rien', () => {
    expect(chiffresDeSeance(lu(FICHE_FORMATEUR, 'Méiose'), FUSEAU)).toEqual([])
    expect(absentsDeLaSeance(lu(FICHE_FORMATEUR, 'Méiose'), FUSEAU)).toBeNull()
  })
})

describe('#913 F5a — la liste des absents', () => {
  it('chaque absent : son nom, l’absence justifiée, et son ouverture de l’enregistrement dans le fuseau de l’école', () => {
    expect(absentsDeLaSeance(lu(FICHE_FORMATEUR, 'Cinétique'), FUSEAU)).toEqual([
      { id: 501, nom: 'Mariam Coulibaly', justifiee: false, ouvert: false, ouverture: 'pas encore ouvert' },
      { id: 502, nom: 'Serge Bamba', justifiee: false, ouvert: true, ouverture: 'ouvert le ven. 8 janv.' },
      { id: 503, nom: 'Fatou Diallo', justifiee: true, ouvert: false, ouverture: 'pas encore ouvert' },
      // 22:30 UTC le 5 est 23:30 le 5 à Lagos (GMT+1) : le jour de l'école.
      { id: 504, nom: 'Moussa Sanogo', justifiee: false, ouvert: true, ouverture: 'ouvert le mar. 5 janv.' },
    ])
    expect(titreDesAbsents(lu(FICHE_FORMATEUR, 'Cinétique'))).toBe('Absents (4) : qui a ouvert l’enregistrement')
  })

  it('sans enregistrement disponible (`ouvert_par` null) : aucune mention d’ouverture', () => {
    const meiose = lu(FICHE_GESTION, 'Méiose')
    expect(absentsDeLaSeance(meiose, FUSEAU)).toEqual([{ id: 505, nom: 'Awa Traoré', justifiee: false, ouvert: false, ouverture: null }])
    expect(titreDesAbsents(meiose)).toBe('Absents (1)')
  })
})

describe('#913 F5a — les chiffres d’une évaluation', () => {
  it('copies rendues sur l’effectif, à corriger, moyenne à la virgule', () => {
    expect(chiffresDEvaluation(lu(FICHE_FORMATEUR, 'Devoir 1'))).toEqual([
      { cle: 'rendus', texte: '24 copies rendues sur 31' },
      { cle: 'a_corriger', texte: '6 à corriger' },
      { cle: 'moyenne', texte: 'Moyenne 12,5/20' },
    ])
  })

  it('aucune copie : ni « à corriger » ni moyenne inventée', () => {
    expect(textes(chiffresDEvaluation(lu(FICHE_FORMATEUR, 'Contrôle')))).toEqual(['0 copie rendue sur 31'])
    expect(chiffresDEvaluation(lu(FICHE_FORMATEUR, 'Devoir SVT'))).toEqual([])
  })
})

describe('#913 F5a — « Mes séances » et « Toute la classe »', () => {
  it('deux portées, « Mes séances » d’abord', () => {
    expect(PORTEES.map((p) => [p.valeur, p.libelle])).toEqual([['miennes', 'Mes séances'], ['classe', 'Toute la classe']])
  })

  it('« Mes séances » : les lignes dont le serveur rend les chiffres au formateur (teacherOwns, auteur)', () => {
    const titres = (portee) => elements(FICHE_FORMATEUR).filter((e) => passeLaPortee(e, portee)).map((e) => e.titre)
    expect(titres('miennes')).toEqual(['Cinétique', 'Permanence', 'Devoir 1', 'Contrôle', 'Suites', 'Brassage'])
    expect(titres('classe')).toHaveLength(8)
    expect(estAMoi(lu(FICHE_FORMATEUR, 'Méiose'))).toBe(false)
  })

  it('la mention « réservés » : pour le formateur, sur la ligne d’un collègue seulement', () => {
    expect(MENTION_RESERVEE).toBe('Chiffres réservés à son enseignant')
    expect(reserveeAuCollegue(lu(FICHE_FORMATEUR, 'Méiose'), 'formateur')).toBe(true)
    expect(reserveeAuCollegue(lu(FICHE_FORMATEUR, 'Cinétique'), 'formateur')).toBe(false)
    expect(reserveeAuCollegue(lu(FICHE_GESTION, 'Méiose'), 'gestion')).toBe(false)
    expect(reserveeAuCollegue({ chiffres: null }, 'apprenant')).toBe(false)
  })
})

describe('#913 F5a — les gestes du personnel', () => {
  const fiche = (id) => ({ name: 'seance-details', params: { id } })

  it('formateur : « Rejoindre la visio » en direct, « Fiche de séance » sinon, « Corriger (n) » ses copies', () => {
    expect(gesteDuPersonnel(lu(FICHE_FORMATEUR, 'Suites'), 'formateur')).toEqual({ genre: 'rejoindre', texte: 'Rejoindre la visio', to: fiche('41'), accent: true })
    expect(gesteDuPersonnel(lu(FICHE_FORMATEUR, 'Cinétique'), 'formateur')).toEqual({ genre: 'fiche', texte: 'Fiche de séance', to: fiche('31'), accent: false })
    expect(gesteDuPersonnel(lu(FICHE_FORMATEUR, 'Devoir 1'), 'formateur')).toEqual({
      genre: 'corriger', texte: 'Corriger (6)', to: { name: 'EvaluationCorrections', params: { id: '71' } }, accent: true,
    })
    expect(gesteDuPersonnel(lu(FICHE_FORMATEUR, 'Contrôle'), 'formateur')).toBeNull()
  })

  it('formateur : rien sur la ligne d’un collègue', () => {
    expect(gesteDuPersonnel(lu(FICHE_FORMATEUR, 'Méiose'), 'formateur')).toBeNull()
    expect(gesteDuPersonnel(lu(FICHE_FORMATEUR, 'Devoir SVT'), 'formateur')).toBeNull()
  })

  it('gestion : la fiche de chaque séance ; jamais « Corriger » (page réservée à l’enseignant)', () => {
    expect(gesteDuPersonnel(lu(FICHE_GESTION, 'Méiose'), 'gestion')).toEqual({ genre: 'fiche', texte: 'Fiche de séance', to: fiche('32'), accent: false })
    expect(gesteDuPersonnel(lu(FICHE_GESTION, 'Devoir 1'), 'gestion')).toBeNull()
  })

  it('aucun geste du personnel ne mène à une page d’apprenant', () => {
    for (const [f, lecteur] of [[FICHE_FORMATEUR, 'formateur'], [FICHE_GESTION, 'gestion']]) {
      for (const e of elements(f)) {
        const geste = gesteDuPersonnel(e, lecteur)
        if (geste) expect(['seance-details', 'EvaluationCorrections']).toContain(geste.to.name)
      }
    }
  })
})
