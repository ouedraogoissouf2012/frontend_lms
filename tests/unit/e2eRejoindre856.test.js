// @vitest-environment node
/**
 * #856 : les constats purs du parcours E2E « Rejoindre une classe » (e2e/rejoindre-une-classe.mjs). L'égalité de ses
 * textes avec ceux du front est verrouillée dans tests/unit/rejoindre856.test.js.
 */
import { describe, expect, it } from 'vitest'
import {
  AUTRE_CLASSE, CODE_INCONNU, ETATS, SAISIE, TAILLES_856, THEMES_856, constater, constaterLaRelecture, issueAttendue,
  nomDeCapture, resumer,
} from '../../e2e/rejoindre-une-classe.mjs'

const LISIBLE = { couleur: 'rgb(241, 245, 249)', fond: 'rgb(15, 23, 42)' }
const CARTE = { carte: { largeur: 480, gauche: 720, droite: 1200 }, zone: { gauche: 244, droite: 1676 }, debordement: 0 }
const textes = (...t) => t.map((texte) => ({ texte, ...LISIBLE }))

const SAISIE_LUE = {
  titre: SAISIE.titre,
  textes: textes(SAISIE.titre, SAISIE.consigne, SAISIE.libelleChamp, SAISIE.aide, SAISIE.bouton, SAISIE.note),
  texteCarte: Object.values(SAISIE).join(' '),
  liens: [],
  boutons: [SAISIE.bouton],
  alerte: '',
  statut: '',
  champ: { invalide: 'false', decritPar: 'join-aide', valeur: '', focalise: false },
  ...CARTE,
}

function issueLue(etat, libelle) {
  const a = issueAttendue(etat, libelle)
  return {
    titre: a.titre,
    textes: textes(a.titre, a.phrase, ...a.liens.map((l) => l.texte), AUTRE_CLASSE),
    texteCarte: `${a.titre} ${a.phrase}`,
    liens: a.liens,
    boutons: [AUTRE_CLASSE],
    alerte: '',
    statut: `${a.titre} ${a.phrase}`,
    champ: null,
    ...CARTE,
  }
}

const rouges = (etat, lu, ctx = { taille: 'grand' }) => constater(etat, lu, ctx).filter((c) => !c.vert).map((c) => c.libelle)

describe('#856 — constats de la saisie et du refus', () => {
  it('la saisie de la maquette est verte', () => {
    expect(rouges('saisie', SAISIE_LUE)).toEqual([])
  })

  it('l’écran d’avant (FormPage, « Rejoindre », consigne d’avant) est rouge pour ses textes', () => {
    const avant = { ...SAISIE_LUE, textes: textes('Rejoindre une classe', 'Entrez ici le code d’inscription remis par votre formateur.', "Code d'inscription", 'Rejoindre'), boutons: ['Rejoindre'], texteCarte: 'Rejoindre une classe' }
    expect(rouges('saisie', avant)).toEqual([
      `la page dit « ${SAISIE.consigne} »`,
      `la page dit « ${SAISIE.note} »`,
      `le bouton dit « ${SAISIE.bouton} »`,
      `l’aide « ${SAISIE.aide} » est sous le champ`,
    ])
  })

  it('le refus : l’erreur sous le champ, le champ invalide et décrit par elle, l’aide remplacée', () => {
    const refuse = {
      ...SAISIE_LUE,
      textes: textes(SAISIE.titre, SAISIE.consigne, SAISIE.libelleChamp, CODE_INCONNU, SAISIE.bouton, SAISIE.note),
      alerte: CODE_INCONNU,
      champ: { invalide: 'true', decritPar: 'join-erreur', valeur: '876GVX', focalise: false },
    }
    expect(rouges('refuse', refuse)).toEqual([])
    expect(rouges('refuse', { ...refuse, champ: { ...refuse.champ, invalide: 'false' } })).toEqual(['le champ est invalide et décrit par l’erreur'])
    expect(rouges('refuse', { ...refuse, alerte: '' })).toEqual([`l’erreur dit « ${CODE_INCONNU} »`])
  })
})

describe('#856 — constats des trois issues', () => {
  it.each(['rejointe', 'deja_inscrit', 'en_attente'])('%s, telle que la maquette, est verte', (etat) => {
    expect(rouges(etat, issueLue(etat, '856 A E2E'), { taille: 'grand', libelle: '856 A E2E' })).toEqual([])
  })

  it('le titre porte le libellé RENDU par le serveur', () => {
    expect(issueAttendue('rejointe', 'L1 Info A').titre).toBe('Vous avez rejoint « L1 Info A »')
    expect(issueAttendue('en_attente', 'L1 Info A').titre).toBe('Demande envoyée pour « L1 Info A »')
    expect(issueAttendue('deja_inscrit', 'L1 Info A').titre).toBe('Vous êtes déjà inscrit dans « L1 Info A »')
  })

  it('l’écran d’avant, qui dit « rejoint » à un apprenant EN ATTENTE, est rouge', () => {
    const avant = { ...issueLue('rejointe', '856 B E2E'), titre: SAISIE.titre, statut: 'Vous avez rejoint la classe. — 856 B E2E', boutons: [] }
    expect(rouges('en_attente', avant, { taille: 'grand', libelle: '856 B E2E' })).toEqual(expect.arrayContaining([
      'le titre est « Demande envoyée pour « 856 B E2E » »',
      'la phrase de la maquette est dite',
      `« ${AUTRE_CLASSE} » est offert`,
    ]))
  })

  it('un lien vers une autre cible est rouge', () => {
    const lu = issueLue('rejointe', 'X')
    expect(rouges('rejointe', { ...lu, liens: [{ texte: 'Voir mes cours', vers: '/student/dashboard' }, lu.liens[1]] }, { taille: 'grand', libelle: 'X' }))
      .toEqual(['le lien « Voir mes cours » mène à /student/courses'])
  })
})

describe('#856 — la carte, les mots, le contraste', () => {
  it('« élève » ou « étudiant » dans la carte est rouge', () => {
    expect(rouges('saisie', { ...SAISIE_LUE, texteCarte: 'Code remis à l’élève' })).toEqual(['« apprenant » : ni « élève » ni « étudiant » dans la carte'])
    expect(rouges('saisie', { ...SAISIE_LUE, texteCarte: 'Espace Étudiant' })).toEqual(['« apprenant » : ni « élève » ni « étudiant » dans la carte'])
  })

  it('une carte trop large, décentrée, ou une page qui défile en largeur est rouge', () => {
    expect(rouges('saisie', { ...SAISIE_LUE, carte: { largeur: 1400, gauche: 260, droite: 1660 } })).toEqual(['la carte est large de 480px au plus'])
    expect(rouges('saisie', { ...SAISIE_LUE, carte: { largeur: 480, gauche: 260, droite: 740 } })).toEqual(['la carte est centrée dans sa zone'])
    expect(rouges('saisie', { ...SAISIE_LUE, debordement: 12 }, { taille: 'telephone' })).toEqual(['aucun défilement horizontal'])
    expect(rouges('saisie', { ...SAISIE_LUE, carte: null })).toEqual(['la carte de la maquette est affichée'])
  })

  it('au téléphone, le centrage n’est pas jugé (la carte occupe la largeur)', () => {
    expect(rouges('saisie', { ...SAISIE_LUE, carte: { largeur: 358, gauche: 16, droite: 374 }, zone: { gauche: 0, droite: 390 } }, { taille: 'telephone' })).toEqual([])
  })

  it('un texte sous 4,5:1, ou aucun texte lu, est rouge', () => {
    const pale = { ...SAISIE_LUE, textes: [...SAISIE_LUE.textes, { texte: 'pâle', couleur: 'rgb(51, 65, 85)', fond: 'rgb(15, 23, 42)' }] }
    expect(rouges('saisie', pale)).toEqual(['chaque texte se lit (≥ 4.5:1)'])
    expect(rouges('saisie', { ...SAISIE_LUE, textes: [] })).toEqual(expect.arrayContaining(['chaque texte se lit (≥ 4.5:1)']))
  })
})

describe('#856 — relecture, résumé, captures', () => {
  it('la relecture est verte sur 409 enrolment_pending, rouge sinon', () => {
    expect(constaterLaRelecture({ statut: 409, reason: 'enrolment_pending' }).vert).toBe(true)
    expect(constaterLaRelecture({ statut: 200, reason: undefined })).toMatchObject({ vert: false, lu: 'HTTP 200, reason (aucun)' })
  })

  const toutes = () => ETATS.flatMap((etat) => TAILLES_856.flatMap((t) => THEMES_856.map((th) => ({ etat, taille: t.nom, theme: th.nom, constats: [{ libelle: 'x', vert: true }] }))))
  const relu = constaterLaRelecture({ statut: 409, reason: 'enrolment_pending' })

  it('le résumé est vert avec toutes les lectures et la relecture', () => {
    expect(resumer(toutes(), { relecture: relu }).vert).toBe(true)
  })

  it('il est rouge sur un échec, une lecture manquante, un constat rouge ou sans relecture', () => {
    expect(resumer(toutes(), { relecture: relu, echec: 'connexion refusée' }).vert).toBe(false)
    expect(resumer(toutes().slice(1), { relecture: relu }).vert).toBe(false)
    const une = toutes()
    une[3] = { ...une[3], constats: [{ libelle: 'x', vert: false, lu: 'y' }] }
    expect(resumer(une, { relecture: relu }).vert).toBe(false)
    expect(resumer(toutes()).vert).toBe(false)
    expect(resumer([], { relecture: relu }).vert).toBe(false)
  })

  it('les captures gardent le même nom avant et après', () => {
    expect(nomDeCapture('en_attente', 'telephone', 'clair')).toBe('rejoindre-une-classe/en_attente_telephone_clair.png')
    expect(ETATS).toEqual(['saisie', 'refuse', 'rejointe', 'deja_inscrit', 'en_attente'])
  })
})
