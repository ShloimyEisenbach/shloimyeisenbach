/** Cities offered by the tools that work out Shabbos times. */
export const CITIES: { name: string; lat: number; lon: number; tz: string; il?: boolean; mins?: number }[] = [
  { name: 'New York, NY', lat: 40.7128, lon: -74.006, tz: 'America/New_York' }, { name: 'Brooklyn, NY', lat: 40.6782, lon: -73.9442, tz: 'America/New_York' },
  { name: 'Monsey, NY', lat: 41.1118, lon: -74.0688, tz: 'America/New_York' }, { name: 'Lakewood, NJ', lat: 40.0821, lon: -74.2097, tz: 'America/New_York' },
  { name: 'Passaic, NJ', lat: 40.8568, lon: -74.1285, tz: 'America/New_York' }, { name: 'Five Towns, NY', lat: 40.6312, lon: -73.7296, tz: 'America/New_York' },
  { name: 'Baltimore, MD', lat: 39.2904, lon: -76.6122, tz: 'America/New_York' }, { name: 'Miami, FL', lat: 25.7617, lon: -80.1918, tz: 'America/New_York' },
  { name: 'Chicago, IL', lat: 41.8781, lon: -87.6298, tz: 'America/Chicago' }, { name: 'Los Angeles, CA', lat: 34.0522, lon: -118.2437, tz: 'America/Los_Angeles' },
  { name: 'Toronto, ON', lat: 43.6532, lon: -79.3832, tz: 'America/Toronto' }, { name: 'Montreal, QC', lat: 45.5017, lon: -73.5673, tz: 'America/Toronto' },
  { name: 'London, UK', lat: 51.5074, lon: -0.1278, tz: 'Europe/London' }, { name: 'Manchester, UK', lat: 53.4808, lon: -2.2426, tz: 'Europe/London' },
  { name: 'Antwerp, BE', lat: 51.2194, lon: 4.4025, tz: 'Europe/Brussels' }, { name: 'Paris, FR', lat: 48.8566, lon: 2.3522, tz: 'Europe/Paris' },
  { name: 'Jerusalem', lat: 31.7683, lon: 35.2137, tz: 'Asia/Jerusalem', il: true, mins: 40 }, { name: 'Bnei Brak', lat: 32.0807, lon: 34.8338, tz: 'Asia/Jerusalem', il: true, mins: 20 },
  { name: 'Tel Aviv', lat: 32.0853, lon: 34.7818, tz: 'Asia/Jerusalem', il: true, mins: 20 }, { name: 'Haifa', lat: 32.794, lon: 34.9896, tz: 'Asia/Jerusalem', il: true, mins: 30 },
  { name: 'Johannesburg, ZA', lat: -26.2041, lon: 28.0473, tz: 'Africa/Johannesburg' }, { name: 'Melbourne, AU', lat: -37.8136, lon: 144.9631, tz: 'Australia/Melbourne' },
  { name: 'Sydney, AU', lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney' }, { name: 'Buenos Aires, AR', lat: -34.6037, lon: -58.3816, tz: 'America/Argentina/Buenos_Aires' },
  { name: 'Mexico City, MX', lat: 19.4326, lon: -99.1332, tz: 'America/Mexico_City' },
]
