/**
 * #871-d (VIS04, recette du 22/12, p. 24 « Invitation en attente ») — la gestion voit que le responsable d'une séance
 * n'a pas encore activé son compte, et comment finaliser son accès. La donnée : `enseignant.activation_en_attente`
 * (lms_backend#1950) ; un booléen pour la gestion d'une école autonome, `null` pour tout autre lecteur et dans une école
 * KLASSCI. Seul `true` dit quelque chose : `false` (activé), `null` (non mesuré) et tout le reste, rien.
 */
import { mount } from '@vue/test-utils'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/services/lmsSeances', () => ({ lmsSeancesService: { createSeance: vi.fn(), updateSeance: vi.fn() } }))
vi.mock('@/services/teacherReferentials', () => ({ fetchTeacherMatieres: vi.fn() }))
vi.mock('@/services/lms', () => ({ default: { getClasseDetailsLocal: vi.fn() } }))
vi.mock('@/services/cache', () => ({ clearCache: vi.fn(), clearCacheByPrefix: vi.fn() }))
vi.mock('@/services/api', () => ({ auth: { getUser: () => ({ id: 1, role: 'admin' }) } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: 'admin' } }) }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => ({ joinVisio: vi.fn() }) }))

import { invitationDuResponsable, LIBELLE_INVITATION_EN_ATTENTE } from '@/utils/invitationDuResponsable'
import { detailsDeProgrammation } from '@/utils/programmationVisio'
import InvitationEnAttente from '@/components/seances/InvitationEnAttente.vue'
import EnseignantCard from '@/components/admin/EnseignantCard.vue'
import SeancesList from '@/components/admin/SeancesList.vue'
import ClasseUpcomingSeances from '@/components/classes/ClasseUpcomingSeances.vue'
import SeanceDetailsHeader from '@/components/seances/SeanceDetailsHeader.vue'
import { LIBELLE, EXPLICATION, LIEN } from '../../e2e/invitation-en-attente.mjs'
import { isoAvecDecalage } from '@/utils/dateLocale'

const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const global = { stubs: { teleport: true, VisioManager: true, CoordinatorVisioPanel: true, 'router-link': RouterLinkStub } }
const MENTION = '[data-test="invitation-en-attente"]'
const enAttente = { id: 40, nom: 'Awa Koné', activation_en_attente: true }
const activee = { ...enAttente, activation_en_attente: false }
const seance = (enseignant) => ({
  id: 90, titre: 'TP de demain', date_debut: isoAvecDecalage('2026-12-26T10:00'), date_fin: null, heure_fin_estimee: true,
  type_seance: 'tp', matiere: { id: 5, nom: 'Mathématiques' }, classe: { id: 11, nom: '6e A' }, enseignant, visio_enabled: false,
  programmation: { date: '2026-12-26', heure_debut: '2026-12-26T10:00:00Z', heure_fin: '2026-12-26T12:00:00Z' },
})
// Une valeur qui n'est pas EXACTEMENT `true` ne dit rien : ni activé, ni non mesuré, ni une valeur mal typée.
const SANS_MENTION = [['activé', false], ['non mesuré', null], ['absent', undefined], ['chaîne', 'true'], ['nombre', 1]]

describe('invitationDuResponsable — pure', () => {
  it('en attente : l’étiquette de la carte d’un enseignant, l’explication pour finaliser l’accès, le lien vers Utilisateurs', () => {
    const inv = invitationDuResponsable(enAttente)
    expect(inv.libelle).toBe('Invitation en attente d’activation')
    expect(inv.libelle).toBe(LIBELLE_INVITATION_EN_ATTENTE)
    expect(inv.explication).toContain('lien d’activation')
    expect(inv.explication).toContain('Utilisateurs')
    expect(inv.lien).toEqual({ to: '/admin/users', texte: 'Ouvrir Utilisateurs' })
  })

  it.each(SANS_MENTION)('%s : rien', (_, valeur) => {
    expect(invitationDuResponsable({ ...enAttente, activation_en_attente: valeur })).toBeNull()
  })

  it('sans responsable : rien', () => {
    expect(invitationDuResponsable(null)).toBeNull()
    expect(invitationDuResponsable(undefined)).toBeNull()
  })

  it('les textes que l’E2E attend sont ceux de l’écran (outil copié seul, sans `src/`)', () => {
    const inv = invitationDuResponsable(enAttente)
    expect(LIBELLE).toBe(inv.libelle)
    expect(LIEN).toBe(inv.lien.to)
    for (const fragment of EXPLICATION) expect(`${inv.explication} ${inv.lien.texte}`).toContain(fragment)
  })

  it('la carte d’un enseignant dit la même étiquette', () => {
    const w = mount(EnseignantCard, { props: { enseignant: { id: 3, name: 'Awa Koné', activation_en_attente: true } }, global })
    expect(w.find('[data-test="statut-compte"]').text()).toContain(LIBELLE_INVITATION_EN_ATTENTE)
  })
})

describe('InvitationEnAttente — le composant', () => {
  it('en attente : étiquette, explication et lien vers Utilisateurs', () => {
    const w = mount(InvitationEnAttente, { props: { enseignant: enAttente }, global })
    const m = w.find(MENTION)
    expect(m.exists()).toBe(true)
    expect(m.text()).toContain('Invitation en attente d’activation')
    expect(m.text()).toContain('lien d’activation')
    expect(m.find('a').attributes('href')).toBe('/admin/users')
    expect(m.find('a').text()).toBe('Ouvrir Utilisateurs')
  })

  it.each(SANS_MENTION)('%s : rien n’est rendu', (_, valeur) => {
    expect(mount(InvitationEnAttente, { props: { enseignant: { ...enAttente, activation_en_attente: valeur } }, global }).find(MENTION).exists()).toBe(false)
  })
})

describe('les trois emplacements de la gestion', () => {
  const lieux = [
    ['carte de « Séances » (SeancesList)', (s) => mount(SeancesList, { props: { seances: [s] }, global })],
    ['fiche de la classe (ClasseUpcomingSeances)', (s) => mount(ClasseUpcomingSeances, { props: { seances: [s] }, global })],
    ['fiche de la séance (SeanceDetailsHeader)', (s) => mount(SeanceDetailsHeader, { props: { seance: s }, global })],
  ]

  it.each(lieux)('%s : la mention sous un responsable en attente, rien sous un responsable activé', (_, monter) => {
    const w = monter(seance(enAttente))
    expect(w.find(MENTION).exists()).toBe(true)
    expect(w.find(MENTION).text()).toContain('Invitation en attente d’activation')
    expect(w.find(`${MENTION} a`).attributes('href')).toBe('/admin/users')
    expect(monter(seance(activee)).find(MENTION).exists()).toBe(false)
    expect(monter(seance({ id: 40, nom: 'Awa Koné', activation_en_attente: null })).find(MENTION).exists()).toBe(false)
  })
})

describe('detailsDeProgrammation — la confirmation « Programmer en visio » (VIS04)', () => {
  const lignes = (details) => Object.fromEntries(details.map((d) => [d.libelle, d.valeur]))

  it('responsable en attente : son état à côté de son nom ; un coordinateur pourra démarrer, lui dès l’activation', () => {
    const l = lignes(detailsDeProgrammation(seance(enAttente)))
    expect(l['Enseignant responsable']).toBe('Awa Koné · Invitation en attente d’activation')
    expect(l['Pourra démarrer la visio']).toBe('Un coordinateur de l’école ; Awa Koné dès l’activation de son compte')
  })

  it.each(SANS_MENTION)('%s : inchangé (nom seul, lui ou un coordinateur)', (_, valeur) => {
    const l = lignes(detailsDeProgrammation(seance({ ...enAttente, activation_en_attente: valeur })))
    expect(l['Enseignant responsable']).toBe('Awa Koné')
    expect(l['Pourra démarrer la visio']).toBe('Awa Koné, ou un coordinateur de l’école')
  })

  it('en attente mais sans nom : la séance reste à la gestion, rien d’inventé', () => {
    const l = lignes(detailsDeProgrammation(seance({ id: 40, nom: null, activation_en_attente: true })))
    expect(l['Enseignant responsable']).toBe('Aucun : la séance reste à la gestion')
    expect(l['Pourra démarrer la visio']).toBe('Un coordinateur de l’école')
  })
})
