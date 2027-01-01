/**
 * #913 (F3) — ce que la fiche dit de chaque élément, lu tel que le serveur le rend (lms_backend#1975), et le geste
 * qu'elle propose. Aucun statut recalculé ; une valeur inconnue ne s'affiche pas brute.
 */
import { describe, it, expect } from 'vitest'
import {
  RAISONS_DU_MASQUAGE, estManque, gesteDEvaluation, gesteDeSeance, lienDeLEnregistrement, pucesDEvaluation, pucesDeSeance, raisonDuMasquage,
} from '@/utils/ficheDeClasseStatuts'

const seance = (surcharges = {}) => ({
  id: 41, titre: 'Suites', matiere: 'Mathématiques', enseignant: 'Koffi Yao', debut: '2027-01-19T09:00:00Z', fin: '2027-01-19T11:00:00Z',
  fin_estimee: false, facultative: false, visio: true, statut: 'terminee', assiduite: null, enregistrement: null, ...surcharges,
})
const disponible = (ouvert = false) => ({ etat: 'disponible', lecon_id: 12, chapitre_id: 34, ouvert })
const textes = (puces) => puces.map((p) => p.texte)

describe('#913 — les puces d’une séance', () => {
  it('l’assiduité d’une séance terminée, dans le vocabulaire de l’appli', () => {
    expect(textes(pucesDeSeance(seance({ assiduite: 'suivie' })))).toEqual(['Suivie'])
    expect(textes(pucesDeSeance(seance({ assiduite: 'manquee' })))).toEqual(['Manquée'])
    expect(textes(pucesDeSeance(seance({ assiduite: 'non_suivie', facultative: true })))).toEqual(['Non suivie'])
    expect(textes(pucesDeSeance(seance({ assiduite: 'justifiee' })))).toEqual(['Absence justifiée'])
  })

  it('école KLASSCI (aucune assiduité) : « Terminée », jamais « Suivie » ni « Manquée »', () => {
    expect(textes(pucesDeSeance(seance({ assiduite: null })))).toEqual(['Terminée'])
  })

  it('le statut d’une séance qui n’est pas terminée', () => {
    expect(textes(pucesDeSeance(seance({ statut: 'a_venir' })))).toEqual(['À venir'])
    expect(textes(pucesDeSeance(seance({ statut: 'en_direct' })))).toEqual(['En direct'])
    expect(pucesDeSeance(seance({ statut: 'en_direct' }))[0].ton).toBe('direct')
    expect(textes(pucesDeSeance(seance({ statut: 'en_cours' })))).toEqual(['En cours'])
    expect(pucesDeSeance(seance({ statut: 'inconnu' }))).toEqual([])
  })

  it('l’état de l’enregistrement suit l’assiduité ; masqué, il dit pourquoi', () => {
    expect(textes(pucesDeSeance(seance({ assiduite: 'manquee', enregistrement: disponible() })))).toEqual(['Manquée', 'Enregistrement disponible'])
    const nonDiffuse = seance({ assiduite: 'suivie', enregistrement: { etat: 'non_diffuse', lecon_id: null, chapitre_id: null, ouvert: null } })
    expect(textes(pucesDeSeance(nonDiffuse))).toEqual(['Suivie', 'Non diffusé'])
    expect(raisonDuMasquage(nonDiffuse)).toBe(RAISONS_DU_MASQUAGE.non_diffuse)
    const reserve = seance({ assiduite: 'manquee', enregistrement: { etat: 'reserve_aux_presents', lecon_id: null, chapitre_id: null, ouvert: null } })
    expect(textes(pucesDeSeance(reserve))).toEqual(['Manquée', 'Réservé aux présents'])
    expect(raisonDuMasquage(reserve)).toBe(RAISONS_DU_MASQUAGE.reserve_aux_presents)
    expect(textes(pucesDeSeance(seance({ enregistrement: { etat: 'en_preparation', lecon_id: null, chapitre_id: null, ouvert: null } }))))
      .toEqual(['Terminée', 'Enregistrement en préparation'])
    expect(raisonDuMasquage(seance({ enregistrement: disponible() }))).toBeNull()
  })
})

describe('#913 — le geste d’une séance', () => {
  it('« Voir l’enregistrement » ouvre la leçon sur SON chapitre', () => {
    const geste = gesteDeSeance(seance({ assiduite: 'suivie', enregistrement: disponible() }))
    expect(geste).toMatchObject({ genre: 'enregistrement', texte: 'Voir l’enregistrement', accent: false })
    expect(geste.to).toEqual({ name: 'lesson-details', params: { id: '12' }, query: { chapitre: '34' } })
  })

  it('séance manquée, enregistrement jamais ouvert : le geste à faire d’abord ; ouvert, il se revoit', () => {
    expect(gesteDeSeance(seance({ assiduite: 'manquee', enregistrement: disponible(false) }))).toMatchObject({ accent: true, texte: 'Voir l’enregistrement' })
    expect(gesteDeSeance(seance({ assiduite: 'manquee', enregistrement: disponible(true) }))).toMatchObject({ accent: false, texte: 'Revoir l’enregistrement' })
  })

  it('« Rejoindre » mène à la fiche de séance (qui porte le parcours d’entrée, #859)', () => {
    expect(gesteDeSeance(seance({ statut: 'en_direct' }))).toEqual({
      genre: 'rejoindre', texte: 'Rejoindre la visio', to: { name: 'seance-details', params: { id: '41' } }, accent: true,
    })
  })

  it('une séance à venir ou en cours : sa fiche ; terminée sans enregistrement : aucun geste', () => {
    expect(gesteDeSeance(seance({ statut: 'a_venir' }))).toMatchObject({ genre: 'fiche', to: { name: 'seance-details', params: { id: '41' } } })
    expect(gesteDeSeance(seance({ statut: 'en_cours' }))).toMatchObject({ genre: 'fiche' })
    expect(gesteDeSeance(seance({ assiduite: 'suivie' }))).toBeNull()
  })

  it('un enregistrement masqué, ou sans leçon ni chapitre, n’a jamais de lien (aucun lien mort)', () => {
    expect(lienDeLEnregistrement({ etat: 'non_diffuse', lecon_id: null, chapitre_id: null, ouvert: null })).toBeNull()
    expect(lienDeLEnregistrement({ etat: 'disponible', lecon_id: 12, chapitre_id: null, ouvert: false })).toBeNull()
    expect(gesteDeSeance(seance({ assiduite: 'manquee', enregistrement: { etat: 'reserve_aux_presents', lecon_id: null, chapitre_id: null, ouvert: null } }))).toBeNull()
  })
})

describe('#913 — une évaluation', () => {
  const evaluation = (surcharges = {}) => ({
    id: 7, titre: 'Contrôle', matiere: 'Mathématiques', enseignant: null, en_ligne: true, ouverture: '2027-01-18T08:00:00Z', fin: null,
    duree_minutes: 60, coefficient: 2, statut: 'a_venir', note_sur_20: null, ...surcharges,
  })

  it('ses statuts, et la note seulement quand le serveur la rend', () => {
    expect(textes(pucesDEvaluation(evaluation({ statut: 'a_faire' })))).toEqual(['À faire'])
    expect(textes(pucesDEvaluation(evaluation({ statut: 'soumis' })))).toEqual(['Soumis'])
    expect(textes(pucesDEvaluation(evaluation({ statut: 'corrige', note_sur_20: 15.5 })))).toEqual(['Corrigé · 15,5/20'])
    expect(textes(pucesDEvaluation(evaluation({ statut: 'corrige' })))).toEqual(['Corrigé'])
    expect(textes(pucesDEvaluation(evaluation({ statut: 'manquee' })))).toEqual(['Manquée'])
    expect(textes(pucesDEvaluation(evaluation({ statut: 'terminee', en_ligne: false })))).toEqual(['Terminée'])
    expect(pucesDEvaluation(evaluation({ statut: 'brouillon' }))).toEqual([])
  })

  it('« Commencer » une évaluation en ligne à faire (sans adresse : la porte de démarrage) ; « Voir la correction »', () => {
    // Aucune route vers la page de passage : seul useStartEvaluation l'ouvre, après POST /start (garde de #514).
    expect(gesteDEvaluation(evaluation({ statut: 'a_faire' }))).toEqual({ genre: 'commencer', texte: 'Commencer', to: null, accent: true })
    expect(gesteDEvaluation(evaluation({ statut: 'a_faire', en_ligne: false }))).toBeNull()
    expect(gesteDEvaluation(evaluation({ statut: 'corrige' }))).toMatchObject({ texte: 'Voir la correction', to: { name: 'EvaluationResults', params: { id: '7' } } })
    expect(gesteDEvaluation(evaluation({ statut: 'manquee' }))).toBeNull()
  })

  it('un manque : une séance manquée, une évaluation manquée ; jamais une facultative non suivie', () => {
    expect(estManque({ genre: 'seance', assiduite: 'manquee' })).toBe(true)
    expect(estManque({ genre: 'seance', assiduite: 'non_suivie' })).toBe(false)
    expect(estManque({ genre: 'seance', assiduite: null })).toBe(false)
    expect(estManque({ genre: 'evaluation', statut: 'manquee' })).toBe(true)
    expect(estManque({ genre: 'evaluation', statut: 'soumis' })).toBe(false)
  })
})
