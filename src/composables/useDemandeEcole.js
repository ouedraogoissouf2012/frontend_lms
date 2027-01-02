import { computed, reactive, ref } from 'vue'
import { useSchoolRequest } from '@/composables/useSchoolRequest'
import { CHAMPS, champActif, chargeUtile, erreursDuServeur, validerChamp, validerLeFormulaire } from '@/utils/demandeEcole'
import { PAYS_PAR_DEFAUT, paysDuNumero, remplacerIndicatif } from '@/utils/indicatifsPays'

const FACULTATIFS = new Set(CHAMPS.filter((c) => c.facultatif).map((c) => c.cle))

/**
 * #847 — l'état du formulaire de /ouvrir-une-ecole (maquette « Proposition 2 », décision du user du 14/12).
 *
 * Quand une erreur se montre : à la sortie du champ (blur) ; puis, après un envoi refusé, sur tous les champs et à
 * chaque frappe. Une 422 du serveur est rattachée à son champ, et s'efface dès que ce champ change. Une erreur sur un
 * champ facultatif ouvre la partie facultative, pour que le champ accusé soit visible.
 *
 * #865 T53 : le pays de l'indicatif du téléphone (`pays_telephone`, « CI » par défaut) est rangé avec les valeurs ; un
 * indicatif saisi en tête du numéro le fait suivre, et choisir un pays remplace l'indicatif saisi.
 *
 * #865 E01 : changer le type d'établissement efface aussi la 422 de sa précision, qui peut disparaître de la page ; un
 * champ inactif n'est jamais coché ni listé dans l'encadré.
 *
 * L'envoi passe par useSchoolRequest (le service et le message d'échec du front) ; ce composable n'appelle jamais le
 * réseau lui-même.
 */
export function useDemandeEcole() {
  const { loading, error, fieldErrors, submit } = useSchoolRequest()

  const valeurs = reactive({ ...Object.fromEntries(CHAMPS.map((c) => [c.cle, ''])), pays_telephone: PAYS_PAR_DEFAUT })
  const quittes = reactive({})
  const serveur = reactive({})
  const envoiRefuse = ref(false)
  const facultatifsOuverts = ref(false)
  const envoyee = ref(null)
  const horsChamp = ref([])
  const echec = ref('')

  const juge = (cle) => envoiRefuse.value || Boolean(quittes[cle])

  const erreurs = computed(() => {
    const out = {}
    for (const champ of CHAMPS) {
      const { cle } = champ
      if (!champActif(champ, valeurs)) continue
      const message = serveur[cle] ?? (juge(cle) ? validerChamp(cle, valeurs[cle], valeurs) : null)
      if (message) out[cle] = message
    }
    return out
  })

  /** Les champs listés dans l'encadré : seulement après un envoi refusé, dans l'ordre des champs. */
  const aCorriger = computed(() => (envoiRefuse.value ? CHAMPS.filter((c) => erreurs.value[c.cle]) : []))

  /** Les champs jugés, remplis et sans erreur : la maquette les coche. */
  const valides = computed(() => CHAMPS
    .filter((c) => champActif(c, valeurs) && juge(c.cle) && !erreurs.value[c.cle] && String(valeurs[c.cle]).trim())
    .map((c) => c.cle))

  const erreurGenerale = computed(() => echec.value || horsChamp.value.join(' '))

  function modifier(cle, valeur) {
    valeurs[cle] = valeur
    delete serveur[cle]
    for (const lie of CHAMPS) if (lie.condition?.cle === cle) delete serveur[lie.cle]
    if (cle === 'telephone_demandeur') valeurs.pays_telephone = paysDuNumero(valeur, valeurs.pays_telephone) ?? valeurs.pays_telephone
  }

  function choisirPays(code) {
    valeurs.pays_telephone = code
    modifier('telephone_demandeur', remplacerIndicatif(valeurs.telephone_demandeur, code))
  }

  function quitter(cle) {
    quittes[cle] = true
  }

  function basculerFacultatifs() {
    facultatifsOuverts.value = !facultatifsOuverts.value
  }

  function ouvrirSiFacultatif(cles) {
    if (cles.some((cle) => FACULTATIFS.has(cle))) facultatifsOuverts.value = true
  }

  /**
   * Envoie la demande. Rend 'refuse' (erreurs du client ou 422 rattachée), 'envoyee', ou 'echec' (toute autre erreur,
   * dite par le message du front).
   */
  async function envoyer() {
    echec.value = ''
    horsChamp.value = []
    const locales = Object.keys(validerLeFormulaire(valeurs))
    if (locales.length) {
      envoiRefuse.value = true
      ouvrirSiFacultatif(locales)
      return 'refuse'
    }
    for (const cle of Object.keys(serveur)) delete serveur[cle]

    if (await submit(chargeUtile(valeurs))) {
      envoyee.value = {
        nom: String(valeurs.nom_demandeur).trim(),
        ecole: String(valeurs.nom_ecole).trim(),
        email: String(valeurs.email_demandeur).trim(),
      }
      return 'envoyee'
    }

    const { parChamp, autres } = erreursDuServeur(fieldErrors.value)
    const accuses = Object.keys(parChamp)
    if (accuses.length) {
      Object.assign(serveur, parChamp)
      horsChamp.value = autres
      envoiRefuse.value = true
      ouvrirSiFacultatif(accuses)
      return 'refuse'
    }
    echec.value = autres.length ? autres.join(' ') : error.value
    return 'echec'
  }

  return {
    valeurs,
    erreurs,
    aCorriger,
    valides,
    erreurGenerale,
    envoiRefuse,
    facultatifsOuverts,
    envoyee,
    loading,
    modifier,
    choisirPays,
    quitter,
    basculerFacultatifs,
    envoyer,
  }
}
