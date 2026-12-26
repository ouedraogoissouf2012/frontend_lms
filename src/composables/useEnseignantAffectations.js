import { computed, ref } from 'vue'
import { klassciService } from '@/services/klassci'
import { listerClassesDeLEtablissement } from '@/services/classesDeLEtablissement'
import { localCatalogueService } from '@/services/localCatalogue'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { toId } from '@/utils/toId'
import {
  changements, cleDuCouple, compter, couplesDe, couplesDesLignes, libelleDeConfirmation, lignesDe, titulairesDesCouples,
} from '@/utils/affectations'

/**
 * #869 (recette du 22/12, ENS05 et ENS06) — « Gérer les affectations » d'un enseignant : une matière, puis ses classes,
 * une ligne par matière, et toutes les lignes validées ENSEMBLE.
 *
 * Les choix sont lus à l'ouverture, dans l'espace d'id LOCAL de l'école : ses matières (`/admin/matieres`) et ses
 * classes (`/lms/classes/etablissement`). Une liste en panne est DITE, rien n'est inventé.
 *
 * La validation n'envoie que la DIFFÉRENCE avec l'état de départ (`changements`) :
 *   - un couple ajouté : `POST /classes/{c}/matieres` { matiere_id, enseignant_id } — la matière entre au programme de
 *     la classe si elle n'y est pas ; son titulaire éventuel est REMPLACÉ (l'aperçu le nomme avant la validation) ;
 *   - un couple retiré : `PATCH /classes/{c}/matieres/{m}` { enseignant_id: null } — la matière reste au programme,
 *     ses séances passées et ses présences aussi.
 * Les envois partent l'un après l'autre et s'arrêtent au premier refus : ce qui est fait est acquis (l'état de départ
 * avance), le reste demeure à valider. Les deux gestes sont idempotents côté serveur : revalider ne crée aucun doublon.
 *
 * @param {{ enseignant: () => object|null, enseignants: () => Array<object>, onEnregistre: () => void }} options
 */
export function useEnseignantAffectations({ enseignant, enseignants, onEnregistre }) {
  const matieres = ref([])
  const classes = ref([])
  const chargement = ref(false)
  const erreurChargement = ref('')
  const depart = ref([])
  const lignes = ref([])
  const matiereAAjouter = ref('')
  const erreur = ref('')
  const annonce = ref('')
  const occupe = ref(false)

  // Un nom absent des listes de l'école (liste en panne) se lit sur la ligne de l'enseignant, sinon il est numéroté.
  const ses = (cle) => (enseignant()?.matieres ?? []).flatMap((m) => (cle === 'matiere' ? [m] : m?.classes ?? []))
  const nomDe = (liste, cle, id, repli) => liste.find((x) => x.id === toId(id))?.nom
    ?? ses(cle).find((x) => toId(x?.id) === toId(id))?.nom ?? `${repli} n° ${toId(id)}`
  const nomDeMatiere = (id) => nomDe(matieres.value, 'matiere', id, 'Matière')
  const nomDeClasse = (id) => nomDe(classes.value, 'classe', id, 'Classe')

  async function charger() {
    chargement.value = true
    erreurChargement.value = ''
    const [lesMatieres, lesClasses] = await Promise.allSettled([klassciService.getAdminMatieres(), listerClassesDeLEtablissement()])
    const manques = []
    if (lesMatieres.status === 'fulfilled' && lesMatieres.value?.success === true) {
      matieres.value = (lesMatieres.value.data?.matieres ?? []).map((m) => ({ id: toId(m.id), nom: m.nom }))
    } else {
      manques.push(lesMatieres.reason?.userMessage || ERROR_MESSAGES.unknown)
    }
    if (lesClasses.status === 'fulfilled') {
      classes.value = lesClasses.value.map((c) => ({ id: toId(c.id), nom: c.libelle }))
    } else {
      manques.push(lesClasses.reason?.userMessage || ERROR_MESSAGES.unknown)
    }
    erreurChargement.value = manques.join(' ')
    chargement.value = false
  }

  /** Le brouillon repart de l'enseignant tel que la liste le décrit. */
  function initialiser() {
    depart.value = couplesDe(enseignant())
    lignes.value = lignesDe(enseignant())
    matiereAAjouter.value = ''
    erreur.value = ''
    annonce.value = ''
  }

  const matieresDisponibles = computed(() => matieres.value.filter((m) => !lignes.value.some((l) => l.matiereId === m.id)))
  const diff = computed(() => changements(depart.value, lignes.value))
  const aChanger = computed(() => diff.value.ajouts.length + diff.value.retraits.length > 0)
  const libelle = computed(() => libelleDeConfirmation(diff.value))

  /** ENS05 : les associations AVANT validation, chacune nommée ; un titulaire remplacé est dit. */
  const apercu = computed(() => {
    const titulaires = titulairesDesCouples(enseignants())
    const soi = toId(enseignant())
    const dire = ({ matiereId, classeId }) => `${nomDeMatiere(matiereId)} en ${nomDeClasse(classeId)}`
    return {
      ajouts: diff.value.ajouts.map((c) => {
        const titulaire = titulaires.get(cleDuCouple(c.matiereId, c.classeId))
        return titulaire && titulaire.id !== soi ? `${dire(c)} (remplace ${titulaire.nom})` : dire(c)
      }),
      retraits: diff.value.retraits.map(dire),
    }
  })

  function ajouterMatiere() {
    const id = toId(matiereAAjouter.value)
    if (!id || lignes.value.some((l) => l.matiereId === id)) return false
    lignes.value = [...lignes.value, { matiereId: id, classes: [] }]
    matiereAAjouter.value = ''
    return true
  }

  function retirerMatiere(matiereId) {
    lignes.value = lignes.value.filter((l) => l.matiereId !== toId(matiereId))
  }

  function basculerClasse(matiereId, classeId) {
    const m = toId(matiereId)
    const c = toId(classeId)
    lignes.value = lignes.value.map((l) => (l.matiereId !== m ? l : {
      ...l, classes: l.classes.includes(c) ? l.classes.filter((x) => x !== c) : [...l.classes, c],
    }))
  }

  /** Le refus d'un envoi, rangé : son message, et s'il a PEUT-ÊTRE abouti (sans réponse, 5xx). */
  function lireRefus(err) {
    const status = err?.response?.status
    if (status == null || status >= 500) return { message: `${err?.userMessage || ERROR_MESSAGES.unknown} ${ERROR_MESSAGES.affectationIncertaine}`, incertain: true }
    if (status === 404) return { message: ERROR_MESSAGES.programmeIntrouvable, incertain: false }
    const parChamp = err?.fieldErrors ? Object.values(err.fieldErrors).flat().filter((t) => typeof t === 'string').join(' ') : ''
    return { message: parChamp || err?.userMessage || ERROR_MESSAGES.unknown, incertain: false }
  }

  async function envoyer(enseignantId, { matiereId, classeId }, sens) {
    if (sens === 'ajout') {
      await localCatalogueService.rattacherMatiere(Number(classeId), { matiereId: Number(matiereId), enseignantId })
    } else {
      await localCatalogueService.designerEnseignant(Number(classeId), Number(matiereId), null)
    }
  }

  async function enregistrer() {
    if (occupe.value || !aChanger.value) return false
    erreur.value = ''
    annonce.value = ''
    occupe.value = true
    const enseignantId = Number(toId(enseignant()))
    const envois = [...diff.value.ajouts.map((c) => ({ c, sens: 'ajout' })), ...diff.value.retraits.map((c) => ({ c, sens: 'retrait' }))]
    const faits = { ajout: 0, retrait: 0 }
    try {
      for (const { c, sens } of envois) {
        try {
          await envoyer(enseignantId, c, sens)
        } catch (err) {
          const { message, incertain } = lireRefus(err)
          erreur.value = `Non enregistrée : ${nomDeMatiere(c.matiereId)} en ${nomDeClasse(c.classeId)}. ${message}`
          if (faits.ajout + faits.retrait > 0 || incertain) onEnregistre()
          return false
        }
        faits[sens] += 1
        depart.value = sens === 'ajout'
          ? [...depart.value, c]
          : depart.value.filter((d) => cleDuCouple(d.matiereId, d.classeId) !== cleDuCouple(c.matiereId, c.classeId))
      }
      depart.value = couplesDesLignes(lignes.value)
      const dits = [faits.ajout && compter(faits.ajout, 'association ajoutée', 'associations ajoutées'),
        faits.retrait && compter(faits.retrait, 'association retirée', 'associations retirées')].filter(Boolean)
      annonce.value = `Affectations enregistrées : ${dits.join(', ')}.`
      onEnregistre()
      return true
    } finally {
      occupe.value = false
    }
  }

  return {
    matieres, classes, chargement, erreurChargement, lignes, matiereAAjouter, matieresDisponibles, diff, aChanger, libelle,
    apercu, erreur, annonce, occupe, nomDeMatiere, nomDeClasse, charger, initialiser, ajouterMatiere, retirerMatiere,
    basculerClasse, enregistrer,
  }
}
