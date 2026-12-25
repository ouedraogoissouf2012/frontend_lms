<?php

// #883 — monte, dans la base de l'E2E, deux séances de l'enseignant 1 dont la visio est PROGRAMMÉE et démarrable
// (début dans 12 et 14 minutes : la fenêtre s'ouvre 15 min avant), une par taille d'écran. Le démarrage (`start-visio`)
// est réel ; seule l'entrée (`join`) est coupée par le parcours (e2e/parcours-refus-sous-le-bouton.mjs).
//
// Les heures de début diffèrent de celles des autres jeux (0 à 7 minutes) : au grand écran, l'événement du mois se
// désigne par son heure de début « HH:MM », au téléphone par sa plage « HH:MM - HH:MM ».
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[refus-sous-le-bouton] usage : php refus-sous-le-bouton.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[refus-sous-le-bouton] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$enseignant = User::query()->where('email', $jeu['comptes']['enseignant'] ?? '')->first();
if (! $ecole instanceof Institution || ! $modele instanceof Seance || ! $enseignant instanceof User) {
    fwrite(STDERR, "[refus-sous-le-bouton] école, séance modèle ou enseignant introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

/** Une séance du jeu (même classe, matière, auteur), visio programmée, début dans `$dans` minutes, 41 min. */
$monter = function (string $titre, int $dans) use ($modele): array {
    $debut = now()->addMinutes($dans)->startOfMinute();
    $fin = $debut->copy()->addMinutes(41);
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
    $seance->forceFill(['visio_room_id' => 'lms_e2e_refus_sous_le_bouton_'.$seance->id])->save();

    return ['id' => $seance->id, 'debut' => $debut->format('H:i'), 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
};

$sortie = [
    'grand' => $monter('Refus sous le bouton grand E2E', 12),
    'telephone' => $monter('Refus sous le bouton telephone E2E', 14),
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[refus-sous-le-bouton] séances montées : '.json_encode($sortie)."\n");
