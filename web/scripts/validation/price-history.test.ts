import { describe, expect, it } from 'vitest'

import { listPriceOf } from '@/lib/admin/analytics'

/**
 * Prices fell on 2026-12-22 from $19/$49/$99 to $7/$15/$30. The admin revenue
 * figure is estimated from list prices, so without the date check every past
 * sale would quietly shrink to the new price.
 */
describe('admin revenue uses the price in force when the scan was made', () => {
	it('counts a sale from before the change at the old price', () => {
		expect(listPriceOf({ package: 'basic', created_at: '2026-12-10T12:00:00Z' })).toBe(19)
		expect(listPriceOf({ package: 'premium', created_at: '2026-12-21T23:59:59Z' })).toBe(99)
	})

	it('counts a sale from after the change at the new price', () => {
		expect(listPriceOf({ package: 'basic', created_at: '2026-12-22T09:00:00Z' })).toBe(7)
		expect(listPriceOf({ package: 'standard', created_at: '2027-01-05T09:00:00Z' })).toBe(15)
		expect(listPriceOf({ package: 'premium', created_at: '2027-01-05T09:00:00Z' })).toBe(30)
	})

	it('still counts free and custom work as nothing', () => {
		expect(listPriceOf({ package: 'free', created_at: '2026-12-10T12:00:00Z' })).toBe(0)
		expect(listPriceOf({ package: 'enterprise', created_at: '2027-01-05T09:00:00Z' })).toBe(0)
	})
})
