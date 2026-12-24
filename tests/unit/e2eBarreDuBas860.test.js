// @vitest-environment node
/**
 * #860 : les constats purs du parcours E2E « barre du bas au téléphone » (e2e/barre-du-bas.mjs). L'égalité des icônes
 * attendues avec celles du front est verrouillée dans tests/unit/barreDuBas860.test.js.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  BARRE_DU_BAS_860, BARRE_MAX_860, CIBLE_MIN_860, ROLES_860, constaterLaBarre, constaterLeMenu, constaterLeRecouvrement,
  constaterLeToucher, nomDeCapture, resumer,
} from '../../e2e/barre-du-bas.mjs'

const FOND = 'rgb(255, 255, 255)'
const GRIS = 'rgb(71, 85, 105)'
const icone = (vers, extra = {}) => ({ vers, nom: `Nom de ${vers}`, largeur: 78, hauteur: 56, touche: 'soi', couleur: GRIS, ...extra })
const barreDe = (role, extra = {}) => ({
  texte: '', largeurContenu: 390, largeurVisible: 390, fond: FOND, icones: BARRE_DU_BAS_860[role].map((v) => icone(v)), ...extra,
})
const rouges = (constats) => constats.filter((c) => !c.vert)

describe('#860 — les icônes attendues', () => {
  it('cinq rôles, au plus cinq icônes chacun, aucune en double', () => {
    expect(ROLES_860).toEqual(['supradmin', 'admin', 'coordinateur', 'enseignant', 'etudiant'])
    for (const role of ROLES_860) {
      expect(BARRE_DU_BAS_860[role].length).toBeGreaterThan(0)
      expect(BARRE_DU_BAS_860[role].length).toBeLessThanOrEqual(BARRE_MAX_860)
      expect(new Set(BARRE_DU_BAS_860[role]).size).toBe(BARRE_DU_BAS_860[role].length)
    }
  })

  it('le nom de capture est le même avant et après', () => {
    expect(nomDeCapture('etudiant', 'accueil', 'sombre')).toBe('barre-du-bas/etudiant_accueil_telephone_sombre.png')
  })
})

describe('#860 — constaterLaBarre', () => {
  it.each(ROLES_860)('%s : la barre attendue est VERTE', (role) => {
    expect(rouges(constaterLaBarre(role, barreDe(role)))).toEqual([])
  })

  it('aucune barre : ROUGE, dit', () => {
    expect(constaterLaBarre('etudiant', null)).toEqual([{ libelle: 'la barre du bas est affichée au téléphone', vert: false, lu: 'aucune nav.bottom-nav' }])
  })

  it('la barre d’avant (#860) : libellés, onze icônes, défilement, centres hors de l’écran — chaque défaut est ROUGE', () => {
    const vers = [...BARRE_DU_BAS_860.etudiant, '/student/rejoindre', '/student/emargement', '/student/absences', '/calendrier', '/forum', '/student/settings']
    const barre = {
      texte: 'DashboardMes CoursRejoindre une classeSigner ma présence', largeurContenu: 802, largeurVisible: 390, fond: FOND,
      icones: vers.map((v, i) => icone(v, { nom: null, largeur: 64, touche: i < 5 ? 'soi' : 'hors de l’écran (centre à 405, 816)' })),
    }
    const libelles = rouges(constaterLaBarre('etudiant', barre)).map((c) => c.libelle)
    expect(libelles).toEqual(expect.arrayContaining([
      `au plus ${BARRE_MAX_860} icônes`,
      'aucun texte dans la barre (icônes seules)',
      'la barre ne défile pas (rien ne sort du bord)',
      'l’icône /student/dashboard a un nom lu (aria-label)',
      'rien ne recouvre l’icône /forum (elementFromPoint en son centre)',
    ]))
    expect(libelles.some((l) => l.startsWith('les icônes du rôle'))).toBe(true)
  })

  it('une icône trop petite, recouverte ou trop pâle : ROUGE avec ce qui est lu', () => {
    const barre = barreDe('admin')
    barre.icones[1] = icone('/admin/users', { largeur: 40 })
    barre.icones[2] = icone('/admin/classes', { touche: 'div.overlay < header.mobile-header' })
    barre.icones[3] = icone('/admin/seances', { couleur: 'rgb(230, 230, 230)' })
    const r = rouges(constaterLaBarre('admin', barre))
    expect(r).toEqual([
      { libelle: `l’icône /admin/users est une cible d’au moins ${CIBLE_MIN_860}×${CIBLE_MIN_860}px`, vert: false, lu: '40×56px' },
      { libelle: 'rien ne recouvre l’icône /admin/classes (elementFromPoint en son centre)', vert: false, lu: 'div.overlay < header.mobile-header' },
      expect.objectContaining({ libelle: 'l’icône /admin/seances se voit (≥ 3:1 sur la barre)', vert: false }),
    ])
  })

  it('une page qui déborde : ROUGE', () => {
    expect(rouges(constaterLaBarre('etudiant', barreDe('etudiant'), { debordementPage: 12 }))).toEqual([
      { libelle: 'aucun défilement horizontal de la page', vert: false, lu: '12px de trop' },
    ])
  })

  it('les icônes dans un autre ordre : ROUGE', () => {
    const barre = barreDe('enseignant')
    barre.icones.reverse()
    expect(rouges(constaterLaBarre('enseignant', barre)).map((c) => c.libelle)).toEqual([`les icônes du rôle, dans l’ordre : ${BARRE_DU_BAS_860.enseignant.join(', ')}`])
  })
})

describe('#860 — toucher, recouvrement, menu', () => {
  it('toucher mène à la page, seule son icône est marquée', () => {
    expect(rouges(constaterLeToucher('/admin/users', { chemin: '/admin/users', actives: ['/admin/users'], courante: ['/admin/users'] }))).toEqual([])
    expect(rouges(constaterLeToucher('/admin/hub', { chemin: '/admin/hub/classes', actives: ['/admin/hub'], courante: ['/admin/hub'] }))).toEqual([])
  })

  it('toucher sans arriver, ou sans marque : ROUGE', () => {
    const r = rouges(constaterLeToucher('/admin/users', { chemin: '/admin/dashboard', actives: ['/admin/dashboard'], courante: [] }))
    expect(r.map((c) => c.lu)).toEqual(['/admin/dashboard', 'active : /admin/dashboard ; aria-current : (aucune)'])
  })

  it('/admin/users n’est pas atteint par /admin/users-bis (préfixe sans barre oblique)', () => {
    expect(constaterLeToucher('/admin/users', { chemin: '/admin/users-bis', actives: [], courante: [] })[0].vert).toBe(false)
  })

  it('le recouvrement dit ce qui est touché', () => {
    expect(constaterLeRecouvrement(icone('/forum', { touche: 'rien' }))).toEqual({ libelle: 'rien ne recouvre l’icône /forum (elementFromPoint en son centre)', vert: false, lu: 'rien' })
  })

  it('le menu ☰ : fermé ou qui répète une icône de la barre → ROUGE', () => {
    expect(rouges(constaterLeMenu('etudiant', ['/calendrier', '/forum']))).toEqual([])
    expect(rouges(constaterLeMenu('etudiant', null)).map((c) => c.libelle)).toEqual(['le menu ☰ s’ouvre'])
    expect(rouges(constaterLeMenu('etudiant', ['/calendrier', '/student/grades']))).toEqual([
      { libelle: 'le menu ☰ ne répète aucune icône de la barre', vert: false, lu: '/student/grades' },
    ])
  })
})

describe('#860 — resumer', () => {
  const tous = ROLES_860.map((role) => ({ role, vue: 'accueil', theme: 'clair', constats: [{ libelle: 'x', vert: true }] }))

  it('tous les rôles joués, tout vert : VERT', () => {
    expect(resumer(tous).vert).toBe(true)
  })

  it('un rôle non joué, un échec, un constat rouge ou vide : ROUGE, dit', () => {
    expect(resumer(tous.slice(1)).markdown).toContain('- ROUGE : le rôle supradmin n’a pas été joué')
    expect(resumer(tous.slice(1)).vert).toBe(false)
    expect(resumer(tous, { echecs: ['admin : connexion refusée'] }).vert).toBe(false)
    expect(resumer([...tous, { role: 'admin', vue: 'menu', theme: 'clair', constats: [] }]).vert).toBe(false)
    const r = resumer([...tous, { role: 'admin', vue: 'menu', theme: 'clair', constats: [{ libelle: 'y', vert: false, lu: 'z' }] }])
    expect(r.vert).toBe(false)
    expect(r.markdown).toContain('- ROUGE : y — lu : « z »')
  })
})

describe('#860 — le pas du flux E2E', () => {
  const flux = readFileSync(resolve(process.cwd(), '.github/workflows/e2e.yml'), 'utf8')

  it('joué même si un parcours précédent a rougi, avec l’outil de la mesure ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf('- name: Barre du bas au telephone, icones seules (#860'))
    expect(etape).toMatch(/^- name: Barre du bas au telephone, icones seules \(#860[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-barre-du-bas.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
    expect(flux).toContain('cat sortie/barre-du-bas.md')
    expect(flux).toContain('sortie/barre-du-bas.json')
  })
})
