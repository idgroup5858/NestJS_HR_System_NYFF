import type { AttendanceStatus, LeaveType, PaymentMethod, PaymentType } from '../common/enums';

export type BotLanguage = 'uz' | 'ru';

const STATUS: Record<BotLanguage, Record<AttendanceStatus, string>> = {
  uz: {
    checkIn: '🟢 Kirish',
    checkOut: '🔴 Chiqish',
    breakOut: '🍽 Tushlikka chiqish',
    breakIn: '↩️ Tushlikdan qaytish',
    overtimeIn: "⏱ Qo'shimcha ishga keldi",
    overtimeOut: "🏁 Qo'shimcha ishdan ketdi",
  },
  ru: {
    checkIn: '🟢 Приход',
    checkOut: '🔴 Уход',
    breakOut: '🍽 Ушёл на обед',
    breakIn: '↩️ Вернулся с обеда',
    overtimeIn: '⏱ Начало сверхурочной работы',
    overtimeOut: '🏁 Конец сверхурочной работы',
  },
};

const PAYMENT_TYPE: Record<BotLanguage, Record<PaymentType, string>> = {
  uz: { advance: 'Avans', debt: 'Qarz', bonus: 'Bonus', salary: 'Oylik' },
  ru: { advance: 'Аванс', debt: 'Долг', bonus: 'Бонус', salary: 'Зарплата' },
};

const PAYMENT_METHOD: Record<BotLanguage, Record<PaymentMethod, string>> = {
  uz: { cash: 'Naqd', card: 'Karta', corporate: 'Korporativ' },
  ru: { cash: 'Наличные', card: 'Карта', corporate: 'Корпоративный' },
};

const TEXT = {
  uz: {
    staff: 'Xodim',
    device: 'Qurilma',
    synced: '🔄 Qurilmadan sinxronlandi (kompyuter o‘chiq paytdagi hodisa)',
    paymentAdded: "💳 <b>To'lov qo'shildi</b>",
    paymentRemoved: "❌ <b>To'lov bekor qilindi</b>",
    type: 'Turi',
    amount: 'Summa',
    method: 'Usuli',
    salary: 'Belgilangan oylik',
    paidThisMonth: 'Shu oy berilgan (avans + oylik)',
    debts: 'Jami qarzlar',
    comment: 'Izoh',
    sum: "so'm",
    leaveGranted: '🌴 <b>Sizga ruxsat berildi</b>',
    leaveRemoved: '❌ <b>Ruxsatingiz bekor qilindi</b>',
    from: 'Boshlanishi',
    to: 'Tugashi',
    duration: 'Davomiyligi',
    days: 'kun',
    hours: 'soat',
    minutes: 'daqiqa',
    welcomeManager: "✅ Siz rahbar sifatida obuna bo'ldingiz. Barcha xodimlarning kelib-ketishi va moliya xabarlari shu yerga keladi.\n\nObunani bekor qilish: /stop",
    welcomeStaff: "✅ {name}, siz obuna bo'ldingiz. Kelib-ketishingiz, oylik va ruxsat xabarlari shu yerga keladi.\n\nObunani bekor qilish: /stop",
    already: "ℹ️ Siz allaqachon obuna bo'lgansiz.",
    invalidLink: "⚠️ Havola noto'g'ri yoki eskirgan. Administratordan yangi havola so'rang.",
    stopped: '🔕 Obuna bekor qilindi.',
    help: "Bu bot HR tizimi xabarlarini yuboradi. Obuna bo'lish uchun administrator bergan havolani oching.",
    test: '✅ Test xabari. Telegram ulanishi ishlayapti.',
  },
  ru: {
    staff: 'Сотрудник',
    device: 'Устройство',
    synced: '🔄 Синхронизировано с устройства (событие, пока компьютер был выключен)',
    paymentAdded: '💳 <b>Добавлена выплата</b>',
    paymentRemoved: '❌ <b>Выплата отменена</b>',
    type: 'Тип',
    amount: 'Сумма',
    method: 'Способ',
    salary: 'Оклад',
    paidThisMonth: 'Выдано за месяц (аванс + зарплата)',
    debts: 'Всего долгов',
    comment: 'Комментарий',
    sum: 'сум',
    leaveGranted: '🌴 <b>Вам предоставлен отгул</b>',
    leaveRemoved: '❌ <b>Ваш отгул отменён</b>',
    from: 'Начало',
    to: 'Конец',
    duration: 'Длительность',
    days: 'дн.',
    hours: 'ч',
    minutes: 'мин',
    welcomeManager: '✅ Вы подписаны как руководитель. Сюда будут приходить приходы/уходы всех сотрудников и финансовые уведомления.\n\nОтписаться: /stop',
    welcomeStaff: '✅ {name}, вы подписаны. Сюда будут приходить ваши приходы/уходы, зарплата и отгулы.\n\nОтписаться: /stop',
    already: 'ℹ️ Вы уже подписаны.',
    invalidLink: '⚠️ Ссылка неверная или устарела. Попросите у администратора новую.',
    stopped: '🔕 Подписка отменена.',
    help: 'Этот бот присылает уведомления HR-системы. Чтобы подписаться, откройте ссылку от администратора.',
    test: '✅ Тестовое сообщение. Подключение Telegram работает.',
  },
} as const;

export type TextKey = keyof (typeof TEXT)['uz'];

export function text(lang: BotLanguage, key: TextKey, params?: Record<string, string>): string {
  const value: string = TEXT[lang][key];
  return params ? value.replace(/\{(\w+)\}/g, (match, name: string) => params[name] ?? match) : value;
}

export const statusLabel = (lang: BotLanguage, status: AttendanceStatus) => STATUS[lang][status];
export const paymentTypeLabel = (lang: BotLanguage, type: PaymentType) => PAYMENT_TYPE[lang][type];
export const paymentMethodLabel = (lang: BotLanguage, method: PaymentMethod) => PAYMENT_METHOD[lang][method];

/** 1234567 → "1 234 567". */
export function money(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** 'YYYY-MM-DD' → 'DD.MM.YYYY'. */
export function displayDate(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}.${m}.${y}`;
}

export function leaveDuration(lang: BotLanguage, type: LeaveType, from: string, to: string): string {
  if (type === 'days') {
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
    return `${days} ${text(lang, 'days')}`;
  }
  const [h1, m1] = from.split(':').map(Number);
  const [h2, m2] = to.split(':').map(Number);
  let minutes = h2 * 60 + m2 - (h1 * 60 + m1);
  if (minutes < 0) minutes += 24 * 60;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} ${text(lang, 'hours')} ${rest} ${text(lang, 'minutes')}` : `${hours} ${text(lang, 'hours')}`;
}
