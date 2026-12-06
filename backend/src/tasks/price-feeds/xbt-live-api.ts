import { query } from '../../utils/axios-query';
import priceUpdater, { PriceFeed, PriceHistory } from '../price-updater';

class XbtLiveApi implements PriceFeed {
  public name: string = 'xbt.live';
  public currencies: string[] = ['USD', 'EUR', 'GBP', 'CAD', 'CHF', 'AUD', 'JPY'];

  public url: string = 'https://xbt.live/api/v1/prices';
  public urlHist: string = 'https://xbt.live/api/v1/reference/daily';
  private seriesUrl: string = 'https://xbt.live/api/series?m=price&p=1y';
  private cacheMs: number = 10_000;
  private pricesCache: { at: number, prices: { [currency: string]: number } } | null = null;

  constructor() {
  }

  /** @asyncUnsafe */
  public async $fetchPrice(currency): Promise<number> {
    const prices = await this.$loadPrices();
    return prices[currency] ?? -1;
  }

  /** @asyncUnsafe */
  public async $fetchRecentPrice(currencies: string[], type: 'hour' | 'day'): Promise<PriceHistory> {
    if (!currencies.includes('USD')) {
      return {};
    }
    return type === 'hour' ? this.$fetchHourlyPrices() : this.$fetchDailyPrices();
  }

  /** @asyncUnsafe */
  private async $loadPrices(): Promise<{ [currency: string]: number }> {
    const now = Date.now();
    if (this.pricesCache && now - this.pricesCache.at < this.cacheMs) {
      return this.pricesCache.prices;
    }

    const response = await query(this.url);
    const prices: { [currency: string]: number } = {};
    for (const currency of this.currencies) {
      const value = response ? parseFloat(response[currency]) : NaN;
      prices[currency] = value > 0 ? value : -1;
    }
    this.pricesCache = { at: now, prices };
    return prices;
  }

  /** @asyncUnsafe */
  private async $fetchDailyPrices(): Promise<PriceHistory> {
    const priceHistory: PriceHistory = {};
    const response = await query(this.urlHist);
    const days = response && Array.isArray(response['data']) ? response['data'] : [];

    for (const day of days) {
      const price = parseFloat(day['price_usd']);
      const time = Date.parse(`${day['date']}T00:00:00Z`) / 1000;
      if (price > 0 && time > 0) {
        priceHistory[time] = priceUpdater.getEmptyPricesObj();
        priceHistory[time].USD = price;
      }
    }

    return priceHistory;
  }

  private async $fetchHourlyPrices(): Promise<PriceHistory> {
    const priceHistory: PriceHistory = {};
    const response = await query(this.seriesUrl);
    const points = response && Array.isArray(response['points']) ? response['points'] : [];
    const firstInHour: { [hour: number]: { at: number, price: number } } = {};

    for (const point of points) {
      if (!Array.isArray(point) || point.length < 2) {
        continue;
      }
      const at = Number(point[0]);
      const price = Number(point[1]);
      if (!(at > 0) || !(price > 0)) {
        continue;
      }
      const hour = Math.floor(at / 1000 / 3600) * 3600;
      const current = firstInHour[hour];
      if (current === undefined || at < current.at) {
        firstInHour[hour] = { at, price };
      }
    }

    for (const hour in firstInHour) {
      priceHistory[hour] = priceUpdater.getEmptyPricesObj();
      priceHistory[hour].USD = firstInHour[hour].price;
    }

    return priceHistory;
  }
}

export default XbtLiveApi;
