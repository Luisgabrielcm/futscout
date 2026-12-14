import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatEconomicCurrency, formatEconomicDay, formatEconomicInteger } from '../../../lib/economicFormatting'
import { formatResearchContract } from '../../../lib/researchContractPresentation'

for (const locale of ['pt', 'en'] as const) {
  test(`economic presentation preserves native Intl output: ${locale}`, () => {
    const language = locale === 'pt' ? 'pt-BR' : 'en-GB'
    for (const amount of [0, .49, .5, 1234.56, 999999999.99]) {
      assert.equal(formatEconomicInteger(amount, locale), new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(amount))
      // Alternate currency and precision to catch cross-currency/rounding reuse.
      for (const currency of ['EUR', 'USD', 'GBP', 'JPY', 'KWD']) for (const whole of [false, true]) {
        assert.equal(formatEconomicCurrency(amount, currency, locale, whole),
          new Intl.NumberFormat(language, { style: 'currency', currency, ...(whole ? { maximumFractionDigits: 0 } : {}) }).format(amount))
      }
    }
    for (const iso of ['2000-02-29', '2028-12-31', '2029-01-01']) {
      const date = new Date(`${iso}T00:00:00Z`)
      const expected = new Intl.DateTimeFormat(language, { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
      assert.equal(formatEconomicDay(date, locale), expected)
      assert.equal(formatResearchContract({ until: iso, precision: 'DAY' }, locale), expected)
    }
    assert.equal(formatResearchContract({ until: '2029', precision: 'YEAR' }, locale), '2029')
    assert.equal(formatResearchContract({ until: '2029-01', precision: 'MONTH' }, locale), locale === 'pt' ? '01/2029' : '2029-01')
    assert.throws(() => formatEconomicDay(new Date('invalid'), locale), RangeError)
  })
}
