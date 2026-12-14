const days = ['Su','Mo','Tu','We','Th','Fr','Sa'];
const day = '(?:Mo|Tu|We|Th|Fr|Sa|Su)';
const span = day + '(?:-' + day + ')?';
const rule = new RegExp('^(?:(' + span + '(?:,' + span + ')*) +)?(.+)$');

// Unknown schedules fail open. Evaluate in local wall time, including yesterday's spillover.
export function openAt(hours: string | null | undefined, date: Date): boolean | null {
  if (!hours?.trim() || hours.length > 1024) return null;
  const today = date.getDay();
  const yesterday = (today + 6) % 7;
  const now = date.getHours() * 60 + date.getMinutes();
  let current = false;
  let overnight = false;
  for (const clause of hours.split(';')) {
    const match = rule.exec(clause.trim().replace(/\s*,\s*/g, ','));
    if (!match) return null;
    const applies = (d: number) => !match[1] || match[1].split(',').some(range => {
      const [a,b] = range.split('-');
      const start = days.indexOf(a!);
      return (d-start+7)%7 <= (days.indexOf(b ?? a!)-start+7)%7;
    });
    const times = match[2]!;
    if (times === 'off' || times === 'closed') {
      if (applies(today)) current = overnight = false;
      if (applies(yesterday)) overnight = false;
      continue;
    }
    let active = false;
    let spill = false;
    for (const period of (times === '24/7' ? '00:00-24:00' : times).split(',')) {
      const parts = /^([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-4]):([0-5]\d)$/.exec(period);
      if (!parts) return null;
      const start = Number(parts[1])*60 + Number(parts[2]);
      const end = Number(parts[3])*60 + Number(parts[4]);
      if (end > 1440 || start === end) return null;
      active ||= now >= start && (end < start || now < end);
      spill ||= end < start && now < end;
    }
    if (applies(today)) current = active;
    if (applies(yesterday)) overnight = spill;
  }
  return current || overnight;
}

export function motion(speed?: number | null) {
  if (speed == null || !Number.isFinite(speed) || speed < 0) return 'unknown';
  if (speed > 20 / 3.6) return 'fast';
  return speed >= 0.5 && speed <= 2 ? 'walking' : 'other';
}
