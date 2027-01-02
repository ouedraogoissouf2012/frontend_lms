/**
 * #865 E01 — les parties PURES des deux parcours E2E qui jugent le type d'établissement :
 * - e2e/ouvrir-une-ecole.mjs (f) : les deux blocs, le groupe de boutons radio, la précision d'« Autre » ;
 * - e2e/demandes.mjs : chaque carte de l'écran supradmin dit le type (« Non renseigné » sans lui).
 * VERT sur la page voulue, ROUGE sur celle d'avant : un contrôle qui ne sait pas rougir ne prouve rien.
 */
import { describe, expect, it } from 'vitest'
import {
  ATTENDU_E01, DETOUR_AUTRE, controlerE01, controlerLaCharge, controlerLaPrecision, nomDeCaptureAutre, saisieValide,
} from '../../e2e/ouvrir-une-ecole.mjs'
import { DEMANDES, TYPE_ATTENDU, controlerLeType } from '../../e2e/demandes.mjs'

const OPTIONS = [
  { valeur: 'universite_ou_grande_ecole', libelle: 'Université ou grande école', coche: false },
  { valeur: 'superieur_prive', libelle: "Établissement d'enseignement supérieur privé (BTS, licence)", coche: false },
  { valeur: 'lycee_ou_college', libelle: 'Lycée ou collège', coche: false },
  { valeur: 'centre_de_formation_professionnelle', libelle: 'Centre de formation professionnelle', coche: false },
  { valeur: 'autre', libelle: 'Autre (préciser)', coche: false },
]
const BONNE = Object.freeze({
  blocs: [
    { titre: 'Vos coordonnées', champs: ['nom_demandeur', 'email_demandeur', 'telephone_demandeur'] },
    { titre: 'Votre école', champs: ['nom_ecole', 'type_etablissement', 'usage_prevu'] },
  ],
  type: { legende: "Type d'établissement", requis: true, options: OPTIONS },
  precision: { visible: false, libelle: null },
})
/** La page d'avant E01 : aucun bloc, aucun type. */
const AVANT = Object.freeze({ blocs: [], type: null, precision: { visible: false, libelle: null } })

describe('#865 E01 — (f) les deux blocs et le type, état « formulaire »', () => {
  it('VERT : la page de la décision', () => {
    expect(controlerE01(BONNE)).toBeNull()
  })

  it('ROUGE : la page d’avant', () => {
    const d = controlerE01(AVANT)
    expect(d).toMatch(/blocs : aucun/)
    expect(d).toMatch(/aucun groupe de boutons radio/)
  })

  it('ROUGE : un bloc mal titré, un champ dans le mauvais bloc, le téléphone oublié', () => {
    expect(controlerE01({ ...BONNE, blocs: [{ ...BONNE.blocs[0], titre: 'Vous' }, BONNE.blocs[1]] })).toMatch(/« Vous »/)
    expect(controlerE01({ ...BONNE, blocs: [{ ...BONNE.blocs[0], champs: ['nom_demandeur', 'email_demandeur'] }, BONNE.blocs[1]] })).toMatch(/blocs/)
    expect(controlerE01({ ...BONNE, blocs: [BONNE.blocs[1], BONNE.blocs[0]] })).toMatch(/blocs/)
  })

  it('ROUGE : légende, exigence, libellé, ordre, choix coché d’avance, précision sans « Autre »', () => {
    expect(controlerE01({ ...BONNE, type: { ...BONNE.type, legende: null } })).toMatch(/légende du type : « aucune »/)
    expect(controlerE01({ ...BONNE, type: { ...BONNE.type, requis: false } })).toMatch(/exigé/)
    const renomme = OPTIONS.map((o) => (o.valeur === 'autre' ? { ...o, libelle: 'Autre' } : o))
    expect(controlerE01({ ...BONNE, type: { ...BONNE.type, options: renomme } })).toMatch(/types : /)
    expect(controlerE01({ ...BONNE, type: { ...BONNE.type, options: [...OPTIONS].reverse() } })).toMatch(/types : /)
    const coche = OPTIONS.map((o, i) => (i === 0 ? { ...o, coche: true } : o))
    expect(controlerE01({ ...BONNE, type: { ...BONNE.type, options: coche } })).toMatch(/coché d’avance : universite_ou_grande_ecole/)
    expect(controlerE01({ ...BONNE, precision: { visible: true, libelle: 'x' } })).toMatch(/sans « Autre »/)
  })

  it('l’attendu est celui de la décision, écrit en clair', () => {
    expect(ATTENDU_E01.types.map(([, l]) => l)).toEqual(OPTIONS.map((o) => o.libelle))
    expect(ATTENDU_E01.precision).toBe("Précisez le type d'établissement")
  })
})

describe('#865 E01 — (f) le détour par « Autre »', () => {
  const paraît = { visible: true, libelle: "Précisez le type d'établissement" }
  const retirée = { visible: false, libelle: null }

  it('VERT : la précision paraît, puis disparaît', () => {
    expect(controlerLaPrecision(paraît, retirée)).toBeNull()
  })

  it('ROUGE : rien ne paraît (page d’avant), mauvais libellé, la précision reste, rien de lu', () => {
    expect(controlerLaPrecision(retirée, retirée)).toMatch(/aucune précision ne paraît/)
    expect(controlerLaPrecision({ visible: true, libelle: 'Précisez' }, retirée)).toMatch(/libellée « Précisez »/)
    expect(controlerLaPrecision(paraît, paraît)).toMatch(/reste à l’écran/)
    expect(controlerLaPrecision(null, null)).toMatch(/aucune précision.*reste à l’écran/)
  })
})

describe('#865 E01 — les vrais envois : le type, et la précision seulement avec « Autre »', () => {
  it('clair : « Autre » et sa précision ; sombre : « Lycée ou collège », après un détour par « Autre »', () => {
    expect(saisieValide('clair')).toEqual(expect.objectContaining({ type_etablissement: 'autre', type_etablissement_precision: expect.any(String) }))
    expect(saisieValide('sombre').type_etablissement).toBe('lycee_ou_college')
    expect(saisieValide('sombre')).not.toHaveProperty('type_etablissement_precision')
    expect(DETOUR_AUTRE).toEqual({ type_etablissement: 'autre', type_etablissement_precision: expect.any(String) })
    expect(nomDeCaptureAutre('sombre')).toBe('ouvrir-une-ecole/autre_sombre_telephone.png')
  })

  it('ROUGE : une précision abandonnée qui part quand même ; un type absent (le front d’avant)', () => {
    const sombre = saisieValide('sombre')
    expect(controlerLaCharge({ ...sombre, type_etablissement_precision: DETOUR_AUTRE.type_etablissement_precision }, sombre)).toMatch(/clés envoyées/)
    const sansType = { ...sombre }
    delete sansType.type_etablissement
    expect(controlerLaCharge(sansType, sombre)).toMatch(/clés envoyées/)
  })
})

describe('#865 E01 — l’écran supradmin : chaque carte dit le type', () => {
  it('A est déposée avec un type, B sans (comme le formulaire d’avant)', () => {
    expect(DEMANDES.A.type_etablissement).toBe('superieur_prive')
    expect(DEMANDES.B).not.toHaveProperty('type_etablissement')
  })

  it('VERT : le libellé de A, « Non renseigné » pour B', () => {
    expect(controlerLeType({ ...TYPE_ATTENDU })).toBeNull()
    expect(controlerLeType({ A: `  ${TYPE_ATTENDU.A}\n`, B: 'Non renseigné' })).toBeNull()
  })

  it('ROUGE : l’écran d’avant (aucun intitulé), la valeur brute, un tiret', () => {
    expect(controlerLeType({ A: '', B: '' })).toMatch(/demande A : « aucun type affiché ».*demande B : « aucun type affiché »/)
    expect(controlerLeType({ A: 'superieur_prive', B: 'Non renseigné' })).toMatch(/« superieur_prive » au lieu de/)
    expect(controlerLeType({ A: TYPE_ATTENDU.A, B: '—' })).toMatch(/demande B/)
  })
})
