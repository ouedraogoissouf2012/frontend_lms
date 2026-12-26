<?php

// #871-b — monte, dans la base de l'E2E, la classe de la recette du 22/12 : une classe dont le programme désigne un
// formateur pour la matière de la séance modèle (`classe_matiere.enseignant_id`, la règle de
// ResponsableDeSeance::pourLaCreation), sans grille hebdomadaire, et un TP pour DEMAIN à 10 h, sans visio, dont ce
// formateur est le responsable. Le parcours (e2e/parcours-fiche-et-visio.mjs) lit la fiche de la classe, le formulaire
// Nouvelle séance pour ce couple, et la confirmation « Programmer en visio » de ce TP (annulée : rien n'est écrit).
//
// Si une Période de formation est « en cours », la classe s'y rattache : l'écran Séances la choisit par défaut (#707).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Classe;
use App\Models\Institution;
use App\Models\Matiere;
use App\Models\Seance;
use App\Models\TrainingSession;
use App\Models\User;
use App\Services\Seances\ResponsableDeSeance;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[fiche-et-visio] usage : php fiche-et-visio.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[fiche-et-visio] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[fiche-et-visio] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$formateurId = $modele instanceof Seance ? ResponsableDeSeance::idDe($modele) : null;
$formateur = $formateurId === null ? null : User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->find($formateurId);
$matiere = $modele instanceof Seance ? Matiere::query()->withoutGlobalScopes()->find($modele->matiere_id) : null;
if (! $formateur instanceof User || ! $formateur->isTeacher() || ! $matiere instanceof Matiere) {
    fwrite(STDERR, "[fiche-et-visio] séance modèle sans enseignant responsable ni matière locale dans le jeu\n");
    exit(1);
}

$periode = TrainingSession::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('en_cours', true)->first();
$classe = Classe::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id,
    'libelle' => 'Classe fiche E2E',
    'code' => 'E2E-FICHE-871B',
    'effectif' => 25,
    'training_session_id' => $periode?->id,
]);
DB::table('classe_matiere')->insert([
    'institution_id' => $ecole->id,
    'classe_id' => $classe->id,
    'matiere_id' => $matiere->id,
    'enseignant_id' => $formateur->id,
    'created_at' => now(),
    'updated_at' => now(),
]);

$debut = now()->addDay()->startOfDay()->setTime(10, 0);
$tp = $modele->replicate();
$tp->forceFill([
    'titre' => 'TP fiche E2E',
    'type_seance' => 'tp',
    'classe_id' => $classe->id,
    'classe_nom' => null,
    'matiere_id' => $matiere->id,
    'responsable_id' => $formateur->id,
    'date_seance' => $debut,
    'fin_seance' => null,
    'visio_enabled' => false,
    'visio_active' => false,
    'visio_status' => null,
    'visio_room_id' => null,
    'visio_started_at' => null,
    'visio_ended_at' => null,
    'presences_consignees_at' => null,
])->save();

$sortie = [
    'classe' => $classe->id,
    'classe_libelle' => $classe->libelle,
    'matiere' => $matiere->id,
    'matiere_libelle' => $matiere->libelle,
    'enseignant' => $formateur->name,
    'periode' => $periode?->id,
    'seance' => ['id' => $tp->id, 'titre' => $tp->titre, 'debut' => $debut->format('Y-m-d H:i')],
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[fiche-et-visio] classe de la recette montée : '.json_encode($sortie)."\n");
