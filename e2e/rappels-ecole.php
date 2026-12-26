<?php

// lms_backend#1936 (R4) — vérifie, dans la base de l'E2E, le DÉPART du parcours e2e/parcours-rappels-ecole.mjs : les
// deux écoles du jeu (l'école LMS et l'école KLASSCI) n'ont encore réglé ni leurs rappels de séance ni leur fuseau,
// et le serveur leur rend le défaut de la maquette (la veille et 15 min avant, GMT). Sinon le parcours ne prouverait
// pas que c'est l'admin, par l'écran, qui les change ; ni que le réglage d'une école est sans effet sur l'autre.
//
// Rien n'est écrit ici : les réglages sont lus par les seuls lecteurs du produit (ReglagesDesRappels, FuseauDeLEcole).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <jeu-klassci.json> <fichier de sortie json>

use App\Models\Institution;
use App\Services\Ecole\FuseauDeLEcole;
use App\Services\Rappels\ReglagesDesRappels;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierJeuKlassci, $fichierSortie] = array_pad($argv, 5, null);
foreach ([$fichierJeu, $fichierJeuKlassci] as $fichier) {
    if (! is_string($fichier) || ! is_file($fichier)) {
        fwrite(STDERR, "[rappels-ecole] usage : php rappels-ecole.php <back> <jeu.json> <jeu-klassci.json> <sortie.json>\n");
        exit(1);
    }
}
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[rappels-ecole] usage : php rappels-ecole.php <back> <jeu.json> <jeu-klassci.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[rappels-ecole] REFUS : APP_ENV=production\n");
    exit(1);
}

$DEFAUT = [
    'actifs' => true, 'premier_rappel_minutes' => 1440, 'second_rappel_minutes' => 15,
    'apprenants' => true, 'enseignant' => true, 'facultatives' => true,
];

$depart = [];
foreach (['lms' => $fichierJeu, 'klassci' => $fichierJeuKlassci] as $volet => $fichier) {
    $jeu = json_decode((string) file_get_contents($fichier), true);
    $ecole = Institution::query()->where('slug', is_array($jeu) ? ($jeu['slug'] ?? '') : '')->first();
    if (! $ecole instanceof Institution) {
        fwrite(STDERR, "[rappels-ecole] école {$volet} introuvable dans le jeu\n");
        exit(1);
    }
    $settings = is_array($ecole->settings) ? $ecole->settings : [];
    $rappels = ReglagesDesRappels::deLEcole($ecole->id)->enTableau();
    $zone = FuseauDeLEcole::deLEcole($ecole->id)->enTableau()['zone'] ?? null;
    if (array_key_exists('rappels', $settings) || array_key_exists('fuseau', $settings)) {
        fwrite(STDERR, "[rappels-ecole] l'école {$volet} a déjà des réglages de rappel ou de fuseau au départ\n");
        exit(1);
    }
    if ($rappels !== $DEFAUT || $zone !== 'Africa/Abidjan') {
        fwrite(STDERR, "[rappels-ecole] l'école {$volet} ne lit pas le défaut de la maquette au départ\n");
        exit(1);
    }
    $depart[$volet] = ['ecole' => $ecole->id, 'rappels' => $rappels, 'zone' => $zone];
}

file_put_contents($fichierSortie, json_encode(['depart' => $depart], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
fwrite(STDOUT, "[rappels-ecole] départ vérifié : les deux écoles lisent le défaut (la veille, 15 min avant, GMT)\n");
