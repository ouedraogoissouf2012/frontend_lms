import { computed, reactive, ref, watch } from 'vue'
import { trainingSessionsService } from '@/services/trainingSessions'
import { repartirErreurs } from '@/utils/erreursDuServeur'
import { elaguerCommeLeServeur } from '@/utils/texteCommeLeServeur'
import { DATES_DE_PERIODE, defautsDesDates } from '@/utils/ordreDesDates'
import { DEVISE_PAR_DEFAUT, defautDuTarif } from '@/utils/tarifDeLaPeriode'

const DATES = DATES_DE_PERIODE.map(([cle]) => cle)
/** Les champs du formulaire, tels que StoreTrainingSessionRequest les nomme. */
export const CHAMPS_DE_PERIODE = Object.freeze(['program_id', 'libelle', ...DATES, 'tarif', 'devise'])
const CORRESPONDANCE = Object.freeze(Object.fromEntries(CHAMPS_DE_PERIODE.map((c) => [c, c])))
const ECHEC = 'La création de la période a échoué.'
export const RAISON_LISTE_ILLISIBLE = 'Pour créer la période : la liste des formations n\'a pas pu être lue ; actualisez la page.'

const vierge = () => ({
  program_id: '', libelle: '', ...Object.fromEntries(DATES.map((c) => [c, ''])), tarif: '', devise: DEVISE_PAR_DEFAUT,
})

/**
 * #784 — créer une période d'une formation, selon R1 à R3 de src/components/ui/README.md :
 * - R1 : l'ordre des dates et le tarif sont jugés AVANT l'envoi, comme au serveur (utils/ordreDesDates,
 *   utils/tarifDeLaPeriode) ; le défaut se dit sous le champ fautif, en direct ; la raison du bouton nomme ce qui manque ;
 *   rien ne part tant qu'elle n'est pas vide ;
 * - R2 : un 422 sous son champ, le reste dans l'alerte de la section ; un défaut vu en direct passe avant le 422 d'une
 *   saisie précédente, qui s'efface dès que son champ change ;
 * - R3 : la réussite se dit dans la section, en nommant la période RELUE, avec l'étape suivante.
 *
 * @param {{ listeIllisible?: () => boolean, onCreee?: (periode: object) => unknown }} options
 */
export function useCreationDePeriode({ listeIllisible = () => false, onCreee } = {}) {
  const champs = reactive(vierge())
  const erreursServeur = ref({})
  const alerte = ref('')
  const annonce = ref('')
  const creeeId = ref(null)
  const occupe = ref(false)

  const defautsDates = computed(() => defautsDesDates(champs))
  const defautTarif = computed(() => defautDuTarif(champs.tarif))

  /** Ce qui se dit sous chaque champ : le défaut de la saisie en cours, sinon le refus du serveur. */
  const erreurs = computed(() => Object.fromEntries(CHAMPS_DE_PERIODE.map((c) => [
    c, defautsDates.value[c] || (c === 'tarif' ? defautTarif.value : '') || erreursServeur.value[c] || '',
  ])))

  const raison = computed(() => {
    if (listeIllisible()) return RAISON_LISTE_ILLISIBLE
    const manques = []
    if (champs.program_id === '') manques.push('choisissez une formation')
    if (elaguerCommeLeServeur(champs.libelle) === '') manques.push('donnez un libellé')
    // FALSIFICATION 784 (a retirer) : des dates desordonnees ne retiennent plus le bouton ; elles partent.
    if (defautTarif.value) manques.push('corrigez le tarif')
    return manques.length ? `Pour créer la période : ${manques.join(', ')}.` : ''
  })
  const creable = computed(() => raison.value === '' && !occupe.value)

  // Un refus du serveur porte sur la saisie d'AVANT : il s'efface dès que son champ change.
  watch(() => ({ ...champs }), (apres, avant) => {
    const changes = CHAMPS_DE_PERIODE.filter((c) => apres[c] !== avant[c] && erreursServeur.value[c])
    if (changes.length === 0) return
    const reste = { ...erreursServeur.value }
    for (const c of changes) delete reste[c]
    erreursServeur.value = reste
  })

  /** Le corps du POST : la devise ne part qu'AVEC un tarif (une devise sans montant ne dit rien). */
  function charge() {
    const corps = { program_id: Number(champs.program_id), libelle: champs.libelle }
    for (const c of DATES) corps[c] = champs[c]
    const tarif = String(champs.tarif ?? '').trim()
    if (tarif !== '') {
      corps.tarif = Number(tarif)
      corps.devise = champs.devise
    }
    return corps
  }

  function viderSaufFormation() {
    Object.assign(champs, { ...vierge(), program_id: champs.program_id })
  }

  /** @returns {Promise<boolean>} true si le serveur a créé la période */
  async function creer() {
    if (!creable.value) return false
    erreursServeur.value = {}
    alerte.value = ''
    annonce.value = ''
    creeeId.value = null
    occupe.value = true
    try {
      const response = await trainingSessionsService.createPeriod(charge())
      const creee = response?.data ?? null
      const nom = typeof creee?.libelle === 'string' && creee.libelle ? creee.libelle : elaguerCommeLeServeur(champs.libelle)
      annonce.value = `Période « ${nom} » créée, en brouillon. Étape suivante : publiez-la, puis définissez-la comme période en cours.`
      creeeId.value = Number.isInteger(creee?.id) ? creee.id : null
      viderSaufFormation()
      await onCreee?.(creee)
      return true
    } catch (err) {
      const { parChamp, reste } = repartirErreurs(err?.fieldErrors, CORRESPONDANCE)
      erreursServeur.value = parChamp
      alerte.value = reste || (Object.keys(parChamp).length ? '' : err?.userMessage || ECHEC)
      return false
    } finally {
      occupe.value = false
    }
  }

  return { champs, erreurs, alerte, annonce, creeeId, occupe, raison, creable, creer }
}
