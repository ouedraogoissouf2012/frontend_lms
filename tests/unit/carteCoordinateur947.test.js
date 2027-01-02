/**
 * #947 — la carte de séance du coordinateur (CoordinatorSeanceCard, « Séances & Visio ») dit l'enseignant responsable,
 * et l'état de son invitation s'il attend son activation, comme les cartes de la gestion (#871-d, InvitationEnAttente).
 * Les deux volets : une école autonome rend `enseignant.activation_en_attente` booléen à la gestion ; une école KLASSCI
 * le rend `null` (lms_backend#1950, SeanceCalendarProjection). Puis les constats purs du parcours E2E
 * (e2e/carte-coordinateur.mjs) et son pas dans le flux.
 */
import { mount, RouterLinkStub } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import CoordinatorSeanceCard from '@/components/seances/CoordinatorSeanceCard.vue'
import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'
import { invitationDuResponsable } from '@/utils/invitationDuResponsable'
import { CONSTATS, constater, envoiAccepte, nomLu, resumeCarteCoordinateur } from '../../e2e/carte-coordinateur.mjs'
import { LIEN } from '../../e2e/invitation-en-attente.mjs'

const global = { stubs: { CoordinatorVisioPanel: true, RouterLink: RouterLinkStub } }
const RESPONSABLE = '[data-test="responsable-de-seance"]'
const MENTION = '[data-test="invitation-en-attente"]'
// La forme que rend le serveur (SeanceCalendarProjection) : `nom` complet, `prenom` vide.
const responsable = (activation) => ({ id: 40, nom: 'Awa Koné', prenom: '', activation_en_attente: activation })
const seance = (enseignant) => ({
  id: 90, matiere: { nom: 'Mathématiques' }, classe: { nom: '6e A' }, salle: null, type_seance: 'tp', visio_enabled: false,
  programmation: { date: '2026-12-26', heure_debut: '2026-12-26T10:00:00Z', heure_fin: '2026-12-26T12:00:00Z' },
  ...(enseignant === undefined ? {} : { enseignant }),
})
const monter = (enseignant) => mount(CoordinatorSeanceCard, { props: { seance: seance(enseignant) }, global })
const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')

describe('#947 — CoordinatorSeanceCard dit le responsable', () => {
  it('école autonome, compte en attente : le nom, puis la mention complète, pleine largeur sous la grille', () => {
    const w = monter(responsable(true))
    expect(w.find(RESPONSABLE).text()).toBe('Awa Koné')
    const mention = w.find(MENTION)
    const attendue = invitationDuResponsable(responsable(true))
    expect(mention.exists()).toBe(true)
    expect(mention.text()).toContain(attendue.libelle)
    expect(mention.text()).toContain(attendue.explication)
    expect(mention.findComponent(RouterLinkStub).props('to')).toBe(attendue.lien.to)
    // À 390 px, l'explication tient sur la largeur de la carte, pas dans la colonne d'un détail.
    expect(w.find('.seance-details').find(MENTION).exists()).toBe(false)
  })

  it.each([
    ['école autonome, compte activé', false],
    ['école KLASSCI (l’invitation se gère dans KLASSCI)', null],
    ['champ absent', undefined],
  ])('%s : le nom, aucune mention', (_cas, activation) => {
    const w = monter(responsable(activation))
    expect(w.find(RESPONSABLE).text()).toBe('Awa Koné')
    expect(w.find(MENTION).exists()).toBe(false)
  })

  it('le prénom, quand le serveur le sépare, suit le nom (comme la carte de « Séances »)', () => {
    const w = monter({ id: 41, nom: 'Koné', prenom: 'Awa', activation_en_attente: false })
    expect(w.find(RESPONSABLE).text()).toBe('Koné Awa')
  })

  it('sans responsable nommé : la valeur absente du catalogue, jamais un vide ni « undefined »', () => {
    for (const enseignant of [undefined, null, {}, { nom: '', prenom: '' }, { nom: null, prenom: null }]) {
      const w = monter(enseignant)
      expect(w.find(RESPONSABLE).text()).toBe(VALEUR_ABSENTE.enseignant)
      expect(w.find(MENTION).exists()).toBe(false)
    }
  })

  it('le libellé du serveur pour une séance sans enseignant (« Non assigné ») est rendu tel quel', () => {
    expect(monter({ id: null, nom: 'Non assigné', prenom: '', activation_en_attente: null }).find(RESPONSABLE).text()).toBe('Non assigné')
  })

  it('le détail porte son libellé, comme Date, Horaire, Classe et Salle', () => {
    const detail = monter(responsable(false)).find(RESPONSABLE).element.closest('.detail-item')
    expect(detail).not.toBeNull()
    expect(detail.querySelector('.detail-label').textContent.trim()).toBe('Responsable')
  })
})

const contexte = {
  attente: { id: 1, titre: 'A', enseignant: { id: 7, nom: 'Enseignant en attente carte E2E' } },
  controle: { id: 2, titre: 'B', enseignant: { id: 3, nom: 'Formateur E2E' } },
}
const mentionLue = { texte: `${invitationDuResponsable(responsable(true)).libelle} ${invitationDuResponsable(responsable(true)).explication} Ouvrir Utilisateurs`, lien: LIEN }
const APRES = {
  attenteNom: 'Enseignant en attente carte E2E',
  attenteMention: mentionLue,
  controleNom: 'Formateur E2E',
  controleMention: 0,
  choixEnvoi: { envoye: 7, statut: 200, rendu: 7 },
  choixNom: 'Enseignant en attente carte E2E',
  choixMention: mentionLue,
  retourEnvoi: { envoye: 3, statut: 200, rendu: 3 },
  retourNom: 'Formateur E2E',
  retourMention: 0,
}
// La carte d'avant #947 : aucun nom ; la mention absente ; le choix (#964) passe, la carte ne le dit pas.
const AVANT = {
  ...APRES, attenteNom: null, attenteMention: null, controleNom: null, choixNom: null, choixMention: null, retourNom: null,
}

describe('#947 — les constats purs du parcours (e2e/carte-coordinateur.mjs)', () => {
  it('après : tout est vert', () => {
    expect(constater(APRES, contexte).every((c) => c.vert)).toBe(true)
    expect(CONSTATS).toHaveLength(Object.keys(APRES).length)
  })

  it('avant : les noms et les mentions sont rouges ; rien de lu n’est jamais vert', () => {
    const rouges = constater(AVANT, contexte).filter((c) => !c.vert).map((c) => c.libelle)
    expect(rouges).toHaveLength(6)
    expect(constater({}, contexte).every((c) => !c.vert)).toBe(true)
    expect(constater(APRES, {}).filter((c) => c.vert).map((c) => c.libelle))
      .toEqual(CONSTATS.filter((c) => !/Nom$|Envoi$/.test(c.ou)).map((c) => c.libelle))
  })

  it('un nom se lit exactement ; une mention sur un responsable activé, ou un envoi refusé, sont rouges', () => {
    expect(nomLu('  Formateur   E2E ', 'Formateur E2E')).toBe(true)
    expect(nomLu('Formateur E2E (invitation en attente)', 'Formateur E2E')).toBe(false)
    expect(nomLu('', '')).toBe(false)
    expect(constater({ ...APRES, controleMention: 1, retourMention: 1 }, contexte).filter((c) => !c.vert)).toHaveLength(2)
    expect(envoiAccepte({ envoye: 7, statut: 409, rendu: null }, 7)).toBe(false)
    expect(envoiAccepte({ envoye: 7, statut: 200, rendu: 3 }, 7)).toBe(false)
    expect(envoiAccepte({ envoye: 'absent', statut: 200, rendu: 7 }, 7)).toBe(false)
    expect(envoiAccepte(null, 7)).toBe(false)
  })

  it('le résumé : compte et taille par section ; un échec ou aucun résultat est rouge', () => {
    const vert = resumeCarteCoordinateur([{ compte: 'coordinateur', taille: 'grand', echec: null, constats: constater(APRES, contexte) }])
    expect(vert.vert).toBe(true)
    expect(vert.markdown).toContain('#### coordinateur, grand')
    const echec = resumeCarteCoordinateur([{ compte: 'coordinateur', taille: 'telephone', echec: 'connexion refusée : x', constats: [] }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : connexion refusée : x')
    expect(resumeCarteCoordinateur([]).vert).toBe(false)
  })
})

describe('#947 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM_PAS = '- name: La carte de seance du coordinateur dit son responsable (#947'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const debut = flux.indexOf(NOM_PAS)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    const suivant = flux.indexOf('- name: ', debut + NOM_PAS.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: La carte de seance du coordinateur dit son responsable \(#947[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('mkdir -p outils && cp mesure/e2e/*.mjs outils/')
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/carte-coordinateur.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/carte-coordinateur-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-carte-coordinateur.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/carte-coordinateur-prepare.json" "$PWD/sortie"')
    // Modification DÉCLARÉE (fusion de dev : #867-b et #913 F5a, dont la garde exige d'être juste avant #894) : le pas
    // est AVANT le relevé, modèle de #871-b (frontend_lms#970 alignera toutes les gardes).
    expect(debut).toBeLessThan(releve)
    expect(suivant).toBeLessThanOrEqual(releve)
    expect(flux).toContain('cat sortie/carte-coordinateur.md')
    expect(flux).toContain('sortie/carte-coordinateur.json')
    expect(flux).toContain('sortie/carte-coordinateur-prepare.json')
  })
})
