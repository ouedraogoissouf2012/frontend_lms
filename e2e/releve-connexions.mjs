// #894 — relève les connexions du flux E2E dans le journal du serveur (`php artisan serve`) et les rejoue contre son
// limiteur. La logique est dans connexions-par-minute.mjs.
//
// Usage : node e2e/releve-connexions.mjs <serveur.log> <dossier de sortie>
// Sorties : connexions-par-minute.json, connexions-par-minute.md. Code de sortie 1 si un essai aurait été refusé, ou si
// aucune connexion n'a été lue.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connexionsDuJournal, releve } from './connexions-par-minute.mjs'

const [journal, sortie] = process.argv.slice(2)
if (!journal || !sortie) {
  console.error('usage : releve-connexions.mjs <serveur.log> <sortie>')
  process.exit(2)
}
let texte = ''
try {
  texte = readFileSync(journal, 'utf8')
} catch (erreur) {
  console.error(`journal du serveur illisible : ${erreur.message}`)
}
const { vert, markdown, mesure } = releve(connexionsDuJournal(texte))
writeFileSync(join(sortie, 'connexions-par-minute.json'), JSON.stringify(mesure, null, 2))
writeFileSync(join(sortie, 'connexions-par-minute.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)
