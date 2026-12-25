<?php

// #887 — monte, dans la base de l'E2E, UNE séance de l'enseignant 1 dont la visio est PROGRAMMÉE et démarrable (début
// dans 11 minutes : la fenêtre s'ouvre 15 min avant ; 37 min, une plage qu'aucun autre jeu n'a). Le parcours
// (e2e/parcours-contraste-demarrer.mjs) coupe le démarrage (`start-visio`) : la séance reste programmée.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[contraste-demarrer] usage : php contraste-demarrer.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[contraste-demarrer] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$enseignant = User::query()->where('email', $jeu['comptes']['enseignant'] ?? '')->first();
if (! $ecole instanceof Institution || ! $modele instanceof Seance || ! $enseignant instanceof User) {
    fwrite(STDERR, "[contraste-demarrer] école, séance modèle ou enseignant introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$debut = now()->addMinutes(11)->startOfMinute();
$fin = $debut->copy()->addMinutes(37);
$seance = $modele->replicate();
$seance->forceFill([
    'titre' => 'Contraste demarrer E2E',
    'date_seance' => $debut,
    'fin_seance' => $fin,
    'visio_enabled' => true,
    'visio_active' => false,
    'visio_status' => 'programmee',
    'visio_started_at' => null,
    'visio_ended_at' => null,
    'presences_consignees_at' => null,
])->save();
$seance->forceFill(['visio_room_id' => 'lms_e2e_contraste_demarrer_'.$seance->id])->save();

$sortie = ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[contraste-demarrer] séance montée : '.json_encode($sortie)."\n");
