<?php

// #871 (lms_backend#1941, point 3) — monte, dans la base de l'E2E, le couple classe + matière où la gestion CHOISIT le
// responsable d'une séance. Une classe neuve, la matière de la séance modèle, et deux éligibles :
// - le formateur du couple (`classe_matiere.enseignant_id`), l'enseignant du jeu, compte ACTIVÉ : le responsable
//   PROPOSÉ (ResponsableDeSeance::pourLaCreation) ;
// - un enseignant DÉDIÉ, compte EN ATTENTE d'activation, affecté par une ligne de la grille EN VIGUEUR de la classe.
// Un troisième enseignant dédié n'est affecté à rien : le parcours le glisse dans une création pour lire le refus 422
// `responsable_non_eligible`. Un TP (S) dont le formateur est responsable, créé par l'admin (`created_by`), et, au même
// créneau, une séance SANS classe dont l'enseignant en attente est responsable : le choisir pour S rend le 409.
//
// Les créneaux sont pris LIBRES pour les deux éligibles (aucune de leurs séances à moins de 3 h : 2 h de durée
// supposée, 1 h de marge ; la première heure libre de 6 h à 20 h) : S demain, les
// créations du parcours les jours suivants, un créneau par compte et par taille.
// Si une Période de formation est « en cours », la classe s'y rattache : l'écran Séances la choisit par défaut (#707).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Classe;
use App\Models\EmploiDuTemps;
use App\Models\Institution;
use App\Models\LigneEmploiDuTemps;
use App\Models\Matiere;
use App\Models\Seance;
use App\Models\TrainingSession;
use App\Models\User;
use App\Services\Seances\ResponsableDeSeance;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[responsable-choisi] usage : php responsable-choisi.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[responsable-choisi] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$admin = $ecole instanceof Institution ? User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $jeu['comptes']['admin'] ?? '')->first() : null;
if (! $ecole instanceof Institution || ! $admin instanceof User) {
    fwrite(STDERR, "[responsable-choisi] école ou admin introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$formateurId = $modele instanceof Seance ? ResponsableDeSeance::idDe($modele) : null;
$formateur = $formateurId === null ? null : User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->find($formateurId);
$matiere = $modele instanceof Seance ? Matiere::query()->withoutGlobalScopes()->find($modele->matiere_id) : null;
if (! $formateur instanceof User || ! $formateur->isTeacher() || ! $matiere instanceof Matiere) {
    fwrite(STDERR, "[responsable-choisi] séance modèle sans enseignant responsable ni matière locale dans le jeu\n");
    exit(1);
}

$dedie = static function (string $email, string $nom, bool $enAttente) use ($ecole): User {
    $compte = User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $email)->first()
        ?? User::factory()->create([
            'institution_id' => $ecole->id, 'role' => 'enseignant', 'email' => $email, 'name' => $nom,
            'klassci_token' => null, 'klassci_id' => null, 'klassci_enseignant_id' => null,
        ]);
    $compte->forceFill(['activation_en_attente' => $enAttente])->save();

    return $compte;
};
$invite = $dedie('enseignant.invite.e2e871@exemple.invalid', 'Enseignant invité E2E', true);
$horsClasse = $dedie('enseignant.hors.e2e871@exemple.invalid', 'Enseignant hors classe E2E', false);

$periode = TrainingSession::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('en_cours', true)->first();
$classe = Classe::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id,
    'libelle' => 'Classe responsable E2E',
    'code' => 'E2E-RESP-871-'.now()->format('His'),
    'effectif' => 20,
    'training_session_id' => $periode?->id,
]);
DB::table('classe_matiere')->insert([
    'institution_id' => $ecole->id, 'classe_id' => $classe->id, 'matiere_id' => $matiere->id,
    'enseignant_id' => $formateur->id, 'created_at' => now(), 'updated_at' => now(),
]);
$grille = EmploiDuTemps::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id, 'classe_id' => $classe->id, 'titre' => 'Grille responsable E2E',
    'du' => now()->subDays(7)->toDateString(), 'au' => now()->addDays(30)->toDateString(), 'en_vigueur' => true,
]);
LigneEmploiDuTemps::query()->create([
    'emploi_du_temps_id' => $grille->id, 'jour' => 1, 'debut' => '08:00', 'fin' => '09:00',
    'matiere_id' => $matiere->id, 'enseignant_id' => $invite->id, 'type_seance' => 'cours',
]);

// Un créneau est libre si aucun des deux éligibles n'anime une séance à moins de 3 h (fin estimée comprise).
$libre = static function (Carbon $debut) use ($ecole, $formateur, $invite): bool {
    return ! Seance::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)
        ->where(static fn ($q) => $q->whereIn('responsable_id', [$formateur->id, $invite->id])
            ->orWhere(static fn ($sans) => $sans->whereNull('responsable_id')->whereIn('created_by', [$formateur->id, $invite->id])))
        ->whereBetween('date_seance', [$debut->copy()->subHours(3), $debut->copy()->addHours(3)])
        ->exists();
};
$creneauLibre = static function (int $jour) use ($libre): Carbon {
    foreach (range(6, 20) as $heure) {
        $debut = now()->addDays($jour)->startOfDay()->setTime($heure, 0);
        if ($libre($debut)) {
            return $debut;
        }
    }
    fwrite(STDERR, "[responsable-choisi] aucun créneau libre au jour +{$jour}\n");
    exit(1);
};

$seance = static function (string $titre, ?int $classeId, User $responsable, Carbon $debut) use ($modele, $matiere, $admin): Seance {
    $copie = $modele->replicate();
    $copie->forceFill([
        'titre' => $titre, 'type_seance' => 'tp', 'classe_id' => $classeId, 'classe_nom' => null,
        'matiere_id' => $matiere->id, 'responsable_id' => $responsable->id, 'created_by' => $admin->id,
        'date_seance' => $debut, 'fin_seance' => null, 'visio_enabled' => false, 'visio_active' => false,
        'visio_status' => null, 'visio_room_id' => null, 'visio_started_at' => null, 'visio_ended_at' => null,
        'presences_consignees_at' => null,
    ])->save();

    return $copie;
};
$debutS = $creneauLibre(1);
$tp = $seance('TP responsable choisi E2E', $classe->id, $formateur, $debutS);
$occupe = $seance('Autre séance de l invité E2E', null, $invite, $debutS);

$creneaux = [];
$jour = 2;
foreach (['admin', 'coordinateur'] as $compte) {
    foreach (['grand', 'telephone'] as $taille) {
        $creneaux[$compte][$taille] = $creneauLibre($jour++)->format('Y-m-d\TH:i');
    }
}

$sortie = [
    'classe' => $classe->id,
    'classe_libelle' => $classe->libelle,
    'matiere' => $matiere->id,
    'periode' => $periode?->id,
    'admin' => ['id' => $admin->id, 'nom' => $admin->name],
    'formateur' => ['id' => $formateur->id, 'nom' => $formateur->name],
    'invite' => ['id' => $invite->id, 'nom' => $invite->name],
    'hors_classe' => ['id' => $horsClasse->id, 'nom' => $horsClasse->name],
    'seance' => ['id' => $tp->id, 'titre' => $tp->titre],
    'occupe' => ['id' => $occupe->id, 'titre' => $occupe->titre],
    'creneaux' => $creneaux,
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
fwrite(STDOUT, '[responsable-choisi] couple monté : '.json_encode($sortie, JSON_UNESCAPED_UNICODE)."\n");
