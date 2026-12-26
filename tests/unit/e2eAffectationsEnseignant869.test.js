/**
 * #869 — les constats purs du parcours E2E « ajouter un enseignant et gérer ses affectations »
 * (e2e/affectations-enseignant.mjs), les textes qu'il recopie du produit, et son pas dans le flux. Sans compteur lu,
 * sans ligne au serveur, ou sans étape atteinte, rien n'est vert.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  AFFECTER_MAINTENANT, AJOUTER, ANNONCE_TROIS, BOUTON_CREER, ETIQUETTE_COURRIEL, GERER, PLUS_TARD, constater,
  constatsAffectations, couplesAttendus, couplesDeLApi, ecartsDAccord, resumeAffectations,
} from '../../e2e/affectations-enseignant.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const PREPARE = {
  classes: { a: { id: 1, libelle: 'BTS 1A E2E 869' }, b: { id: 2, libelle: 'BTS 1B E2E 869' } },
  matieres: { web: { id: 5, libelle: 'Developpement web E2E 869' }, bdd: { id: 6, libelle: 'Bases de donnees E2E 869' } },
}
const ATTENDUS = couplesAttendus(PREPARE)
const VERT = {
  liste: { ajouter: true, memeLigne: true, accord: '', resumeUneFois: true, gerer: true, suivi: '… dans Heures des enseignants, …' },
  fenetre: { titre: AJOUTER, role: 'enseignant', courriel: true, phrase: 'Vous ajoutez un enseignant à École E2E.', bouton: true, annuler: true },
  cree: { statut: 201, invitation: 'Invitation : à transmettre…, en attente d’activation.', affectations: 'Affectations : aucune matière ni classe pour l’instant.', choix: true },
  affectations: { titre: true, bouton: 'Affecter les 2 matières', apercu: ATTENDUS.trois.join(' | ') },
  enregistre: { annonce: ANNONCE_TROIS, api: ATTENDUS.trois.join(' | '), resume: 'Affectations 2 matières · 2 classes' },
  revalidation: { inactif: 'true', api: ATTENDUS.trois.join(' | ') },
  retrait: { bouton: 'Enregistrer les affectations', api: ATTENDUS.deux.join(' | ') },
  activation: { avant: 'Invitation en attente d’activation', apres: 'Compte activé', ecart: 1 },
  utilisateurs: { entete: true, recherche: 'Rechercher par nom, adresse e-mail ou matricule…' },
}

describe('#869 — les textes recopiés sont ceux du produit', () => {
  it('la page, la création, la suite et la fenêtre des affectations', () => {
    expect(lire('src/views/admin/AdminEnseignants.vue')).toContain(`const AJOUTER = '${AJOUTER}'`)
    const creation = lire('src/components/admin/CompteCreation.vue')
    expect(creation).toContain(`const BOUTON = '${BOUTON_CREER}'`)
    expect(creation).toContain(`etiquette: '${ETIQUETTE_COURRIEL}'`)
    const suite = lire('src/components/admin/CompteCreeeSuite.vue')
    expect(suite).toContain(`>${AFFECTER_MAINTENANT}<`)
    expect(suite).toContain(`>${PLUS_TARD}<`)
    expect(lire('src/components/admin/EnseignantAffectations.vue')).toContain('`Gérer les affectations de ${nom.value}`')
    expect(lire('src/components/admin/EnseignantCard.vue')).toContain(GERER)
    expect(lire('src/composables/useEnseignantAffectations.js')).toContain('Affectations enregistrées : ')
  })
})

describe('#869 — les constats', () => {
  it('tout lu comme attendu : VERT', () => {
    const constats = constater(constatsAffectations(ATTENDUS), VERT)
    expect(constats.filter((c) => !c.vert)).toEqual([])
    expect(resumeAffectations([{ taille: 'grand', echec: null, constats }]).vert).toBe(true)
  })

  it('une étape non atteinte (avant #869 : pas de bouton) : ses constats sont ROUGES', () => {
    const constats = constater(constatsAffectations(ATTENDUS), { liste: { ...VERT.liste, ajouter: false } })
    expect(constats.filter((c) => c.vert).map((c) => c.libelle)).not.toContain('POST /users rend 201')
    expect(constats.filter((c) => !c.vert).length).toBeGreaterThan(20)
    expect(resumeAffectations([{ taille: 'grand', echec: 'aucun bouton', constats }]).vert).toBe(false)
  })

  it('un doublon au serveur, ou une association en trop dans l’aperçu, est ROUGE', () => {
    const doublon = { ...VERT, revalidation: { ...VERT.revalidation, api: [...ATTENDUS.trois, ATTENDUS.trois[0]].sort().join(' | ') } }
    expect(constater(constatsAffectations(ATTENDUS), doublon).find((c) => c.libelle.includes('aucun doublon')).vert).toBe(false)
    const deListesIndependantes = { ...VERT, affectations: { ...VERT.affectations, apercu: [...ATTENDUS.trois, 'Bases de donnees E2E 869 en BTS 1A E2E 869'].sort().join(' | ') } }
    expect(constater(constatsAffectations(ATTENDUS), deListesIndependantes).find((c) => c.libelle.startsWith('ENS05')).vert).toBe(false)
  })

  it('aucun résultat : jamais VERT', () => {
    expect(resumeAffectations([]).vert).toBe(false)
  })
})

describe('#869 — accord des compteurs', () => {
  it('singulier à 0 et 1, pluriel au-delà ; « — » au pluriel', () => {
    expect(ecartsDAccord([
      { cle: 'enseignants', valeur: '1', libelle: 'Enseignant' }, { cle: 'classes', valeur: '0', libelle: 'Classe assignée' },
      { cle: 'matieres', valeur: '3', libelle: 'Matières assignées' }, { cle: 'comptes-actives', valeur: '—', libelle: 'Comptes activés' },
    ])).toBe('')
  })

  it('« 1 Enseignants », « 1 Classes Assignées » (la recette) : deux écarts nommés', () => {
    const ecarts = ecartsDAccord([{ cle: 'enseignants', valeur: '1', libelle: 'Enseignants' }, { cle: 'classes', valeur: '1', libelle: 'Classes Assignées' }])
    expect(ecarts).toContain('« 1 Enseignants », « Enseignant » attendu')
    expect(ecarts).toContain('classes')
  })

  it('aucun compteur, ou un compteur inconnu : un écart', () => {
    expect(ecartsDAccord([])).toBe('aucun compteur lu')
    expect(ecartsDAccord([{ cle: 'actifs', valeur: '1', libelle: 'Actifs' }])).toContain('inconnu')
  })
})

describe('#869 — la vérité du serveur', () => {
  it('les couples de l’enseignant, par son adresse, dits « Matière en Classe », triés', () => {
    const corps = { data: [
      { email: 'autre@e.test', matieres: [{ nom: 'X', classes: [{ nom: 'Y' }] }] },
      { email: 'Aminata@E.test', matieres: [{ nom: 'Web', classes: [{ nom: 'B' }, { nom: 'A' }] }, { nom: 'BDD', classes: [{ nom: 'B' }] }] },
    ] }
    expect(couplesDeLApi(corps, 'aminata@e.test')).toEqual(['BDD en B', 'Web en A', 'Web en B'])
    expect(couplesDeLApi(corps, 'absent@e.test')).toBe(null)
    expect(couplesDeLApi(null, 'aminata@e.test')).toBe(null)
  })

  it('les attendus : trois associations, puis deux après le retrait de Développement web en BTS 1B', () => {
    expect(ATTENDUS.trois).toHaveLength(3)
    expect(ATTENDUS.deux).toEqual(['Bases de donnees E2E 869 en BTS 1B E2E 869', 'Developpement web E2E 869 en BTS 1A E2E 869'])
  })
})

describe('#869 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Ajouter un enseignant et gerer ses affectations (#869'

  it('joué même si un parcours précédent a rougi, juste avant le relevé #894 ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(flux.indexOf(NOM)).toBeGreaterThan(-1)
    expect(etape).toMatch(/^- name: Ajouter un enseignant et gerer ses affectations \(#869[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/affectations-enseignant.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/affectations-enseignant-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-affectations-enseignant.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/affectations-enseignant-prepare.json" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux).toContain('cat sortie/affectations-enseignant.md')
    expect(flux).toContain('sortie/affectations-enseignant.json')
    expect(flux).toContain('sortie/affectations-enseignant-prepare.json')
  })
})
