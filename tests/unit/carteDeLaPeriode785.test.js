/**
 * #785 — la carte d'une période (TrainingPeriodCard), selon l'ARRÊT 1 :
 * - D2 : ses dates, libellées et lisibles (plus jamais « 2027-02-01 → — ») ;
 * - D3 : son état sans contradiction. La phase est DÉRIVÉE des dates seules, le serveur ignore le statut
 *   (TrainingSessionPhase::depuisLesDates) : un brouillon pouvait se dire « Inscriptions ouvertes ». La phase n'est
 *   dite qu'une fois la période publiée ; un brouillon dit « Brouillon : pas encore publiée », SANS « pas encore
 *   visible des élèves » (aucune preuve serveur, lms_backend#1208) ;
 * - D4 : « Période en cours » est un état, pas un bouton ;
 * - D5 : chaque action dit ce qu'elle fait, déduit du graphe des transitions seul (la question du 12/12 : « 3 boutons,
 *   je clique sur lequel ? »), et Clôturer demande confirmation avec sa conséquence.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const confirmer = vi.fn()
vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm: (...a) => confirmer(...a) }) }))
const transition = vi.fn()
vi.mock('@/services/trainingSessions', () => ({ trainingSessionsService: { transition: (...a) => transition(...a) } }))

import TrainingPeriodCard from '@/components/admin/TrainingPeriodCard.vue'
import { useAdminTrainingSessions } from '@/composables/useAdminTrainingSessions'

const periode = (status, extra = {}) => ({
  id: 4, libelle: 'Année 2026-2027', status, phase: 'a_venir', en_cours: false, program_id: 1, program: { id: 1, titre: 'Alpha' },
  enrollment_opens_at: null, enrollment_closes_at: null, starts_on: '2027-02-01', ends_on: null, certificate_available_at: null,
  tarif: null, devise: null, ...extra,
})
const monter = (p) => mount(TrainingPeriodCard, { props: { periode: p } })

beforeEach(() => {
  setActivePinia(createPinia())
  confirmer.mockReset()
  transition.mockReset()
})

describe('#785 — D2 : les dates de la carte, libellées et lisibles', () => {
  it('« 2027-02-01 → — » devient « Cours : à partir du 1er février 2027 »', () => {
    const w = monter(periode('brouillon'))
    expect(w.findAll('.period-dates').map((p) => p.text())).toEqual(['Cours : à partir du 1er février 2027'])
    expect(w.text()).not.toContain('2027-02-01')
    expect(w.text()).not.toContain('→')
  })

  it('les inscriptions, les cours et l’attestation, chacun nommé', () => {
    const w = monter(periode('publiee', {
      enrollment_opens_at: '2026-12-12', enrollment_closes_at: '2026-12-13', starts_on: '2026-12-14', ends_on: '2027-06-30',
      certificate_available_at: '2027-07-30',
    }))
    expect(w.findAll('.period-dates').map((p) => p.text())).toEqual([
      'Inscriptions : du 12 au 13 décembre 2026',
      'Cours : du 14 décembre 2026 au 30 juin 2027',
      'Attestation : 30 juillet 2027',
    ])
  })
})

describe('#785 — D3 : le statut et la phase ne se contredisent plus', () => {
  it('un brouillon aux inscriptions « ouvertes » par ses dates : « Brouillon : pas encore publiée », sans phase', () => {
    const w = monter(periode('brouillon', { phase: 'inscriptions_ouvertes' }))
    expect(w.find('.period-etat').text()).toBe('Brouillon : pas encore publiée')
    expect(w.text()).not.toContain('Inscriptions ouvertes')
    expect(w.text()).not.toMatch(/visible/i)
  })

  it('une période publiée dit sa phase', () => {
    expect(monter(periode('publiee', { phase: 'inscriptions_ouvertes' })).find('.period-etat').text()).toBe('Publiée · Inscriptions ouvertes')
  })

  it.each([['cloturee', 'Clôturée'], ['annulee', 'Annulée'], ['archivee', 'Archivée']])('%s : le statut seul', (status, attendu) => {
    expect(monter(periode(status, { phase: 'en_cours' })).find('.period-etat').text()).toBe(attendu)
  })
})

describe('#785 — D5 : chaque action dit ce qu’elle fait', () => {
  const AIDES = {
    Publier: 'La rend publiée ; une date de début des cours est exigée.',
    Annuler: 'Irréversible ; les inscriptions déjà faites sont conservées.',
    Clôturer: 'Met fin à la période ; elle ne pourra plus qu\'être archivée.',
    Archiver: 'Irréversible ; plus aucune action ne sera possible.',
  }

  it.each([['brouillon', ['Publier', 'Annuler']], ['publiee', ['Annuler', 'Clôturer']], ['cloturee', ['Archiver']]])(
    '%s : chaque bouton est relié à sa phrase d’aide', (status, boutons) => {
      const w = monter(periode(status))
      const transitions = w.findAll('button.transition-btn')
      expect(transitions.map((b) => b.text())).toEqual(boutons)
      for (const b of transitions) {
        const ids = (b.attributes('aria-describedby') ?? '').split(' ').filter(Boolean)
        expect(ids.map((id) => w.find(`#${id}`).text())).toContain(AIDES[b.text()])
      }
    })

  it('la raison qui bloque « Publier » nomme la date des cours', () => {
    expect(monter(periode('brouillon', { starts_on: null })).find('.period-blocage').text())
      .toBe('Ajoutez une date de début des cours pour publier.')
  })
})

describe('#785 — D5 : Clôturer demande confirmation, avec sa conséquence', () => {
  it('refusée : rien ne part', async () => {
    confirmer.mockResolvedValue(false)
    const api = useAdminTrainingSessions()
    expect(await api.transitionner(periode('publiee'), 'cloturer')).toBe(false)
    expect(confirmer).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Clôturer « Année 2026-2027 » ? La période prendra fin ; elle ne pourra plus qu\'être archivée.',
      confirmLabel: 'Clôturer la période',
      cancelLabel: 'Garder la période',
    }))
    expect(transition).not.toHaveBeenCalled()
  })

  it('acceptée : la transition part', async () => {
    confirmer.mockResolvedValue(true)
    transition.mockResolvedValue({ success: true, data: periode('cloturee') })
    const api = useAdminTrainingSessions()
    await api.transitionner(periode('publiee'), 'cloturer')
    expect(transition).toHaveBeenCalledWith(4, 'cloturer')
  })
})

describe('#785 — D4 : « Période en cours » est un état, pas un bouton', () => {
  const source = readFileSync(resolve(__dirname, '../../src/components/admin/TrainingPeriodCard.vue'), 'utf8')
  const style = source.slice(source.indexOf('<style'))
  const regle = style.slice(style.indexOf('.period-en-cours {'), style.indexOf('}', style.indexOf('.period-en-cours {')) + 1)

  it('une pastille (bord arrondi, jetons d’état), sans le cadre ni le fond des boutons', () => {
    expect(regle).toContain('border-radius: var(--radius-full);')
    expect(regle).not.toContain('border: 1px solid var(--border-primary)')
    expect(regle).not.toContain('background: var(--bg-secondary)')
  })

  it('dite en texte, jamais par une couleur seule', () => {
    expect(monter(periode('publiee', { en_cours: true })).find('.period-en-cours').text()).toBe('Période en cours')
  })
})
