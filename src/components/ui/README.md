# Composants UI de base (`src/components/ui/`)

Briques d'interface réutilisables, sans logique métier. Elles encapsulent
l'apparence et le comportement transverses (overlay, focus, états) pour que les
vues n'aient plus à les réimplémenter. Objectif : **réutilisabilité + DRY**
(cf. `PRODUCTION_STANDARDS.md`).

Toutes adoptent le patron de composant englobant Vue 3 :
`inheritAttrs: false` + `v-bind="$attrs"` sur l'élément racine pertinent, pour
que les attributs non déclarés (`class`, `id`, `aria-*`, `data-*`, écouteurs
natifs) traversent jusqu'au bon nœud du DOM sans prop dédiée.

---

## `Modal.vue`

Fenêtre modale avec overlay, verrouillage du défilement et fermeture par ✕ /
clic extérieur / `Échap`.

Focus (#867-a, `composables/useFocusDeFenetre.js`) : à l'ouverture, le focus entre
dans la fenêtre (`[autofocus]`, sinon le premier élément focalisable du corps) ;
Tab et Maj+Tab y restent ; à la fermeture, il revient à l'élément qui l'avait
ouverte. Fenêtres empilées : seule celle du dessus répond à `Échap` et à Tab.

### Props

| Prop         | Type    | Défaut | Description |
|--------------|---------|--------|-------------|
| `modelValue` | Boolean | `false`| Ouverture (`v-model`). |
| `title`      | String  | `''`   | Titre optionnel. Si vide et pas de slot `header`, aucun en-tête textuel n'est rendu (le ✕ reste). |
| `size`       | String  | `'md'` | `sm` \| `md` \| `lg` \| `xl`. L'alias historique `medium` est normalisé en `md`. |
| `showClose` | Boolean | `true` | Affiche la croix de fermeture. |
| `closeOnOverlay` | Boolean | `true` | Ferme la modale au clic sur l'overlay. |
| `closeOnEsc` | Boolean | `true` | Ferme la modale avec `Échap`. |
| `occupe` | Boolean | `false` | Un envoi est en vol : ni ✕, ni l'overlay, ni `Échap` ne ferment (#867-a). |
| `teleport` | Boolean | `false` | Rend la modale via `<Teleport>`, désactivé par défaut pour compatibilité. |
| `teleportTo` | String | `'body'` | Cible du Teleport. |
| `transitionName` | String | `'modal-fade'` | Nom de transition Vue. |
| `overlayClass` | String/Array/Object | `''` | Classe additionnelle sur l'overlay. |
| `containerClass` | String/Array/Object | `''` | Classe additionnelle sur le conteneur. |
| `headerClass` | String/Array/Object | `''` | Classe additionnelle sur l'en-tête. |
| `bodyClass` | String/Array/Object | `''` | Classe additionnelle sur le corps. |
| `footerClass` | String/Array/Object | `''` | Classe additionnelle sur le footer. |

### Événements

| Événement            | Charge   | Émis quand |
|----------------------|----------|------------|
| `update:modelValue`  | `false`  | Fermeture via ✕, clic sur l'overlay ou `Échap`. |
| `close`              | -        | Après une demande de fermeture. |

### Slots

| Slot      | Rôle |
|-----------|------|
| (défaut)  | Corps de la modale. |
| `header`  | Remplace l'en-tête par défaut. **Le bouton ✕ reste toujours rendu**, hors du slot. |
| `footer`  | Pied de modale (boutons d'action). Non rendu si absent. |

### `$attrs`

`inheritAttrs: false` : `class`, `id`, `data-*`, `aria-*` se posent sur
`.modal-container` (et non sur la racine `<transition>`).

### Exemple

```vue
<Modal v-model="open" title="Modifier" size="lg" class="modal-edition">
  <FormulaireEdition />
  <template #footer>
    <BaseButton variant="secondary" @click="open = false">Annuler</BaseButton>
    <BaseButton variant="primary" :loading="saving" @click="save">Enregistrer</BaseButton>
  </template>
</Modal>
```

---

## `BaseButton.vue`

Bouton de base avec variantes visuelles et états `loading` / `disabled`.
En `loading`, un spinner remplace l'icône et le bouton est automatiquement
désactivé (anti double-soumission).

### Props

| Prop       | Type    | Défaut      | Description |
|------------|---------|-------------|-------------|
| `variant`  | String  | `'primary'` | `primary` \| `secondary` \| `danger` \| `ghost`. |
| `loading`  | Boolean | `false`     | Affiche le spinner et désactive le bouton. |
| `disabled` | Boolean | `false`     | Désactive le bouton. |
| `type`     | String  | `'button'`  | `button` \| `submit` \| `reset` (lié explicitement, jamais via `$attrs`). |

### Slots

| Slot     | Rôle |
|----------|------|
| (défaut) | Libellé du bouton. |
| `icon`   | Icône affichée avant le libellé (masquée pendant `loading`). |

### `$attrs`

`inheritAttrs: false` : les écouteurs natifs (`@click`), `data-*`, `aria-*`
traversent jusqu'au `<button>`.

### Exemple

```vue
<BaseButton variant="danger" :loading="deleting" @click="remove">
  <template #icon><IconTrash /></template>
  Supprimer
</BaseButton>
```

---

## `ChampFormulaire.vue` (#780)

Un champ de formulaire : libellé, aide, règle, compteur et erreur, tous reliés à
la saisie (`for`, `aria-describedby`, `aria-invalid`). La saisie (input,
textarea, select) reste celle de l'écran : la fente par défaut reçoit
`{ id, decritPar, invalide }`.

| Prop | Rôle |
|---|---|
| `etiquette` (requise) | le libellé |
| `id` | l'id de la saisie ; forgé s'il manque |
| `aide` | une phrase sous le libellé |
| `regle` | la règle connue avant l'envoi (« 10 caractères au moins ») |
| `compteur` | le compte affiché à côté de la règle, calculé par l'écran |
| `erreur` | l'erreur du champ, affichée SOUS la saisie |

Les descriptions portent les ids `${id}-aide`, `${id}-regle` et `${id}-erreur`.
Un bouton inactif renvoie à la règle qui le retient par `aria-describedby`.

Une saisie `aria-invalid="true"` prend une bordure et un anneau de focus au jeton
`--error-text` (#817), dans les deux thèmes : l'écran n'a rien à styliser.
`--error-border` est trop pâle en clair pour le bord d'un composant (environ
1,9:1, sous le 3:1 de WCAG 1.4.11).

```vue
<ChampFormulaire :id="ids.motif" etiquette="Motif du refus" :regle="REGLE" :compteur="compte" :erreur="erreurs.motif">
  <template #default="{ id, decritPar, invalide }">
    <textarea :id="id" v-model="motif" :aria-describedby="decritPar" :aria-invalid="invalide ? 'true' : 'false'" />
  </template>
</ChampFormulaire>
```

---

## Le message se lit là où l'action a lieu (#780)

Remarques n° 3, 5 et 6 du test de bout en bout du 12/12 : un refus, une
formation et une période ont échoué ou réussi **sans que l'utilisateur le voie**.
Le message était écrit dans un bandeau en haut de la page, hors de vue du
formulaire. Chaque formulaire suit donc ces quatre règles.

- **R1. Prévenir avant d'envoyer.** Une règle connue (longueur, ordre des dates)
  est affichée sous le champ (`regle`). Tant qu'elle n'est pas tenue, le bouton
  reste `aria-disabled` et renvoie à la règle par `aria-describedby`, et aucun
  appel ne part. La garde vit dans le composable, pas seulement dans la vue.
- **R2. L'erreur d'un champ s'écrit sous ce champ** (`erreur`). Les erreurs du
  serveur se rangent avec `repartirErreurs` (`src/utils/erreursDuServeur.js`).
  Ce qui n'est d'aucun champ va dans l'alerte du conteneur de l'action : la
  fenêtre, la carte (#781), ou la zone `message` de `FormPage`. Jamais dans un
  bandeau de page.
- **R3. Le succès se dit là où le focus continue**, dans une région
  `role="status"` présente dès le montage. Le message nomme l'objet
  (« Demande de « X » refusée. ») et s'efface au geste suivant.
- **R4. Le serveur reste l'autorité.** La prévention ne remplace pas son 422,
  qui s'affiche selon R2. Une règle se compte comme le serveur la comptera :
  `longueurCommeLeServeur` (`src/utils/texteCommeLeServeur.js`) élague comme
  `Str::trim` et compte en caractères comme `mb_strlen`.

Écrans qui les suivent :
- le refus d'une demande d'ouverture (#780) : le motif ;
- la validation d'une demande (#781) : l'identifiant de l'école et l'alerte de
  sa carte. L'encadré qui suit dit l'état réel de l'envoi du lien, dans une
  région `role="status"` placée sous son titre, où va le focus.

---

## Tests

`tests/unit/Modal.test.js` et `tests/unit/BaseButton.test.js`
(`@vue/test-utils` + Vitest) : slots, événements, états, `size`, Teleport,
classes internes, traversée `$attrs`. `tests/unit/ChampFormulaire780.test.js` :
liaisons de la saisie, ordre de lecture, région d'erreur présente dès le
montage. Lancer : `npm run test`.

---

## Règles d'usage

Ne pas copier-coller une modale ni réintroduire un overlay inline
(`modal-overlay`, `modal-backdrop`, `fixed inset-0 ... bg-opacity-50`) pour un
nouveau besoin standard. Utiliser `Modal.vue` avec ses slots
`header` / défaut / `footer`, puis composer les actions avec `BaseButton.vue`.

Un composant de base reste présentationnel : pas de store, pas d'appel API, pas
de logique métier. Pour envelopper un élément natif, utiliser
`inheritAttrs: false` et transmettre les attributs au bon élément interne avec
`v-bind="$attrs"` au lieu de redéclarer tous les attributs natifs en props.

Sources Vue : slots (`vuejs.org/guide/components/slots.html`), fallthrough
attributes (`vuejs.org/guide/components/attrs.html`), composables et
réutilisation (`vuejs.org/guide/reusability/composables.html`), convention des
base components (`vuejs.org/style-guide/`).

## Dette tracée

`#25-FE-1` : soldé côté frontend. Les modales standard et les anciennes modales
spécialisées (`GlobalSearch`, `Participants`, `Jitsi`, `TipTap`, quiz,
création forum) passent par `Modal.vue`. Les variantes visuelles passent par les
props de classes internes au lieu de recréer un overlay complet.

La scène Jitsi plein écran est maintenant portée par le flux visio/Jitsi dédié,
pas par une modale interactive : elle reste hors dette `#25-FE-1`.

`#25-FE-2` : ne pas créer `BaseCard` ou `BaseInput` avant un besoin répété et
concret. `BaseButton` pose le pattern actuel ; les autres composants de base se
créent au moment où ils retirent une vraie duplication. `ChampFormulaire` (#780)
est né ainsi : le même trio libellé, aide et erreur reliée était réécrit dans
`admin/CompteChamp.vue`, `PeriodeModification.vue`, `ClasseCreation.vue` et
`MatiereCreation.vue`. Leur migration, avec celle des 8 composables qui recopient
la répartition des erreurs du serveur, est la dette `#808`.
