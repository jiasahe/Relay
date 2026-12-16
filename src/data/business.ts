/**
 * SYNTHETIC Relay for Business set-up for the demo companies: sites and cost inputs are invented examples
 * of what a business would type in. They are not real costs of any real company.
 */
import type { BusinessProfile } from '../shared/state';

const at = Date.UTC(2026, 11, 2);
export function demoBusinessProfiles(): Record<string, BusinessProfile> {
  return {
    northwind: { sites: [{ id: 'hq', name: 'Harbor HQ (moving out)', zone: 'harbor' }, { id: 'annex', name: 'Old Town annex', zone: 'oldtown' }], disposalCentsPerUnit: 4500, storageCentsPerUnitMonth: 800, monthsStored: 3, kgPerUnit: 18, updatedAt: at, synthetic: true },
    brightline: { sites: [{ id: 'office', name: 'Northgate office', zone: 'north' }], disposalCentsPerUnit: 2500, storageCentsPerUnitMonth: 300, monthsStored: 6, kgPerUnit: 2, updatedAt: at, synthetic: true },
    market: { sites: [{ id: 'store', name: 'Lakeview store', zone: 'lake' }], disposalCentsPerUnit: 300, storageCentsPerUnitMonth: 0, monthsStored: 0, kgPerUnit: 6, updatedAt: at, synthetic: true },
    hotel: { sites: [{ id: 'hotel', name: 'Riverside Hotel', zone: 'oldtown' }], disposalCentsPerUnit: 1200, storageCentsPerUnitMonth: 250, monthsStored: 4, kgPerUnit: 3, updatedAt: at, synthetic: true },
  };
}
