import { hasButtons, isIgnoredEvent, type DeviceButtons } from './event-rules';

const noButtons: DeviceButtons = { checkEnabled: false, breakEnabled: false, overtimeEnabled: false };
const checkOnly: DeviceButtons = { ...noButtons, checkEnabled: true };

describe('hasButtons', () => {
  it('hamma tugma o`chiq — tugma rejimi emas', () => {
    expect(hasButtons(noButtons)).toBe(false);
  });

  it('istalgan bitta guruh yoqilgan bo`lsa — tugma rejimi', () => {
    expect(hasButtons(checkOnly)).toBe(true);
    expect(hasButtons({ ...noButtons, breakEnabled: true })).toBe(true);
    expect(hasButtons({ ...noButtons, overtimeEnabled: true })).toBe(true);
  });
});

describe('isIgnoredEvent', () => {
  it('tugma rejimida tugma bosilmagan hodisa — hisobga olinmaydi', () => {
    expect(isIgnoredEvent(checkOnly, null)).toBe(true);
    expect(isIgnoredEvent({ ...noButtons, breakEnabled: true }, null)).toBe(true);
  });

  it('tugma rejimida tugma bosilgan hodisa — hisobga olinadi', () => {
    expect(isIgnoredEvent(checkOnly, 'checkIn')).toBe(false);
    expect(isIgnoredEvent(checkOnly, 'checkOut')).toBe(false);
    expect(isIgnoredEvent(checkOnly, 'breakOut')).toBe(false);
  });

  it('tugmasi yo`q terminalda tugmasiz hodisa — hisobga olinadi (navbat bilan kirish/chiqish)', () => {
    expect(isIgnoredEvent(noButtons, null)).toBe(false);
  });
});
