import {
  indexTerms,
  isEmptyImport,
  parseSavedTerms,
  planView,
  type CentralPlan,
  type HrImportBody,
  type HrTerms,
} from './central.terms';

const plan: CentralPlan = {
  id: 'hpl_1',
  name: 'Kunduzgi',
  shift: 'day',
  payType: 'monthly',
  checkIn: '09:00',
  checkOut: '18:00',
  breakStart: null,
  breakEnd: null,
  overtimeIn: null,
  overtimeOut: null,
  checkPenalty: true,
  breakPenalty: false,
  overtimePenalty: false,
  workDays: [1, 2, 3, 4, 5],
};
const leave = {
  type: 'days' as const,
  dateFrom: '2026-10-07',
  dateTo: '2026-10-07',
  date: null,
  timeFrom: null,
  timeTo: null,
  comment: null,
};
const terms: HrTerms = {
  plans: [plan],
  staff: [
    { uid: 'a', planId: 'hpl_1', penaltyEnabled: true },
    { uid: 'b', planId: null, penaltyEnabled: true },
    { uid: 'c', planId: 'hpl_yoq', penaltyEnabled: true },
  ],
  leaves: [
    { uid: 'a', ...leave },
    { uid: 'notanish', ...leave },
  ],
};

describe('markazdagi reja va ruxsatlar', () => {
  it('xodim bo‘yicha guruhlanadi; rejasiz xodimda jarima yo‘q', () => {
    const index = indexTerms(terms);
    expect(index.get('a')).toEqual({ plan, penaltyEnabled: true, leaves: [{ ...leave, id: 0 }] });
    expect(index.get('b')).toEqual({ plan: null, penaltyEnabled: false, leaves: [] });
    expect(index.get('c')).toEqual({ plan: null, penaltyEnabled: false, leaves: [] });
    expect(index.has('notanish')).toBe(false);
  });

  it('ekranga markaz raqami chiqmaydi', () => {
    expect(planView(plan)).toMatchObject({ id: 0, name: 'Kunduzgi', checkIn: '09:00' });
  });

  it('oylik yuritilmagan bo‘lsa ko‘chiradigan narsa yo‘q', () => {
    const pay = { uid: 'a', salary: 0, overtimeRate: 0, overtimeType: 'hourly' as const, planRef: null, penaltyEnabled: false };
    const empty: HrImportBody = { staff: [], plans: [], penalties: [], terms: [pay], leaves: [], payments: [] };
    expect(isEmptyImport(empty)).toBe(true);
    expect(isEmptyImport({ ...empty, terms: [pay, { ...pay, uid: 'b', salary: 1 }] })).toBe(false);
    expect(isEmptyImport({ ...empty, penalties: [{ payType: 'monthly', thresholdMinutes: 1, amount: 1, kind: 'fixed' }] })).toBe(false);
  });

  it('saqlangan nusxa: buzilgan bo‘lsa e’tiborga olinmaydi', () => {
    expect(parseSavedTerms(JSON.stringify({ revision: 'r', terms }))).toEqual({ revision: 'r', terms });
    for (const bad of [null, '', '{', '{}', '{"revision":"r","terms":{"plans":[]}}']) {
      let result: unknown = null;
      expect(() => (result = parseSavedTerms(bad))).not.toThrow();
      expect(result).toBeNull();
    }
  });
});
