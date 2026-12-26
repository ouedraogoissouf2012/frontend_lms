<?php

// #869 (recette du 22/12, ENS01 à ENS08) — monte, dans la base de l'E2E, ce que la recette avait sous les yeux pour
// affecter un enseignant : DEUX classes et DEUX matières de l'école LMS, à elles seules (aucune affectation), pour que
// le parcours (e2e/parcours-affectations-enseignant.mjs) y écrive les trois associations de la page 21 sans toucher
// aux affectations du jeu (ens1, ens2) :
// - Développement web en BTS 1A et en BTS 1B ;
// - Bases de données en BTS 1B seulement.
// La matière passe par le service du produit (`LocalMatiereCreator`, celui de `POST /matieres`) ; la classe est écrite
// comme dans e2e/seances-a-venir.php. Rejoué sur la même base, le jeu reprend ce qui existe (par code).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Classe;
use App\Models\Institution;
use App\Models\Matiere;
use App\Services\Catalogue\LocalMatiereCreator;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[affectations-enseignant] usage : php affectations-enseignant.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[affectations-enseignant] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[affectations-enseignant] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$classes = [];
foreach (['a' => ['BTS 1A E2E 869', 'E2E-869-1A'], 'b' => ['BTS 1B E2E 869', 'E2E-869-1B']] as $cle => [$libelle, $code]) {
    $classe = Classe::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('code', $code)->first()
        ?? Classe::query()->withoutGlobalScopes()->create(['institution_id' => $ecole->id, 'libelle' => $libelle, 'code' => $code, 'effectif' => 30]);
    $classes[$cle] = ['id' => $classe->id, 'libelle' => $classe->libelle];
}

$matieres = [];
foreach (['web' => ['Developpement web E2E 869', 'E2E-869-WEB'], 'bdd' => ['Bases de donnees E2E 869', 'E2E-869-BDD']] as $cle => [$libelle, $code]) {
    $matiere = Matiere::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('code', $code)->first()
        ?? app(LocalMatiereCreator::class)->creer(['libelle' => $libelle, 'code' => $code, 'coefficient' => 2]);
    $matieres[$cle] = ['id' => $matiere->id, 'libelle' => $matiere->libelle];
}

$sortie = ['classes' => $classes, 'matieres' => $matieres];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[affectations-enseignant] préparé : '.json_encode($sortie)."\n");
