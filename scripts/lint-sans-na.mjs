#!/usr/bin/env node
/**
 * Garde CI (#855) : aucun « N/A » sous src/, cliquet à 0. La logique vit dans `scripts/lib/sansNA.mjs`.
 *
 * Sort en 1 sur une occurrence, ou si aucun fichier n'a été lu ; en 0 sinon.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { estLu, occurrences, rapport } from './lib/sansNA.mjs'

const RACINE = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')

function fichiers(dossier) {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = join(dossier, entree.name)
    if (entree.isDirectory()) return fichiers(chemin)
    const posix = relative(RACINE, chemin).split(sep).join('/')
    return entree.isFile() && estLu(posix) ? [posix] : []
  })
}

const lus = fichiers(join(RACINE, 'src'))
const toutes = lus.flatMap((f) => occurrences(f, readFileSync(join(RACINE, f), 'utf8')))
const { vert, lignes } = rapport(toutes, lus.length)
for (const l of lignes) (vert ? console.log : console.error)(l)
process.exit(vert ? 0 : 1)
