import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertAmountToBaseMinor,
  convertLiveAmount,
  fetchLiveRatesTable,
  fetchSuggestedExchangeRate,
  formatConvertedCurrencyValue,
  formatExchangeRate,
  parseExchangeRate,
} from './exchangeRate';

test('convertAmountToBaseMinor converts foreign amounts to exact base minor units', () => {
  // 4,500 JPY at 0.0062679 USD/JPY -> 28.20555 -> 2821 cents ($28.21)
  assert.equal(convertAmountToBaseMinor('4500', 'JPY', 'USD', 0.0062679), 2821);

  // 100.00 EUR at 1.085 USD/EUR -> 10850 cents ($108.50)
  assert.equal(convertAmountToBaseMinor('100.00', 'EUR', 'USD', 1.085), 10850);

  // 25.00 USD at 154.2 JPY/USD -> 3855 JPY (0-decimal currency)
  assert.equal(convertAmountToBaseMinor('25.00', 'USD', 'JPY', 154.2), 3855);

  // Invalid inputs return null
  assert.equal(convertAmountToBaseMinor('', 'JPY', 'USD', 0.0062), null);
  assert.equal(convertAmountToBaseMinor('0', 'JPY', 'USD', 0.0062), null);
  assert.equal(convertAmountToBaseMinor('100', 'JPY', 'USD', 0), null);
});

test('convertLiveAmount and formatConvertedCurrencyValue format decimals accurately', () => {
  assert.equal(convertLiveAmount('100', 154.6, 0), 15460);
  assert.equal(convertLiveAmount('1000', 0.00645, 2), 6.45);
  assert.equal(convertLiveAmount('0', 1.1, 2), 0);
  assert.equal(convertLiveAmount('abc', 1.1, 2), null);

  assert.equal(formatConvertedCurrencyValue(15460, 'JPY'), '¥15,460');
  assert.equal(formatConvertedCurrencyValue(6.45, 'USD'), '$6.45');
  assert.equal(formatConvertedCurrencyValue(92.1, 'EUR'), '€92.10');
});

test('formatExchangeRate and parseExchangeRate handle small and standard rates', () => {
  assert.equal(formatExchangeRate(0.0062679), '0.006268');
  assert.equal(formatExchangeRate(1.085), '1.085');
  assert.equal(parseExchangeRate('0.006268'), 0.006268);
  assert.equal(parseExchangeRate('-1.2'), null);
});

test('fetchSuggestedExchangeRate queries Frankfurter API and parses rate cleanly', async () => {
  let requestedUrl = '';
  const mockFetch: typeof fetch = async (input) => {
    requestedUrl = String(input);
    return new Response(
      JSON.stringify({
        amount: 1,
        base: 'JPY',
        date: '2026-11-27',
        rates: { USD: 0.0062679 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const result = await fetchSuggestedExchangeRate('JPY', 'USD', {
    fetchImpl: mockFetch,
  });

  assert.equal(
    requestedUrl,
    'https://api.frankfurter.dev/v1/latest?base=JPY&symbols=USD',
  );
  assert.equal(result.rate, 0.0062679);
  assert.equal(result.date, '2026-11-27');
  assert.equal(result.source, 'Frankfurter (ECB)');
});

test('fetchLiveRatesTable fetches multi-currency rates and preserves parity for base currency', async () => {
  let requestedUrl = '';
  const mockFetch: typeof fetch = async (input) => {
    requestedUrl = String(input);
    return new Response(
      JSON.stringify({
        amount: 1,
        base: 'USD',
        date: '2026-12-15',
        rates: { EUR: 0.921, JPY: 154.4, GBP: 0.788 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const table = await fetchLiveRatesTable('USD', ['USD', 'EUR', 'JPY', 'GBP'], {
    fetchImpl: mockFetch,
  });

  assert.equal(
    requestedUrl,
    'https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR%2CJPY%2CGBP',
  );
  assert.equal(table.base, 'USD');
  assert.equal(table.date, '2026-12-15');
  assert.equal(table.rates.USD, 1);
  assert.equal(table.rates.EUR, 0.921);
  assert.equal(table.rates.JPY, 154.4);
});

test('fetchSuggestedExchangeRate surfaces descriptive error when API fails', async () => {
  const failingFetch: typeof fetch = async () =>
    new Response('Service Unavailable', { status: 503 });

  await assert.rejects(
    () => fetchSuggestedExchangeRate('EUR', 'USD', { fetchImpl: failingFetch }),
    /HTTP 503/,
  );
});
