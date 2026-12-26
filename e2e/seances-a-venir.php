<?php

// #871 — monte, dans la base de l'E2E, l'école du 22/12 : une Période de formation « en cours » (publiée), une classe
// qui s'y rattache, et DEUX séances de cette classe pour DEMAIN, comme le TP de la recette :
// - « TP a venir E2E » (Travaux pratiques, 10 h), sans visio : elle doit paraître sur « Séances » ;
// - « Visio a venir E2E » (Cours magistral, 14 h), visio PROGRAMMÉE : elle doit paraître sur « Visioconférences ».
// Le parcours (e2e/parcours-seances-a-venir.mjs) les cherche comme la gestion les cherche.
//
// La marque « en cours » est unique par école : si une Période l'a déjà, elle est reprise telle quelle. Sinon la
// Période créée ici la porte, et `defaire` la retire après le parcours (les pas suivants retrouvent l'école sans
// Période en cours, comme avant ce pas).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json> [defaire]

use App\Models\Classe;
use App\Models\Institution;
use App\Models\Program;
use App\Models\Seance;
use App\Models\TrainingSession;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie, $mode] = array_pad($argv, 5, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[seances-a-venir] usage : php seances-a-venir.php <back> <jeu.json> <sortie.json> [defaire]\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[seances-a-venir] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[seances-a-venir] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

if ($mode === 'defaire') {
    $monte = is_file($fichierSortie) ? json_decode((string) file_get_contents($fichierSortie), true) : null;
    if (is_array($monte) && ($monte['periode_marquee'] ?? false) === true) {
        TrainingSession::query()->withoutGlobalScopes()->whereKey($monte['periode'] ?? 0)->update(['en_cours' => null]);
        fwrite(STDOUT, "[seances-a-venir] marque « en cours » retirée de la Période {$monte['periode']}\n");
    }
    exit(0);
}

$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
if (! $modele instanceof Seance) {
    fwrite(STDERR, "[seances-a-venir] séance modèle introuvable dans le jeu\n");
    exit(1);
}

$periode = TrainingSession::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('en_cours', true)->first();
$marquee = false;
if (! $periode instanceof TrainingSession) {
    $programme = Program::query()->withoutGlobalScopes()->create(['institution_id' => $ecole->id, 'titre' => 'Formation seances a venir E2E']);
    $periode = TrainingSession::query()->withoutGlobalScopes()->create([
        'institution_id' => $ecole->id,
        'program_id' => $programme->id,
        'libelle' => 'ANNEE E2E',
        'status' => 'publiee',
        'starts_on' => now()->subMonth()->toDateString(),
        'ends_on' => now()->addMonths(6)->toDateString(),
    ]);
    $periode->forceFill(['en_cours' => true])->save();
    $marquee = true;
}

$classe = Classe::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id,
    'libelle' => 'Programmation A E2E',
    'code' => 'E2E-PROGA',
    'effectif' => 30,
    'training_session_id' => $periode->id,
]);

$demain = now()->addDay()->startOfDay();
$seances = [];
foreach ([
    'tp' => ['titre' => 'TP a venir E2E', 'type_seance' => 'tp', 'heure' => 10, 'visio' => false],
    'visio' => ['titre' => 'Visio a venir E2E', 'type_seance' => 'cm', 'heure' => 14, 'visio' => true],
] as $cle => $s) {
    $debut = $demain->copy()->setTime($s['heure'], 0);
    $seance = $modele->replicate();
    $seance->forceFill([
        'titre' => $s['titre'],
        'type_seance' => $s['type_seance'],
        'classe_id' => $classe->id,
        'date_seance' => $debut,
        'fin_seance' => null,
        'visio_enabled' => $s['visio'],
        'visio_active' => false,
        'visio_status' => $s['visio'] ? 'programmee' : null,
        'visio_room_id' => null,
        'visio_started_at' => null,
        'visio_ended_at' => null,
        'presences_consignees_at' => null,
    ])->save();
    if ($s['visio']) {
        $seance->forceFill(['visio_room_id' => 'lms_e2e_seances_a_venir_'.$seance->id])->save();
    }
    $seances[$cle] = ['id' => $seance->id, 'titre' => $s['titre'], 'debut' => $debut->format('Y-m-d H:i')];
}

$sortie = [
    'periode' => $periode->id,
    'periode_libelle' => $periode->libelle,
    'periode_marquee' => $marquee,
    'classe' => $classe->id,
    'seances' => $seances,
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[seances-a-venir] école du 22/12 montée : '.json_encode($sortie)."\n");
