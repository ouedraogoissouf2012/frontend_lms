/**
 * #864 — les constats purs du parcours E2E « connexion et activation du compte » (e2e/connexion-et-activation.mjs),
 * les textes qu'il recopie du produit, et son pas dans le flux. Sans étape atteinte, rien n'est vert.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  ACTIVER, DEMANDE_ECOLE, IDENTIFIANT, NOUVEAU_LIEN, OUBLIE, RECEVOIR, TITRE,
  constater, constatsConnexion, enLigne, resumeConnexion,
} from '../../e2e/connexion-et-activation.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const VERT = {
  connexion: {
    titre: TITRE,
    identifiant: IDENTIFIANT,
    membres: `${ACTIVER} → /activer-mon-compte | ${OUBLIE} → /forgot-password`,
    ecole: `${DEMANDE_ECOLE} → /ouvrir-une-ecole`,
    phraseMelee: false,
  },
  ecole: { chemin: '/ouvrir-une-ecole' },
  activer: { chemin: '/activer-mon-compte', titre: ACTIVER, bouton: RECEVOIR },
  expiree: { statut: 410, lien: true, chemin: '/activer-mon-compte', demande: 200 },
  afficher: { avant: 'password | password', mdp: 'text | password', confirmation: 'text | text' },
}

describe('#864 — les textes recopiés sont ceux du produit', () => {
  it('la connexion, « Activer mon compte », le lien mort', () => {
    // Le titre nomme le produit : il vit dans les constantes (garde OCP), la vue l'affiche.
    expect(lire('src/constants/connexion.js')).toContain(`export const TITRE_CONNEXION = '${TITRE}'`)
    const connexion = lire('src/views/Login.vue')
    for (const texte of ['{{ TITRE_CONNEXION }}', IDENTIFIANT, `>${ACTIVER}<`, `>${OUBLIE}<`, `>${DEMANDE_ECOLE}<`]) expect(connexion).toContain(texte)
    expect(lire('src/views/ForgotPassword.vue')).toContain(`'${RECEVOIR}'`)
    expect(lire('src/views/ActivateAccount.vue')).toContain(`>${NOUVEAU_LIEN}<`)
  })
})

describe('#864 — les constats', () => {
  it('tout lu comme attendu : VERT', () => {
    const constats = constater(constatsConnexion(), VERT)
    expect(constats.filter((c) => !c.vert)).toEqual([])
    expect(resumeConnexion([{ taille: 'grand', echec: null, constats }]).vert).toBe(true)
  })

  it('l’écran d’avant #864 : ROUGE ; seul le refus de l’invitation échue reste vert', () => {
    const avant = {
      connexion: { titre: 'LMS', identifiant: 'Nom d’utilisateur', membres: '', ecole: '', phraseMelee: true },
      ecole: { chemin: null },
      activer: { chemin: null, titre: 'Page introuvable', bouton: '' },
      expiree: { statut: 410, lien: false },
      afficher: { avant: 'password | password', mdp: 'password | password', confirmation: 'password | password' },
    }
    const constats = constater(constatsConnexion(), avant)
    expect(constats.filter((c) => c.vert).map((c) => c.libelle)).toEqual([
      'invitation expirée : le serveur la refuse (410)',
      'T55 : les deux champs masqués au départ',
    ])
    expect(resumeConnexion([{ taille: 'grand', echec: null, constats }]).vert).toBe(false)
  })

  it('un seul « Afficher » qui montre les deux champs : ROUGE', () => {
    const constats = constater(constatsConnexion(), { ...VERT, afficher: { ...VERT.afficher, mdp: 'text | text' } })
    expect(constats.find((c) => c.libelle.includes('mot de passe seul')).vert).toBe(false)
  })

  it('les liens lus en une ligne', () => {
    expect(enLigne([[' Activer mon compte ', '/activer-mon-compte'], ['Mot de passe oublié', '/forgot-password']]))
      .toBe('Activer mon compte → /activer-mon-compte | Mot de passe oublié → /forgot-password')
    expect(enLigne([])).toBe('')
  })

  it('aucun résultat : jamais VERT', () => {
    expect(resumeConnexion([]).vert).toBe(false)
  })
})

describe('#864 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: La connexion et l activation du compte (#864'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const debut = flux.indexOf(NOM)
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: La connexion et l activation du compte \(#864[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/connexion-et-activation.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/connexion-et-activation-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-connexion-et-activation.mjs" "$PWD/sortie/connexion-et-activation-prepare.json" "$PWD/sortie"')
    expect(flux).toContain('cat sortie/connexion-et-activation.md')
    expect(flux).toContain('sortie/connexion-et-activation.json')
    expect(flux).toContain('sortie/connexion-et-activation-prepare.json')
  })
})
