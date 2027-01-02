<template>
  <div class="min-h-screen bg-white text-slate-900 lg:flex">
    <PanneauOuvrirEcole :variante="variante" />
    <BandeauOuvrirEcole :avec-titre="!envoyee" />

    <main class="flex flex-1 flex-col items-center px-5 pb-8 pt-6 lg:justify-center lg:p-12">
      <DemandeEnvoyee v-if="envoyee" :demande="envoyee" />

      <div v-else class="flex w-full max-w-[440px] flex-col gap-6 lg:gap-7">
        <div class="hidden flex-col gap-2 lg:flex">
          <h1 class="m-0 text-[30px] font-bold leading-9 tracking-[-0.01em]">{{ TITRE }}</h1>
          <p class="m-0 text-[15px] leading-[22px] text-slate-600">{{ INTRODUCTION }}</p>
        </div>

        <ResumeDesErreurs v-if="aCorriger.length" ref="resume" :champs="aCorriger" @aller="allerAuChamp" />
        <p v-if="erreurGenerale" role="alert" class="m-0 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3.5 text-sm leading-5 text-red-900">
          {{ erreurGenerale }}
        </p>

        <form novalidate class="m-0 flex flex-col gap-7" @submit.prevent="onSubmit">
          <section
            v-for="bloc in blocs"
            :key="bloc.cle"
            :aria-labelledby="`bloc-${bloc.cle}`"
            class="flex flex-col gap-[18px]"
          >
            <h2 :id="`bloc-${bloc.cle}`" class="m-0 text-[17px] font-bold leading-6 text-slate-900">{{ bloc.titre }}</h2>
            <template v-for="champ in bloc.exiges" :key="champ.cle">
              <ChoixDemande
                v-if="champ.choix"
                :champ="champ"
                :model-value="valeurs[champ.cle]"
                :erreur="erreurs[champ.cle] ?? null"
                @update:model-value="modifier(champ.cle, $event)"
                @quitter="quitter(champ.cle)"
              />
              <ChampDemande
                v-else-if="champActif(champ, valeurs)"
                :champ="champ"
                :model-value="valeurs[champ.cle]"
                :erreur="erreurs[champ.cle] ?? null"
                :valide="valides.includes(champ.cle)"
                @update:model-value="modifier(champ.cle, $event)"
                @quitter="quitter(champ.cle)"
              />
            </template>

            <template v-if="bloc.facultatifs.length">
              <button
                type="button"
                :aria-expanded="facultatifsOuverts ? 'true' : 'false'"
                aria-controls="demande-facultatifs"
                class="flex min-h-11 items-center gap-1.5 self-start border-0 bg-transparent p-0 text-left text-sm font-medium text-blue-700 hover:text-blue-900"
                @click="basculerFacultatifs"
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="flex-none">
                  <path v-if="!facultatifsOuverts" d="M12 5v14" />
                  <path d="M5 12h14" />
                </svg>
                Ajouter un téléphone (facultatif)
              </button>
              <div v-show="facultatifsOuverts" id="demande-facultatifs" class="flex flex-col gap-[18px]">
                <ChampDemande
                  v-for="champ in bloc.facultatifs"
                  :key="champ.cle"
                  :champ="champ"
                  :model-value="valeurs[champ.cle]"
                  :erreur="erreurs[champ.cle] ?? null"
                  :valide="valides.includes(champ.cle)"
                  @update:model-value="modifier(champ.cle, $event)"
                  @quitter="quitter(champ.cle)"
                >
                  <template v-if="champ.cle === 'telephone_demandeur'" #avant>
                    <IndicatifPays :id="`${champ.cle}-indicatif`" :model-value="valeurs.pays_telephone" @update:model-value="choisirPays" />
                  </template>
                </ChampDemande>
              </div>
            </template>
          </section>

          <button
            type="submit"
            :disabled="loading"
            class="flex h-[52px] items-center justify-center gap-2 rounded-[10px] border-0 bg-blue-600 text-base font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60 lg:h-[50px]"
          >
            {{ loading ? 'Envoi…' : 'Envoyer la demande' }}
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </form>

        <p class="m-0 text-center text-sm text-slate-600">
          Vous avez déjà un compte ?
          <router-link to="/login" class="font-semibold text-blue-700 hover:text-blue-900">Se connecter</router-link>
        </p>

        <AtoutsEcole class="lg:hidden" />
      </div>
    </main>
  </div>
</template>

<script setup>
/**
 * #847 — /ouvrir-une-ecole selon la maquette « Proposition 2 » validée par le user (14/12, remarque 2 du test 2).
 * À partir de 1024px, l'écran est coupé en deux (panneau bleu, formulaire en une colonne de 440px) ; en dessous, un
 * bandeau en haut, le formulaire, puis les étapes et les atouts. La page garde ses couleurs propres dans les deux
 * thèmes (aucune variante de thème). L'état vit dans useDemandeEcole ; cette vue assemble et gère le focus.
 * #865 E01 : deux blocs titrés (BLOCS), « Vos coordonnées » puis « Votre école » ; dans chacun, ses champs exigés, puis
 * ses facultatifs derrière leur bouton ; la précision d'« Autre » n'existe à l'écran que si « Autre » est choisi.
 */
import { computed, nextTick, ref } from 'vue'
import { useDemandeEcole } from '@/composables/useDemandeEcole'
import { INTRODUCTION, TITRE } from '@/constants/ouvrirEcole'
import { BLOCS, CHAMPS, champActif } from '@/utils/demandeEcole'
import AtoutsEcole from '@/components/ouvrirEcole/AtoutsEcole.vue'
import BandeauOuvrirEcole from '@/components/ouvrirEcole/BandeauOuvrirEcole.vue'
import ChampDemande from '@/components/ouvrirEcole/ChampDemande.vue'
import ChoixDemande from '@/components/ouvrirEcole/ChoixDemande.vue'
import DemandeEnvoyee from '@/components/ouvrirEcole/DemandeEnvoyee.vue'
import IndicatifPays from '@/components/ouvrirEcole/IndicatifPays.vue'
import PanneauOuvrirEcole from '@/components/ouvrirEcole/PanneauOuvrirEcole.vue'
import ResumeDesErreurs from '@/components/ouvrirEcole/ResumeDesErreurs.vue'

const {
  valeurs, erreurs, aCorriger, valides, erreurGenerale, facultatifsOuverts, envoyee, loading,
  modifier, choisirPays, quitter, basculerFacultatifs, envoyer,
} = useDemandeEcole()

const blocs = BLOCS.map((bloc) => {
  const champs = CHAMPS.filter((c) => c.bloc === bloc.cle)
  return { ...bloc, exiges: champs.filter((c) => !c.facultatif), facultatifs: champs.filter((c) => c.facultatif) }
})
const resume = ref(null)

const variante = computed(() => (envoyee.value ? 'envoyee' : aCorriger.value.length ? 'erreurs' : 'formulaire'))

async function onSubmit() {
  if (loading.value) return
  const issue = await envoyer()
  if (issue === 'refuse') {
    await nextTick()
    resume.value?.focus()
  }
}

/** Le focus va au champ ; pour un groupe de boutons radio, au choix retenu, sinon au premier. */
async function allerAuChamp(cle) {
  if (CHAMPS.find((c) => c.cle === cle)?.facultatif) facultatifsOuverts.value = true
  await nextTick()
  const cible = document.getElementById(cle)
  const saisie = cible?.matches('fieldset') ? (cible.querySelector('input:checked') ?? cible.querySelector('input')) : cible
  saisie?.focus()
}
</script>
