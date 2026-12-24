/**
 * #859 (découverte du test 2) — la fenêtre « Rejoindre le cours » (VisioJoinChoice + VisioConsentFields).
 *
 * 1. Textes en français correct dans TOUS les modes (accents, élision, espace insécable avant « % » et « : »).
 * 2. Un bloc de consentement propre au rôle : l'enseignant (seul rôle qui enregistre) lit le sien ; tout autre
 *    participant (apprenant, coordinateur, admin) lit le bloc du participant.
 * 3. Seules des phrases adossées au serveur (ARRÊT 1, faits F1 à F8) : la portée du choix, qui enregistre, ce que fait
 *    la case Captation de l'enseignant, où va la vidéo, qui la revoit, sans téléchargement, 365 jours, le bandeau.
 * 4. Les phrases sans fondement ont disparu (micros et vignettes « non captés », « vous n'êtes pas capté », portée
 *    « cette séance » / « cet enregistrement »).
 * 5. Les cases SANS effet serveur (lms_backend#1917) gardent leur libellé et n'ont AUCUNE phrase de conséquence.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import VisioJoinChoice from '@/components/visio/VisioJoinChoice.vue'
import { resetVisioConsentForTests } from '@/composables/useVisioConsent'
import lms from '@/services/lms'

const h = vi.hoisted(() => ({ auth: { token: 'jeton', currentUser: { role: 'enseignant' } } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/cache', () => ({ cacheKey: (n) => `${n}_test` }))
vi.mock('@/services/lms', () => ({
  default: { saveVisioConsent: vi.fn().mockResolvedValue({ success: true }), getVisioConsent: vi.fn() },
}))

const NBSP = ' '
const propre = (t) => String(t).replace(/\s+/g, ' ').trim()

const BOUTON = "Vous seul pouvez lancer l'enregistrement de vos séances, avec le bouton « Enregistrer le cours » de la salle."
const BANDEAU = 'Un bandeau « Enregistrement en cours » l\'indique alors dans la salle.'
const VIDEO_ENSEIGNANT = "La vidéo est ajoutée à votre leçon de cette matière pour cette classe, si vous en avez une seule. "
  + "Vous, les coordinateurs et les administrateurs de l'établissement, ainsi que les apprenants de la classe une fois "
  + "la leçon publiée, pouvez la revoir, sans la télécharger. Elle est supprimée 365 jours après la fin de "
  + "l'enregistrement."
const CAPTATION_ENSEIGNANT = "Si vous cochez cette case, vous pourrez lancer l'enregistrement de vos séances. "
  + "Sans elle, l'enregistrement est refusé."
const SEUL_L_ENSEIGNANT = "Seul l'enseignant de la séance peut lancer un enregistrement."
const VIDEO_PARTICIPANT = "S'il enregistre, la vidéo est ajoutée à la leçon du cours. Les apprenants de la classe une "
  + "fois la leçon publiée, l'enseignant, les coordinateurs et les administrateurs de l'établissement peuvent la "
  + "revoir, sans la télécharger. Elle est supprimée 365 jours après la fin de l'enregistrement."
const RETRAIT_PARAMETRES = "Votre choix vaut pour toutes vos séances, jusqu'à ce que vous le retiriez dans Paramètres."
const RETRAIT_ICI = "Votre choix vaut pour toutes vos séances, jusqu'à ce que vous le modifiiez ici."

const CASES = {
  Captation: "Être inclus dans l'enregistrement de vos séances.",
  'Diffusion au groupe': 'Autoriser la diffusion des enregistrements de vos séances aux participants du cours.',
  Réutilisation: 'Autoriser la réutilisation des enregistrements de vos séances sur une autre session.',
}

function monter(role) {
  h.auth.currentUser = { role }
  return mount(VisioJoinChoice, { global: { stubs: { BaseButton: { template: '<button><slot /></button>' } } } })
}
const blocDe = (w) => propre(w.find('.consent').text())
/**
 * Le texte d'une case : ses morceaux (libellé, détail, conséquence éventuelle) joints par une espace. `text()` de
 * Vue Test Utils colle les éléments voisins sans espace (« CaptationÊtre inclus… »).
 */
const caseDe = (w, libelle) => {
  const li = w.findAll('.consent li').find((l) => l.text().includes(libelle))
  return { text: () => li.findAll('.consent__item > span > span').map((s) => propre(s.text())).join(' ') }
}

beforeEach(() => {
  localStorage.clear()
  resetVisioConsentForTests()
})

describe('#859 — les modes en français correct', () => {
  it('noms et détails des trois modes, avec leurs accents et l’élision', () => {
    const t = propre(monter('etudiant').text())
    expect(t).toContain('Audio seul')
    expect(t).toContain('Aucune vidéo reçue ni envoyée. Le moins coûteux, et le plus sûr en cas de coupure.')
    expect(t).toContain('Économie de données')
    expect(t).toContain("Un seul flux vidéo reçu, celui de la personne qui parle ou de l'écran partagé.")
    expect(t).toContain('Vidéo complète')
    expect(t).toContain('Votre caméra est active et vous recevez plusieurs flux.')
  })

  it('le coût : « 0 Mo/h » pour l’audio, et « N % d’une enveloppe de 2 Go » avec l’espace insécable', () => {
    const couts = monter('etudiant').findAll('.mode-choix__cout').map((c) => c.text())
    expect(couts[0]).toBe(`Aucune vidéo${NBSP}: 0 Mo/h`)
    for (const c of couts.slice(1)) expect(c).toMatch(new RegExp(`^environ \\d+ Mo par heure — \\d+${NBSP}% d'une enveloppe de 2 Go$`))
  })
})

describe('#859 — l’enseignant lit SON bloc', () => {
  it('qui enregistre, le bandeau, où va la vidéo, qui la revoit, combien de temps, la portée', () => {
    const t = blocDe(monter('enseignant'))
    expect(t).toContain('Enregistrement de la séance')
    for (const p of [BOUTON, BANDEAU, VIDEO_ENSEIGNANT, RETRAIT_PARAMETRES]) expect(t).toContain(p)
  })

  it('la case Captation dit ce qu’elle fait (F3), sous la case elle-même', () => {
    const li = caseDe(monter('enseignant'), 'Captation')
    expect(propre(li.text())).toBe(`Captation ${CASES.Captation} ${CAPTATION_ENSEIGNANT}`)
  })

  it('Diffusion et Réutilisation : libellé et détail seuls, aucune phrase de conséquence (lms_backend#1917)', () => {
    const w = monter('enseignant')
    for (const libelle of ['Diffusion au groupe', 'Réutilisation']) {
      expect(propre(caseDe(w, libelle).text())).toBe(`${libelle} ${CASES[libelle]}`)
    }
  })

  it('le bloc du participant ne lui est pas montré', () => {
    const t = blocDe(monter('enseignant'))
    expect(t).not.toContain(SEUL_L_ENSEIGNANT)
    expect(t).not.toContain("S'il enregistre")
  })
})

describe('#859 — tout autre participant lit le bloc du participant', () => {
  it.each(['etudiant', 'coordinateur', 'admin'])('%s : qui enregistre, le bandeau, où, qui, combien de temps', (role) => {
    const t = blocDe(monter(role))
    expect(t).toContain('Enregistrement de la séance')
    for (const p of [SEUL_L_ENSEIGNANT, BANDEAU, VIDEO_PARTICIPANT]) expect(t).toContain(p)
    expect(t).not.toContain('Vous seul pouvez')
  })

  it.each(['etudiant', 'coordinateur', 'admin'])('%s : les trois cases, libellé et détail seuls, sans conséquence', (role) => {
    const w = monter(role)
    for (const [libelle, detail] of Object.entries(CASES)) {
      expect(propre(caseDe(w, libelle).text())).toBe(`${libelle} ${detail}`)
    }
    expect(blocDe(w)).not.toContain('Si vous cochez')
  })

  it('l’apprenant retire son choix dans Paramètres ; le coordinateur et l’admin, qui n’y ont pas d’écran, ici', () => {
    expect(blocDe(monter('etudiant'))).toContain(RETRAIT_PARAMETRES)
    for (const role of ['coordinateur', 'admin']) {
      const t = blocDe(monter(role))
      expect(t).toContain(RETRAIT_ICI)
      expect(t).not.toContain('Paramètres')
    }
  })
})

describe('#859 — les phrases sans fondement ont disparu, pour tous les rôles', () => {
  it.each(['enseignant', 'etudiant', 'coordinateur', 'admin'])('%s', (role) => {
    const t = blocDe(monter(role))
    for (const p of ['micros', 'vignettes', 'pas capté', 'Refuser est un choix normal', 'cette séance', 'cet enregistrement']) {
      expect(t, p).not.toContain(p)
    }
  })
})

describe('#859 — les cases restent les mêmes', () => {
  it('trois cases, dans l’ordre, et cocher dépose toujours le choix complet', async () => {
    const w = monter('etudiant')
    const cases = w.findAll('.consent input[type="checkbox"]')
    expect(cases).toHaveLength(3)
    await cases[0].setValue(true)
    expect(lms.saveVisioConsent).toHaveBeenLastCalledWith({ captation: true, diffusion: false, reutilisation: false })
  })
})

describe('#859 — blocDeConsentement (le choix du bloc)', () => {
  it('l’enseignant, et lui seul, reçoit le bloc de l’enseignant ; un rôle inconnu ou absent, celui du participant', async () => {
    const { blocDeConsentement } = await import('@/utils/consentementVisio')
    expect(blocDeConsentement({ role: 'enseignant' }).nom).toBe('enseignant')
    for (const u of [{ role: 'etudiant' }, { role: 'coordinateur' }, { role: 'admin' }, { role: 'inconnu' }, null]) {
      expect(blocDeConsentement(u).nom).toBe('participant')
    }
    expect(blocDeConsentement(null).portee).toBe(RETRAIT_ICI)
  })
})
