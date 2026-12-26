/**
 * #871-b — les constats purs du parcours E2E « la fiche de classe, le formulaire et la programmation en visio disent
 * la séance » (e2e/fiche-et-visio.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; « début + 2 h » est
 * toujours rouge ; une confirmation annulée qui a programmé la visio est rouge.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CONSTATS, confirmationComplete, constater, resumeFicheEtVisio } from '../../e2e/fiche-et-visio.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const CONTEXTE = { titre: 'TP fiche E2E', classe: 'Classe fiche E2E', enseignant: 'Enseignant Un E2E' }
const CONFIRMATION = 'Programmer en visio Une visioconférence sera programmée pour cette séance. Séance TP fiche E2E '
  + '(Mathematiques E2E) Classe Classe fiche E2E Créneau 26 décembre 2026, 10:00 – 12:00 (fin estimée) Enseignant '
  + 'responsable Enseignant Un E2E Pourra démarrer la visio Enseignant Un E2E, ou un coordinateur de l’école Annuler '
  + 'Programmer en visio'
const APRES = {
  ongletNom: ['Matières 1', 'Étudiants 0', 'Évaluations 0', 'Grille hebdomadaire 0', 'Résultats', 'Annonce'],
  ongletVide: 'Aucune grille hebdomadaire créée. Les séances programmées sont listées sous « Séances à venir ».',
  carteTitre: 'TP fiche E2E',
  responsable: 'Enseignant responsable Enseignant Un E2E',
  finPrevue: 'Fin prévue à 12 h (durée 2 h). Saisissez une fin pour la changer.',
  confirmation: CONFIRMATION,
  annulee: 0,
}
// Ce que dev affiche le 22/12 : « Planning 0 », la matière en tête de carte, « début + 2 h », une question sans objet.
const AVANT = {
  ongletNom: ['Matières 1', 'Étudiants 0', 'Évaluations 0', 'Planning 0', 'Résultats', 'Annonce'],
  ongletVide: 'Aucun planning disponible pour cette semaine',
  carteTitre: 'Mathematiques E2E',
  responsable: null,
  finPrevue: 'Sans fin, elle est estimée (début + 2 h) et dite comme telle.',
  confirmation: 'Confirmation visio Voulez-vous programmer une visioconférence Jitsi pour cette séance ? Annuler Confirmer',
  annulee: 0,
}

describe('#871-b — les constats du parcours', () => {
  it('l’écran attendu : tout est vert', () => {
    expect(constater(APRES, CONTEXTE).every((c) => c.vert)).toBe(true)
  })

  it('l’écran de dev : chaque constat de la recette est rouge, sauf l’annulation (rien ne partait déjà)', () => {
    const constats = constater(AVANT, CONTEXTE)
    expect(constats.filter((c) => c.vert).map((c) => c.libelle)).toEqual([CONSTATS.at(-1).libelle])
    expect(constats.find((c) => !c.vert).lu).toBe(JSON.stringify(AVANT.ongletNom))
  })

  it('rien de lu n’est jamais vert, et le dit', () => {
    const constats = constater({}, CONTEXTE)
    expect(constats.every((c) => !c.vert)).toBe(true)
    expect(constats.every((c) => c.lu === 'rien de lu')).toBe(true)
  })

  it('« début + 2 h » est rouge, même précédé du bon texte', () => {
    expect(constater({ ...APRES, finPrevue: 'Fin prévue à 12 h (durée 2 h), soit début + 2 h' }, CONTEXTE)
      .find((c) => c.libelle.includes('SEA07')).vert).toBe(false)
  })

  it('un autre enseignant que le formateur désigné est rouge', () => {
    expect(constater({ ...APRES, responsable: 'Enseignant responsable Enseignant Deux E2E' }, CONTEXTE)
      .find((c) => c.libelle.includes('SEA01')).vert).toBe(false)
  })

  it('une confirmation annulée qui a programmé la visio est rouge', () => {
    expect(constater({ ...APRES, annulee: 1 }, CONTEXTE).find((c) => c.libelle.includes('annulée')).vert).toBe(false)
  })

  it('la confirmation : chaque élément est exigé, et le contexte aussi', () => {
    expect(confirmationComplete(CONFIRMATION, CONTEXTE)).toBe(true)
    for (const manque of ['TP fiche E2E', 'Classe fiche E2E', 'Créneau', 'Enseignant responsable', 'ou un coordinateur de l’école']) {
      expect(confirmationComplete(CONFIRMATION.replaceAll(manque, ''), CONTEXTE)).toBe(false)
    }
    expect(confirmationComplete(CONFIRMATION, {})).toBe(false)
  })

  it('le résumé : un échec de parcours, ou aucun résultat, est rouge', () => {
    const vert = resumeFicheEtVisio([{ taille: 'grand', constats: constater(APRES, CONTEXTE) }])
    expect(vert.vert).toBe(true)
    expect(vert.markdown).toContain('Verdict : VERT')
    const echec = resumeFicheEtVisio([{ taille: 'grand', echec: 'connexion refusée : x', constats: constater(APRES, CONTEXTE) }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : connexion refusée')
    expect(resumeFicheEtVisio([]).vert).toBe(false)
  })
})

describe('#871-b — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: La fiche de classe et la programmation en visio disent la seance (#871-b'
  const PAS_SUIVANT = '\n      - name: '

  it('joué même si un parcours précédent a rougi, avant le relevé #894', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // Le pas s'arrête au pas suivant : un pas ajouté après lui (#869) reste avant le relevé, qui demeure le dernier.
    const etape = flux.slice(debut, flux.indexOf(PAS_SUIVANT, debut + 1))
    expect(etape).toMatch(/^- name: La fiche de classe et la programmation en visio disent la seance \(#871-b[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/fiche-et-visio.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/fiche-et-visio-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-fiche-et-visio.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/fiche-et-visio-prepare.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/fiche-et-visio.md')
    expect(flux).toContain('sortie/fiche-et-visio.json')
    expect(flux).toContain('sortie/fiche-et-visio-prepare.json')
  })
})
