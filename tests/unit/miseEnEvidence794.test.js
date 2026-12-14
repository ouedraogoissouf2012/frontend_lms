/**
 * #794 (remarque n° 11) — « Terminer » revient à la liste, avec la séance créée MISE EN ÉVIDENCE, sur les trois écrans
 * qui montent `SeanceCreateAction` (enseignant, coordinateur, gestion) : la carte porte un repère, et l'écran défile
 * jusqu'à elle, après le rechargement de la liste.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { shallowMount } from '@vue/test-utils'
import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: 'enseignant' } }) }))

import { useSeanceMiseEnEvidence, CLASSE_EN_EVIDENCE } from '@/composables/useSeanceMiseEnEvidence'
import SeanceCard from '@/components/seances/SeanceCard.vue'
import CoordinatorSeanceCard from '@/components/seances/CoordinatorSeanceCard.vue'
import SeancesList from '@/components/admin/SeancesList.vue'

afterEach(() => { document.body.innerHTML = '' })

describe('#794 — useSeanceMiseEnEvidence', () => {
  it('retient la séance, et fait défiler l’écran jusqu’à sa carte une fois la liste rechargée', async () => {
    const carte = document.createElement('div')
    carte.setAttribute('data-seance-id', '42')
    carte.scrollIntoView = vi.fn()
    let rechargee = false
    const recharger = async () => { rechargee = true; document.body.appendChild(carte) }

    const { idEnEvidence, mettreEnEvidence } = useSeanceMiseEnEvidence()
    await mettreEnEvidence({ id: 42 }, recharger)

    expect(rechargee).toBe(true)
    expect(idEnEvidence.value).toBe(42)
    expect(carte.scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('une carte absente de la liste (filtrée, autre page) ne casse rien', async () => {
    const { idEnEvidence, mettreEnEvidence } = useSeanceMiseEnEvidence()
    await expect(mettreEnEvidence({ id: 7 }, async () => {})).resolves.toBeUndefined()
    expect(idEnEvidence.value).toBe(7)
  })

  it('sans séance (création abandonnée), rien n’est mis en évidence, mais la liste est rechargée', async () => {
    const recharger = vi.fn(async () => {})
    const { idEnEvidence, mettreEnEvidence } = useSeanceMiseEnEvidence()
    await mettreEnEvidence(null, recharger)
    expect(recharger).toHaveBeenCalledTimes(1)
    expect(idEnEvidence.value).toBeNull()
  })
})

describe('#794 — la carte porte le repère', () => {
  it('carte de l’enseignant', () => {
    const seance = { id: 42, visio: null }
    const marquee = shallowMount(SeanceCard, { props: { seance, enEvidence: true } })
    expect(marquee.classes()).toContain(CLASSE_EN_EVIDENCE)
    expect(marquee.attributes('data-seance-id')).toBe('42')
    expect(shallowMount(SeanceCard, { props: { seance } }).classes()).not.toContain(CLASSE_EN_EVIDENCE)
  })

  it('carte du coordinateur', () => {
    const seance = { id: 42, visio_enabled: false }
    const marquee = shallowMount(CoordinatorSeanceCard, { props: { seance, enEvidence: true } })
    expect(marquee.classes()).toContain(CLASSE_EN_EVIDENCE)
    expect(marquee.attributes('data-seance-id')).toBe('42')
    expect(shallowMount(CoordinatorSeanceCard, { props: { seance } }).classes()).not.toContain(CLASSE_EN_EVIDENCE)
  })

  it('liste de la gestion : seule la carte de la séance créée', () => {
    const w = shallowMount(SeancesList, { props: { seances: [{ id: 41 }, { id: 42 }], idEnEvidence: 42 } })
    const cartes = w.findAll('.seance-card')
    expect(cartes[0].classes()).not.toContain(CLASSE_EN_EVIDENCE)
    expect(cartes[1].classes()).toContain(CLASSE_EN_EVIDENCE)
    expect(cartes[1].attributes('data-seance-id')).toBe('42')
  })
})

describe('#794 — les trois écrans branchent la mise en évidence au retour de la création', () => {
  const ECRANS = {
    'src/views/TeacherSeances.vue': /<SeanceCard[\s\S]*?:en-evidence="idEnEvidence === seance\.id"/,
    'src/views/coordinateur/SeanceManagement.vue': /<CoordinatorSeanceCard[\s\S]*?:en-evidence="idEnEvidence === seance\.id"/,
    'src/views/admin/AdminSeances.vue': /<SeancesList[\s\S]*?:id-en-evidence="idEnEvidence"/,
  }
  for (const [vue, carte] of Object.entries(ECRANS)) {
    it(vue, () => {
      const source = readFileSync(resolve(process.cwd(), vue), 'utf-8')
      expect(source).toMatch(/<SeanceCreateAction[^>]*@created="[^"]*mettreEnEvidence\(/)
      expect(source).toMatch(carte)
      expect(source).toContain('useSeanceMiseEnEvidence()')
    })
  }
})
