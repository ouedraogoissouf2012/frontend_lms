<?php

// #861 (remarque n° 10 du test 2) — monte, dans la base de l'E2E, LA séance du jour de l'emploi du temps : une séance
// de l'enseignant 1, dans la classe de l'apprenant 1, visio PROGRAMMÉE et démarrable (début dans 4 minutes : la fenêtre
// s'ouvre 15 min avant). Le parcours la démarre par le produit (l'enseignant, depuis SA fiche), puis l'apprenant la
// rejoint depuis son emploi du temps.
//
// L'agenda montre « matière - classe » ; sa plage « HH:MM - HH:MM » la désigne (début choisi à une minute qu'aucune
// autre séance du jeu n'occupe, même convention que visio-sans-defiler.php).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[emploi-du-temps-telephone] usage : php emploi-du-temps-telephone.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[emploi-du-temps-telephone] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
if (! $ecole instanceof Institution || ! $modele instanceof Seance) {
    fwrite(STDERR, "[emploi-du-temps-telephone] école ou séance modèle introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$debut = now()->addMinutes(4)->startOfMinute();
$fin = $debut->copy()->addMinutes(43);
$seance = $modele->replicate();
$seance->forceFill([
    'titre' => 'Emploi du temps telephone E2E',
    'date_seance' => $debut,
    'fin_seance' => $fin,
    'visio_enabled' => true,
    'visio_active' => false,
    'visio_status' => 'programmee',
    'visio_started_at' => null,
    'visio_ended_at' => null,
    'presences_consignees_at' => null,
])->save();
$seance->forceFill(['visio_room_id' => 'lms_e2e_emploi_du_temps_'.$seance->id])->save();

$sortie = ['id' => $seance->id, 'debut' => $debut->format('H:i'), 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[emploi-du-temps-telephone] séance montée : '.json_encode($sortie)."\n");
