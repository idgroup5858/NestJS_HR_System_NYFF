import { ATTENDANCE_STATUSES } from '../common/enums';
import { parseEventMode, shouldNotifyEvent } from './event-mode';

describe('parseEventMode', () => {
  it('saqlangan qiymat', () => {
    expect(parseEventMode('all')).toBe('all');
    expect(parseEventMode('check')).toBe('check');
    expect(parseEventMode('daily')).toBe('daily');
  });

  it('eski `first` rejimi — Kirish va Chiqishga o`tadi', () => {
    expect(parseEventMode('first')).toBe('check');
  });

  it('bo`sh yoki noma`lum qiymat — hammasi', () => {
    expect(parseEventMode(null)).toBe('all');
    expect(parseEventMode(undefined)).toBe('all');
    expect(parseEventMode('boshqa')).toBe('all');
  });
});

describe('shouldNotifyEvent', () => {
  it('`all` — har qanday hodisa', () => {
    for (const status of ATTENDANCE_STATUSES) expect(shouldNotifyEvent('all', status)).toBe(true);
  });

  it('`check` — Kirish ham, Chiqish ham keladi', () => {
    expect(shouldNotifyEvent('check', 'checkIn')).toBe(true);
    expect(shouldNotifyEvent('check', 'checkOut')).toBe(true);
  });

  it('`check` — tushlik va qo`shimcha ish kelmaydi', () => {
    for (const status of ['breakOut', 'breakIn', 'overtimeIn', 'overtimeOut'] as const) {
      expect(shouldNotifyEvent('check', status)).toBe(false);
    }
  });

  it('`daily` — faqat Kirish va Chiqish (kunning birinchisi ekanini notifier tekshiradi)', () => {
    expect(shouldNotifyEvent('daily', 'checkIn')).toBe(true);
    expect(shouldNotifyEvent('daily', 'checkOut')).toBe(true);
    for (const status of ['breakOut', 'breakIn', 'overtimeIn', 'overtimeOut'] as const) {
      expect(shouldNotifyEvent('daily', status)).toBe(false);
    }
  });
});
