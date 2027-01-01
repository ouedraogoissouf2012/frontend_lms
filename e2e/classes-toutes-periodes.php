<?php

// #921-a (décision du user du 25/12, corps de #921) — monte, dans la base de l'E2E, ce qu'il faut pour voir le défaut
// du filtre « Période de formation » de l'écran « Classes » : une Période « en cours » dans l'école du jeu, une classe
// qui s'y rattache, et une classe SANS période. Le parcours (e2e/parcours-classes-toutes-periodes.mjs) les cherche à
// l'écran par leur libellé, lu dans la sortie de ce fichier.
//
// La marque « en cours » est unique par école : si une Période l'a déjà, elle est reprise telle quelle. Sinon la
// Période créée ici la porte, et `defaire` la retire après le parcours (modèle de e2e/seances-a-venir.php).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json> [defaire]

use App\Models\Classe;
use App\Models\Institution;
use App\Models\Program;
use App\Models\TrainingSession;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie, $mode] = array_pad($argv, 5, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[classes-toutes-periodes] usage : php classes-toutes-periodes.php <back> <jeu.json> <sortie.json> [defaire]\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[classes-toutes-periodes] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[classes-toutes-periodes] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

if ($mode === 'defaire') {
    $monte = is_file($fichierSortie) ? json_decode((string) file_get_contents($fichierSortie), true) : null;
    if (is_array($monte) && ($monte['periode_marquee'] ?? false) === true) {
        TrainingSession::query()->withoutGlobalScopes()->whereKey($monte['periode'] ?? 0)->update(['en_cours' => null]);
        fwrite(STDOUT, "[classes-toutes-periodes] marque « en cours » retirée de la Période {$monte['periode']}\n");
    }
    exit(0);
}

$periode = TrainingSession::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('en_cours', true)->first();
$marquee = false;
if (! $periode instanceof TrainingSession) {
    $programme = Program::query()->withoutGlobalScopes()->create(['institution_id' => $ecole->id, 'titre' => 'Formation classes 921 E2E']);
    $periode = TrainingSession::query()->withoutGlobalScopes()->create([
        'institution_id' => $ecole->id,
        'program_id' => $programme->id,
        'libelle' => 'ANNEE 921 E2E',
        'status' => 'publiee',
        'starts_on' => now()->subMonth()->toDateString(),
        'ends_on' => now()->addMonths(6)->toDateString(),
    ]);
    $periode->forceFill(['en_cours' => true])->save();
    $marquee = true;
}

$classes = [];
foreach ([
    'sans_periode' => ['libelle' => 'Sans periode 921 E2E', 'code' => 'E2E-921-SANS', 'training_session_id' => null],
    'de_la_periode' => ['libelle' => 'Periode en cours 921 E2E', 'code' => 'E2E-921-COURS', 'training_session_id' => $periode->id],
] as $cle => $c) {
    $classe = Classe::query()->withoutGlobalScopes()->create([
        'institution_id' => $ecole->id,
        'libelle' => $c['libelle'],
        'code' => $c['code'],
        'effectif' => 20,
        'training_session_id' => $c['training_session_id'],
    ]);
    $classes[$cle] = ['id' => $classe->id, 'libelle' => $c['libelle']];
}

$sortie = [
    'periode' => $periode->id,
    'periode_libelle' => $periode->libelle,
    'periode_marquee' => $marquee,
    'classes' => $classes,
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[classes-toutes-periodes] classes montées : '.json_encode($sortie)."\n");
