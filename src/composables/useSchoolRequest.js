import { ref } from 'vue'
import { submitSchoolRequest } from '@/services/schoolRegistration'
import { displayMessage } from '@/services/displayMessage'

const FALLBACK =
  'Votre demande est enregistrée. Elle sera examinée par notre équipe.'

export function useSchoolRequest() {
  const loading = ref(false)
  const error = ref('')
  const notice = ref('')
  // #847 : les erreurs de champ d'une 422, posées par l'intercepteur (api.js), pour les rattacher à leur champ.
  const fieldErrors = ref(null)

  async function submit(payload) {
    loading.value = true
    error.value = ''
    notice.value = ''
    fieldErrors.value = null
    try {
      await submitSchoolRequest(payload)
      notice.value = FALLBACK
      return true
    } catch (err) {
      error.value = displayMessage(err, 'La demande a échoué.')
      fieldErrors.value = err?.fieldErrors ?? null
      return false
    } finally {
      loading.value = false
    }
  }

  return { loading, error, notice, fieldErrors, submit }
}
