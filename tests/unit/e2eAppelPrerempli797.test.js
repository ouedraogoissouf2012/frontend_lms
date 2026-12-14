// @vitest-environment node
/**
 * #797 — l'outil E2E de l'appel pré-rempli (e2e/parcours-appel-prerempli.mjs) : ses constats sont purs, un échec du
 * parcours est ROUGE, et chaque texte attendu est bien celui que l'écran produit (pas un texte inventé par l'outil).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CONSTATS_APPEL, MARQUES_VISIBLES, constater, resumeAppel } from '../../e2e/appel-prerempli.mjs'
import { connexionVisio, origineDeLaMarque, tempsEnVisio } from '@/utils/presenceCalculee'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const clos = (minutes, pourcentage) => ({ mark: 'present', minutes, minutes_base: 60, pourcentage, provisoire: false })
const LECTURES_VERTES = {
  seuil: 'Seuil de présence de l’école : 50 %',
  ouvert: 'Eleve 1 60 min sur 60, 100 % calculé depuis la visio Eleve 2 48 min sur 60, 80 % Eleve 3 20 min sur 60, 33 % Eleve 4 Jamais connecté marqué à la main',
  pied: 'Fermer Tout valider',
  corrige: 'Eleve 3 20 min sur 60, 33 % corrigé à la main',
  visibilite: MARQUES_VISIBLES,
}

describe('constats du parcours de l’appel pré-rempli', () => {
  it('tout paraît : chaque constat est VERT, le résumé aussi', () => {
    const constats = constater(LECTURES_VERTES)
    expect(constats.every((c) => c.vert)).toBe(true)
    expect(resumeAppel([{ taille: 'grand', echec: null, constats }]).vert).toBe(true)
  })

  it('l’écran d’avant (sans calcul, marque hors de la fenêtre) est ROUGE, constat par constat', () => {
    const avant = constater({ seuil: '', ouvert: 'Eleve 1 Venu, puis déconnecté', pied: 'Enregistrer l’appel', corrige: 'Eleve 3', visibilite: 'hors de la fenêtre : Présence de Eleve 1 E2E' })
    // Seul le constat « en creux » (aucun pourcentage sans connexion) tient sur un écran qui n'en montre aucun.
    expect(avant.filter((c) => !c.vert)).toHaveLength(CONSTATS_APPEL.filter((c) => !c.absent).length)
    const { markdown, vert } = resumeAppel([{ taille: 'grand', echec: null, constats: avant }])
    expect(vert).toBe(false)
    expect(markdown).toContain('ROUGE : bouton « Tout valider »')
  })

  it('un pourcentage montré à un élève jamais connecté, ou une marque hors de la fenêtre, est ROUGE', () => {
    const rouges = constater({ ...LECTURES_VERTES, ouvert: `${LECTURES_VERTES.ouvert} 0 min sur 60, 0 %`, visibilite: 'hors de la fenêtre : Présence de Eleve 3 E2E' })
    expect(rouges.filter((c) => !c.vert).map((c) => c.libelle)).toEqual(['aucun pourcentage sans connexion', 'chaque marque se voit sans défilement horizontal'])
    // Le rouge nomme ce qui a été lu : la marque qui déborde.
    expect(resumeAppel([{ taille: 'telephone', echec: null, constats: rouges }]).markdown).toContain('lu : « hors de la fenêtre : Présence de Eleve 3 E2E »')
  })

  it('un échec du parcours, ou aucun résultat, est ROUGE avec sa raison', () => {
    const { markdown, vert } = resumeAppel([{ taille: 'telephone', echec: 'carte introuvable', constats: [] }])
    expect(vert).toBe(false)
    expect(markdown).toContain('ROUGE : carte introuvable')
    expect(resumeAppel([]).vert).toBe(false)
  })

  it('chaque texte attendu est celui que l’écran produit', () => {
    expect(['60 min sur 60, 100 %', '48 min sur 60, 80 %', '20 min sur 60, 33 %']).toEqual([tempsEnVisio(clos(60, 100)), tempsEnVisio(clos(48, 80)), tempsEnVisio(clos(20, 33))])
    expect(origineDeLaMarque({ mark: null, presence_calculee: clos(60, 100) }, 'present')).toBe('calculé depuis la visio')
    expect(origineDeLaMarque({ mark: null, presence_calculee: clos(60, 100) }, 'absent')).toBe('corrigé à la main')
    expect(origineDeLaMarque({ mark: 'excused', origin: 'delegated', presence_calculee: null }, 'excused')).toBe('marqué à la main')
    expect(connexionVisio({ presence_visio: null, presence_calculee: { ...clos(0, 0), mark: 'absent' } })).toEqual({ statut: 'Jamais connecté', temps: '' })
    const ecran = lire('src/components/seances/SeanceAppelAction.vue')
    expect(ecran).toContain('Seuil de présence de l’école : {{ seuil }} %')
    expect(ecran).toContain('\'Tout valider\'')
  })

  it('le workflow joue le parcours et garde ses sorties', () => {
    const flux = lire('.github/workflows/e2e.yml')
    expect(flux).toContain('e2e/appel-prerempli.php')
    expect(flux).toContain('outils/parcours-appel-prerempli.mjs')
    expect(flux).toContain('sortie/appel-prerempli.md')
  })
})
