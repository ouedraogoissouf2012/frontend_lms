/**
 * front#956 — services/stockageDeSession.js, avec des stockages injectés. Le cas qui a motivé sa robustesse : un
 * localStorage qui LÈVE (navigation privée, quota, stockage bloqué) ne doit jamais casser la connexion ni l'amorçage ;
 * la session reste alors dans l'onglet, comme avant #956. Test ajouté AVEC le code (déclaré) : le module n'existait pas
 * au commit de tests seuls.
 */
import { describe, expect, it } from 'vitest'
import { effacerLaSession, stockageActif, stockagePourConnexion } from '@/services/stockageDeSession'

function memoire() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
const quiLeve = () => ({
  getItem: () => { throw new Error('SecurityError') },
  setItem: () => { throw new Error('QuotaExceededError') },
  removeItem: () => { throw new Error('SecurityError') },
})

describe('#956 — un localStorage inutilisable ne casse rien', () => {
  it('stockageActif : l’onglet', () => {
    const onglet = memoire()
    expect(stockageActif({ onglet, appareil: quiLeve() })).toBe(onglet)
  })

  it('connexion AVEC la case : repli sur l’onglet', () => {
    const onglet = memoire()
    expect(stockagePourConnexion(true, { onglet, appareil: quiLeve() })).toBe(onglet)
  })

  it('connexion SANS la case, puis déconnexion : aucune exception', () => {
    const onglet = memoire()
    onglet.setItem('token', 't')
    expect(stockagePourConnexion(false, { onglet, appareil: quiLeve() })).toBe(onglet)
    expect(() => effacerLaSession({ onglet, appareil: quiLeve() })).not.toThrow()
    expect(onglet.getItem('token')).toBeNull()
  })
})

describe('#956 — une seule session à la fois', () => {
  it('avec la case : l’onglet est vidé, l’appareil marqué', () => {
    const onglet = memoire()
    const appareil = memoire()
    onglet.setItem('token', 'ancien')
    expect(stockagePourConnexion(true, { onglet, appareil })).toBe(appareil)
    expect(onglet.getItem('token')).toBeNull()
    expect(appareil.getItem('rester_connecte')).toBe('1')
  })

  it('la marque sans jeton ne désigne pas l’appareil', () => {
    const onglet = memoire()
    const appareil = memoire()
    appareil.setItem('rester_connecte', '1')
    expect(stockageActif({ onglet, appareil })).toBe(onglet)
  })
})
