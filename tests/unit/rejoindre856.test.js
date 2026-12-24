/**
 * #856 (remarque n° 6 du test 2) — « Rejoindre une classe » selon la maquette validée par le user (15/12) : saisie,
 * rejointe, en attente, déjà inscrit, code refusé, téléphone. Textes et couleurs de la maquette, tels quels ; seules les
 * données rendues par le serveur (POST /me/inscriptions, RejoindreParCodeController) : `data.classe.libelle`, et
 * `data.validation` (`validee` | `en_attente`) qui départage un 201.
 *
 * Défaut d'origine : un 201 `en_attente` disait « Vous avez rejoint la classe. » à un apprenant dont l'accès attend
 * l'école (useJoinClass ignorait `validation`). La mise en page réelle (480px, centrée, contraste, téléphone) est mesurée
 * par l'E2E e2e/parcours-rejoindre-une-classe.mjs ; jsdom ne calcule aucune mise en page.
 */
import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { normalizeError } from '@/services/errorHandler'
import * as e2e from '../../e2e/rejoindre-une-classe.mjs'

const rejoindre = vi.fn()
vi.mock('@/services/enrolmentCodes', () => ({ enrolmentCodesService: { rejoindre: (...a) => rejoindre(...a) } }))

import { AUTRE_CLASSE, ISSUE, ISSUES, TEXTES_SAISIE, titreDeLIssue } from '@/constants/rejoindreClasse'
import { useJoinClass } from '@/composables/useJoinClass'
import StudentJoinClass from '@/views/student/StudentJoinClass.vue'

const RACINE = resolve(__dirname, '../..')
const PIEGE = 'Texte serveur, jamais affiché'
const stubs = {
  DashboardLayout: { template: '<div><slot /></div>' },
  'router-link': { props: ['to'], template: '<a :href="to"><slot /></a>' },
}
const succes = (validation, libelle = 'L1 Info A', dejaInscrit = false) => ({
  success: true, message: PIEGE, data: { classe: { id: 9, libelle }, ...(validation === undefined ? {} : { validation }) }, dejaInscrit,
})
function erreurHttp(status, reason) {
  const err = Object.assign(new Error(`HTTP ${status}`), { response: { status, data: { success: false, message: PIEGE, ...(reason ? { reason } : {}) } } })
  err.userMessage = normalizeError(err).userMessage
  return err
}

let w = null
beforeEach(() => {
  rejoindre.mockReset()
})
afterEach(() => {
  w?.unmount()
  w = null
  document.body.innerHTML = ''
})

async function monter() {
  w = mount(StudentJoinClass, { global: { stubs }, attachTo: document.body })
  await flushPromises()
  return w
}
async function envoyer(code = 'Q7RT4K') {
  await w.find('#code-inscription').setValue(code)
  await w.find('form').trigger('submit')
  await flushPromises()
}
const texteVisible = () => w.text().replace(/\s+/g, ' ')

describe('#856 — useJoinClass : l’issue vient du STATUT et de `validation`', () => {
  it.each([
    ['201 validée → rejointe', succes('validee'), ISSUE.rejointe],
    ['201 en attente → en attente', succes('en_attente'), ISSUE.enAttente],
    ['200 → déjà inscrit (le statut décide)', succes('validee', 'L1 Info A', true), ISSUE.dejaInscrit],
  ])('%s', async (_nom, reponse, issue) => {
    rejoindre.mockResolvedValue(reponse)
    const j = useJoinClass()
    j.code.value = ' q7rt 4k '
    expect(await j.rejoindre()).toBe(true)
    expect(rejoindre).toHaveBeenCalledWith('Q7RT4K')
    expect(j.result.value).toEqual({ issue, libelle: 'L1 Info A' })
    expect(j.error.value).toBe('')
  })

  it.each([undefined, 'acceptee', null])('fail-secure : un 201 dont la validation est %o n’est PAS un succès', async (validation) => {
    rejoindre.mockResolvedValue(succes(validation))
    const j = useJoinClass()
    j.code.value = 'Q7RT4K'
    expect(await j.rejoindre()).toBe(false)
    expect(j.result.value).toBe(null)
    expect(j.error.value).toBe(ERROR_MESSAGES.unknown)
    expect(j.saisieInvalide.value).toBe(false)
  })

  it.each([['', null], ['   ', null], [null, null], [42, null], ['  L1 Info A ', 'L1 Info A']])('libellé %o → %o', async (libelle, attendu) => {
    rejoindre.mockResolvedValue({ success: true, message: PIEGE, data: { classe: { id: 9, libelle }, validation: 'validee' }, dejaInscrit: false })
    const j = useJoinClass()
    j.code.value = 'Q7RT4K'
    await j.rejoindre()
    expect(j.result.value).toEqual({ issue: ISSUE.rejointe, libelle: attendu })
  })

  it('recommencer() efface la saisie, l’issue et l’erreur', async () => {
    rejoindre.mockResolvedValue(succes('validee'))
    const j = useJoinClass()
    j.code.value = 'Q7RT4K'
    await j.rejoindre()
    j.recommencer()
    expect([j.code.value, j.result.value, j.error.value, j.saisieInvalide.value]).toEqual(['', null, '', false])
  })
})

describe('#856 — la saisie, textes de la maquette', () => {
  it('titre, consigne, libellé, exemple, aide, bouton et note, mot pour mot', async () => {
    await monter()
    expect(w.find('[data-rejoindre-carte] h1').text()).toBe('Rejoindre une classe')
    expect(w.find('.rejoindre-saisie__consigne').text()).toBe("Saisissez le code d'inscription remis par votre formateur ou par votre école.")
    expect(w.find('label[for="code-inscription"]').text()).toBe("Code d'inscription")
    expect(w.find('#code-inscription').attributes('placeholder')).toBe('Ex. 876GVD')
    expect(w.find('#join-aide').text()).toBe("Lettres et chiffres, tels qu'ils vous ont été remis.")
    expect(w.find('form button[type="submit"]').text()).toBe('Rejoindre la classe')
    expect(w.find('.rejoindre-saisie__note').text()).toBe("Vous n'avez pas de code ? Demandez-le à votre formateur ou à l'administration de votre école.")
  })

  it('le champ est décrit par l’aide ; aucune erreur du catalogue à l’ouverture (D625)', async () => {
    await monter()
    expect(w.find('#code-inscription').attributes('aria-describedby')).toBe('join-aide')
    expect(w.find('#code-inscription').attributes('aria-invalid')).toBe('false')
    expect(Object.values(ERROR_MESSAGES).filter((t) => w.text().includes(t))).toEqual([])
  })
})

describe('#856 — code refusé (planche 5) : l’erreur remplace l’aide sous le champ', () => {
  it('404 : le texte de la maquette, le champ invalide et décrit par l’erreur', async () => {
    rejoindre.mockRejectedValue(erreurHttp(404))
    await monter()
    await envoyer('876GVX')
    expect(w.find('#join-erreur').text()).toBe('Ce code ne correspond à aucune classe. Vérifiez-le auprès de votre formateur.')
    expect(w.find('#join-erreur').attributes('role')).toBe('alert')
    expect(w.find('#code-inscription').attributes('aria-invalid')).toBe('true')
    expect(w.find('#code-inscription').attributes('aria-describedby')).toBe('join-erreur')
    expect(w.find('#join-aide').exists()).toBe(false)
    expect(w.find('[role="status"]').text()).toBe('')
  })

  it('un refus qui n’est pas de saisie (classe complète) est dit au même endroit, sans accuser le champ', async () => {
    rejoindre.mockRejectedValue(erreurHttp(409, 'class_full'))
    await monter()
    await envoyer()
    expect(w.find('#join-erreur').text()).toBe(ERROR_MESSAGES.classeComplete)
    expect(w.find('#code-inscription').attributes('aria-invalid')).toBe('false')
  })
})

describe('#856 — les trois issues, textes et liens de la maquette', () => {
  it('rejointe (planche 2)', async () => {
    rejoindre.mockResolvedValue(succes('validee'))
    await monter()
    await envoyer()
    const statut = w.find('[role="status"]')
    expect(statut.find('h1').text()).toBe('Vous avez rejoint « L1 Info A »')
    expect(statut.text()).toContain('Vos cours, vos séances et vos évaluations de cette classe sont maintenant dans votre espace.')
    expect(statut.findAll('a').map((a) => [a.text(), a.attributes('href')])).toEqual([['Voir mes cours', '/student/courses'], ['Mon emploi du temps', '/student/schedule']])
    expect(statut.find('button').text()).toBe('Rejoindre une autre classe')
    expect(w.find('form').exists()).toBe(false)
  })

  it('en attente (planche 3) : jamais « Vous avez rejoint »', async () => {
    rejoindre.mockResolvedValue(succes('en_attente'))
    await monter()
    await envoyer()
    const statut = w.find('[role="status"]')
    expect(statut.find('h1').text()).toBe('Demande envoyée pour « L1 Info A »')
    expect(statut.text()).toContain('Votre demande est enregistrée : elle attend la validation de votre établissement. La classe apparaîtra dans « Mes cours » une fois validée.')
    expect(statut.findAll('a').map((a) => [a.text(), a.attributes('href')])).toEqual([['Retour au tableau de bord', '/student/dashboard']])
    expect(statut.text()).not.toContain('rejoint')
    expect(w.text()).not.toContain(PIEGE)
  })

  it('déjà inscrit (planche 4)', async () => {
    rejoindre.mockResolvedValue(succes('validee', 'L1 Info A', true))
    await monter()
    await envoyer()
    const statut = w.find('[role="status"]')
    expect(statut.find('h1').text()).toBe('Vous êtes déjà inscrit dans « L1 Info A »')
    expect(statut.text()).toContain("Rien n'a changé : vous trouvez déjà cette classe dans vos cours.")
    expect(statut.findAll('a').map((a) => [a.text(), a.attributes('href')])).toEqual([['Voir mes cours', '/student/courses']])
  })

  it.each([
    [succes('validee', ''), 'Vous avez rejoint la classe.'],
    [succes('en_attente', ''), 'Demande envoyée.'],
    [succes('validee', '', true), 'Vous êtes déjà inscrit dans cette classe.'],
  ])('sans libellé, le titre retombe sur un texte du front, sans guillemets vides', async (reponse, titre) => {
    rejoindre.mockResolvedValue(reponse)
    await monter()
    await envoyer()
    expect(w.find('[role="status"] h1').text()).toBe(titre)
    expect(w.text()).not.toMatch(/«\s*»/)
  })

  it('l’issue reçoit le focus (lecteur d’écran, clavier), puis « Rejoindre une autre classe » rend le champ vide et focalisé', async () => {
    rejoindre.mockResolvedValue(succes('validee'))
    await monter()
    await envoyer()
    expect(document.activeElement).toBe(w.find('[role="status"] h1').element)
    await w.find('[role="status"] button').trigger('click')
    await flushPromises()
    const champ = w.find('#code-inscription')
    expect(champ.element.value).toBe('')
    expect(document.activeElement).toBe(champ.element)
    expect(w.find('[role="status"]').text()).toBe('')
  })
})

describe('#856 — « apprenant » : ni « élève » ni « étudiant » dans un texte visible', () => {
  const MOTS = /(?<!\p{L})(?:élèves?|étudiant(?:e|s|es)?)(?!\p{L})/iu
  it.each([['saisie', null], ['rejointe', succes('validee')], ['en attente', succes('en_attente')], ['déjà inscrit', succes('validee', 'X', true)], ['refus', 'refus']])('%s', async (_nom, reponse) => {
    await monter()
    if (reponse === 'refus') rejoindre.mockRejectedValue(erreurHttp(404))
    else if (reponse) rejoindre.mockResolvedValue(reponse)
    if (reponse) await envoyer()
    expect(texteVisible()).not.toMatch(MOTS)
  })
})

describe('#856 — les textes de l’outil E2E sont ceux du front', () => {
  it('saisie, refus et « Rejoindre une autre classe »', () => {
    for (const cle of Object.keys(e2e.SAISIE)) expect(e2e.SAISIE[cle]).toBe(TEXTES_SAISIE[cle])
    expect(e2e.AUTRE_CLASSE).toBe(AUTRE_CLASSE)
    expect(e2e.CODE_INCONNU).toBe(ERROR_MESSAGES.codeInconnu)
  })

  it.each(Object.values(ISSUE))('%s', (issue) => {
    const attendu = e2e.issueAttendue(issue, 'L1 Info A')
    expect(attendu.titre).toBe(titreDeLIssue(issue, 'L1 Info A'))
    expect(attendu.phrase).toBe(ISSUES[issue].phrase)
    expect(attendu.liens).toEqual(ISSUES[issue].liens.map(({ texte, vers }) => ({ texte, vers })))
  })
})

describe('#856 — les couleurs, lues dans le code', () => {
  const DOSSIER = resolve(RACINE, 'src/components/rejoindreClasse')
  const FICHIERS = [
    'src/views/student/StudentJoinClass.vue',
    ...(existsSync(DOSSIER) ? readdirSync(DOSSIER) : []).filter((f) => f.endsWith('.vue')).map((f) => `src/components/rejoindreClasse/${f}`),
  ]
  const lire = (f) => readFileSync(resolve(RACINE, f), 'utf8')
  const SOMBRE = lire('src/assets/styles/theme/_theme-dark.css')
  const CLAIR = lire('src/assets/styles/theme/_theme-light.css')
  // Ancré : `--text-primary` ne doit pas être lu dans `--navbar-text-primary`.
  const valeur = (feuille, jeton) => new RegExp(`(?<![\\w-])${jeton}:\\s*([^;]+);`).exec(feuille)?.[1].trim() ?? null

  it('la page a ses composants (anti faux vert : la liste lue n’est pas vide)', () => {
    expect(FICHIERS.length).toBeGreaterThanOrEqual(3)
  })

  // Les commentaires citent des issues (« #856 ») : seules les feuilles, sans commentaires, sont lues pour les couleurs.
  const feuilleDe = (source) => [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
  const COULEUR = /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i

  it.each(FICHIERS)('%s : aucune couleur codée en dur, aucune variante dark:, ni FormPage ni FormGrid', (fichier) => {
    const source = lire(fichier)
    expect(feuilleDe(source)).not.toMatch(COULEUR)
    expect(source).not.toMatch(/-\[#[0-9a-f]{3,8}\]|\b(?:fill|stroke)="#/i)
    expect(source).not.toMatch(/\bdark:/)
    expect(source).not.toMatch(/<Form(Page|Grid)\b|import Form(Page|Grid)/)
  })

  // La feuille commune des composants (pastille, bouton, lien) est lue avec eux.
  const FEUILLES = (existsSync(DOSSIER) ? readdirSync(DOSSIER) : []).filter((f) => f.endsWith('.css')).map((f) => `src/components/rejoindreClasse/${f}`)

  it.each(FEUILLES)('%s : aucune couleur codée en dur', (fichier) => {
    expect(lire(fichier).replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(COULEUR)
  })

  it('chaque jeton propre à la page est défini dans les DEUX thèmes', () => {
    const lus = [...new Set([...FICHIERS, ...FEUILLES].flatMap((f) => [...lire(f).matchAll(/var\((--rejoindre-[\w-]+)/g)].map((m) => m[1])))]
    expect(lus.length).toBeGreaterThan(10)
    expect(lus.filter((j) => valeur(SOMBRE, j) === null || valeur(CLAIR, j) === null)).toEqual([])
  })

  it('en sombre, les valeurs exactes de la maquette', () => {
    expect(Object.fromEntries([
      '--rejoindre-bouton-bg', '--rejoindre-libelle', '--rejoindre-champ-texte', '--rejoindre-champ-bord', '--rejoindre-champ-erreur',
      '--rejoindre-separateur', '--rejoindre-secondaire-bord', '--rejoindre-lien', '--rejoindre-pastille-cle-fond',
      '--rejoindre-pastille-cle-trait', '--rejoindre-pastille-succes-fond', '--rejoindre-pastille-succes-trait',
      '--rejoindre-pastille-attente-fond', '--rejoindre-pastille-attente-trait', '--rejoindre-halo',
    ].map((j) => [j, valeur(SOMBRE, j)]))).toEqual({
      '--rejoindre-bouton-bg': '#2563eb',
      '--rejoindre-libelle': '#e2e8f0',
      '--rejoindre-champ-texte': '#f8fafc',
      '--rejoindre-champ-bord': '#64748b',
      '--rejoindre-champ-erreur': '#f87171',
      '--rejoindre-separateur': '#1e293b',
      '--rejoindre-secondaire-bord': '#475569',
      '--rejoindre-lien': '#93c5fd',
      '--rejoindre-pastille-cle-fond': '#1e3a8a',
      '--rejoindre-pastille-cle-trait': '#93c5fd',
      '--rejoindre-pastille-succes-fond': '#14532d',
      '--rejoindre-pastille-succes-trait': '#4ade80',
      '--rejoindre-pastille-attente-fond': '#713f12',
      '--rejoindre-pastille-attente-trait': '#fbbf24',
      '--rejoindre-halo': 'rgba(59, 130, 246, 0.2)',
    })
  })

  it('les jetons communs de la page ont, en sombre, les valeurs de la maquette (fond, carte, bordure, textes)', () => {
    expect(['--bg-secondary', '--bg-primary', '--border-primary', '--text-primary', '--text-secondary', '--text-tertiary', '--border-focus', '--error-text']
      .map((j) => valeur(SOMBRE, j))).toEqual(['#1e293b', '#0f172a', '#334155', '#f1f5f9', '#cbd5e1', '#94a3b8', '#3b82f6', '#fca5a5'])
  })
})
