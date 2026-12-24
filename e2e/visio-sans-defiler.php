<?php

// #857 (remarque n° 7 du test 2) — monte, dans la base de l'E2E, quatre séances de l'enseignant 1 dont la visio est
// PROGRAMMÉE et démarrable (début dans quelques minutes : la fenêtre s'ouvre 15 min avant), deux par taille d'écran :
// - « demarrer » : « Démarrer maintenant » y est cliqué pour de vrai (start puis join du produit) ; l'apprenant 1, de
//   la même classe, la rejoint ensuite par sa fiche de séance ;
// - « echec » : le démarrage est réel, seule l'entrée (`join`) est coupée par le parcours.
//
// Les plages horaires diffèrent toutes (début et fin) : la carte ne montre ni titre ni salle d'une séance locale, la
// plage « HH:MM - HH:MM » la désigne, avant comme après le front mesuré (même convention que reprise-visio.php).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[visio-sans-defiler] usage : php visio-sans-defiler.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[visio-sans-defiler] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$enseignant = User::query()->where('email', $jeu['comptes']['enseignant'] ?? '')->first();
if (! $ecole instanceof Institution || ! $modele instanceof Seance || ! $enseignant instanceof User) {
    fwrite(STDERR, "[visio-sans-defiler] école, séance modèle ou enseignant introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

/** Une séance du jeu (même classe, matière, auteur), visio programmée, début dans `$dans` minutes, 47 min. */
$monter = function (string $titre, int $dans) use ($modele): array {
    $debut = now()->addMinutes($dans)->startOfMinute();
    $fin = $debut->copy()->addMinutes(47);
    $seance = $modele->replicate();
    $seance->forceFill([
        'titre' => $titre,
        'date_seance' => $debut,
        'fin_seance' => $fin,
        'visio_enabled' => true,
        'visio_active' => false,
        'visio_status' => 'programmee',
        'visio_started_at' => null,
        'visio_ended_at' => null,
        'presences_consignees_at' => null,
    ])->save();
    $seance->forceFill(['visio_room_id' => 'lms_e2e_sans_defiler_'.$seance->id])->save();

    return ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
};

$sortie = [
    'grand' => ['demarrer' => $monter('Sans defiler grand E2E', 2), 'echec' => $monter('Sans defiler grand echec E2E', 3)],
    'telephone' => ['demarrer' => $monter('Sans defiler telephone E2E', 4), 'echec' => $monter('Sans defiler telephone echec E2E', 6)],
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[visio-sans-defiler] séances montées : '.json_encode($sortie)."\n");
