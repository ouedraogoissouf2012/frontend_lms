/**
 * #847 — les verdicts PURS du parcours E2E de /ouvrir-une-ecole (e2e/ouvrir-une-ecole.mjs) : chacun vu VERT sur une
 * mesure de la maquette « Proposition 2 » et ROUGE sur celle de la carte de #843 (la page d'avant), ou sur un défaut
 * précis (panneau absent, colonne trop large, défilement, bordure pâle, aria manquant, thèmes différents).
 */
import { describe, expect, it } from 'vitest'
import {
  CAPTURES_ATTENDUES, CHAMPS_VISIBLES, COLONNE_MAX, ERREURS_ATTENDUES, ETATS, MESSAGES_ATTENDUS, PANNEAU, REPONSE_422, SAISIE_ERREURS, TAILLES_847,
  comparerLesThemes, controlerLEnvoi, controlerLaMiseEnPage, controlerLesBordures, controlerLesChamps, controlerLesErreurs,
  largeurDuPanneau, nomDeCapture, resumeMarkdown, saisieValide, signatureDesCouleurs,
} from '../../e2e/ouvrir-une-ecole.mjs'

// La maquette en grand écran (1920) : panneau de 600px collé à gauche, colonne de 440px centrée dans le reste.
const GRAND = {
  fenetre: 1920, debordement: false, coupes: [],
  panneau: { fond: PANNEAU, largeur: 600, gauche: 0 }, bandeau: null,
  zone: { gauche: 600, droite: 1920 }, colonne: { largeur: 440, gauche: 1040, droite: 1480 }, sections: null,
}
// Au téléphone (390) : le bandeau en haut, la colonne de 350px, les deux sections dessous.
const TELEPHONE = {
  fenetre: 390, debordement: false, coupes: [],
  panneau: null, bandeau: { fond: PANNEAU, haut: 0 },
  zone: { gauche: 0, droite: 390 }, colonne: { largeur: 350, gauche: 20, droite: 370 }, sections: { etapes: true, atouts: true },
}
// La carte de #843 (la page d'avant) en grand écran : ni panneau, ni bandeau.
const CARTE_843 = {
  fenetre: 1920, debordement: false, coupes: [], panneau: null, bandeau: null,
  zone: { gauche: 0, droite: 1920 }, colonne: { largeur: 384, gauche: 768, droite: 1152 }, sections: null,
}

describe('#847 — situations, tailles, captures', () => {
  it('3 états × 2 thèmes × 3 tailles (dont 1024, la plus petite coupée en deux), plus la 422 et « Autre » par thème (#865 E01)', () => {
    expect(ETATS).toEqual(['formulaire', 'erreurs', 'envoyee'])
    expect(TAILLES_847.map((t) => [t.nom, t.width])).toEqual([['grand', 1920], ['portable', 1024], ['telephone', 390]])
    expect(CAPTURES_ATTENDUES).toBe(21)
    expect(nomDeCapture('erreurs', 'sombre', 'portable')).toBe('ouvrir-une-ecole/erreurs_sombre_portable.png')
  })

  it('les saisies : l’état « erreurs » de la maquette ; une adresse valide propre à chaque thème', () => {
    expect(SAISIE_ERREURS.email_demandeur).toBe('direction@monecole')
    expect(SAISIE_ERREURS.usage_prevu).toBe('Licence')
    // #865 E01 : le type d'établissement, exigé et non choisi dans cet état, est accusé avec eux.
    expect(ERREURS_ATTENDUES).toEqual(['email_demandeur', 'type_etablissement', 'usage_prevu'])
    expect(Object.keys(MESSAGES_ATTENDUS)).toEqual(ERREURS_ATTENDUES)
    expect(saisieValide('clair').email_demandeur).not.toBe(saisieValide('sombre').email_demandeur)
    expect(saisieValide('clair').email_demandeur).toMatch(/@e2e\.test$/)
    // #865 : le code d'école souhaité est retiré ; la 422 simulée accuse le téléphone, le seul champ facultatif.
    expect(Object.keys(REPONSE_422.errors)).toEqual(['telephone_demandeur'])
  })
})

describe('#847 — (a) la mise en page', () => {
  it('le panneau : clamp(360px, 42 %, 600px)', () => {
    expect(largeurDuPanneau(1920)).toBe(600)
    expect(largeurDuPanneau(1024)).toBeCloseTo(430.08, 2)
    expect(largeurDuPanneau(800)).toBe(360)
  })

  it('VERT : la maquette en grand écran, à 1024 et au téléphone', () => {
    expect(controlerLaMiseEnPage(GRAND, 'formulaire')).toBeNull()
    const portable = { ...GRAND, fenetre: 1024, panneau: { ...GRAND.panneau, largeur: 430 }, zone: { gauche: 430, droite: 1024 }, colonne: { largeur: 440, gauche: 507, droite: 947 } }
    expect(controlerLaMiseEnPage(portable, 'erreurs')).toBeNull()
    expect(controlerLaMiseEnPage(TELEPHONE, 'formulaire')).toBeNull()
    expect(controlerLaMiseEnPage({ ...TELEPHONE, sections: null }, 'envoyee')).toBeNull()
  })

  it('ROUGE : la carte de #843, sans panneau ni bandeau', () => {
    expect(controlerLaMiseEnPage(CARTE_843, 'formulaire')).toMatch(/aucun panneau/)
    expect(controlerLaMiseEnPage({ ...CARTE_843, fenetre: 390, zone: { gauche: 0, droite: 390 }, colonne: { largeur: 350, gauche: 20, droite: 370 } }, 'formulaire'))
      .toMatch(/aucun bandeau bleu en haut.*Comment ça se passe/)
  })

  it('ROUGE : un panneau d’une autre couleur, trop large ou décollé ; un bandeau sur grand écran', () => {
    expect(controlerLaMiseEnPage({ ...GRAND, panneau: { fond: 'rgb(30, 64, 175)', largeur: 600, gauche: 0 } }, 'formulaire')).toMatch(/panneau de fond rgb\(30, 64, 175\)/)
    expect(controlerLaMiseEnPage({ ...GRAND, panneau: { ...GRAND.panneau, largeur: 806 } }, 'formulaire')).toMatch(/806px, attendu 600px/)
    expect(controlerLaMiseEnPage({ ...GRAND, panneau: { ...GRAND.panneau, gauche: 24 } }, 'formulaire')).toMatch(/décollé/)
    expect(controlerLaMiseEnPage({ ...GRAND, bandeau: { fond: PANNEAU, haut: 0 } }, 'formulaire')).toMatch(/bandeau de téléphone/)
  })

  it('ROUGE : une colonne trop large ou décentrée ; 480px permis pour la seule demande envoyée', () => {
    expect(COLONNE_MAX).toEqual({ formulaire: 440, erreurs: 440, envoyee: 480 })
    const large = { ...GRAND, colonne: { largeur: 480, gauche: 1020, droite: 1500 } }
    expect(controlerLaMiseEnPage(large, 'formulaire')).toMatch(/480px \(440px au plus\)/)
    expect(controlerLaMiseEnPage(large, 'envoyee')).toBeNull()
    expect(controlerLaMiseEnPage({ ...GRAND, colonne: { largeur: 440, gauche: 650, droite: 1090 } }, 'formulaire')).toMatch(/non centrée/)
  })

  it('ROUGE : un défilement horizontal, un texte coupé, un panneau au téléphone, des sections absentes', () => {
    expect(controlerLaMiseEnPage({ ...TELEPHONE, debordement: true }, 'formulaire')).toMatch(/défilement horizontal/)
    expect(controlerLaMiseEnPage({ ...GRAND, coupes: ['Votre école en ligne, prête à enseigner.'] }, 'formulaire')).toMatch(/1 texte\(s\) coupé/)
    expect(controlerLaMiseEnPage({ ...TELEPHONE, panneau: { fond: PANNEAU, largeur: 360, gauche: 0 } }, 'formulaire')).toMatch(/panneau latéral visible/)
    expect(controlerLaMiseEnPage({ ...TELEPHONE, sections: { etapes: true, atouts: false } }, 'erreurs')).toMatch(/Ce que votre école aura/)
    expect(controlerLaMiseEnPage({ ...GRAND, colonne: null }, 'envoyee')).toMatch(/role="status"/)
  })
})

describe('#847 — (b) les bordures de champ', () => {
  it('VERT : la bordure de la maquette (#7c8799 sur blanc, 3,6:1) ; le pire est relevé', () => {
    const { defaut, pire } = controlerLesBordures([
      { id: 'nom_demandeur', bordure: 'rgb(124, 135, 153)', fond: 'rgb(255, 255, 255)' },
      { id: 'email_demandeur', bordure: 'rgb(185, 28, 28)', fond: 'rgb(255, 255, 255)' },
    ])
    expect(defaut).toBeNull()
    expect(pire.id).toBe('nom_demandeur')
    expect(pire.rapport).toBeGreaterThanOrEqual(3.5)
    expect(pire.rapport).toBeLessThan(3.7)
  })
  it('ROUGE : une bordure gris pâle (#d1d5db) ; un fond illisible ; aucun champ', () => {
    expect(controlerLesBordures([{ id: 'nom_ecole', bordure: 'rgb(209, 213, 219)', fond: 'rgb(255, 255, 255)' }]).defaut).toMatch(/#nom_ecole 1\.\d+:1/)
    expect(controlerLesBordures([{ id: 'nom_ecole', bordure: 'rgb(124, 135, 153)', fond: null }]).defaut).toMatch(/non mesurable/)
    expect(controlerLesBordures([]).defaut).toBe('aucun champ mesuré')
  })
})

describe('#847 — (c) les champs, les erreurs, l’envoi', () => {
  it('les champs : VERT pour 5 visibles (dont le type, #865 E01) et la zone facultative fermée ; ROUGE sinon', () => {
    const bon = { visibles: [...CHAMPS_VISIBLES], facultatifs: { expanded: 'false', zoneCachee: true } }
    expect(controlerLesChamps(bon)).toBeNull()
    expect(controlerLesChamps({ ...bon, visibles: [...CHAMPS_VISIBLES, 'telephone_demandeur'] })).toMatch(/champs visibles/)
    expect(controlerLesChamps({ ...bon, facultatifs: null })).toMatch(/aucun bouton aria-expanded/)
    expect(controlerLesChamps({ ...bon, facultatifs: { expanded: 'true', zoneCachee: false } })).toMatch(/aria-expanded = « true ».*pas cachée/)
  })

  it('les erreurs : VERT pour l’état de la maquette ; ROUGE pour la page d’avant (validation native, rien d’annoncé)', () => {
    const bon = {
      invalides: ['usage_prevu', 'type_etablissement', 'email_demandeur'],
      descriptions: {
        email_demandeur: 'Adresse incomplète : il manque la fin',
        type_etablissement: 'Choisissez le type de votre établissement.',
        usage_prevu: 'Décrivez-les en 10 caractères au moins.',
      },
      alerte: {
        texte: "3 champs à corriger avant l'envoi Adresse e-mail · Type d'établissement · Formations prévues",
        liens: ['#email_demandeur', '#type_etablissement', '#usage_prevu'],
      },
    }
    expect(controlerLesErreurs(bon, ERREURS_ATTENDUES, { usage_prevu: 'Décrivez-les en 10 caractères au moins.' })).toBeNull()
    const avant = controlerLesErreurs({ invalides: [], descriptions: {}, alerte: null }, ERREURS_ATTENDUES)
    expect(avant).toMatch(/aria-invalid sur : aucun champ/)
    expect(avant).toMatch(/aucun encadré role="alert"/)
    expect(controlerLesErreurs({ ...bon, alerte: { ...bon.alerte, liens: ['#email_demandeur'] } }, ERREURS_ATTENDUES)).toMatch(/liens de l’encadré/)
    expect(controlerLesErreurs({ ...bon, descriptions: { email_demandeur: 'x' } }, ERREURS_ATTENDUES)).toMatch(/#usage_prevu : aria-describedby/)
    expect(controlerLesErreurs(bon, ERREURS_ATTENDUES, { usage_prevu: 'Autre message.' })).toMatch(/au lieu de « Autre message. »/)
  })

  it('le compte de l’encadré s’accorde : « 1 champ à corriger »', () => {
    const un = { invalides: ['telephone_demandeur'], descriptions: { telephone_demandeur: 'Ce numéro de téléphone est refusé.' }, alerte: { texte: "1 champ à corriger avant l'envoi", liens: ['#telephone_demandeur'] } }
    expect(controlerLesErreurs(un, ['telephone_demandeur'])).toBeNull()
  })

  it('l’envoi : VERT pour l’écran de la maquette ; ROUGE pour le bandeau vert d’avant', () => {
    const saisie = saisieValide('clair')
    const statut = {
      texte: `Demande envoyée Merci. ${saisie.nom_ecole} Étape terminée ${saisie.email_demandeur} Rien reçu ? Regardez dans les courriers indésirables`,
      etape1: 'Étape terminée : Demande envoyée C’est fait.',
      retour: true,
    }
    expect(controlerLEnvoi(statut, saisie)).toBeNull()
    expect(controlerLEnvoi(null, saisie)).toMatch(/aucun écran role="status"/)
    expect(controlerLEnvoi({ ...statut, etape1: '1 Vous envoyez la demande' }, saisie)).toMatch(/pas dite terminée/)
    expect(controlerLEnvoi({ ...statut, texte: 'Demande envoyée', retour: false }, saisie)).toMatch(/n’est pas nommée.*pas rappelée.*indésirables.*Retour/)
  })
})

describe('#847 — (d) les mêmes couleurs en clair et en sombre', () => {
  const mesure = {
    panneau: { fond: PANNEAU }, bandeau: null,
    textes: [{ texte: 'Votre nom', couleur: 'rgb(30, 41, 59)', fond: 'rgb(255, 255, 255)' }],
    bordures: [{ id: 'nom_demandeur', bordure: 'rgb(124, 135, 153)', fond: 'rgb(255, 255, 255)' }],
  }

  it('VERT : deux signatures égales', () => {
    expect(comparerLesThemes(signatureDesCouleurs(mesure), signatureDesCouleurs(structuredClone(mesure)))).toBeNull()
  })

  it('l’adresse propre à chaque thème ne compte pas : seules les couleurs comptent', () => {
    const avec = (theme) => ({ ...mesure, textes: [{ texte: `un lien arrive à e2e-847-${theme}@e2e.test`, couleur: 'rgb(15, 23, 42)', fond: 'rgb(255, 255, 255)' }] })
    expect(comparerLesThemes(signatureDesCouleurs(avec('clair')), signatureDesCouleurs(avec('sombre')))).toBeNull()
  })

  it('ROUGE : un libellé qui suit le thème ; une situation non mesurée', () => {
    const sombre = { ...mesure, textes: [{ ...mesure.textes[0], couleur: 'rgb(241, 245, 249)' }] }
    expect(comparerLesThemes(signatureDesCouleurs(mesure), signatureDesCouleurs(sombre))).toMatch(/1 différence\(s\).*Votre nom.*rgb\(241, 245, 249\)/)
    expect(comparerLesThemes(signatureDesCouleurs(mesure), null)).toMatch(/pas été mesurée/)
  })
})

describe('#847 — le résumé', () => {
  it('compte les ROUGE et liste les captures', () => {
    const md = resumeMarkdown([{ controle: 'a', verdict: 'ROUGE', defaut: 'x' }, { controle: 'b', verdict: 'VERT' }], ['ouvrir-une-ecole/formulaire_clair_grand.png'])
    expect(md).toContain('2 contrôles, 1 ROUGE')
    expect(md).toContain('- ouvrir-une-ecole/formulaire_clair_grand.png')
  })
})
