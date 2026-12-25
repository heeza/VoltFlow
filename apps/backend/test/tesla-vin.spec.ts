import { describe, expect, it } from 'vitest';
import { decodeTeslaVin } from '../src/modules/tesla/vehicles/tesla-vehicle-sync.service';

describe('Tesla VIN', () => {
  it('gives the model and the model year', () => {
    expect(decodeTeslaVin('LRWYGCEK0PC000000')).toEqual({ modelCode: 'Y', modelYear: 2023 });
    expect(decodeTeslaVin('5YJ3E1EA0JF000000')).toEqual({ modelCode: '3', modelYear: 2018 });
    expect(decodeTeslaVin('LRW3F7FS0TC000000')).toEqual({ modelCode: '3', modelYear: 2026 });
  });

  it('leaves out what it does not know', () => {
    expect(decodeTeslaVin('5YJRE1A30A1000000')).toEqual({ modelCode: null, modelYear: null });
  });
});
