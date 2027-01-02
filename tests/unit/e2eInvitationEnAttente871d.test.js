/**
 * #871-d (VIS04, recette du 22/12) — les constats purs du parcours E2E « l'invitation en attente du responsable »
 * (e2e/invitation-en-attente.mjs), et son pas dans le flux. Rien de lu n'est jamais vert ; une mention sur la séance
 * d'un responsable activé est rouge.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CONSTATS, EXPLICATION, LIBELLE, LIEN, confirmationDitLAttente, constater, mentionComplete, resumeInvitationEnAttente,
} from '../../e2e/invitation-en-attente.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const NOM = 'Enseignant en attente E2E'
const MENTION = {
  texte: 'Invitation en attente d’activation L’enseignant accède à son compte après avoir ouvert le lien d’activation reçu par courriel. S’il ne l’a pas reçu, renvoyez-le depuis Utilisateurs. Ouvrir Utilisateurs',
  lien: '/admin/users',
}
const APRES = {
  listeMention: MENTION,
  listeControle: 0,
  confirmation: `Programmer en visio Enseignant responsable ${NOM} · Invitation en attente d’activation Pourra démarrer la visio Un coordinateur de l’école ; ${NOM} dès l’activation de son compte Annuler`,
  annulee: 0,
  ficheMention: MENTION,
  ficheControle: 0,
  detailMention: MENTION,
  detailControle: 0,
}
const contexte = { enseignant: NOM }

describe('#871-d — les constats du parcours', () => {
  it('tout lu comme attendu : vert partout', () => {
    expect(constater(APRES, contexte).every((c) => c.vert)).toBe(true)
    expect(CONSTATS).toHaveLength(8)
  })

  it('AVANT le correctif (aucune mention, confirmation sans l’état) : rouge, et ce qui a été lu est dit', () => {
    const avant = {
      ...APRES, listeMention: null, ficheMention: null, detailMention: null,
      confirmation: `Enseignant responsable ${NOM} Pourra démarrer la visio ${NOM}, ou un coordinateur de l’école`,
    }
    const rouges = constater(avant, contexte).filter((c) => !c.vert)
    expect(rouges).toHaveLength(4)
    expect(rouges[0].lu).toBe('rien de lu')
  })

  it('rien de lu n’est jamais vert (une carte de contrôle introuvable non plus)', () => {
    expect(constater({}, contexte).some((c) => c.vert)).toBe(false)
    expect(constater({ ...APRES, listeControle: null }, contexte).find((c) => c.libelle.startsWith('Séances : la carte d’un')).vert).toBe(false)
  })

  it('contrôle négatif : une mention sur la séance d’un responsable activé est rouge', () => {
    const faux = constater({ ...APRES, ficheControle: 1, detailControle: 1 }, contexte).filter((c) => !c.vert)
    expect(faux.map((c) => c.lu)).toEqual(['1', '1'])
  })

  it('la mention : étiquette, explication et lien vers Utilisateurs, tous les trois', () => {
    expect(LIBELLE).toBe('Invitation en attente d’activation')
    expect(LIEN).toBe('/admin/users')
    expect(mentionComplete(MENTION)).toBe(true)
    expect(mentionComplete({ ...MENTION, lien: 'http://127.0.0.1:4173/admin/users' })).toBe(true)
    expect(mentionComplete({ ...MENTION, lien: '/admin/seances' })).toBe(false)
    expect(mentionComplete({ ...MENTION, lien: null })).toBe(false)
    expect(mentionComplete({ ...MENTION, texte: LIBELLE })).toBe(false)
    for (const fragment of EXPLICATION) expect(mentionComplete({ ...MENTION, texte: MENTION.texte.replaceAll(fragment, '') })).toBe(false)
  })

  it('la confirmation : l’état à côté du nom, et le démarrage dès l’activation', () => {
    expect(confirmationDitLAttente(APRES.confirmation, contexte)).toBe(true)
    expect(confirmationDitLAttente(APRES.confirmation, {})).toBe(false)
    expect(confirmationDitLAttente(null, contexte)).toBe(false)
  })

  it('le résumé : compte et taille par section ; un échec ou aucun résultat est rouge', () => {
    const vert = resumeInvitationEnAttente([{ compte: 'admin', taille: 'grand', echec: null, constats: constater(APRES, contexte) }])
    expect(vert.vert).toBe(true)
    expect(vert.markdown).toContain('#### admin, grand')
    const echec = resumeInvitationEnAttente([{ compte: 'coordinateur', taille: 'telephone', echec: 'connexion refusée : x', constats: [] }])
    expect(echec.vert).toBe(false)
    expect(echec.markdown).toContain('ROUGE : connexion refusée : x')
    expect(resumeInvitationEnAttente([]).vert).toBe(false)
  })
})

describe('#871-d — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM_PAS = '- name: L invitation en attente du responsable (#871-d'

  // #947 : le pas de la carte du coordinateur prend la dernière place avant #894 ; celui-ci reste avant le relevé, et
  // son propre pas se lit jusqu'au suivant (harmonisation des gardes d'ordre : frontend_lms#970).
  it('joué même si un parcours précédent a rougi, avant le relevé #894', () => {
    const debut = flux.indexOf(NOM_PAS)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    // Le pas se lit jusqu'au suivant (modèle de #871-b et #913).
    const suivant = flux.indexOf('- name: ', debut + NOM_PAS.length)
    const etape = flux.slice(debut, suivant)
    expect(etape).toMatch(/^- name: L invitation en attente du responsable \(#871-d[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/invitation-en-attente.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/invitation-en-attente-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-invitation-en-attente.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/invitation-en-attente-prepare.json" "$PWD/sortie"')
    expect(etape.match(/- name: /g)).toHaveLength(1)
    // #867-b puis #913 F5a (modification DÉCLARÉE de ce test, fusion de dev dans F5a) : les deux pas suivent celui-ci,
    // dans cet ordre, juste avant le relevé (F5a doit rester le dernier parcours).
    const entre = flux.slice(suivant, releve)
    expect(entre.match(/- name: /g)).toHaveLength(2)
    expect(entre.indexOf('- name: Creer une session sans quitter la liste (#867-b')).toBe(0)
    expect(entre).toContain('- name: L onglet Programme de la fiche de classe, personnel (#913 F5a')
    expect(flux).toContain('cat sortie/invitation-en-attente.md')
    expect(flux).toContain('sortie/invitation-en-attente.json')
    expect(flux).toContain('sortie/invitation-en-attente-prepare.json')
  })
})
