import { supabase } from './supabase';

export type WeeklyScheduleItem = {
  id: string;
  showId: string;
  name: string;
  host: string;
  day: string;
  dayOfWeek: number;
  time: string;
  startTime: string;
  endTime?: string;
  description: string;
  isRepeat: boolean;
  reminderKey: string;
  reminderWeekday: number;
  reminderHour: number;
  reminderMinute: number;
  reminderLeadMinutes: number;
  reminderEnabled: boolean;
  seasonStart?: string;
  seasonEnd?: string;
  seasonLabel?: string;
  seasonActive: boolean;
};

export type Radio69ContinuousStream = {
  id: string;
  title: string;
  description: string;
};

export type Radio69ScheduleWidgetProps = {
  currentTitle: string;
  currentSubtitle: string;
  nextTitle: string;
  nextSubtitle: string;
  updatedLabel: string;
};

export const DAY_NAMES = [
  'Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap',
] as const;

export const CONTINUOUS_STREAMS: Radio69ContinuousStream[] = [
  { id: 'hits', title: 'Rádió 69 Hits', description: 'Folyamatos zenei kínálat, fix műsorkezdési időpont nélkül.' },
  { id: 'remix', title: 'Rádió 69 Remix', description: 'Folyamatosan frissülő remix- és zenei kínálat, fix műsorkezdési időpont nélkül.' },
];

type ShowDefinition = {
  id: string; title: string; host?: string; description?: string;
  seasonStart?: string; seasonEnd?: string; seasonLabel?: string;
  reminderLeadMinutes?: number; reminderEnabled?: boolean;
};

type SlotDefinition = { day: number; time: string; showId: string; repeat?: boolean; endTime?: string };

// A weboldal show-schedule.json fájljának offline tartaléka (Europe/Budapest).
const DEFAULT_SHOWS: ShowDefinition[] = [
  { id: 'vekker', title: 'Vekker', host: 'Frenkl András' },
  { id: 'delelo', title: 'Delelő – A délelőtt hangja' },
  { id: 'delutani-lazito', title: 'Délutáni Lazító', description: 'Kapcsolj ki, mi bekapcsolunk.' },
  { id: 'zene-doboz', title: 'Zene Doboz', host: 'Szabolcsi Dávid' },
  { id: 'back-in-time', title: 'Back in Time – Vissza az időben', host: 'Balu', description: '1970–2022' },
  { id: 'nightmix', title: 'NightMix', host: 'Frenkl András' },
  { id: 'retro-korut', title: 'Retró körút', host: 'Dombi Ákos' },
  { id: 'magyarok', title: 'MagyarOK' },
  { id: 'clubchart', title: 'ClubChart', host: 'Frenkl András' },
  { id: 'kangoo-jam', title: 'Kangoo Jam' },
  { id: 'begurulva', title: 'Begurulva – Autó és kütyümustra', host: 'Berta István' },
  { id: 'magyar-top-40', title: 'Magyar Top 40', host: 'Szabolcsi Dávid (Dave)' },
  { id: 'zsivanyok-podcast', title: 'Zsiványok Podcast', host: 'Szabolcsi Dávid (Dave)', seasonStart: '10-01', seasonEnd: '05-31', seasonLabel: 'Október 1. – május 31.' },
  { id: 'dj-sav', title: 'DJ Sáv', description: 'A Rádió69 DJ-i veszik át az irányítást pörgős mixekkel.' },
  { id: 'hangposta', title: 'Hangposta – Kívánságműsor', description: 'A Délutáni Lazító műsorblokkjában.' },
];

// A nap indexe JavaScript szerint: 0 = vasárnap, 1 = hétfő, ... 6 = szombat.
const DEFAULT_SLOTS: SlotDefinition[] = [
  { day: 1, time: '07:00', showId: 'vekker' }, { day: 1, time: '10:00', showId: 'delelo' },
  { day: 1, time: '12:00', showId: 'delutani-lazito' }, { day: 1, time: '15:00', showId: 'zene-doboz' },
  { day: 1, time: '18:00', showId: 'back-in-time' }, { day: 1, time: '20:00', showId: 'nightmix', repeat: true },
  { day: 2, time: '07:00', showId: 'vekker' }, { day: 2, time: '10:00', showId: 'delelo' },
  { day: 2, time: '12:00', showId: 'delutani-lazito' }, { day: 2, time: '15:00', showId: 'retro-korut', repeat: true },
  { day: 2, time: '18:00', showId: 'magyarok' }, { day: 2, time: '20:00', showId: 'clubchart', repeat: true },
  { day: 3, time: '07:00', showId: 'vekker' }, { day: 3, time: '10:00', showId: 'delelo' },
  { day: 3, time: '12:00', showId: 'delutani-lazito' }, { day: 3, time: '15:00', showId: 'kangoo-jam', repeat: true },
  { day: 3, time: '18:00', showId: 'begurulva' }, { day: 3, time: '20:00', showId: 'zene-doboz', repeat: true },
  { day: 4, time: '07:00', showId: 'vekker' }, { day: 4, time: '10:00', showId: 'delelo' },
  { day: 4, time: '12:00', showId: 'delutani-lazito' }, { day: 4, time: '15:00', showId: 'magyarok', repeat: true },
  { day: 4, time: '18:00', showId: 'retro-korut' }, { day: 4, time: '20:00', showId: 'back-in-time', repeat: true },
  { day: 5, time: '07:00', showId: 'vekker' }, { day: 5, time: '10:00', showId: 'delelo' },
  { day: 5, time: '12:00', showId: 'delutani-lazito' }, { day: 5, time: '15:00', showId: 'magyar-top-40', repeat: true },
  { day: 5, time: '18:00', showId: 'zsivanyok-podcast' }, { day: 5, time: '21:00', showId: 'nightmix' },
  { day: 6, time: '07:00', showId: 'vekker' }, { day: 6, time: '10:00', showId: 'delelo' },
  { day: 6, time: '12:00', showId: 'delutani-lazito' }, { day: 6, time: '12:00', showId: 'hangposta' },
  { day: 6, time: '16:00', showId: 'dj-sav' },
  { day: 0, time: '07:00', showId: 'vekker' }, { day: 0, time: '10:00', showId: 'delelo' },
  { day: 0, time: '12:00', showId: 'delutani-lazito' }, { day: 0, time: '12:00', showId: 'magyar-top-40' },
  { day: 0, time: '16:00', showId: 'dj-sav' }, { day: 0, time: '18:00', showId: 'clubchart' },
  { day: 0, time: '19:00', showId: 'zsivanyok-podcast', repeat: true }, { day: 0, time: '20:00', showId: 'kangoo-jam' },
];

function shortTime(value: string | null | undefined): string {
  return value ? String(value).slice(0, 5) : '';
}

function seasonIsActive(start?: string | null, end?: string | null, date = new Date()): boolean {
  if (!start || !end) return true;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Budapest', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const current = `${values.month}-${values.day}`;
  return start <= end ? current >= start && current <= end : current >= start || current <= end;
}

function buildReminderTrigger(dayOfWeek: number, startTime: string, leadMinutes: number) {
  const [hour, minute] = shortTime(startTime).split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  const minutesBeforeStart = hour * 60 + minute - Math.max(0, leadMinutes);
  const dayOffset = Math.floor(minutesBeforeStart / 1440);
  const minuteOfDay = ((minutesBeforeStart % 1440) + 1440) % 1440;
  // Normalizáljuk a hét napját több napos előidőnél is (a JS % negatív értéknél negatív maradhat).
  const jsDay = ((dayOfWeek + dayOffset) % 7 + 7) % 7;
  // Expo Notifications weekday: 1 = Sunday, 2 = Monday, ... 7 = Saturday.
  return { reminderWeekday: jsDay + 1, reminderHour: Math.floor(minuteOfDay / 60), reminderMinute: minuteOfDay % 60 };
}

function mapToScheduleItem(slot: any, show: any): WeeklyScheduleItem {
  const day = Number(slot.day_of_week);
  const startTime = shortTime(slot.start_time);
  const endTime = shortTime(slot.end_time) || undefined;
  const lead = Math.max(0, Number(show.reminder_lead_minutes ?? 15) || 0);
  const trigger = show.reminder_enabled !== false ? buildReminderTrigger(day, startTime, lead) : null;
  return {
    id: String(slot.id),
    showId: String(show.id),
    name: String(show.title || show.id),
    host: String(show.host || ''),
    day: DAY_NAMES[day === 0 ? 6 : day - 1] || 'Ismeretlen nap',
    dayOfWeek: day,
    time: startTime,
    startTime,
    ...(endTime ? { endTime } : {}),
    description: String(show.description || ''),
    isRepeat: Boolean(slot.is_repeat),
    reminderKey: String(show.id),
    ...(trigger || { reminderWeekday: day + 1, reminderHour: 0, reminderMinute: 0 }),
    reminderLeadMinutes: lead,
    reminderEnabled: show.reminder_enabled !== false,
    ...(show.season_start ? { seasonStart: String(show.season_start) } : {}),
    ...(show.season_end ? { seasonEnd: String(show.season_end) } : {}),
    ...(show.season_label ? { seasonLabel: String(show.season_label) } : {}),
    seasonActive: seasonIsActive(show.season_start, show.season_end),
  };
}

function buildDefaultSchedule(): WeeklyScheduleItem[] {
  const showMap = new Map(DEFAULT_SHOWS.map((show) => [show.id, show]));
  return DEFAULT_SLOTS.map((slot, index) => {
    const show = showMap.get(slot.showId)!;
    return mapToScheduleItem({ id: `default-${index + 1}`, day_of_week: slot.day, start_time: slot.time, end_time: slot.endTime, is_repeat: slot.repeat }, {
      ...show, reminder_enabled: show.reminderEnabled ?? true, reminder_lead_minutes: show.reminderLeadMinutes ?? 15,
    });
  }).sort((a, b) => (a.dayOfWeek === 0 ? 7 : a.dayOfWeek) - (b.dayOfWeek === 0 ? 7 : b.dayOfWeek) || a.time.localeCompare(b.time));
}

export const DEFAULT_WEEKLY_SCHEDULE = buildDefaultSchedule();

export async function fetchWeeklySchedule(): Promise<WeeklyScheduleItem[]> {
  const [showsResult, slotsResult] = await Promise.all([
    supabase.from('radio69_shows')
      .select('id,title,host,description,season_start,season_end,season_label,is_active,reminder_enabled,reminder_lead_minutes,sort_order')
      .eq('is_active', true).order('sort_order', { ascending: true }),
    supabase.from('radio69_schedule_slots')
      .select('id,show_id,day_of_week,start_time,end_time,is_repeat,is_active,sort_order')
      .eq('is_active', true).order('day_of_week', { ascending: true }).order('start_time', { ascending: true }).order('sort_order', { ascending: true }),
  ]);

  if (showsResult.error || slotsResult.error) {
    throw showsResult.error || slotsResult.error;
  }

  const showMap = new Map((showsResult.data ?? []).map((show: any) => [String(show.id), show]));
  const result = (slotsResult.data ?? [])
    .filter((slot: any) => showMap.has(String(slot.show_id)))
    .map((slot: any) => mapToScheduleItem(slot, showMap.get(String(slot.show_id))))
    .sort((a, b) => (a.dayOfWeek === 0 ? 7 : a.dayOfWeek) - (b.dayOfWeek === 0 ? 7 : b.dayOfWeek) || a.time.localeCompare(b.time));

  // Üres vagy még fel nem töltött központi táblák esetén az alkalmazás maradjon használható.
  if (result.length === 0) {
    throw new Error('A központi heti műsorrend még üres.');
  }

  return result;
}

function parseTime(value?: string): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]); const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function occurrenceFor(item: WeeklyScheduleItem, date: Date, inferredEndMinutes?: number): { start: Date; end: Date } | null {
  const startMinutes = parseTime(item.startTime);
  if (startMinutes === null) return null;
  const endMinutes = parseTime(item.endTime) ?? inferredEndMinutes ?? Math.min(1439, startMinutes + 60);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  end.setHours(Math.floor(endMinutes / 60), endMinutes % 60, 0, 0);
  if (endMinutes <= startMinutes) end.setDate(end.getDate() + 1);
  return { start, end };
}

function describeOccurrence(item: WeeklyScheduleItem, date: Date): string {
  const day = DAY_NAMES[date.getDay() === 0 ? 6 : date.getDay() - 1];
  return `${day} · ${item.time}`;
}

export function getScheduleWidgetProps(schedule: WeeklyScheduleItem[], now: Date = new Date()): Radio69ScheduleWidgetProps {
  const currentCandidates: Array<{ item: WeeklyScheduleItem; start: Date }> = [];
  const upcomingCandidates: Array<{ item: WeeklyScheduleItem; start: Date }> = [];
  for (const item of schedule) {
    // A szezonon kívüli műsor ne jelenjen meg aktuális/következő adásként a widgeten.
    if (!item.seasonActive) continue;
    for (let offset = -1; offset <= 7; offset += 1) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      if (date.getDay() !== item.dayOfWeek) continue;
      const laterStarts = schedule.filter((other) => other.dayOfWeek === item.dayOfWeek && other.startTime > item.startTime)
        .map((other) => parseTime(other.startTime)).filter((value): value is number => value !== null);
      const inferredEnd = laterStarts.length ? Math.min(...laterStarts) : undefined;
      const occurrence = occurrenceFor(item, date, inferredEnd);
      if (!occurrence) continue;
      if (occurrence.start <= now && occurrence.end > now) currentCandidates.push({ item, start: occurrence.start });
      else if (occurrence.start > now) upcomingCandidates.push({ item, start: occurrence.start });
    }
  }
  currentCandidates.sort((a, b) => b.start.getTime() - a.start.getTime());
  upcomingCandidates.sort((a, b) => a.start.getTime() - b.start.getTime());
  const current = currentCandidates[0]; const next = upcomingCandidates[0];
  const currentTitle = current?.item.name || 'Most nincs fix időpontú műsor';
  const nextTitle = next?.item.name || 'Nincs meghirdetett műsor';
  return {
    currentTitle,
    currentSubtitle: current ? describeOccurrence(current.item, current.start) : 'Rádió69 · online adás',
    nextTitle,
    nextSubtitle: next ? describeOccurrence(next.item, next.start) : 'Nézd meg később a friss műsorrendet',
    updatedLabel: `FRISSÍTVE · ${now.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}`,
  };
}
