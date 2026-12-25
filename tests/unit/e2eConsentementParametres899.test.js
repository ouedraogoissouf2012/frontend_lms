/**
 * #899 — les constats purs du parcours E2E « la gestion retire son consentement visio dans ses Paramètres »
 * (e2e/consentement-parametres.mjs), et son pas dans le flux. Sans section lue, sans réponse du serveur, ou sans
 * fenêtre lue, rien n'est vert.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  ATTENDU, FINALITES, ICI, TITRE, TOUT_RETIRER, VERS_PARAMETRES,
  constaterLaFenetre, constaterLaGestion, constaterLeCadre, constaterLeSupradmin, constaterUnGeste, ligneAttendue, resumer,
} from '../../e2e/consentement-parametres.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const lignesDe = (etat) => FINALITES.map(({ cle, libelle }) => ligneAttendue(libelle, etat[cle]))
const CADRE = { fond: 'rgb(255, 255, 255)', rayon: '12px', marge: '24px', titre: '20px 700' }
const FENETRE_APRES = `Enregistrement de la séance\nCaptation\nVotre choix vaut pour toutes vos séances, ${VERS_PARAMETRES}.`
const FENETRE_AVANT = `Enregistrement de la séance\nCaptation\nVotre choix vaut pour toutes vos séances, ${ICI}.`
const APRES = {
  section: true,
  cadre: { section: CADRE, voisine: CADRE },
  fenetre: FENETRE_APRES,
  gestes: [
    { geste: 'à l’ouverture', lu: { serveur: ATTENDU.depart, lignes: lignesDe(ATTENDU.depart) }, attendu: ATTENDU.depart },
    { geste: 'Retirer', lu: { serveur: ATTENDU.retirer, lignes: lignesDe(ATTENDU.retirer) }, attendu: ATTENDU.retirer },
  ],
}

describe('les textes recopiés sont ceux du produit', () => {
  it('VisioConsentSettings porte le titre, « Tout retirer » et le tiret de ses lignes', () => {
    const source = lire('src/components/visio/VisioConsentSettings.vue')
    expect(source).toContain(`>${TITRE}<`)
    expect(source).toContain(TOUT_RETIRER)
    expect(source).toMatch(/— \{\{ consent\.choix\.value\[finalite\.key\] \? 'accepté' : 'refusé' \}\}/)
  })
  it('les libellés des finalités et les deux portées sont ceux des constantes', () => {
    const constantes = lire('src/constants/visioConsent.js')
    for (const { cle, libelle } of FINALITES) {
      expect(constantes).toContain(`label: '${libelle}'`)
      expect(constantes).toContain(`'${cle}'`)
    }
    expect(constantes).toContain(VERS_PARAMETRES.replace("'", "\\'"))
    expect(constantes).toContain(ICI.replace("'", "\\'"))
  })
})

describe('constaterUnGeste', () => {
  it('le serveur et l’écran disent l’état attendu : vert', () => {
    expect(constaterUnGeste('g', { serveur: ATTENDU.retirer, lignes: lignesDe(ATTENDU.retirer) }, ATTENDU.retirer)
      .every((c) => c.vert)).toBe(true)
  })
  it('un POST perdu (le serveur dit encore tout accepté) : le constat du serveur rougit', () => {
    const [serveur, ecran] = constaterUnGeste('g', { serveur: ATTENDU.depart, lignes: lignesDe(ATTENDU.retirer) }, ATTENDU.retirer)
    expect(serveur.vert).toBe(false)
    expect(ecran.vert).toBe(true)
  })
  it('un écran resté sur l’ancien état : le constat de l’écran rougit', () => {
    const [, ecran] = constaterUnGeste('g', { serveur: ATTENDU.retirer, lignes: lignesDe(ATTENDU.depart) }, ATTENDU.retirer)
    expect(ecran.vert).toBe(false)
  })
  it('aucune réponse du serveur, aucune ligne : jamais vert', () => {
    expect(constaterUnGeste('g', { serveur: null, lignes: [] }, ATTENDU.depart).some((c) => c.vert)).toBe(false)
  })
})

describe('constaterLeCadre', () => {
  it('le même cadre que « Sécurité » : vert', () => {
    expect(constaterLeCadre(CADRE, CADRE).vert).toBe(true)
  })
  it('une section posée sans cadre (fond transparent, titre du navigateur) : rouge', () => {
    expect(constaterLeCadre({ fond: 'rgba(0, 0, 0, 0)', rayon: '0px', marge: '0px', titre: '24px 700' }, CADRE).vert).toBe(false)
    expect(constaterLeCadre({ ...CADRE, titre: '24px 700' }, CADRE).vert).toBe(false)
  })
  it('rien de mesuré : rouge', () => {
    expect(constaterLeCadre(null, CADRE).vert).toBe(false)
    expect(constaterLeCadre(CADRE, null).vert).toBe(false)
  })
})

describe('constaterLaFenetre', () => {
  it('la portée renvoie aux Paramètres : vert ; « ici » (avant #899) ou rien lu : rouge', () => {
    expect(constaterLaFenetre(FENETRE_APRES).vert).toBe(true)
    expect(constaterLaFenetre(FENETRE_AVANT)).toMatchObject({ vert: false, lu: 'ici' })
    expect(constaterLaFenetre('').vert).toBe(false)
  })
})

describe('constaterLaGestion', () => {
  it('section, cadre, gestes et fenêtre lus et justes : tout vert', () => {
    const c = constaterLaGestion(APRES)
    expect(c.length).toBe(1 + 1 + 1 + 2 * 2)
    expect(c.every((x) => x.vert)).toBe(true)
  })
  it('avant #899 : la fenêtre dit « ici » et la section est absente — deux constats rouges, rien d’autre', () => {
    const c = constaterLaGestion({ section: false, fenetre: FENETRE_AVANT })
    expect(c.map((x) => [x.vert, x.lu])).toEqual([[false, 'ici'], [false, 'absente']])
  })
  it('l’admin (sans fenêtre) : pas de constat de fenêtre', () => {
    const { fenetre, ...admin } = APRES
    expect(fenetre).toBeTruthy()
    expect(constaterLaGestion(admin).some((x) => x.libelle.includes('fenêtre'))).toBe(false)
  })
})

describe('constaterLeSupradmin', () => {
  it('page lue, pas de section, aucun appel : vert', () => {
    expect(constaterLeSupradmin({ pageLue: true, section: false, appels: [] }).every((c) => c.vert)).toBe(true)
  })
  it('section montée ou consentement lu pour le supradmin : rouge', () => {
    expect(constaterLeSupradmin({ pageLue: true, section: true, appels: [] })[1].vert).toBe(false)
    expect(constaterLeSupradmin({ pageLue: true, section: false, appels: ['GET /api/lms/visio/consent'] })[2].vert).toBe(false)
  })
  it('page non lue, appels non relevés : jamais vert par défaut', () => {
    expect(constaterLeSupradmin({ pageLue: false, section: false }).some((c) => c.vert)).toBe(false)
  })
})

describe('resumer', () => {
  it('vert seulement si chaque rôle est lu et vert', () => {
    const ok = { qui: 'admin — grand', echec: null, constats: constaterLaGestion(APRES) }
    expect(resumer([ok]).vert).toBe(true)
    expect(resumer([]).vert).toBe(false)
    expect(resumer([{ ...ok, echec: 'connexion refusée' }]).vert).toBe(false)
    expect(resumer([{ ...ok, constats: [] }]).vert).toBe(false)
    expect(resumer([{ ...ok, constats: constaterLaGestion({ section: false }) }]).vert).toBe(false)
  })
})

describe('#899 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Le consentement visio dans les Parametres de la gestion (#899'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(flux.indexOf(NOM)).toBeGreaterThan(-1)
    expect(etape).toMatch(/^- name: Le consentement visio dans les Parametres de la gestion \(#899[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/consentement-parametres.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/consentement-parametres-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-consentement-parametres.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/consentement-parametres-prepare.json" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux).toContain('cat sortie/consentement-parametres.md')
    expect(flux).toContain('sortie/consentement-parametres.json')
    expect(flux).toContain('sortie/consentement-parametres-prepare.json')
  })
})
