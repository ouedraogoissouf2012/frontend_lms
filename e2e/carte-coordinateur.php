<?php

// #947 — monte, dans la base de l'E2E, les deux séances que lit la carte du coordinateur (« Séances & Visio »,
// /coordinateur/seances). Une classe neuve, la matière de la séance modèle, et deux éligibles du couple (#871) :
// - le formateur du couple (`classe_matiere.enseignant_id`), l'enseignant du jeu, compte ACTIVÉ (constaté, jamais forcé) ;
// - un enseignant DÉDIÉ, compte EN ATTENTE d'activation (lms#1883), affecté par une ligne de la grille EN VIGUEUR.
// Deux TP sans visio : A, dont l'enseignant en attente est responsable, demain ; et le contrôle B, dont le formateur est
// responsable, après-demain. Le parcours choisit l'enseignant en attente pour B par « Modifier » (#964), puis rend B au
// formateur : les créneaux sont pris LIBRES pour les deux (aucune de leurs séances à moins de 3 h : 2 h de durée
// supposée, 1 h de marge ; la première heure libre de 6 h à 20 h), et A et B sont deux jours distincts.
//
// Si une Période de formation est « en cours », la classe s'y rattache (#707). Rejoué sur la même base, le compte dédié
// est repris (par adresse) et remis en attente ; la classe et les séances sont neuves.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Classe;
use App\Models\EmploiDuTemps;
use App\Models\Institution;
use App\Models\LigneEmploiDuTemps;
use App\Models\Matiere;
use App\Models\Seance;
use App\Models\TrainingSession;
use App\Models\User;
use App\Services\Seances\ResponsableDeSeance;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[carte-coordinateur] usage : php carte-coordinateur.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[carte-coordinateur] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$admin = $ecole instanceof Institution ? User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $jeu['comptes']['admin'] ?? '')->first() : null;
if (! $ecole instanceof Institution || ! $admin instanceof User) {
    fwrite(STDERR, "[carte-coordinateur] école ou admin introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$formateurId = $modele instanceof Seance ? ResponsableDeSeance::idDe($modele) : null;
$formateur = $formateurId === null ? null : User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->find($formateurId);
$matiere = $modele instanceof Seance ? Matiere::query()->withoutGlobalScopes()->find($modele->matiere_id) : null;
if (! $formateur instanceof User || ! $formateur->isTeacher() || ! $matiere instanceof Matiere) {
    fwrite(STDERR, "[carte-coordinateur] séance modèle sans enseignant responsable ni matière locale dans le jeu\n");
    exit(1);
}
// Le contrôle n'a de sens que sur un compte ACTIVÉ : on le constate, on ne le force pas.
if ($formateur->activation_en_attente !== false) {
    fwrite(STDERR, "[carte-coordinateur] le formateur du jeu n'est pas un compte activé : contrôle impossible\n");
    exit(1);
}

$email = 'enseignant.attente.e2e947@exemple.invalid';
$enAttente = User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $email)->first()
    ?? User::factory()->create([
        'institution_id' => $ecole->id, 'role' => 'enseignant', 'email' => $email, 'name' => 'Enseignant en attente carte E2E',
        'klassci_token' => null, 'klassci_id' => null, 'klassci_enseignant_id' => null,
    ]);
$enAttente->forceFill(['activation_en_attente' => true])->save();

$periode = TrainingSession::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('en_cours', true)->first();
$classe = Classe::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id,
    'libelle' => 'Classe carte coordinateur E2E',
    'code' => 'E2E-CARTE-947-'.now()->format('His'),
    'effectif' => 20,
    'training_session_id' => $periode?->id,
]);
DB::table('classe_matiere')->insert([
    'institution_id' => $ecole->id, 'classe_id' => $classe->id, 'matiere_id' => $matiere->id,
    'enseignant_id' => $formateur->id, 'created_at' => now(), 'updated_at' => now(),
]);
$grille = EmploiDuTemps::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id, 'classe_id' => $classe->id, 'titre' => 'Grille carte coordinateur E2E',
    'du' => now()->subDays(7)->toDateString(), 'au' => now()->addDays(30)->toDateString(), 'en_vigueur' => true,
]);
LigneEmploiDuTemps::query()->create([
    'emploi_du_temps_id' => $grille->id, 'jour' => 1, 'debut' => '08:00', 'fin' => '09:00',
    'matiere_id' => $matiere->id, 'enseignant_id' => $enAttente->id, 'type_seance' => 'cours',
]);

// Un créneau est libre si aucun des deux éligibles n'anime une séance à moins de 3 h (fin estimée comprise).
$libre = static function (Carbon $debut) use ($ecole, $formateur, $enAttente): bool {
    return ! Seance::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)
        ->where(static fn ($q) => $q->whereIn('responsable_id', [$formateur->id, $enAttente->id])
            ->orWhere(static fn ($sans) => $sans->whereNull('responsable_id')->whereIn('created_by', [$formateur->id, $enAttente->id])))
        ->whereBetween('date_seance', [$debut->copy()->subHours(3), $debut->copy()->addHours(3)])
        ->exists();
};
// Le premier créneau libre à partir du jour +$apresJour, sur CINQ jours (6 h à 20 h). Les pas précédents créent des
// séances pour le formateur à « maintenant + 24 h » : selon l'heure du run (17:49Z, run 53328230337), elles pouvaient
// occuper toute la plage du seul jour +1, et le jeu échouait. Rend [le début, le jour retenu].
$creneauLibre = static function (int $apresJour) use ($libre): array {
    foreach (range($apresJour, $apresJour + 4) as $jour) {
        foreach (range(6, 20) as $heure) {
            $debut = now()->addDays($jour)->startOfDay()->setTime($heure, 0);
            if ($libre($debut)) {
                return [$debut, $jour];
            }
        }
    }
    fwrite(STDERR, "[carte-coordinateur] aucun créneau libre du jour +{$apresJour} au jour +".($apresJour + 4)."\n");
    exit(1);
};

$tp = static function (string $titre, User $responsable, Carbon $debut) use ($modele, $matiere, $classe, $admin): Seance {
    $copie = $modele->replicate();
    $copie->forceFill([
        'titre' => $titre, 'type_seance' => 'tp', 'classe_id' => $classe->id, 'classe_nom' => null,
        'matiere_id' => $matiere->id, 'responsable_id' => $responsable->id, 'created_by' => $admin->id,
        'date_seance' => $debut, 'fin_seance' => null, 'visio_enabled' => false, 'visio_active' => false,
        'visio_status' => null, 'visio_room_id' => null, 'visio_started_at' => null, 'visio_ended_at' => null,
        'presences_consignees_at' => null,
    ])->save();

    return $copie;
};
// A et B restent deux jours DISTINCTS : B est cherché à partir du lendemain de A.
[$debutA, $jourA] = $creneauLibre(1);
$attente = $tp('TP carte responsable en attente E2E', $enAttente, $debutA);
[$debutB] = $creneauLibre($jourA + 1);
$controle = $tp('TP carte responsable active E2E', $formateur, $debutB);

$sortie = [
    'classe' => $classe->id,
    'classe_libelle' => $classe->libelle,
    'periode' => $periode?->id,
    'attente' => ['id' => $attente->id, 'titre' => $attente->titre, 'enseignant' => ['id' => $enAttente->id, 'nom' => $enAttente->name]],
    'controle' => ['id' => $controle->id, 'titre' => $controle->titre, 'enseignant' => ['id' => $formateur->id, 'nom' => $formateur->name]],
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
fwrite(STDOUT, '[carte-coordinateur] séances montées : '.json_encode($sortie, JSON_UNESCAPED_UNICODE)."\n");
