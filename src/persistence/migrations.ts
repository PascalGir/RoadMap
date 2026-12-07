import { CURRENT_SCHEMA_VERSION } from '../domain/model';

export class MigrationError extends Error {}

/** Met un projet brut au schéma courant. v1 : identité. */
export function migrate(raw: any): any {
  const v = raw?.schemaVersion;
  if (typeof v !== 'number') throw new MigrationError('Version de schéma absente');
  if (v > CURRENT_SCHEMA_VERSION) {
    throw new MigrationError(`Ce fichier provient d'une version plus récente de RoadMap Studio (schéma ${v}). Mettez l'application à jour.`);
  }
  return raw;
}
