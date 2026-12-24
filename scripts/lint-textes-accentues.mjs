#!/usr/bin/env node
/**
 * Garde CI (#859) : les textes de la fenêtre « Rejoindre le cours » en français correct. La logique vit dans
 * `scripts/lib/textesAccentues.mjs` (liste fermée de fichiers, textes visibles seulement).
 *
 * Sort en 1 sur une faute, si un fichier de la liste manque, ou si aucun texte n'a été lu ; en 0 sinon.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FICHIERS, fautes, rapport, textesVisibles } from './lib/textesAccentues.mjs'

const RACINE = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')

const absents = FICHIERS.filter((f) => !existsSync(join(RACINE, f)))
const lus = FICHIERS.filter((f) => !absents.includes(f)).map((f) => [f, readFileSync(join(RACINE, f), 'utf8')])
const textes = lus.reduce((n, [f, contenu]) => n + textesVisibles(f, contenu).length, 0)
const toutes = lus.flatMap(([f, contenu]) => fautes(f, contenu))
const { vert, lignes } = rapport(toutes, { lus: lus.length, textes, absents })
for (const l of lignes) (vert ? console.log : console.error)(l)
process.exit(vert ? 0 : 1)
