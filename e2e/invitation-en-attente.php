<?php

// #871-d — monte, dans la base de l'E2E, la séance de la recette du 22/12 (VIS04, p. 24) : un enseignant DÉDIÉ dont le
// compte attend son activation (`activation_en_attente`, lms#1883), responsable d'un TP pour DEMAIN à 10 h dans une
// classe neuve ; et, contrôle négatif dans la même classe, un TP à 14 h dont le responsable est le formateur du jeu,
// compte ACTIVÉ (vérifié, jamais forcé). Aucune visio. Le parcours (e2e/parcours-invitation-en-attente.mjs) lit les
// deux cartes de « Séances », de la fiche de la classe, et la fiche de chaque séance ; la confirmation « Programmer en
// visio » du premier TP est annulée : rien n'est écrit.
//
// Si une Période de formation est « en cours », la classe s'y rattache : l'écran Séances la choisit par défaut (#707).
// Rejoué sur la même base, le compte dédié est repris (par adresse) et remis en attente.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Classe;
use App\Models\Institution;
use App\Models\Seance;
use App\Models\TrainingSession;
use App\Models\User;
use App\Services\Seances\ResponsableDeSeance;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[invitation-en-attente] usage : php invitation-en-attente.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[invitation-en-attente] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[invitation-en-attente] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$formateurId = $modele instanceof Seance ? ResponsableDeSeance::idDe($modele) : null;
$formateur = $formateurId === null ? null : User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->find($formateurId);
if (! $formateur instanceof User || ! $formateur->isTeacher()) {
    fwrite(STDERR, "[invitation-en-attente] séance modèle sans enseignant responsable dans le jeu\n");
    exit(1);
}
// Le contrôle négatif n'a de sens que sur un compte ACTIVÉ : on le constate, on ne le force pas.
if ($formateur->activation_en_attente !== false) {
    fwrite(STDERR, "[invitation-en-attente] le formateur du jeu n'est pas un compte activé : contrôle négatif impossible\n");
    exit(1);
}

$email = 'enseignant.attente.e2e871d@exemple.invalid';
$enAttente = User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $email)->first()
    ?? User::factory()->create([
        'institution_id' => $ecole->id, 'role' => 'enseignant', 'email' => $email, 'name' => 'Enseignant en attente E2E',
        'klassci_token' => null, 'klassci_id' => null, 'klassci_enseignant_id' => null,
    ]);
$enAttente->forceFill(['activation_en_attente' => true])->save();

$periode = TrainingSession::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('en_cours', true)->first();
$classe = Classe::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id,
    'libelle' => 'Classe invitation E2E',
    'code' => 'E2E-INVIT-871D-'.now()->format('His'),
    'effectif' => 20,
    'training_session_id' => $periode?->id,
]);

$tp = static function (string $titre, User $responsable, int $heure) use ($modele, $classe): Seance {
    $seance = $modele->replicate();
    $seance->forceFill([
        'titre' => $titre,
        'type_seance' => 'tp',
        'classe_id' => $classe->id,
        'classe_nom' => null,
        'responsable_id' => $responsable->id,
        'date_seance' => now()->addDay()->startOfDay()->setTime($heure, 0),
        'fin_seance' => null,
        'visio_enabled' => false,
        'visio_active' => false,
        'visio_status' => null,
        'visio_room_id' => null,
        'visio_started_at' => null,
        'visio_ended_at' => null,
        'presences_consignees_at' => null,
    ])->save();

    return $seance;
};
$attente = $tp('TP invitation en attente E2E', $enAttente, 10);
$controle = $tp('TP responsable active E2E', $formateur, 14);

$sortie = [
    'classe' => $classe->id,
    'classe_libelle' => $classe->libelle,
    'periode' => $periode?->id,
    'enseignant' => $enAttente->name,
    'controle_enseignant' => $formateur->name,
    'attente' => ['id' => $attente->id, 'titre' => $attente->titre],
    'controle' => ['id' => $controle->id, 'titre' => $controle->titre],
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[invitation-en-attente] séances de la recette montées : '.json_encode($sortie)."\n");
