/**
 * #779 — les parties pures du parcours E2E de la page des demandes d'ouverture (e2e/demandes.mjs), et sa place dans
 * la CI. Le parcours dépose des demandes : la garde `apiLocale` l'empêche de le faire ailleurs que sur le serveur de
 * la CI E2E.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CHARGEURS, DEMANDES, ECART_MAX_DU_TITRE, ETATS, FIL_ATTENDU, MOTIF_TROP_COURT, MOTIF_VALIDE, THEMES,
  apiLocale, controlerLaCapture, controlerLeFil, controlerLeRefusBloque, controlerLeSucces, controlerLeTexte,
  nomDeCapture, resumeMarkdown,
} from '../../e2e/demandes.mjs'
import { defautDuMotif } from '../../src/composables/useAdminSchoolRequests.js'

describe('#779 — le parcours ne dépose des demandes que sur l’API locale de la CI', () => {
  it.each(['http://127.0.0.1:8000/api', 'http://localhost:8000/api', 'http://[::1]:8000/api'])('accepte %s', (api) => {
    expect(apiLocale(api)).toBe(true)
  })

  it.each([
    'https://apilms.klassci.com/api',
    'http://apilms.klassci.com/api',
    'https://127.0.0.1:8000/api',
    'http://127.0.0.1.example.com/api',
    'pas une adresse',
    '',
  ])('refuse %s', (api) => {
    expect(apiLocale(api)).toBe(false)
  })

  it('les demandes déposées sont fictives (adresses en .test)', () => {
    for (const d of Object.values(DEMANDES)) expect(d.email_demandeur).toMatch(/@e2e\.test$/)
  })
})

describe('#779 — les contrôles de l’écran', () => {
  it('le fil attendu passe ; l’ancien fil tiré de l’adresse rougit', () => {
    expect(controlerLeFil([' Accueil ', "Demandes d'ouverture"])).toBeNull()
    expect(controlerLeFil(['Admin', 'School-requests'])).toBe(
      `fil d’Ariane « Admin / School-requests », attendu « ${FIL_ATTENDU.join(' / ')} »`,
    )
    expect(controlerLeFil([])).toContain('(vide)')
  })

  it('une date technique ou le jargon « slug » / « souhait » rougissent ; un texte lisible passe', () => {
    expect(controlerLeTexte('Reçue le 12 décembre 2026 à 15 h 34 — Identifiant de l’école')).toEqual([])
    expect(controlerLeTexte('2026-12-12T15:34:07.000000Z · souhait : ecole-test')).toEqual([
      'date technique affichée : 2026-12-12T15:34:07.000000Z',
      'jargon affiché : « souhait »',
    ])
    expect(controlerLeTexte("Slug à l'ouverture")).toEqual(['jargon affiché : « Slug »'])
  })
})

describe('#779 — aucune capture voilée par un chargeur', () => {
  it('une capture prise sous un chargeur rougit, en nommant la capture et le chargeur', () => {
    expect(controlerLaCapture('demandes/liste_clair_grand.png', ['.page-loader-overlay'])).toBe(
      'demandes/liste_clair_grand.png prise sous un chargeur (.page-loader-overlay)',
    )
    expect(controlerLaCapture('demandes/liste_clair_grand.png', [])).toBeNull()
  })

  // Un sélecteur qui ne désigne plus rien rendrait la garde aveugle : elle « verrait » toujours une page nette.
  it.each([
    ['.page-loader-overlay', 'src/components/common/PageLoader.vue'],
    ['.content-loader', 'src/components/common/ContentLoader.vue'],
  ])('le chargeur %s existe bien dans %s', (selecteur, fichier) => {
    expect(CHARGEURS).toContain(selecteur)
    expect(readFileSync(resolve(__dirname, '../..', fichier), 'utf8')).toContain(`class="${selecteur.slice(1)}"`)
  })

  it('le voile de démarrage est bien celui de l’application', () => {
    expect(readFileSync(resolve(__dirname, '../../src/App.vue'), 'utf8')).toContain('<PageLoader :show="isInitialLoading" />')
  })
})

describe('#780 — le refus au rendu : prévenir, puis dire le succès près du titre', () => {
  it('les motifs du parcours sont du bon côté de la règle du front', () => {
    expect(defautDuMotif(MOTIF_TROP_COURT)).not.toBe('')
    expect(defautDuMotif(MOTIF_VALIDE)).toBe('')
  })

  it('un motif trop court : vert seulement si le bouton est inactif ET qu’aucun refus n’est parti', () => {
    expect(controlerLeRefusBloque({ inactif: true, appels: 0 })).toBeNull()
    expect(controlerLeRefusBloque({ inactif: false, appels: 0 })).toBe('« Refuser la demande » reste actif')
    expect(controlerLeRefusBloque({ inactif: true, appels: 1 })).toBe('1 refus envoyé(s) au serveur')
    expect(controlerLeRefusBloque({ inactif: false, appels: 2 })).toBe('« Refuser la demande » reste actif ; 2 refus envoyé(s) au serveur')
  })

  it('un refus réussi : la carte partie, le message exact, près du titre', () => {
    const ecole = 'Institut Horizon E2E'
    const message = 'Demande de « Institut Horizon E2E » refusée.'

    expect(controlerLeSucces({ partie: true, message, ecole, ecart: 120 })).toBeNull()
    expect(controlerLeSucces({ partie: true, message: '', ecole, ecart: null })).toBe('aucun message de refus')
    expect(controlerLeSucces({ partie: false, message, ecole, ecart: 120 })).toBe('la carte de « Institut Horizon E2E » est restée')
    expect(controlerLeSucces({ partie: true, message, ecole, ecart: ECART_MAX_DU_TITRE + 1 })).toMatch(/loin du titre/)
    expect(controlerLeSucces({ partie: true, message: 'Refusée.', ecole, ecart: 120 })).toMatch(/^message « Refusée\. »/)
  })
})

describe('#779 — les captures', () => {
  it('des états, deux thèmes, deux tailles : des noms stables, les mêmes avant et après', () => {
    // #781 : six états (e2eDemandes781.test.js) ; ceux de #779 et #780 restent, dans le même ordre.
    expect(ETATS.filter((e) => ['liste', 'refus', 'lien', 'refus_reussi'].includes(e))).toEqual(['liste', 'refus', 'lien', 'refus_reussi'])
    expect(THEMES.map((t) => t.valeur)).toEqual(['light', 'dark'])
    expect(nomDeCapture('refus', 'sombre', 'telephone')).toBe('demandes/refus_sombre_telephone.png')
  })

  it('le résumé compte les verts et les rouges, et liste les captures', () => {
    const md = resumeMarkdown(
      [{ controle: 'a', verdict: 'VERT', defaut: null }, { controle: 'b', verdict: 'ROUGE', defaut: 'non' }],
      ['demandes/liste_clair_grand.png'],
    )

    expect(md).toContain('1 VERT, 1 ROUGE')
    expect(md).toContain('| b | ROUGE | non |')
    expect(md).toContain('demandes/liste_clair_grand.png')
  })
})

describe('#779 — la CI joue le parcours et publie ses sorties', () => {
  const workflow = readFileSync(resolve(__dirname, '../../.github/workflows/e2e.yml'), 'utf8')

  it('le parcours est joué contre l’API locale, même si un parcours précédent a rougi', () => {
    const etape = workflow.slice(workflow.indexOf("- name: Demandes d'ouverture (#779"))
    expect(etape).toMatch(/^- name: Demandes d'ouverture \(#779[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('parcours-demandes.mjs" http://127.0.0.1:8000/api "$PWD/sortie"')
  })

  it('le résumé et l’artefact portent les sorties du parcours', () => {
    expect(workflow).toContain('cat sortie/demandes.md')
    expect(workflow).toContain('sortie/demandes.json')
    expect(workflow).toContain('sortie/demandes.md')
  })
})
