import api from './api'
import { endpoints } from './endpoints'

/** #788 : l'aperçu du lien (`{ ecole, role }`), sans le consommer. Un lien mort rend 410, comme l'activation. */
export function apercuDActivation(token) {
  return api.post(endpoints.activationApercu, { token })
}

export function activateAccount({ token, password, password_confirmation }) {
  return api.post(endpoints.activation, { token, password, password_confirmation })
}
