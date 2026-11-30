/**
 * #628 — la teinte « jour fermé » (#678) survit à FullCalendar 7.
 *
 * En v7, un événement ne lit plus `classNames` (seuls `class` et `className`, une CHAÎNE), et le DOM du calendrier
 * est haché : les sélecteurs de v6 (`.fc-bg-event`…) ne visent plus rien. Les deux pertes étaient SILENCIEUSES :
 * aucun test ne voyait la teinte. Ici, le VRAI FullCalendar 7, avec les options de l'agenda (`useCalendarView`) et
 * les jours fermés tels que `useJoursFermes` les produit, doit rendre un fond `jour-ferme-fond` et un titre
 * `jour-ferme-titre` ; et `joursFermes.css` doit peindre CES classes, sans aucun sélecteur de FullCalendar.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, ref } from 'vue'
import FullCalendar from '@fullcalendar/vue3'
import { useCalendarView } from '@/composables/useCalendarView'
import { useJoursFermes } from '@/composables/useJoursFermes'

vi.mock('@/services/calendrier', () => ({
  calendrierService: {
    lire: vi.fn(async () => [
      { id: 4, type: 'vacances', titre: 'Vacances de Noël', debut: '2026-12-19', fin: '2027-01-04' },
      { id: 5, type: 'examens', titre: 'Bac blanc', debut: '2026-12-14', fin: '2026-12-16' },
    ]),
  },
}))

const racine = resolve(__dirname, '../..')
const sansCommentaires = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** L'agenda tel que l'élève et l'enseignant le voient : options de `useCalendarView`, jours fermés en fond. */
const Agenda = defineComponent({
  setup() {
    const { joursFermes } = useJoursFermes(ref(new Date('2026-12-15T12:00:00')))
    const { calendarOptions } = useCalendarView({ calendarRef: ref(null), filteredEvents: computed(() => joursFermes.value), onEventClick: () => {} })
    return () => h(FullCalendar, { options: { ...calendarOptions.value, initialDate: '2026-12-15', events: joursFermes.value } })
  },
})

let w
afterEach(() => w?.unmount())

describe('#628 — la teinte « jour fermé » sous FullCalendar 7', () => {
  it('le vrai FullCalendar 7 rend le fond et le titre d’un jour fermé avec NOS classes, et lui seul', async () => {
    w = mount(Agenda, { attachTo: document.body })
    await flushPromises()

    // Le calendrier est bien RENDU (sinon « aucun fond » ne prouverait rien) : la grille du mois et ses jours.
    expect(w.findAll('.lms-numero').length, 'FullCalendar 7 n’a rendu aucune cellule de jour').toBeGreaterThanOrEqual(28)
    const fonds = w.findAll('.jour-ferme-fond')
    expect(fonds.length, 'aucun fond « jour fermé » rendu : la teinte a disparu').toBeGreaterThan(0)
    expect(w.findAll('.jour-ferme-titre').map((t) => t.text())).toContain('Vacances de Noël')
    // Seuls les jours FERMÉS sont en fond : le bac blanc n'est pas un jour fermé (#678, ARRÊT 1, Q3).
    expect(w.text()).not.toContain('Bac blanc')
  })

  it('joursFermes.css peint ces classes-là, sans aucun sélecteur de FullCalendar (haché en v7)', () => {
    const css = sansCommentaires(readFileSync(resolve(racine, 'src/components/calendar/joursFermes.css'), 'utf8'))
    expect(css).not.toMatch(/\.fc\b/)
    expect(css).toMatch(/\.jour-ferme-fond\s*\{[^}]*background:\s*var\(--warning-bg\)/)
    expect(css).toMatch(/\.jour-ferme-titre\s*\{[^}]*color:\s*var\(--warning-text\)/)
  })
})
