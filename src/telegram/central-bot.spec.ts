import { botIdOf, centralFrom, parseCentral, staffLink } from './central-bot';

const TOKEN = '555555555:AAFfHrBotTokenForTestsOnly_01234567890';
const config = {
  bot: { token: TOKEN, username: 'nyff_hr_bot' },
  language: 'ru',
  eventMode: 'first',
  branchName: 'Chilonzor',
  managers: ['1', '2'],
};

describe('umumiy HR boti', () => {
  it('token qaysi botniki', () => {
    expect(botIdOf(TOKEN)).toBe('555555555');
    for (const bad of [null, undefined, '', 'abc:def']) expect(botIdOf(bad)).toBeNull();
  });

  it('markaz sozlamalari; bot ulanmagan bo‘lsa — null (o‘z boti davom etadi)', () => {
    expect(centralFrom(config, 'br_1')).toEqual({
      token: TOKEN,
      username: 'nyff_hr_bot',
      language: 'ru',
      eventMode: 'first',
      branchName: 'Chilonzor',
      branchId: 'br_1',
      managers: ['1', '2'],
    });
    expect(centralFrom({ ...config, language: 'xx', eventMode: 'xx' }, 'br_1')).toMatchObject({
      language: 'uz',
      eventMode: 'all',
    });
    expect(centralFrom({ ...config, bot: null }, 'br_1')).toBeNull();
  });

  it('saqlangan nusxa qayta o‘qiladi, buzilgani — yo‘q', () => {
    const central = centralFrom(config, 'br_1');
    expect(parseCentral(JSON.stringify(central))).toEqual(central);
    for (const bad of [null, '{', '{}', '{"token":"1:a"}']) expect(parseCentral(bad)).toBeNull();
  });

  it('xodim havolasi: umumiy botda filiali bilan, Telegram chegarasidan (64) oshmaydi', () => {
    expect(staffLink('bot', 'AbCdEf-12_345678', null)).toBe('https://t.me/bot?start=S-AbCdEf-12_345678');
    const link = staffLink('bot', 'AbCdEf-12_345678', 'br_0123456789abcdef');
    expect(link).toBe('https://t.me/bot?start=S-br_0123456789abcdef-AbCdEf-12_345678');
    expect(link.split('start=')[1].length).toBeLessThanOrEqual(64);
  });
});
