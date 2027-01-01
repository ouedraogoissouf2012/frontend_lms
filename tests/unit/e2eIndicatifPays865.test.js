// @vitest-environment node
/**
 * #865 T53 — les verdicts PURS du parcours E2E de l'indicatif du téléphone (e2e/indicatif-pays.mjs) : chacun vu VERT
 * sur la mesure de la page attendue et ROUGE sur celle de la page d'avant T53 (aucun bouton, aucune liste, le numéro
 * envoyé tel quel) ou sur un défaut précis ; puis le câblage du parcours et son pas dans le flux E2E.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ATTENDU_T53, CAPTURES_T53, SAISIES_T53, SAISIE_TROP_LONGUE, TAILLES_T53, controlerLaFermeture, controlerLaListe,
  controlerLaLongueur, controlerLaRecherche, controlerLeBouton, controlerLeTelephone, nomDeCaptureT53,
} from '../../e2e/indicatif-pays.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const BOUTON = Object.freeze({ texte: '+225', nom: 'Indicatif du pays : Côte d’Ivoire (+225)', expanded: 'false', popup: 'listbox' })
const OPTIONS = Object.freeze([
  ...Array.from({ length: 244 }, (_, i) => ({ nom: `Pays ${i}`, indicatif: `+${i + 1}` })),
  { nom: 'Côte d’Ivoire', indicatif: '+225' },
])
const LISTE = Object.freeze({ expanded: 'true', options: OPTIONS, rechercheAuFocus: true, role: 'combobox', relie: true, activeValide: true, dansLaFenetre: true, pageImmobile: true })

describe('#865 T53 — ce que le parcours attend', () => {
  it('la décision du user, écrite en clair et figée', () => {
    expect(ATTENDU_T53).toEqual({
      defaut: '+225', nomDefaut: 'Côte d’Ivoire', minPays: 240, recherche: 'burk', trouve: 'Burkina Faso', indicatifTrouve: '+226',
      messageLongueur: '40 caractères au plus, indicatif compris.',
    })
    expect(Object.isFrozen(ATTENDU_T53)).toBe(true)
    expect(SAISIES_T53.map((s) => [s.saisie, s.attendu, s.bouton])).toEqual([
      ['70 00 00 00', '+226 70 00 00 00', '+226'],
      ['+225 07 00 00 00 00', '+225 07 00 00 00 00', '+225'],
      ['00225 07 00 00 00 00', '+225 07 00 00 00 00', '+225'],
      ['+33 6 12 34 56 78', '+33 6 12 34 56 78', '+33'],
    ])
    expect(`+225 ${SAISIE_TROP_LONGUE}`).toHaveLength(41)
    expect(TAILLES_T53.map((t) => t.width)).toEqual([1920, 390])
    expect(CAPTURES_T53).toBe(2 * TAILLES_T53.length)
    expect(nomDeCaptureT53('sombre', 'telephone')).toBe('indicatif-pays/liste-ouverte_sombre_telephone.png')
  })
})

describe('#865 T53 — (a) le bouton', () => {
  it('VERT : « +225 », nommé par la Côte d’Ivoire, fermé, annoncé comme une liste', () => {
    expect(controlerLeBouton(BOUTON)).toBeNull()
    expect(controlerLeBouton({ ...BOUTON, texte: '+226', nom: 'Indicatif du pays : Burkina Faso (+226)' }, '+226')).toBeNull()
  })
  it('ROUGE : absent (page d’avant T53), autre texte, sans pays, ouvert, sans aria-haspopup', () => {
    expect(controlerLeBouton(null)).toMatch(/aucun bouton/)
    expect(controlerLeBouton({ ...BOUTON, texte: '+226' })).toMatch(/« \+226 » au lieu de « \+225 »/)
    expect(controlerLeBouton({ ...BOUTON, nom: '+225' })).toMatch(/sans « Côte d’Ivoire »/)
    expect(controlerLeBouton({ ...BOUTON, expanded: 'true' })).toMatch(/aria-expanded/)
    expect(controlerLeBouton({ ...BOUTON, popup: null })).toMatch(/aria-haspopup/)
  })
})

describe('#865 T53 — (b) la liste et (c) la recherche', () => {
  it('VERT : tous les pays, la Côte d’Ivoire en +225, la recherche reliée et au focus', () => {
    expect(controlerLaListe(LISTE)).toBeNull()
  })
  it('ROUGE : absente, trop courte, sans +225, sans focus, non reliée, sans option active, hors fenêtre', () => {
    expect(controlerLaListe(null)).toBe('aucune liste ouverte')
    expect(controlerLaListe({ ...LISTE, options: OPTIONS.slice(-10) })).toMatch(/10 pays proposés/)
    expect(controlerLaListe({ ...LISTE, options: OPTIONS.slice(0, 244) })).toMatch(/Côte d’Ivoire » : absente/)
    expect(controlerLaListe({ ...LISTE, rechercheAuFocus: false })).toMatch(/focus/)
    expect(controlerLaListe({ ...LISTE, relie: false })).toMatch(/combobox/)
    expect(controlerLaListe({ ...LISTE, activeValide: false })).toMatch(/aria-activedescendant/)
    expect(controlerLaListe({ ...LISTE, dansLaFenetre: false })).toMatch(/déborde/)
    // La page de b44088f0 à 1920 : la liste ne tient pas sous le bouton, la page défile pour montrer l'option active.
    expect(controlerLaListe({ ...LISTE, pageImmobile: false })).toMatch(/la page défile/)
  })
  it('la recherche « burk » : le seul Burkina Faso, +226', () => {
    expect(controlerLaRecherche([{ nom: 'Burkina Faso', indicatif: '+226' }])).toBeNull()
    expect(controlerLaRecherche([])).toMatch(/aucun pays/)
    expect(controlerLaRecherche([{ nom: 'Burkina Faso', indicatif: '+226' }, { nom: 'Burundi', indicatif: '+257' }])).toMatch(/Burundi/)
  })
})

describe('#865 T53 — (d) la fermeture, (e) le corps, (f) la longueur', () => {
  const FERME = Object.freeze({ bouton: { texte: '+226', expanded: 'false' }, listeVisible: false, focusSurLeBouton: true })
  it('la fermeture : VERT, puis ROUGE liste ouverte, autre indicatif, focus perdu', () => {
    expect(controlerLaFermeture(FERME, '+226')).toBeNull()
    expect(controlerLaFermeture({ ...FERME, listeVisible: true }, '+226')).toMatch(/reste ouverte/)
    expect(controlerLaFermeture(FERME, '+225')).toMatch(/au lieu de « \+225 »/)
    expect(controlerLaFermeture({ ...FERME, focusSurLeBouton: false }, '+226')).toMatch(/focus/)
    expect(controlerLaFermeture({ ...FERME, bouton: null }, '+226')).toMatch(/aucun bouton/)
  })
  it('le corps : l’indicatif précède le numéro, jamais doublé, jamais le pays', () => {
    const [choisi, , zeros, autre] = SAISIES_T53
    expect(controlerLeTelephone({ telephone_demandeur: '+226 70 00 00 00' }, choisi, '+226')).toBeNull()
    expect(controlerLeTelephone({ telephone_demandeur: '+225 07 00 00 00 00' }, zeros, '+225')).toBeNull()
    expect(controlerLeTelephone({ telephone_demandeur: '+33 6 12 34 56 78' }, autre, '+33')).toBeNull()
    // La page d'avant T53 envoie le numéro tel quel.
    expect(controlerLeTelephone({ telephone_demandeur: '70 00 00 00' }, choisi, null)).toMatch(/« 70 00 00 00 » au lieu de « \+226 70 00 00 00 »/)
    expect(controlerLeTelephone({ telephone_demandeur: '+225 00225 07 00 00 00 00' }, zeros, '+225')).toMatch(/au lieu de/)
    expect(controlerLeTelephone({ telephone_demandeur: '+33 6 12 34 56 78' }, autre, '+225')).toMatch(/bouton : « \+225 »/)
    expect(controlerLeTelephone({ telephone_demandeur: '+226 70 00 00 00', pays_telephone: 'BF' }, choisi, '+226')).toMatch(/pays choisi part/)
    expect(controlerLeTelephone(null, choisi, '+226')).toBe('aucune demande POST lue')
  })
  it('la longueur : accusée par le message qui compte l’indicatif', () => {
    expect(controlerLaLongueur({ invalide: true, message: '40 caractères au plus, indicatif compris.' })).toBeNull()
    expect(controlerLaLongueur({ invalide: false, message: null })).toMatch(/pas accusé/)
    expect(controlerLaLongueur({ invalide: true, message: '40 caractères au plus.' })).toMatch(/au lieu de/)
  })
})

describe('#865 T53 — le parcours et son pas dans le flux E2E', () => {
  it('le parcours juge (a) à (f), intercepte chaque POST et capture la liste ouverte', () => {
    const parcours = lire('e2e/parcours-indicatif-pays.mjs')
    for (const v of ['controlerLeBouton(', 'controlerLaListe(', 'controlerLesContrastes(', 'controlerLaRecherche(', 'controlerLaFermeture(', 'controlerLeTelephone(', 'controlerLaLongueur(']) {
      expect(parcours).toContain(v)
    }
    expect(parcours).toContain("page.route('**/school-requests'")
    expect(parcours).toContain('route.fulfill({ status: 422')
    expect(parcours).toContain("press('Escape'")
    expect(parcours).toContain('nomDeCaptureT53(schema.nom, t.nom)')
    // La liste entière dans la fenêtre, en hauteur aussi (défaut vu sur la capture 1920 du 01/01).
    expect(parcours).toContain('panneau.bottom <= window.innerHeight + 1')
    expect(parcours).toContain('ouverte.liste.pageImmobile = defilementAvant !== null && defilementApres === defilementAvant')
  })

  it('joué même si un parcours précédent a rougi, avant le relevé #894, sa sortie lue et gardée', () => {
    const flux = lire('.github/workflows/e2e.yml')
    const NOM = '- name: L indicatif du telephone, tous les pays (#865 T53'
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // Le pas se lit jusqu'au suivant (modèle de #913).
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: L indicatif du telephone, tous les pays \(#865 T53[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-indicatif-pays.mjs" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/indicatif-pays.md')
    expect(flux).toContain('sortie/indicatif-pays.json')
  })
})
