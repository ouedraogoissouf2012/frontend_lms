// #847 — parcours « /ouvrir-une-ecole selon la maquette Proposition 2 », au rendu (Chromium), sans compte. Décision du
// user (14/12, remarque 2 du test 2). La page est ouverte dans les deux thèmes du système (prefers-color-scheme, lu par
// l'application au démarrage) et à trois tailles (1920, 1024, 390), dans ses trois états :
//   - formulaire : la page ouverte ;
//   - erreurs    : la saisie de la maquette (« direction@monecole », « Licence »), chaque champ quitté, puis Envoyer ;
//   - envoyée    : une saisie valide, puis Envoyer : UN VRAI POST par thème, sur le serveur E2E de la CI (jamais la
//                  prod), pris au téléphone puis mesuré à 1024 et 1920 sans recharger (2 POST : sous le débit de 5/min).
// Enfin une 422 SIMULÉE (page.route, déclarée) : un client qui recopie les règles du serveur n'en provoque jamais une
// vraie ; on vérifie qu'elle est rattachée à son champ. Les jugements sont dans ouvrir-une-ecole.mjs. Une capture par
// situation, sous les mêmes noms avant et après.
// #865 (recette du 22/12) : avant l'envoi, le titre, le téléphone seul en facultatif, l'exemple des formations et le
// conseil des courriers indésirables ; le corps de chaque VRAI POST est relu (les seuls champs saisis). La 422 simulée
// accuse le téléphone, partie facultative refermée avant l'envoi : c'est la 422 qui doit la rouvrir.
// #865 E01 : les deux blocs et le type d'établissement (f) dans l'état « formulaire » ; le type non choisi est accusé dans
// l'état « erreurs ». Le vrai envoi en clair choisit « Autre » et sa précision ; en sombre, « Lycée ou collège » APRÈS un
// détour par « Autre » : la précision paraît puis disparaît, et le corps relu ne la porte pas. Une capture par détour.
//
// Usage : node e2e/parcours-ouvrir-une-ecole.mjs <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CHARGEURS, STABILISATION_MS, controlerLaCapture } from './demandes.mjs'
import {
  ATTENDU_865, CAPTURES_ATTENDUES, CAPTURE_422, CHEMIN, DETOUR_AUTRE, ERREURS_ATTENDUES, MESSAGES_ATTENDUS, REPONSE_422, SAISIE_ERREURS,
  SCHEMAS, TAILLES_847, TELEPHONE_422, comparerLesThemes, controlerE01, controlerLEnvoi, controlerLaCharge, controlerLaDemande,
  controlerLaMiseEnPage, controlerLaPrecision, controlerLesBordures, controlerLesChamps, controlerLesContrastes, controlerLesErreurs,
  nomDeCapture, nomDeCaptureAutre, resumeMarkdown, saisieValide, signatureDesCouleurs,
} from './ouvrir-une-ecole.mjs'

const [sortie] = process.argv.slice(2)
if (!sortie) { console.error('usage : parcours-ouvrir-une-ecole.mjs <sortie>'); process.exit(2) }
const BASE = 'http://127.0.0.1:4173'
mkdirSync(join(sortie, 'captures', 'ouvrir-une-ecole'), { recursive: true })

const controles = []
const captures = []
const signatures = new Map()
const noter = (controle, defaut, mesure = null) => controles.push({ controle, verdict: defaut ? 'ROUGE' : 'VERT', defaut: defaut || null, mesure })
const taille = (nom) => TAILLES_847.find((t) => t.nom === nom)

async function attendreSansChargeur(page) {
  for (const selecteur of CHARGEURS) await page.locator(selecteur).first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(STABILISATION_MS)
}

/** Tout est lu dans la page : couleurs normalisées en rgb()/rgba() par un canevas, quel que soit leur format CSS. */
function mesurer(etat) {
  const toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const enRgb = (couleur) => {
    toile.clearRect(0, 0, 1, 1)
    toile.fillStyle = 'rgba(0, 0, 0, 0)'
    toile.fillStyle = couleur
    toile.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = toile.getImageData(0, 0, 1, 1).data
    return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Math.round((a / 255) * 1000) / 1000})`
  }
  const style = (el) => getComputedStyle(el)
  const opaque = (el) => /^rgb\(/.test(enRgb(style(el).backgroundColor))
  const degrade = (el) => style(el).backgroundImage.includes('gradient')
  const visible = (el) => Boolean(el) && el.getClientRects().length > 0 && style(el).visibility !== 'hidden' && style(el).opacity !== '0'
  const premier = (selecteur, filtre = () => true) => [...document.querySelectorAll(selecteur)].find((e) => visible(e) && filtre(e)) ?? null
  const fondDe = (depart) => {
    for (let x = depart; x; x = x.parentElement) {
      if (opaque(x)) return { fond: enRgb(style(x).backgroundColor), surDegrade: false }
      if (degrade(x)) return { fond: null, surDegrade: true }
    }
    return { fond: null, surDegrade: false }
  }
  const propreTexte = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim()
  const rect = (el) => el.getBoundingClientRect()
  // Un texte réservé aux lecteurs d'écran (sr-only : 1px, découpé) n'est ni vu ni coupé : il est lu, pas mesuré.
  const lecteurSeul = (el) => { for (let x = el; x; x = x.parentElement) { const r = rect(x); if (r.width <= 1 && r.height <= 1) return true } return false }
  const fenetre = document.documentElement.clientWidth

  const aside = premier('aside')
  const header = premier('header')
  const form = premier('form')
  const statutEl = premier('[role="status"]', (e) => /Demande envoyée/.test(e.textContent))
  const colonneEl = etat === 'envoyee' ? statutEl : form
  const zoneEl = colonneEl?.closest('main') ?? document.body

  const titreSous = (texte) => {
    const el = [...document.querySelectorAll('h2, h3, span, p')].find((e) => visible(e) && propreTexte(e) === texte)
    return Boolean(el && form && rect(el).top >= rect(form).bottom - 1)
  }

  const textes = []
  const coupes = []
  for (const el of document.body.querySelectorAll('*')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'OPTION', 'TEXTAREA', 'INPUT', 'SELECT'].includes(el.tagName) || !visible(el)) continue
    const propre = propreTexte(el)
    if (!propre || lecteurSeul(el)) continue
    const { fond, surDegrade } = fondDe(el)
    textes.push({ texte: propre, couleur: enRgb(style(el).color), fond, surDegrade })
    const r = rect(el)
    let coupe = r.right > fenetre + 1 || r.left < -1 || (el.scrollWidth > el.clientWidth + 1 && style(el).overflowX !== 'visible')
    for (let x = el.parentElement; x && !coupe; x = x.parentElement) {
      const s = style(x)
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
      const rx = rect(x)
      if (r.left < rx.left - 1 || r.right > rx.right + 1 || r.top < rx.top - 1 || r.bottom > rx.bottom + 1) coupe = true
    }
    if (coupe) coupes.push(propre)
  }

  // #865 E01 : un groupe de boutons radio (role="radiogroup") est UN champ, nommé par son id ; ses boutons n'en sont pas.
  // Sa bordure se lit sur chaque choix (le libellé encadré), pas sur le bouton natif, que CSS ne décrit pas.
  const SAISIES = 'input:not([type="radio"]), textarea, select, [role="radiogroup"]'
  const champs = form ? [...form.querySelectorAll(SAISIES)].filter((e) => visible(e) && !['hidden', 'submit', 'button'].includes(e.type)) : []
  const bordures = champs.flatMap((e) => (e.matches('[role="radiogroup"]')
    ? [...e.querySelectorAll('label')].map((l) => ({ id: l.htmlFor || e.id, bordure: enRgb(style(l).borderTopColor), fond: fondDe(l.parentElement).fond }))
    : [{ id: e.id, bordure: enRgb(style(e).borderTopColor), fond: fondDe(e.parentElement).fond }]))
  const bouton = form?.querySelector('button[aria-expanded]') ?? null
  const zoneFacultative = bouton?.getAttribute('aria-controls') ? document.getElementById(bouton.getAttribute('aria-controls')) : null
  const champsDuFormulaire = form ? [...form.querySelectorAll(SAISIES)] : []
  const descriptions = {}
  for (const e of champsDuFormulaire) {
    const refs = (e.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
    descriptions[e.id] = refs.map((id) => document.getElementById(id)).filter(Boolean).map((d) => d.textContent.replace(/\s+/g, ' ').trim()).join(' ')
  }
  const alerte = premier('[role="alert"]', (e) => /à corriger/.test(e.textContent)) ?? premier('[role="alert"]')
  const normal = (e) => e.textContent.replace(/\s+/g, ' ').trim()
  const radios = form ? [...form.querySelectorAll('input[type="radio"][name="type_etablissement"]')] : []
  const groupe = radios[0]?.closest('[role="radiogroup"], fieldset') ?? null
  const legende = groupe?.querySelector('legend') ?? (groupe?.getAttribute('aria-labelledby') ? document.getElementById(groupe.getAttribute('aria-labelledby')) : null)
  const precision = document.getElementById('type_etablissement_precision')

  return {
    fenetre,
    debordement: document.documentElement.scrollWidth > fenetre + 1,
    coupes,
    panneau: aside && { fond: enRgb(style(aside).backgroundColor), largeur: rect(aside).width, gauche: rect(aside).left },
    bandeau: header && { fond: enRgb(style(header).backgroundColor), haut: rect(header).top + window.scrollY },
    colonne: colonneEl && { largeur: rect(colonneEl).width, gauche: rect(colonneEl).left, droite: rect(colonneEl).right },
    zone: { gauche: rect(zoneEl).left, droite: rect(zoneEl).right },
    sections: { etapes: titreSous('Comment ça se passe'), atouts: titreSous('Ce que votre école aura') },
    textes,
    bordures,
    visibles: champs.map((e) => e.id),
    facultatifs: bouton && {
      expanded: bouton.getAttribute('aria-expanded'),
      zoneCachee: Boolean(zoneFacultative) && !visible(zoneFacultative),
      libelle: normal(bouton),
      champs: zoneFacultative ? [...zoneFacultative.querySelectorAll('input, textarea, select')].map((e) => e.id) : [],
    },
    titres: [...document.querySelectorAll('h1')].filter(visible).map(normal),
    blocs: form ? [...form.querySelectorAll('section')].map((s) => ({
      titre: s.querySelector('h2') ? normal(s.querySelector('h2')) : null,
      champs: [...new Set([...s.querySelectorAll('[name]')].map((e) => e.getAttribute('name')))],
    })) : [],
    type: groupe && {
      legende: legende ? normal(legende) : null,
      requis: groupe.getAttribute('aria-required') === 'true' || radios.some((r) => r.required),
      options: radios.map((r) => ({ valeur: r.value, libelle: r.labels?.[0] ? normal(r.labels[0]) : '', coche: r.checked })),
    },
    precision: { visible: visible(precision), libelle: precision?.labels?.[0] ? normal(precision.labels[0]) : null },
    exemple: form?.querySelector('#usage_prevu')?.getAttribute('placeholder') ?? null,
    invalides: champsDuFormulaire.filter((e) => e.getAttribute('aria-invalid') === 'true').map((e) => e.id),
    descriptions,
    alerte: alerte && { texte: alerte.textContent.replace(/\s+/g, ' ').trim(), liens: [...alerte.querySelectorAll('a')].map((a) => a.getAttribute('href')) },
    statut: statutEl && {
      texte: statutEl.textContent.replace(/\s+/g, ' ').trim(),
      etape1: statutEl.querySelector('ol > li')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
      retour: [...statutEl.querySelectorAll('a')].some((a) => a.textContent.trim() === 'Retour à la connexion'),
    },
  }
}

async function ouvrir(page, t) {
  await page.setViewportSize({ width: t.width, height: t.height })
  await page.goto(`${BASE}${CHEMIN}`, { waitUntil: 'domcontentloaded' }).catch(() => {})
  await page.locator('h1:visible', { hasText: ATTENDU_865.titre }).first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
  await attendreSansChargeur(page)
}

async function saisir(page, valeurs) {
  for (const [id, valeur] of Object.entries(valeurs)) {
    if (id === 'type_etablissement') {
      // #865 E01 : un bouton radio par type ; la valeur est celle du contrat serveur.
      await page.locator(`input[type="radio"][name="${id}"][value="${valeur}"]`).check({ timeout: 5000 }).catch(() => {})
      continue
    }
    const champ = page.locator(`#${id}`)
    await champ.fill(valeur, { timeout: 5000 }).catch(() => {})
    await champ.press('Tab', { timeout: 5000 }).catch(() => {})
  }
}

async function envoyer(page) {
  await page.locator('form button[type="submit"]').first().click({ timeout: 5000 }).catch(() => {})
  await attendreSansChargeur(page)
}

/** Mesure, juge et capture une situation. */
async function situation(page, schema, etat, t, saisie = null) {
  const cas = `${etat} (${schema.nom}, ${t.nom})`
  const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme')).catch(() => null)
  if (theme !== (schema.colorScheme === 'dark' ? 'dark' : 'light')) noter(`${cas} : le thème du système est appliqué`, `data-theme = « ${theme} » pour un système ${schema.colorScheme}`)
  const mesure = await page.evaluate(mesurer, etat).catch((e) => ({ erreur: String(e?.message ?? e).split('\n')[0] }))
  if (mesure.erreur) noter(`${cas} : mesure`, `mesure impossible : ${mesure.erreur}`)
  else {
    noter(`${cas} : (a) mise en page de la maquette`, controlerLaMiseEnPage(mesure, etat),
      `panneau ${mesure.panneau ? `${Math.round(mesure.panneau.largeur)}px ${mesure.panneau.fond}` : 'non'}, bandeau ${mesure.bandeau ? mesure.bandeau.fond : 'non'}, colonne ${mesure.colonne ? `${Math.round(mesure.colonne.largeur)}px` : 'non'}`)
    const { defaut, pire } = controlerLesContrastes(mesure.textes)
    noter(`${cas} : (b) chaque texte se lit (≥ 4,5:1)`, defaut, pire ? `pire : « ${pire.texte.slice(0, 40)} » ${pire.rapport}:1 sur ${mesure.textes.length} textes` : null)
    if (etat !== 'envoyee') {
      const b = controlerLesBordures(mesure.bordures)
      noter(`${cas} : (b) chaque bordure de champ se voit (≥ 3:1)`, b.defaut, b.pire ? `pire : #${b.pire.id} ${b.pire.rapport}:1` : null)
    }
    if (etat === 'formulaire') noter(`${cas} : (c) 5 champs visibles, facultatifs derrière aria-expanded`, controlerLesChamps(mesure), mesure.visibles.join(', '))
    if (etat === 'formulaire') noter(`${cas} : (f) #865 E01 deux blocs, type d’établissement exigé`, controlerE01(mesure), mesure.blocs.map((b) => b.titre).join(' / ') || null)
    if (etat === 'erreurs') noter(`${cas} : (c) erreurs annoncées (aria-invalid, aria-describedby, role="alert")`, controlerLesErreurs(mesure, ERREURS_ATTENDUES, MESSAGES_ATTENDUS))
    if (etat === 'envoyee') noter(`${cas} : (c) demande envoyée (role="status")`, controlerLEnvoi(mesure.statut, saisie))
    if (etat !== 'envoyee') noter(`${cas} : (e) #865 titre, téléphone seul, exemple, conseil avant l’envoi`, controlerLaDemande(mesure))
    signatures.set(`${schema.nom}|${etat}|${t.nom}`, signatureDesCouleurs(mesure))
  }
  await capturer(page, cas, nomDeCapture(etat, schema.nom, t.nom))
}

/** #865 E01 : la précision d'« Autre », visible ou non, et son libellé. */
function lirePrecision(page) {
  return page.evaluate(() => {
    const el = document.getElementById('type_etablissement_precision')
    const visible = Boolean(el) && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
    return { visible, libelle: el?.labels?.[0]?.textContent.replace(/\s+/g, ' ').trim() ?? null }
  }).catch(() => null)
}

async function capturer(page, cas, nom) {
  const visibles = []
  for (const s of CHARGEURS) if (await page.locator(s).first().isVisible().catch(() => false)) visibles.push(s)
  const defaut = controlerLaCapture(nom, visibles)
  if (defaut) noter(`${cas} : capture`, defaut)
  await page.screenshot({ path: join(sortie, 'captures', nom), fullPage: true }).then(() => captures.push(nom)).catch(() => {})
}

const navigateur = await chromium.launch()
for (const schema of SCHEMAS) {
  const contexte = await navigateur.newContext({ colorScheme: schema.colorScheme })
  const page = await contexte.newPage()
  for (const nom of ['grand', 'portable', 'telephone']) {
    const t = taille(nom)
    await ouvrir(page, t)
    await situation(page, schema, 'formulaire', t)
    await saisir(page, SAISIE_ERREURS)
    await envoyer(page)
    await situation(page, schema, 'erreurs', t)
  }
  // Le seul envoi réel de ce thème, au téléphone ; la même page est ensuite mesurée à 1024 puis 1920.
  const saisie = saisieValide(schema.nom)
  if (schema.nom === 'sombre') {
    // #865 E01 : le détour par « Autre » ; la précision paraît, puis le type retenu (saisie) la retire.
    await saisir(page, DETOUR_AUTRE)
    await attendreSansChargeur(page)
    const apresAutre = await lirePrecision(page)
    await capturer(page, `autre (${schema.nom}, telephone)`, nomDeCaptureAutre(schema.nom))
    await saisir(page, saisie)
    await attendreSansChargeur(page)
    noter(`détour par « Autre » (${schema.nom}) : (f) #865 E01 la précision paraît puis disparaît`, controlerLaPrecision(apresAutre, await lirePrecision(page)))
  } else {
    await saisir(page, saisie)
    await attendreSansChargeur(page)
    await capturer(page, `autre (${schema.nom}, telephone)`, nomDeCaptureAutre(schema.nom))
  }
  const post = page.waitForRequest((r) => r.method() === 'POST' && /\/school-requests$/.test(new URL(r.url()).pathname), { timeout: 15000 }).catch(() => null)
  await envoyer(page)
  const requete = await post
  let corps = null
  try { corps = requete?.postDataJSON() ?? null } catch { corps = null }
  noter(`envoi (${schema.nom}) : (e) #865 le POST ne porte que les champs saisis`, controlerLaCharge(corps, saisie), corps ? Object.keys(corps).join(', ') : null)
  await page.locator('[role="status"]', { hasText: 'Demande envoyée' }).first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
  for (const nom of ['telephone', 'portable', 'grand']) {
    const t = taille(nom)
    await page.setViewportSize({ width: t.width, height: t.height })
    await attendreSansChargeur(page)
    await situation(page, schema, 'envoyee', t, saisie)
  }
  await contexte.close()
}

// (d) La page garde ses couleurs : chaque situation, clair contre sombre.
for (const [cle, clair] of signatures) {
  if (!cle.startsWith('clair|')) continue
  const [, etat, nom] = cle.split('|')
  noter(`${etat} (${nom}) : (d) mêmes couleurs en clair et en sombre`, comparerLesThemes(clair, signatures.get(`sombre|${etat}|${nom}`) ?? null))
}

// La 422 SIMULÉE (déclarée) : rattachée au téléphone ; la partie facultative, refermée avant l'envoi, est rouverte.
{
  const contexte = await navigateur.newContext({ colorScheme: 'light' })
  const page = await contexte.newPage()
  await page.route('**/school-requests', (route) => (route.request().method() === 'POST'
    ? route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify(REPONSE_422) })
    : route.continue()))
  await ouvrir(page, taille('grand'))
  await saisir(page, saisieValide('clair'))
  const bouton = page.locator('form button[aria-expanded]').first()
  await bouton.click({ timeout: 5000 }).catch(() => {})
  await saisir(page, { telephone_demandeur: TELEPHONE_422 })
  await bouton.click({ timeout: 5000 }).catch(() => {})
  const fermee = await bouton.getAttribute('aria-expanded', { timeout: 5000 }).catch(() => null)
  await envoyer(page)
  const cas = '422 du serveur (clair, grand, simulée)'
  const mesure = await page.evaluate(mesurer, 'erreurs').catch((e) => ({ erreur: String(e?.message ?? e).split('\n')[0] }))
  if (mesure.erreur) noter(`${cas} : mesure`, `mesure impossible : ${mesure.erreur}`)
  else {
    noter(`${cas} : le message est rattaché au téléphone`, controlerLesErreurs(mesure, ['telephone_demandeur'], { telephone_demandeur: REPONSE_422.errors.telephone_demandeur[0] }))
    noter(`${cas} : la partie facultative, refermée avant l’envoi, est rouverte`,
      fermee !== 'false' ? `non refermée avant l’envoi : aria-expanded = « ${fermee ?? 'aucun bouton'} »`
        : mesure.facultatifs?.expanded === 'true' ? null : `aria-expanded = « ${mesure.facultatifs?.expanded ?? 'aucun bouton'} »`)
  }
  await capturer(page, cas, CAPTURE_422)
  await contexte.close()
}
await navigateur.close()

writeFileSync(join(sortie, 'ouvrir-une-ecole.json'), JSON.stringify({ controles, captures }, null, 2))
writeFileSync(join(sortie, 'ouvrir-une-ecole.md'), resumeMarkdown(controles, captures))
const rouges = controles.filter((c) => c.verdict === 'ROUGE')
console.log(`#847 /ouvrir-une-ecole : ${controles.length} contrôles, ${rouges.length} ROUGE, ${captures.length}/${CAPTURES_ATTENDUES} captures`)
for (const r of rouges) console.log(`  ROUGE ${r.controle} : ${r.defaut}`)
process.exit(rouges.length || captures.length !== CAPTURES_ATTENDUES ? 1 : 0)
