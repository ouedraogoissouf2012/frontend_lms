<?php

// #944 (conséquence de #870) — monte, dans la base de l'E2E, une classe de l'école LMS par taille d'écran pour le
// parcours e2e/parcours-coefficient-de-classe.mjs : deux matières au programme, de coefficient 1 chacune, AUCUN
// coefficient de classe ; un apprenant inscrit, noté 16 dans la première et 8 dans la seconde (une évaluation publiée
// par matière). Le bilan de la classe dit donc 12 ; avec 3 sur la seconde, 10. Évaluations et copies écrites comme
// dans tests/Feature/Evaluation/BilanDeClasseTest (fabriques du serveur). Rejoué sur la même base, le jeu reprend ce
// qui existe (par code) et remet à nul le coefficient de classe.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Classe;
use App\Models\Evaluation;
use App\Models\EvaluationQuestion;
use App\Models\EvaluationSubmission;
use App\Models\Institution;
use App\Models\Matiere;
use App\Models\User;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[coefficient-de-classe] usage : php coefficient-de-classe.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[coefficient-de-classe] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[coefficient-de-classe] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$matiere = static fn (string $libelle, string $code): Matiere => Matiere::query()->withoutGlobalScopes()
    ->where('institution_id', $ecole->id)->where('code', $code)->first()
    ?? Matiere::query()->withoutGlobalScopes()->create([
        'institution_id' => $ecole->id, 'klassci_id' => null, 'libelle' => $libelle, 'code' => $code, 'coefficient' => 1,
    ]);
// Dans l'ordre des notes : 16 dans la première, 8 dans la seconde (celle que le parcours pondère).
$matieres = [[$matiere('Français E2E 944', 'E2E-944-FR'), '16.00'], [$matiere('Anglais E2E 944', 'E2E-944-AN'), '8.00']];

$classes = [];
foreach (['grand' => 'A', 'telephone' => 'B'] as $taille => $lettre) {
    $code = "E2E-944-{$lettre}";
    $classe = Classe::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('code', $code)->first();
    if (! $classe instanceof Classe) {
        $classe = Classe::query()->withoutGlobalScopes()->create(['institution_id' => $ecole->id, 'libelle' => "Classe coefficient E2E 944 {$lettre}", 'code' => $code, 'effectif' => 30]);
        $apprenant = User::factory()->create([
            'institution_id' => $ecole->id, 'role' => 'etudiant', 'name' => "Apprenant E2E 944 {$lettre}",
            'klassci_token' => null, 'klassci_id' => null, 'klassci_enseignant_id' => null,
        ]);
        DB::table('classe_etudiant')->insert([
            'classe_id' => $classe->id, 'user_id' => $apprenant->id, 'institution_id' => $ecole->id, 'statut' => 'actif',
            'date_inscription' => now()->toDateString(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        foreach ($matieres as $rang => [$laMatiere, $note]) {
            DB::table('classe_matiere')->insert([
                'classe_id' => $classe->id, 'matiere_id' => $laMatiere->id, 'institution_id' => $ecole->id,
                'coefficient' => null, 'created_at' => now(), 'updated_at' => now(),
            ]);
            $evaluation = Evaluation::factory()->create([
                'institution_id' => $ecole->id, 'classe_id' => $classe->id, 'matiere_id' => $laMatiere->id,
                'klassci_classe_id' => null, 'klassci_matiere_id' => null, 'klassci_evaluation_id' => null, 'klassci_enseignant_id' => null,
                'titre' => "{$laMatiere->libelle} {$lettre}", 'coefficient' => '1.00', 'is_published' => true, 'show_results' => true,
                'status' => 'terminee', 'date_evaluation' => now()->subDays(10 - $rang), 'duree_minutes' => 60,
            ]);
            EvaluationQuestion::factory()->create(['evaluation_id' => $evaluation->id, 'type' => 'qcm', 'options' => ['a', 'b'], 'correct_answers' => ['a']]);
            EvaluationSubmission::factory()->create([
                'evaluation_id' => $evaluation->id, 'institution_id' => $ecole->id,
                'student_id' => $apprenant->id, 'klassci_etudiant_id' => null, 'attempt' => 1,
                'status' => 'soumis', 'feedback' => null, 'score' => $note, 'note_sur_20' => $note, 'submitted_at' => now(),
            ]);
        }
    }
    // Rejoué : aucun coefficient de classe au départ du parcours.
    DB::table('classe_matiere')->where('classe_id', $classe->id)->update(['coefficient' => null]);
    $classes[$taille] = ['id' => $classe->id, 'libelle' => $classe->libelle, 'apprenant' => "Apprenant E2E 944 {$lettre}"];
}

$sortie = ['classes' => $classes];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[coefficient-de-classe] préparé : '.json_encode($sortie)."\n");
