// @vitest-environment jsdom
/**
 * #778 : la sonde au rendu (mesurerLesFormulaires) remonte TOUS les ancêtres du formulaire, référence incluse.
 * Une borne posée sur un PARENT (une page, une carte, la zone de contenu) bride le formulaire autant qu'une borne posée
 * sur lui : c'est ce que le relevé du 12/12 avait raté.
 *
 * jsdom ne calcule aucune mise en page : la place offerte par un élément est donnée par `data-largeur` (clientWidth),
 * chaque élément est rendu « visible » (getClientRects), et les bornes sont posées en px — l'unité que le navigateur
 * renvoie pour une max-width calculée. Le jugement du navigateur réel reste l'étape E2E.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mesurerLesFormulaires } from '../../e2e/formulaires.mjs'

beforeEach(() => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function largeur() {
    return Number(this.dataset.largeur ?? 0)
  })
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(() => [{}])
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

/** Une page : chaque élément porte sa place (data-largeur), aucun rembourrage, et éventuellement une borne. */
const page = (html) => {
  document.body.innerHTML = html.replace(/<(div|form|main|section)\b/g, '<$1 style="padding: 0"')
    .replace(/style="padding: 0"([^>]*?) borne="(\d+)"/g, 'style="padding: 0; max-width: $2px"$1')
}

const elementsBornes = () => mesurerLesFormulaires().flatMap((m) => m.bornes.map((b) => b.element))

describe('#778 — la sonde au rendu remonte tous les ancêtres', () => {
  it('aucune borne : rien à signaler', () => {
    page(`<div id="app" data-largeur="1920"><main class="content-area" data-largeur="1600">
      <div class="page" data-largeur="1600"><form class="f" data-largeur="1600"></form></div>
    </main></div>`)
    expect(elementsBornes()).toEqual([])
  })

  it('une borne sur un PARENT du formulaire (une page à 72rem, comme .cal-page) est signalée', () => {
    page(`<div id="app" data-largeur="1920"><main class="content-area" data-largeur="1600">
      <div class="cal-page" borne="1152" data-largeur="1152"><form class="f" data-largeur="1152"></form></div>
    </main></div>`)
    expect(elementsBornes()).toEqual(['div.cal-page'])
  })

  it('une borne sur un ancêtre lointain, plusieurs niveaux au-dessus, est signalée', () => {
    page(`<div id="app" data-largeur="1920"><main class="content-area" data-largeur="1600">
      <section class="carte" borne="900" data-largeur="900"><div class="a" data-largeur="900"><div class="b" data-largeur="900">
        <form class="f" data-largeur="900"></form>
      </div></div></section>
    </main></div>`)
    expect(elementsBornes()).toEqual(['section.carte'])
  })

  it('une borne sur la zone de contenu ELLE-MÊME (la référence) est signalée', () => {
    page(`<div id="app" data-largeur="1920"><main class="content-area" borne="1200" data-largeur="1200">
      <form class="f" data-largeur="1200"></form>
    </main></div>`)
    expect(elementsBornes()).toEqual(['main.content-area'])
  })

  it('au-dessus de la référence, rien n’est jugé : la mise en page de l’application n’est pas un formulaire', () => {
    page(`<div class="coque" borne="1700" data-largeur="1700"><main class="content-area" data-largeur="1700">
      <form class="f" data-largeur="1700"></form>
    </main></div>`)
    expect(elementsBornes()).toEqual([])
  })

  it('une modale bornée (sa boîte, parent du formulaire) est signalée ; la fenêtre est la référence', () => {
    page(`<div class="modal-overlay" data-largeur="1920"><div class="modal-container modal-lg" borne="800" data-largeur="800">
      <div class="modal-body" data-largeur="800"><form class="f" data-largeur="800"></form></div>
    </div></div>`)
    expect(elementsBornes()).toEqual(['div.modal-container.modal-lg'])
  })

  it('le formulaire borné lui-même et son parent borné : les deux sont signalés, du plus proche au plus lointain', () => {
    page(`<div id="app" data-largeur="1920"><main class="content-area" data-largeur="1600">
      <div class="page" borne="1000" data-largeur="1000"><form class="f" borne="448" data-largeur="448"></form></div>
    </main></div>`)
    expect(elementsBornes()).toEqual(['form.f', 'div.page'])
  })
})
