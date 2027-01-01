/**
 * #871 (lms_backend#1941, point 3) — les constats purs du parcours E2E « la gestion choisit l'enseignant responsable »
 * (e2e/parcours-responsable-choisi.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; l'écran de dev (un
 * texte figé, aucune liste, aucun `responsable_id`) est rouge partout.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CONSTATS, LIBELLE_AUCUN, MARQUE_INVITATION, choixDuCompte, constater, envoiJuste, optionsDuCouple, resumeResponsableChoisi,
} from '../../e2e/responsable-choisi.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const PREPARE = {
  admin: { id: 1, nom: 'Admin E2E' },
  formateur: { id: 10, nom: 'Enseignant Un E2E' },
  invite: { id: 20, nom: 'Enseignant invité E2E' },
}
const OFFERTES = ['Enseignant invité E2E (invitation en attente)', 'Enseignant Un E2E', LIBELLE_AUCUN]
const apres = (compte) => ({
  liste: { statut: 200, offertes: OFFERTES },
  prerempli: 'Enseignant Un E2E',
  creation: { envoye: choixDuCompte(compte, PREPARE).id, statut: 201, rendu: choixDuCompte(compte, PREPARE).id },
  modification: { offertes: OFFERTES, choisi: 'Enseignant Un E2E' },
  conflit: { statut: 409, message: 'Ce créneau chevauche une autre séance du même enseignant ou de la même classe.', conflits: 'Séances en conflit sur ce créneau : Autre séance de l invité E2E — 05/01/2027 07:00 à 09:00 (même enseignant)' },
  aucun: { envoye: null, statut: 200, rendu: null },
  retour: { choisi: 'Admin E2E (actuel)', envoye: 10, statut: 200, rendu: 10 },
  refus: { statut: 422, message: 'Cet enseignant ne peut pas être responsable de cette séance.', champ: 'Choisissez un enseignant de la liste.', relectures: 2 },
})
// Ce que dev affiche : un texte figé, aucune liste lue ; la séance part sans `responsable_id` (le serveur retient le
// proposé) ; la modification n'a pas de champ ; le 422 est dit par le message générique, rien sous le champ.
const AVANT = {
  liste: { statut: null, offertes: null },
  prerempli: null,
  creation: { envoye: 'absent', statut: 201, rendu: 10 },
  modification: null,
  refus: { statut: 422, message: 'Certaines informations sont invalides.', champ: null, relectures: 0 },
}

describe('#871 — les constats du parcours (gestion)', () => {
  it('l’écran attendu : tout est vert, pour l’admin (l’invité choisi) comme pour le coordinateur (le proposé gardé)', () => {
    for (const compte of ['admin', 'coordinateur']) {
      const lu = constater(apres(compte), { ...PREPARE, compte })
      expect(lu).toHaveLength(CONSTATS.length)
      expect(lu.filter((c) => !c.vert).map((c) => c.libelle)).toEqual([])
    }
  })

  it('l’écran de dev : chaque constat est rouge', () => {
    const lu = constater(AVANT, { ...PREPARE, compte: 'admin' })
    expect(lu.every((c) => !c.vert)).toBe(true)
  })

  it('rien de lu n’est jamais vert, et le dit', () => {
    const vide = constater({}, { ...PREPARE, compte: 'admin' })
    expect(vide.every((c) => !c.vert && c.lu === 'rien de lu')).toBe(true)
  })

  it('la liste : les deux éligibles (l’invité marqué), puis « Aucun (la gestion) » en dernier, rien d’autre', () => {
    expect(optionsDuCouple(OFFERTES, PREPARE)).toBe(true)
    expect(optionsDuCouple(['Enseignant Un E2E', OFFERTES[0], LIBELLE_AUCUN], PREPARE)).toBe(true)
    expect(optionsDuCouple(['Enseignant Un E2E', 'Enseignant invité E2E', LIBELLE_AUCUN], PREPARE)).toBe(false)
    expect(optionsDuCouple([LIBELLE_AUCUN, ...OFFERTES.slice(0, 2)], PREPARE)).toBe(false)
    expect(optionsDuCouple([...OFFERTES, 'Enseignant hors classe E2E'], PREPARE)).toBe(false)
    expect(optionsDuCouple(null, PREPARE)).toBe(false)
    expect(MARQUE_INVITATION).toBe('(invitation en attente)')
  })

  it('un envoi : la clé PARTIE avec la valeur attendue (null compris), le statut et le responsable rendu', () => {
    expect(envoiJuste({ envoye: null, statut: 200, rendu: null }, null, 200, null)).toBe(true)
    expect(envoiJuste({ envoye: 'absent', statut: 200, rendu: null }, null, 200, null)).toBe(false)
    expect(envoiJuste({ envoye: 20, statut: 201, rendu: 10 }, 20, 201, 20)).toBe(false)
    expect(envoiJuste({ envoye: '20', statut: 201, rendu: 20 }, 20, 201, 20)).toBe(false)
    expect(envoiJuste(null, 20, 201, 20)).toBe(false)
  })

  it('un refus dit avec un code brut du serveur est rouge (409 comme 422)', () => {
    const lu = apres('admin')
    lu.conflit = { ...lu.conflit, message: 'seance_schedule_conflict' }
    lu.refus = { ...lu.refus, champ: 'responsable_non_eligible' }
    const rouges = constater(lu, { ...PREPARE, compte: 'admin' }).filter((c) => !c.vert).map((c) => c.libelle)
    expect(rouges).toEqual(CONSTATS.filter((c) => ['conflit', 'refus'].includes(c.ou)).map((c) => c.libelle))
  })

  it('le 422 sans relecture de la liste est rouge ; le 409 sans « même enseignant » aussi', () => {
    const lu = apres('coordinateur')
    lu.refus = { ...lu.refus, relectures: 1 }
    lu.conflit = { ...lu.conflit, conflits: 'Séances en conflit sur ce créneau :' }
    expect(constater(lu, { ...PREPARE, compte: 'coordinateur' }).filter((c) => !c.vert)).toHaveLength(2)
  })
})

describe('#871 — l’enseignant', () => {
  const juger = (lu) => constater({ enseignant: lu }, { ...PREPARE, compte: 'enseignant' })
  it('le formulaire ouvert, sans champ ni lecture : vert ; le texte figé de dev : rouge', () => {
    expect(juger({ ouvert: true, champs: 0, lectures: 0 }).map((c) => c.vert)).toEqual([true])
    expect(juger({ ouvert: true, champs: 1, lectures: 0 })[0].vert).toBe(false)
    expect(juger({ ouvert: true, champs: 0, lectures: 1 })[0].vert).toBe(false)
    expect(juger({ ouvert: false, champs: 0, lectures: 0 })[0].vert).toBe(false)
    expect(constater({}, { ...PREPARE, compte: 'enseignant' })[0].vert).toBe(false)
  })
})

describe('#871 — le résumé', () => {
  it('un échec de parcours, ou aucun résultat, est rouge', () => {
    const constats = constater(apres('admin'), { ...PREPARE, compte: 'admin' })
    const vert = resumeResponsableChoisi([{ compte: 'admin', taille: 'grand', constats }])
    expect(vert.vert).toBe(true)
    expect(vert.markdown).toContain('Verdict : VERT')
    const echec = resumeResponsableChoisi([{ compte: 'admin', taille: 'grand', echec: 'carte absente', constats }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : carte absente')
    expect(resumeResponsableChoisi([]).vert).toBe(false)
  })
})

describe('#871 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: La gestion choisit le responsable de seance (#871'

  it('joué même si un parcours précédent a rougi, avant le relevé #894, la graine puis le parcours', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    const suivant = flux.indexOf('- name: ', debut + NOM.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: La gestion choisit le responsable de seance \(#871[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/responsable-choisi.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/responsable-choisi-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-responsable-choisi.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/responsable-choisi-prepare.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    expect(flux).toContain('cat sortie/responsable-choisi.md')
    expect(flux).toContain('sortie/responsable-choisi.json')
  })
})
