<?php

// #870 (recette du 22/12, ENS09 à ENS12) — monte, dans la base de l'E2E, DEUX classes de l'école LMS sans aucune matière
// (une par taille d'écran), pour que le parcours (e2e/parcours-onglet-matieres.mjs) lise l'onglet Matières d'une classe
// vide, y ajoute une matière par « Ajouter des matières », puis la retire, sans toucher aux classes du jeu. La classe
// écrite comme dans e2e/seances-a-venir.php. Rejoué sur la même base, le jeu reprend ce qui existe (par code).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Classe;
use App\Models\Institution;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[onglet-matieres] usage : php onglet-matieres.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[onglet-matieres] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[onglet-matieres] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$vides = [];
foreach (['grand' => ['Classe vide E2E 870 A', 'E2E-870-A'], 'telephone' => ['Classe vide E2E 870 B', 'E2E-870-B']] as $taille => [$libelle, $code]) {
    $classe = Classe::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('code', $code)->first()
        ?? Classe::query()->withoutGlobalScopes()->create(['institution_id' => $ecole->id, 'libelle' => $libelle, 'code' => $code, 'effectif' => 30]);
    $vides[$taille] = ['id' => $classe->id, 'libelle' => $classe->libelle];
}

$sortie = ['vides' => $vides];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[onglet-matieres] préparé : '.json_encode($sortie)."\n");
