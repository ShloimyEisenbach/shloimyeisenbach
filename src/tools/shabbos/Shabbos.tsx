import { useEffect, useMemo, useState } from 'react'
import { HebrewCalendar, Location, flags, type Event } from '@hebcal/core'
import { Group, L, Seg, ToolLayout, useToolState } from '../kit'
import { diffParts } from '../time'

const CITIES: { name: string; lat: number; lon: number; tz: string; il?: boolean; mins?: number }[] = [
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

interface Cfg { city: string; lat: number; lon: number; tz: string; il: boolean; candle: number; havdalah: 'deg8.5' | 'm42' | 'm50' | 'm72' }
const DEFAULTS: Cfg = { city: 'New York, NY', lat: 40.7128, lon: -74.006, tz: 'America/New_York', il: false, candle: 18, havdalah: 'deg8.5' }
const HAV: Record<Cfg['havdalah'], string> = { 'deg8.5': 'Nightfall — sun 8.5° below the horizon (three medium stars)', m42: '42 minutes after sunset', m50: '50 minutes after sunset', m72: '72 minutes after sunset (Rabbeinu Tam)' }

export default function Shabbos() {
  const { state: c, patch, set } = useToolState<Cfg>('shabbos', DEFAULTS)
  const [now, setNow] = useState(Date.now())
  const [geoErr, setGeoErr] = useState('')
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  const events = useMemo(() => {
    const loc = new Location(c.lat, c.lon, c.il, c.tz, c.city, c.il ? 'IL' : '')
    const opts: Record<string, unknown> = { location: loc, start: new Date(Date.now() - 864e5), end: new Date(Date.now() + 45 * 864e5), candlelighting: true, sedrot: true, il: c.il, candleLightingMins: c.candle, noMinorFast: true, noModern: true, noRoshChodesh: true, noSpecialShabbat: false }
    if (c.havdalah === 'deg8.5') opts.havdalahDeg = 8.5; else opts.havdalahMins = Number(c.havdalah.slice(1))
    return HebrewCalendar.calendar(opts) as Event[]
  }, [c])
  const fmt = (d: Date) => d.toLocaleTimeString('en-US', { timeZone: c.tz, hour: 'numeric', minute: '2-digit' })
  const fmtDay = (d: Date) => d.toLocaleDateString('en-US', { timeZone: c.tz, weekday: 'long', month: 'long', day: 'numeric' })
  type Timed = Event & { eventTime: Date }
  const timed = events.filter((e) => (e as Timed).eventTime && (e.getFlags() & (flags.LIGHT_CANDLES | flags.YOM_TOV_ENDS | flags.LIGHT_CANDLES_TZEIS))) as Timed[]
  const upcoming = timed.filter((e) => e.eventTime.getTime() > now - 26 * 3600e3)
  // group candle-lighting with following havdalah
  const pairs: { start?: Timed; end?: Timed; label: string }[] = []
  for (const e of upcoming) {
    const isEnd = e.getFlags() & flags.YOM_TOV_ENDS || e.getDesc() === 'Havdalah'
    if (!isEnd) { if (!pairs.length || pairs[pairs.length - 1].end) pairs.push({ start: e, label: '' }) }
    else { if (pairs.length && !pairs[pairs.length - 1].end) pairs[pairs.length - 1].end = e; else pairs.push({ end: e, label: '' }) }
  }
  const nextStart = upcoming.find((e) => !(e.getFlags() & flags.YOM_TOV_ENDS) && e.getDesc() !== 'Havdalah' && e.eventTime.getTime() > now)
  const inShabbos = pairs.find((p) => p.start && p.end && p.start.eventTime.getTime() <= now && p.end.eventTime.getTime() > now)
  const target = inShabbos?.end ?? nextStart
  const d = target ? diffParts(target.eventTime.getTime() - now) : null
  const parshaFor = (date: Date) => events.find((e) => e.getFlags() & flags.PARSHA_HASHAVUA && Math.abs(e.getDate().greg().getTime() - date.getTime()) < 2 * 864e5)?.render('en')
  const holidayNear = (date: Date) => events.filter((e) => e.getFlags() & flags.CHAG && Math.abs(e.getDate().greg().getTime() - date.getTime()) < 1.5 * 864e5).map((e) => e.render('en'))[0]

  const useGeo = () => {
    setGeoErr('')
    if (!navigator.geolocation) return setGeoErr('Your browser doesn’t share location. Pick a city instead.')
    navigator.geolocation.getCurrentPosition((p) => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      patch({ city: 'My location', lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4), tz, il: tz === 'Asia/Jerusalem' })
    }, () => setGeoErr('Location permission was declined. Pick a city instead.'), { timeout: 10000 })
  }
  return (
    <ToolLayout
      controls={<>
        <Group title="Location">
          <select className="input" value={CITIES.some((x) => x.name === c.city) ? c.city : ''} onChange={(e) => { const x = CITIES.find((y) => y.name === e.target.value); if (x) patch({ city: x.name, lat: x.lat, lon: x.lon, tz: x.tz, il: !!x.il, candle: x.mins ?? 18 }) }} aria-label="City">
            {!CITIES.some((x) => x.name === c.city) && <option value="">{c.city} ({c.lat}, {c.lon})</option>}
            {CITIES.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm" onClick={useGeo}>Use my location</button>
          {geoErr && <p className="text-sm text-amber-500">{geoErr}</p>}
          <p className="text-xs muted">Your location is used only in this browser to calculate times. It is never sent anywhere.</p>
        </Group>
        <Group title="Customs">
          <L label="Candle lighting before sunset"><Seg label="Candle lighting minutes" value={String(c.candle) as '18'} onChange={(v) => set('candle', Number(v))} options={[['18', '18 min'], ['20', '20'], ['30', '30'], ['40', '40']]} /></L>
          <L label="Shabbos ends"><select className="input" value={c.havdalah} onChange={(e) => set('havdalah', e.target.value as Cfg['havdalah'])}>{Object.entries(HAV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></L>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.il} onChange={(e) => set('il', e.target.checked)} />Israel schedule (one-day Yom Tov)</label>
        </Group>
      </>}
    >
      <div className="grid gap-5">
        <div className="relative overflow-hidden rounded-[28px] bg-[var(--fg)] p-8 text-[var(--bg)] md:p-12">
          <div className="text-sm opacity-60">{c.city} · {inShabbos ? 'Shabbos / Yom Tov ends in' : 'Candle lighting in'}</div>
          {d && target ? <>
            <div className="mt-4 flex gap-6 tabular-nums md:gap-10">
              {([['days', d.days], ['hours', d.hours], ['min', d.minutes], ['sec', d.seconds]] as const).filter(([k, v]) => k !== 'days' || v > 0).map(([k, v]) => <div key={k}><div className="text-[clamp(2.8rem,8vw,6rem)] font-[640] leading-none tracking-[-0.04em]">{String(v).padStart(2, '0')}</div><div className="mt-1 text-sm opacity-60">{k}</div></div>)}
            </div>
            <div className="mt-6 text-lg">{target.render('en')} · {fmtDay(target.eventTime)}</div>
          </> : <div className="mt-4 text-2xl">No upcoming times found.</div>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {pairs.filter((p) => (p.end ?? p.start)!.eventTime.getTime() > now).slice(0, 6).map((p, i) => {
            const base = (p.start ?? p.end)!.eventTime
            const name = holidayNear(new Date(base.getTime() + 864e5)) || parshaFor(new Date(base.getTime() + 864e5)) || 'Shabbos'
            return (
              <div key={i} className="tile rounded-[22px] p-6">
                <div className="font-[620]">{name}</div>
                <div className="text-sm muted">{fmtDay(base)}</div>
                <dl className="mt-4 grid grid-cols-2 gap-3">
                  {p.start && <div><dt className="text-xs muted">{p.start.getFlags() & flags.LIGHT_CANDLES_TZEIS ? 'Candles after' : 'Candle lighting'}</dt><dd className="text-2xl font-[620] tabular-nums tracking-[-0.02em]">{fmt(p.start.eventTime)}</dd></div>}
                  {p.end && <div><dt className="text-xs muted">Ends</dt><dd className="text-2xl font-[620] tabular-nums tracking-[-0.02em]">{fmt(p.end.eventTime)}</dd></div>}
                </dl>
              </div>
            )
          })}
        </div>
        <div className="tile rounded-[22px] p-5 text-sm leading-relaxed muted">
          <b className="text-[var(--fg)]">How these times are calculated.</b> Sunset is computed for {c.lat.toFixed(3)}, {c.lon.toFixed(3)} ({c.tz.replace('_', ' ')}) with the open-source Hebcal library, at sea level. Candle lighting is {c.candle} minutes before sunset. Shabbos ends at {HAV[c.havdalah].toLowerCase()}. Customs differ between communities — follow your rabbi and local calendar. Times can differ by a minute or two from printed calendars because of elevation and rounding.
        </div>
      </div>
    </ToolLayout>
  )
}
