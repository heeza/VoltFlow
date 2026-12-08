import { HttpException, Inject, Injectable } from '@nestjs/common';
import { isUuid } from '../common/values';
import { isHomeLocationConflict, LocationInUseError, type SavedLocationStore } from './locations.repository';
import { SAVED_LOCATION_STORE } from './locations.tokens';
import { parseLocationBody, type SavedLocation, type SavedLocationInput, type SavedLocationPatch } from './locations.validation';

/**
 * Saved locations of the current user. These rows drive settlement matching,
 * the HOME unplugged alert and geofence automations, so every read and write is
 * scoped by user id and a location of another user answers 404.
 */
@Injectable()
export class LocationsService {
  constructor(@Inject(SAVED_LOCATION_STORE) private readonly store: SavedLocationStore) {}

  async list(userId: string): Promise<SavedLocation[]> {
    if (!isUuid(userId)) return [];
    return this.store.listByUser(userId);
  }

  async create(userId: string, body: unknown): Promise<SavedLocation> {
    const input = parseLocationBody(body, false) as SavedLocationInput;
    await this.assertUsable(userId, input, null);
    return this.store.create(userId, input).catch(rethrowWriteError);
  }

  async update(userId: string, locationId: string, body: unknown): Promise<SavedLocation> {
    const patch = parseLocationBody(body, true) as SavedLocationPatch;
    if (!isUuid(userId) || !isUuid(locationId)) throw notFound();
    const existing = await this.store.findOwned(userId, locationId);
    if (!existing) throw notFound();
    await this.assertUsable(userId, patch, locationId);
    const updated = await this.store.update(userId, locationId, patch).catch(rethrowWriteError);
    if (!updated) throw notFound();
    return updated;
  }

  async remove(userId: string, locationId: string): Promise<{ deleted: true }> {
    if (!isUuid(userId) || !isUuid(locationId)) throw notFound();
    try {
      const deleted = await this.store.deleteOwned(userId, locationId);
      if (!deleted) throw notFound();
    } catch (error) {
      if (error instanceof LocationInUseError) {
        throw new HttpException({ error: 'location_in_use' }, 409);
      }
      throw error;
    }
    return { deleted: true };
  }

  /** A provider that does not exist and a second HOME are both caller mistakes, not server faults. */
  private async assertUsable(
    userId: string,
    input: SavedLocationPatch,
    excludeLocationId: string | null,
  ): Promise<void> {
    if (!isUuid(userId)) throw notFound();
    if (input.providerId && !(await this.store.providerExists(input.providerId))) {
      throw new HttpException({ error: 'provider_not_found' }, 422);
    }
    if (input.locationType === 'HOME' && (await this.store.countHome(userId, excludeLocationId)) > 0) {
      throw homeExists();
    }
  }
}

function rethrowWriteError(error: unknown): never {
  if (isHomeLocationConflict(error)) throw homeExists();
  throw error;
}

function homeExists(): HttpException {
  return new HttpException({ error: 'home_location_exists' }, 409);
}

function notFound(): HttpException {
  return new HttpException({ error: 'location_not_found' }, 404);
}
