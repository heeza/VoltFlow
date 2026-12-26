import { describe, expect, it } from 'vitest';
import {
  InMemorySavedLocationStore,
  LocationInUseError,
  type SavedLocationStore,
} from '../src/modules/locations/locations.repository';
import { LocationsService } from '../src/modules/locations/locations.service';
import { parseLocationBody } from '../src/modules/locations/locations.validation';

const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_USER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PROVIDER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const HOME = { name: '집', locationType: 'HOME', lat: 37.5665, lng: 126.978 };

function service(store: SavedLocationStore = new InMemorySavedLocationStore()) {
  return { store, locations: new LocationsService(store) };
}

function errorOf(run: () => unknown): { status: number; error: string } {
  try {
    run();
  } catch (error) {
    const response = (error as { getResponse?: () => unknown }).getResponse?.() as { error: string };
    return { status: (error as { getStatus: () => number }).getStatus(), error: response.error };
  }
  throw new Error('expected a failure');
}

async function rejection(promise: Promise<unknown>): Promise<{ status: number; error: string }> {
  try {
    await promise;
  } catch (error) {
    const response = (error as { getResponse?: () => unknown }).getResponse?.() as { error: string };
    return { status: (error as { getStatus: () => number }).getStatus(), error: response.error };
  }
  throw new Error('expected a rejection');
}

describe('Saved location validation', () => {
  it('fills the optional fields of a create body', () => {
    expect(parseLocationBody(HOME, false)).toEqual({
      ...HOME,
      radiusMeters: 150,
      providerId: null,
      customPriceKrw: null,
      useTouTariff: true,
      chargingLimitApplies: true,
    });
  });

  it('rejects a missing field and every out-of-range value', () => {
    const { lat, ...withoutLat } = HOME;
    expect(errorOf(() => parseLocationBody(withoutLat, false)).error).toBe('missing_location_fields');
    expect(errorOf(() => parseLocationBody('nope', false)).error).toBe('missing_location_fields');
    expect(errorOf(() => parseLocationBody({ ...HOME, name: '   ' }, false)).error).toBe('invalid_location_name');
    expect(errorOf(() => parseLocationBody({ ...HOME, name: 'a'.repeat(41) }, false)).error).toBe('invalid_location_name');
    expect(errorOf(() => parseLocationBody({ ...HOME, locationType: 'OFFICE' }, false)).error).toBe('invalid_location_type');
    expect(errorOf(() => parseLocationBody({ ...HOME, lat: 91 }, false)).error).toBe('invalid_latitude');
    expect(errorOf(() => parseLocationBody({ ...HOME, lng: -181 }, false)).error).toBe('invalid_longitude');
    expect(errorOf(() => parseLocationBody({ ...HOME, radiusMeters: 49 }, false)).error).toBe('invalid_radius_meters');
    expect(errorOf(() => parseLocationBody({ ...HOME, radiusMeters: 501 }, false)).error).toBe('invalid_radius_meters');
    expect(errorOf(() => parseLocationBody({ ...HOME, radiusMeters: 100.5 }, false)).error).toBe('invalid_radius_meters');
    expect(errorOf(() => parseLocationBody({ ...HOME, providerId: 'nope' }, false)).error).toBe('invalid_provider_id');
    expect(errorOf(() => parseLocationBody({ ...HOME, customPriceKrw: 0 }, false)).error).toBe('invalid_custom_price_krw');
    expect(errorOf(() => parseLocationBody({ ...HOME, customPriceKrw: 2001 }, false)).error).toBe('invalid_custom_price_krw');
    expect(errorOf(() => parseLocationBody({ ...HOME, useTouTariff: 'yes' }, false)).error).toBe('invalid_use_tou_tariff');
    expect(errorOf(() => parseLocationBody({ chargingLimitApplies: 1 }, true)).error).toBe('invalid_charging_limit_applies');
  });

  it('keeps a patch to the keys it carries and refuses an empty or half-moved point', () => {
    expect(parseLocationBody({ name: '회사', radiusMeters: 500 }, true)).toEqual({ name: '회사', radiusMeters: 500 });
    expect(errorOf(() => parseLocationBody({}, true)).error).toBe('empty_location_patch');
    expect(errorOf(() => parseLocationBody({ lat: 37.5 }, true)).error).toBe('incomplete_coordinates');
    expect(parseLocationBody({ lat: 37.5, lng: 127 }, true)).toEqual({ lat: 37.5, lng: 127 });
  });
});

describe('Saved locations of the current user', () => {
  it('lists, creates and updates only the rows of the caller', async () => {
    const { locations } = service();
    const created = await locations.create(USER_ID, HOME);
    await locations.create(OTHER_USER_ID, { ...HOME, name: '남의 집' });

    expect(await locations.list(USER_ID)).toEqual([created]);
    expect(await locations.list(OTHER_USER_ID)).toHaveLength(1);
    const updated = await locations.update(USER_ID, created.id, { name: '우리집', radiusMeters: 200 });
    expect(updated).toMatchObject({ name: '우리집', radiusMeters: 200, locationType: 'HOME' });
  });

  it('answers 404 for a location of another user, an unknown id and a non-UUID id', async () => {
    const { locations } = service();
    const mine = await locations.create(USER_ID, HOME);
    const theirs = await locations.create(OTHER_USER_ID, { ...HOME, name: '남의 집' });

    expect(await rejection(locations.update(USER_ID, theirs.id, { name: 'x' }))).toEqual({ status: 404, error: 'location_not_found' });
    expect(await rejection(locations.remove(USER_ID, theirs.id))).toEqual({ status: 404, error: 'location_not_found' });
    expect(await rejection(locations.update(USER_ID, 'not-a-uuid', { name: 'x' }))).toEqual({ status: 404, error: 'location_not_found' });
    expect(await rejection(locations.remove('demo-user', mine.id))).toEqual({ status: 404, error: 'location_not_found' });
    expect(await locations.list('demo-user')).toEqual([]);
  });

  it('allows one HOME per user', async () => {
    const { locations } = service();
    const home = await locations.create(USER_ID, HOME);
    const work = await locations.create(USER_ID, { ...HOME, name: '회사', locationType: 'WORK' });

    const second = { ...HOME, name: '본가' };
    expect(await rejection(locations.create(USER_ID, second))).toEqual({ status: 409, error: 'home_location_exists' });
    expect(await rejection(locations.update(USER_ID, work.id, { locationType: 'HOME' }))).toEqual({
      status: 409,
      error: 'home_location_exists',
    });
    // The row that is already HOME may still be edited.
    expect(await locations.update(USER_ID, home.id, { name: '우리집' })).toMatchObject({ name: '우리집', locationType: 'HOME' });
    // A second user keeps their own HOME.
    expect((await locations.create(OTHER_USER_ID, second)).locationType).toBe('HOME');
  });

  it('refuses a provider that does not exist', async () => {
    const store = new InMemorySavedLocationStore();
    const { locations } = service(store);

    expect(await rejection(locations.create(USER_ID, { ...HOME, providerId: PROVIDER_ID }))).toEqual({
      status: 422,
      error: 'provider_not_found',
    });
    store.providers.add(PROVIDER_ID);
    expect((await locations.create(USER_ID, { ...HOME, providerId: PROVIDER_ID })).providerId).toBe(PROVIDER_ID);
  });

  it('deletes an owned row, and reports a row that charges still point at as a conflict', async () => {
    const store = new InMemorySavedLocationStore();
    const { locations } = service(store);
    const created = await locations.create(USER_ID, HOME);

    expect(await locations.remove(USER_ID, created.id)).toEqual({ deleted: true });
    expect(await rejection(locations.remove(USER_ID, created.id))).toEqual({ status: 404, error: 'location_not_found' });

    const inUse = new InMemorySavedLocationStore();
    inUse.deleteOwned = async () => {
      throw new LocationInUseError();
    };
    const blocked = await inUse.create(USER_ID, HOME);
    expect(await rejection(new LocationsService(inUse).remove(USER_ID, blocked.id))).toEqual({
      status: 409,
      error: 'location_in_use',
    });
  });
});
