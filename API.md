# NYFF HR API kontrakti

Backend (`NestJS_HR_System_NYFF`) va UI (`ReactJS_HR_System_NYFF`) shu fayl bo'yicha quriladi. O'zgarish kiritilsa — avval shu fayl yangilanadi.
Bu — HR tizimining NYFF (New York Fast Food) versiyasi: asli (`NestJS_HR_System`) bilan bir xil, ustiga
[NYFF markazi](#nyff-markazi--nyff) va [HR davomat admin panelda](#hr-davomat-admin-panelda--central) bo'limlari.

## Umumiy

- Baza manzil: `/api`. Dev'da UI (5174) `/api` ni `http://localhost:3001` ga proxy qiladi.
- JSON. Autentifikatsiya: `Authorization: Bearer <token>`. Rasm endpointlari (`GET .../photo`) uchun `?token=<token>` ham qabul qilinadi (`<img src>` sarlavha yubora olmaydi).
- Sana `YYYY-MM-DD`, oy `YYYY-MM`, reja vaqti `HH:MM`, hodisa vaqti `HH:MM:SS`, vaqt belgisi ISO 8601. Vaqt zonasi `Asia/Tashkent`.
- Pul — butun son (so'm).
- Sahifalash: `?page=1&limit=20` → `{ items, total, page, limit }`. `limit=0` — hammasi (Excel eksport uchun).
- Xato javobi: `{ statusCode, message, code? }`. `message` matn yoki matnlar massivi (validatsiya). UI `code` ni i18n orqali tarjima qiladi, bo'lmasa `message` ni ko'rsatadi.

### Xato kodlari
| code | HTTP | Ma'nosi |
|---|---|---|
| `SETUP_REQUIRED` | 403 | Admin hali yaratilmagan |
| `SETUP_DONE` | 409 | Admin allaqachon bor |
| `INVALID_CREDENTIALS` | 401 | Login yoki parol noto'g'ri |
| `WRONG_PASSWORD` | 400 | Joriy parol noto'g'ri |
| `EMPLOYEE_NO_TAKEN` | 409 | Tabel raqami band |
| `PLAN_IN_USE` | 409 | Ish rejasi xodimlarga biriktirilgan |
| `DEVICE_IP_TAKEN` | 409 | Bu IP bilan qurilma bor |
| `DEVICE_UNREACHABLE` | 502 | Qurilmaga ulanib bo'lmadi |
| `DEVICE_AUTH_FAILED` | 502 | Qurilma login/paroli noto'g'ri |
| `DEVICE_ERROR` | 502 | Qurilma xato qaytardi |
| `TELEGRAM_TOKEN_INVALID` | 400 | Bot tokeni noto'g'ri |
| `TELEGRAM_NOT_CONFIGURED` | 400 | Bot ulanmagan |
| `STAFF_DISMISSED` | 409 | Xodim ishdan bo'shatilgan |
| `NYFF_INVALID_URL` | 400 | NYFF server manzili noto'g'ri |
| `NYFF_INVALID_KEY` | 400 | HR kaliti shakli noto'g'ri |
| `NYFF_KEY_REJECTED` | 400 | Markaz kalitni qabul qilmadi (noto'g'ri yoki yangilangan) |
| `NYFF_UNREACHABLE` | 502 | Markazga ulanib bo'lmadi |
| `NYFF_NOT_CONFIGURED` | 400 | NYFF ulanmagan |
| `HR_CENTRAL` | 409 | Oylik, ish rejasi, jarima, ruxsat, to'lov — NYFF admin panelida (`/central`) |
| `HR_MOVING` | 409 | Oylik ma'lumotlari admin panelga ko'chyapti — xodim hozircha o'chirilmaydi |
| `TELEGRAM_CENTRAL` | 409 | Bot NYFF admin panelida sozlanadi (umumiy HR boti) |

## Enum'lar

| Nomi | Qiymatlar |
|---|---|
| `Shift` | `day` (Kunduzgi), `night` (Tungi), `full` (To'liq) |
| `PayType` | `monthly` (Oylik), `daily` (Kunlik), `hourly` (Soatbay) |
| `OvertimeType` | `hourly` (soatbay), `bonus` (har qo'shimcha ish uchun bonus) |
| `PenaltyKind` | `fixed` (summa), `percent` (foiz) |
| `Gender` | `male`, `female` |
| `StaffStatus` | `active`, `dismissed` |
| `AttendanceStatus` | `checkIn`, `checkOut`, `breakOut` (tushlikka chiqish), `breakIn` (tushlikdan qaytish), `overtimeIn`, `overtimeOut` |
| `LeaveType` | `days` (sanalar oralig'i), `hours` (bir kun, soat oralig'i) |
| `PaymentType` | `advance` (Avans), `debt` (Qarz), `bonus` (Bonus), `salary` (Oylik) |
| `PaymentMethod` | `cash` (Naqd), `card` (Karta), `corporate` (Korporativ) |
| `EventSource` | `push` (jonli), `sync` (qurilmadan sinxronlangan) |
| `SubscriberKind` | `manager` (rahbar), `staff` (xodim) |
| `DeviceSyncStatus` | `ok`, `pending`, `error` |
| `DayStatus` | `present`, `late`, `absent`, `leave`, `dayOff`, `future`, `noPlan`, `inactive` |

`workDays` — ISO hafta kunlari massivi: `1` Dushanba … `7` Yakshanba.

`DayStatus`: `noPlan` — xodim rejasiz va o'sha kuni hodisa yo'q; `inactive` — kun xodim tizimga qo'shilishidan oldin yoki ishdan bo'shatilganidan keyin (hodisasiz). `inactive` kunlar "kelmadi" va ish kunlari soniga kirmaydi; xodim kartasida ko'rsatilmaydi.

## Auth

| Method | Path | Body | Javob |
|---|---|---|---|
| GET | `/auth/status` (ochiq) | — | `{ setupRequired: boolean }` |
| POST | `/auth/setup` (ochiq) | `{ login, password }` (parol ≥ 6) | `{ token, admin: { id, login } }` |
| POST | `/auth/login` (ochiq) | `{ login, password }` | `{ token, admin: { id, login } }` |
| GET | `/auth/me` | — | `{ id, login }` |
| PATCH | `/auth/password` | `{ currentPassword, newPassword }` | `204` |

Token muddati — 7 kun.

## Ish rejasi — `/plans`

```ts
Plan {
  id: number; name: string; shift: Shift; payType: PayType;
  checkIn: string | null; checkOut: string | null;          // 'HH:MM'
  breakStart: string | null; breakEnd: string | null;       // abetga kirish / abetdan chiqish
  overtimeIn: string | null; overtimeOut: string | null;
  checkPenalty: boolean; breakPenalty: boolean; overtimePenalty: boolean;
  workDays: number[];                                       // [1,2,3,4,5]
  staffCount: number;                                       // faqat ro'yxatda
  createdAt: string; updatedAt: string;
}
```
`GET /plans` → `Plan[]` · `POST /plans` · `PATCH /plans/:id` · `DELETE /plans/:id` (`PLAN_IN_USE`).
Create/Update body — `Plan` maydonlari (`id`, `staffCount`, vaqt belgilarisiz). `name`, `shift`, `payType`, `checkIn`, `checkOut`, `workDays` — majburiy.

## Jarima — `/penalties`

```ts
Penalty { id: number; payType: PayType; thresholdMinutes: number; amount: number; kind: PenaltyKind; }
```
`GET /penalties` → `Penalty[]` (payType, thresholdMinutes bo'yicha saralangan) · `POST` · `PATCH /:id` · `DELETE /:id`.
`kind = percent` bo'lsa `amount` — foiz (0–100).

## Xodimlar — `/staff`

```ts
StaffPlanRef { id: number; name: string; shift: Shift; payType: PayType }

Staff {
  id: number; employeeNo: number;
  firstName: string; lastName: string; middleName: string | null; fullName: string;
  birthDate: string | null; gender: Gender | null; phone: string | null; address: string | null;
  salary: number; overtimeRate: number; overtimeType: OvertimeType;
  planId: number | null; plan: StaffPlanRef | null;
  penaltyEnabled: boolean;          // planId = null bo'lsa doim false (backend majburlaydi)
  telegramNotify: boolean;
  telegramSubscribed: boolean;      // xodimning shaxsiy havolasi orqali obuna bo'lganmi
  hasPhoto: boolean; photoVersion: number;   // rasm bazada; URL keshini yangilash uchun: ?v=photoVersion
  status: StaffStatus; dismissedAt: string | null;
  createdAt: string; updatedAt: string;
}

StaffDetail extends Staff {
  deviceSync: { deviceId: number; deviceName: string; status: DeviceSyncStatus; error: string | null; updatedAt: string }[];
}

DeviceSyncResult { deviceId: number; deviceName: string; ok: boolean; error: string | null }
```

| Method | Path | Body / Query | Javob |
|---|---|---|---|
| GET | `/staff` | `search, status=active\|dismissed, planId, page, limit` | sahifalangan `Staff` |
| GET | `/staff/next-employee-no` | — | `{ employeeNo }` |
| GET | `/staff/:id` | — | `StaffDetail` |
| POST | `/staff` | `StaffInput` | `StaffDetail` |
| PATCH | `/staff/:id` | `Partial<StaffInput>` | `StaffDetail` |
| DELETE | `/staff/:id` | — | `204` (qurilmalardan ham o'chiriladi) |
| POST | `/staff/:id/photo` | multipart `photo` (jpeg/png, ≤ 10 MB) | `StaffDetail` |
| GET | `/staff/:id/photo` | `?token&v` | `image/jpeg` |
| POST | `/staff/:id/sync` | — | `{ results: DeviceSyncResult[] }` |
| POST | `/staff/:id/dismiss` | `{ date }` | `StaffDetail` |
| POST | `/staff/:id/restore` | — | `StaffDetail` |
| GET | `/staff/:id/telegram-link` | — | `{ url: string \| null }` (bot ulanmagan bo'lsa `null`) |
| POST | `/staff/:id/telegram-link/regenerate` | — | `{ url }` |

`StaffInput`: `employeeNo` (≥ 1, majburiy), `firstName`, `lastName` (majburiy), `middleName?`, `birthDate?`, `gender?`, `phone?`, `address?`, `salary` (≥ 0), `overtimeRate?` (≥ 0, standart 0), `overtimeType?` (standart `hourly`), `planId?` (null — rejasiz), `penaltyEnabled?`, `telegramNotify?` (standart true). HR davomat admin panelda bo'lsa (`/central` → `hr: true`) `salary` ham ixtiyoriy va oylik maydonlari yozilmaydi (boshqa qiymat — `HR_CENTRAL`).

**Qurilmalar bilan sinxronlash avtomatik.** Xodim yaratilganda, o'zgarganda, rasmi yuklanganda, bo'shatilganda yoki tiklanganda backend o'zgarishni hamma qurilmaga yuboradi. Qurilma o'chiq bo'lsa holat `pending` bo'lib qoladi va qurilma qayta onlayn bo'lganda (yoki har 5 daqiqada) qayta urinadi. `POST /staff/:id/sync` — qo'lda qayta yuborish.

## Qurilmalar — `/devices`

```ts
Device {
  id: number; name: string; ip: string; port: number; useHttps: boolean; username: string;  // parol qaytarilmaydi
  model: string | null; serialNo: string | null; mac: string | null; firmware: string | null;
  checkEnabled: boolean; breakEnabled: boolean; overtimeEnabled: boolean;
  online: boolean; lastSeenAt: string | null; lastSyncAt: string | null; lastError: string | null;
  pendingStaff: number;              // pending/error holatidagi xodimlar soni
  createdAt: string; updatedAt: string;
}
DeviceStep { name: string; ok: boolean; error: string | null }
DeviceUser { employeeNo: string; name: string; hasFace: boolean; existsInSystem: boolean }
```

| Method | Path | Body | Javob |
|---|---|---|---|
| GET | `/devices` | — | `Device[]` |
| POST | `/devices/test` | `{ ip, port?, useHttps?, username, password }` | `{ ok: true, model, serialNo, firmware }` yoki xato (`DEVICE_UNREACHABLE`/`DEVICE_AUTH_FAILED`) |
| POST | `/devices` | `DeviceInput` | `Device` (ulanib bo'lmasa ham saqlanadi: `online=false`, `lastError`) |
| PATCH | `/devices/:id` | `Partial<DeviceInput>` (bo'sh `password` — o'zgarmaydi) | `Device` |
| DELETE | `/devices/:id` | — | `204` |
| POST | `/devices/:id/apply` | — | `{ steps: DeviceStep[] }` (soat, tugmalar, hodisa manzili) |
| POST | `/devices/:id/sync-events` | — | `{ imported: number }` |
| POST | `/devices/:id/sync-staff` | — | `{ total, ok, failed }` (hamma faol xodimni qayta yuborish) |
| GET | `/devices/:id/users` | — | `DeviceUser[]` |
| POST | `/devices/:id/import` | `{ employeeNos: string[] }` | `{ imported: number, skipped: number }` |

`DeviceInput`: `name`, `ip`, `port?` (80), `useHttps?` (false), `username`, `password`, `checkEnabled`, `breakEnabled`, `overtimeEnabled`.
Tugma bayroqlari o'zgarsa backend ularni darhol qurilmaga qo'llaydi.
Import: terminaldagi ism `Ism Familiya ...` bo'lib ajratiladi, yuz rasmi bilan birga, `salary = 0`, rejasiz.

## Hodisalar — `/events`

```ts
AccessEvent {
  id: number; occurredAt: string; date: string; time: string;
  employeeNo: string; staffId: number | null; staffName: string | null;
  staffHasPhoto: boolean; staffPhotoVersion: number;   // ro'yxatda xodimning asosiy rasmi ko'rsatiladi
  status: AttendanceStatus;          // samarali yo'nalish (tugmasiz bo'lsa navbat bilan aniqlangan)
  rawStatus: AttendanceStatus | null; // terminal yuborgan qiymat
  ignored: boolean;                  // hisobga olinmagan: terminal tugma rejimida, lekin tugma bosilmagan
  label: string | null;
  deviceId: number; deviceName: string; source: EventSource;
}
```
`GET /events?dateFrom&dateTo&staffId&deviceId&search&page&limit` → sahifalangan `AccessEvent` (yangisi birinchi).
`ignored` — qurilmada kamida bitta tugma guruhi yoqilgan (`checkEnabled`, `breakEnabled` yoki `overtimeEnabled`), lekin
hodisa tugmasiz kelgan (`rawStatus = null`; terminal tugma bosilmasa ham yuzni tanib hodisa yuboradi). Hodisa kelgan
paytda belgilanadi. Bunday hodisa ro'yxatda qoladi, lekin davomat, oylik, bosh sahifa, Telegram va NYFF'ga ta'sir
qilmaydi. Tugmasi yo'q qurilmada tugmasiz hodisa — oddiy holat (navbat bilan kirish/chiqish), `ignored = false`.
Hodisa surati API orqali berilmaydi: u saqlanmaydi, faqat Telegram xabari bilan yuboriladi va yetkazilgach navbatdan ham o'chiriladi.

## Davomat — `/attendance`

```ts
EventRef { eventId: number | null; time: string; status: AttendanceStatus; label: string | null }

Segment {
  in: EventRef | null; out: EventRef | null;   // null — tugma bosilmagan (yoki hali ishda): vaqt hisoblanmaydi
  planIn: string | null; planOut: string | null;
  lateSeconds: number; earlySeconds: number; workSeconds: number;
  isOvertime: boolean; isLeave: boolean;
}

AttendanceDay {
  date: string; isWorkDay: boolean; status: DayStatus;
  leave: { id: number; type: LeaveType; comment: string | null } | null;
  segments: Segment[];               // rejasiz xodimda ham navbatli juftlar
  events: EventRef[];                // shu kunning hamma hodisalari (10 daqiqa ichida takror bosilgani ham)
  firstIn: string | null;            // birinchi segment kirishi
  lastOut: string | null;            // oxirgi segment yopilgan bo'lsa uning chiqishi (tushlikdan qaytgan — null)
  workSeconds: number; penaltySeconds: number; overtimeSeconds: number;
}

SalaryCalc {
  mode: 'calculated' | 'fixed';      // rejasiz — fixed (= salary)
  hourlyRate: number; earned: number; planAmount: number; normalAmount: number;
  penaltyAmount: number; overtimeAmount: number; total: number;
}

StaffAttendance {
  staff: Staff; plan: Plan | null;
  days: AttendanceDay[];
  totals: { workSeconds; normalSeconds; overtimeSeconds; penaltySeconds; planSeconds; overtimeCount; workDays; presentDays; absentDays: number };
  salary: SalaryCalc | null;         // null — oylik NYFF admin panelida (/central)
}
```

| Method | Path | Query | Javob |
|---|---|---|---|
| GET | `/attendance/staff/:id` | `dateFrom, dateTo, includeLeave` | `StaffAttendance` |
| GET | `/attendance/today` | `date?` (standart bugun) | `{ date, totalStaff, present, absent, late, onLeave, items: TodayItem[] }` |
| GET | `/attendance/summary` | `dateFrom, dateTo` | `{ date, present, absent, late }[]` (grafik) |
| GET | `/attendance/monthly` | `month, search, page, limit` | `{ month, days: string[], items: MonthlyRow[], total, page, limit }` |

```ts
TodayItem { staffId; employeeNo; fullName; planName: string | null; status: DayStatus; firstIn: string | null; lastOut: string | null; lateSeconds: number }
MonthlyRow { staffId; employeeNo; fullName; planName: string | null; days: Record<string, DayStatus>; presentDays; absentDays; lateDays; workSeconds: number }
```

## Ruxsat — `/leaves`

```ts
Leave {
  id: number; staffId: number; staffName: string; employeeNo: number; type: LeaveType;
  dateFrom: string | null; dateTo: string | null;      // type = days
  date: string | null; timeFrom: string | null; timeTo: string | null;  // type = hours
  comment: string | null; createdAt: string;
}
```
`GET /leaves?staffId&search&page&limit` → sahifalangan · `POST /leaves` body `LeaveInput & { staffId?: number; allStaff?: boolean }` → `{ created: number }` · `PATCH /leaves/:id` (`Partial<LeaveInput>`, berilmagan maydonlar saqlanadi) → `Leave` · `DELETE /leaves/:id`.
`LeaveInput`: `type`; `days` uchun `dateFrom`, `dateTo`; `hours` uchun `date`, `timeFrom`, `timeTo`; `comment?`.

## Moliya — `/payments`, `/finance`

```ts
Payment {
  id: number; staffId: number; staffName: string; employeeNo: number;
  type: PaymentType; amount: number; method: PaymentMethod; comment: string | null;
  date: string; time: string; salarySnapshot: number; createdAt: string;
}
```

| Method | Path | Body / Query | Javob |
|---|---|---|---|
| GET | `/payments` | `staffId, month, type, page, limit` | sahifalangan `Payment` |
| POST | `/payments` | `{ staffId, type, amount, method, comment?, date?, time? }` | `Payment` |
| PATCH | `/payments/:id` | qisman | `Payment` |
| DELETE | `/payments/:id` | — | `204` |
| GET | `/finance/staff/:id` | `month` | `{ month, salary: SalaryCalc, paid, bonus, debt, debtTotal, toPay, payments: Payment[] }` |
| GET | `/finance/overview` | `month` | `{ month, budget, paid, remaining, debtTotal, debtors: {staffId, fullName, amount}[], unpaid: {staffId, fullName, salary, paid, remaining}[] }` |

- `paid` — shu oydagi `advance + salary`; `bonus`, `debt` — shu oydagi yig'indi; `debtTotal` — xodimning barcha qarzlari.
- `toPay = salary.total − paid` (manfiy — ortiqcha to'lov).
- `budget` — faol xodimlar `salary` yig'indisi; `remaining = budget − paid`.

## Telegram — `/telegram`

```ts
TelegramState {
  configured: boolean; botUsername: string | null; managerLink: string | null;
  language: 'uz' | 'ru';
  eventMode: 'all' | 'check' | 'daily';   // hammasi / faqat Kirish va Chiqish / kuniga bir marta: xodimning kundagi 1-Kirishi va 1-Chiqishi
  subscribers: { id: number; chatId: string; kind: SubscriberKind; staffId: number | null; staffName: string | null; telegramName: string | null; createdAt: string }[];
  pendingMessages: number;
  central: { branchName: string; managers: number } | null;   // umumiy HR boti ulangan
}
```
`GET /telegram` → `TelegramState` · `PUT /telegram/token` `{ token }` → `TelegramState` (`TELEGRAM_TOKEN_INVALID`) · `DELETE /telegram/token` → `TelegramState` · `PATCH /telegram/settings` `{ language?, eventMode? }` → `TelegramState` · `POST /telegram/manager-link/regenerate` → `TelegramState` · `DELETE /telegram/subscribers/:id` → `204` · `POST /telegram/test` → `{ sent: number }`.
Kelib-ketish xabari hisobga olinmagan hodisa (`AccessEvent.ignored`) uchun hech qaysi rejimda yuborilmaydi. Eski
versiyada saqlangan `eventMode = 'first'` ("kuniga faqat birinchi hodisa") o'qilganda `check` deb olinadi.

**Umumiy HR boti** (`central` bor): token, til, rejim va rahbarlar NYFF admin panelidan (AI → Telegram → "HR boti") keladi —
`managerLink: null`, `subscribers` da faqat xodimlar; token, sozlama va rahbar havolasi so'rovlari — `TELEGRAM_CENTRAL`.
Xodimning shaxsiy havolasi `S-<filial>-<kod>` ko'rinishida. Xabarni filialning o'zi yuboradi, rahbarlarnikida 🏢 filial
nomi bilan. Umumiy bot o'chirilsa yoki NYFF uzilsa — filial o'z eski boti va obunachilariga qaytadi (o'sha
botning o'zi umumiy qilib qo'yilgan bo'lsa, NYFF uzilganda u bilan faqat yuboradi — tinglash markazda qoladi).

## Sozlamalar — `/settings`

`GET /settings` → `{ companyName: string; serverUrls: string[] }` (`serverUrls` — kompyuterning LAN manzillari, masalan `http://192.168.1.10:3001`) · `PATCH /settings` `{ companyName }`.

## NYFF markazi — `/nyff`

Ixtiyoriy. Sozlansa, terminalda **Kirish / Chiqish** tugmasi bosib o'tilgan hodisalar NYFF markaziga
(`https://fast.newyork24.uz`) yuboriladi — NYFF kassir smenasini shunga qarab ochadi / yopadi. Sozlanmagan bo'lsa hech
narsa yuborilmaydi.

```ts
NyffState {
  url: string | null;          // https://fast.newyork24.uz (oxirida / siz)
  keyHint: string | null;      // 'br_3f2a9c1b.…a1b2' — kalitning o'zi qaytarilmaydi
  configured: boolean;
  branchName: string | null;   // kalit tekshirilganda markaz aytgan filial (markaz javob bermay saqlangan bo'lsa — null)
  queue: number;               // navbatda, markazga hali yetib bormagan hodisalar
  lastSentAt: string | null;
  lastSeenAt: string | null;   // markaz oxirgi marta javob bergan vaqt (ping yoki yuborish)
  lastError: string | null;    // 'network' — internet / markaz yo'q, 'unauthorized' — kalit qabul qilinmadi, boshqasi — markaz kodi
}
```
`GET /nyff` → `NyffState` · `PUT /nyff` `{ url, key, force? }` → `NyffState` — shakl tekshiriladi, keyin markazga
`ping`: kalit qabul qilinmasa — `NYFF_KEY_REJECTED`; markaz javob bermasa — `NYFF_UNREACHABLE`, `force: true` bilan
baribir saqlanadi (`NYFF_INVALID_URL`, `NYFF_INVALID_KEY`); boshqa filial kaliti kiritilsa navbat tozalanadi ·
`POST /nyff/test` → `NyffState` (filial nomi yangilanadi; `NYFF_NOT_CONFIGURED`, `NYFF_KEY_REJECTED`,
`NYFF_UNREACHABLE`) · `DELETE /nyff` → `NyffState` (sozlamalar va navbat o'chadi) · `POST /nyff/check` `{ url, key }` →
`{ branchName, changed }` — hech narsa saqlamaydi (xatolari `PUT` dagidek); `changed: true` — birinchi ulanish yoki boshqa
filial kaliti: ekran filial nomini tasdiqlatadi (xodimlar va oylik o'sha filialga yoziladi).

**Nima yuboriladi.** Yangi hodisa (push ham, terminal jurnalidan sinxron ham) — faqat terminalda Kirish (`checkIn`) yoki
Chiqish (`checkOut`) bosilgan va oxirgi 24 soat ichidagisi; tugmasiz, tushlik va qo'shimcha ish hodisalari — yo'q.
Har biridan faqat 4 maydon: `{ employeeNo, occurredAt, status, device }`. Bu — kassir smenasi uchun; hamma xodimning ismi
va o'tishlari davomat uchun alohida boradi (pastdagi bo'lim).

**Navbat** (`nyff_outbox`, bazada): hodisa kelishi bilan darhol, aks holda har 10 s da muddati kelganlari, eskisi
birinchi, 200 tadan. Markaz qabul qilsa — o'chadi. Tarmoq / 5xx — 10 s, 30 s, 1 daq, 2 daq, keyin har 5 daqiqada;
401 — 5 daqiqadan keyin (sozlama saqlansa yoki "Sinov" o'tsa — darhol); 400 — to'plam o'chiriladi (logda). 24 soatdan
eski hodisa yuborilmay o'chadi.

**"Tirikman" (ping).** Sozlangan bo'lsa HR ishga tushganda va har 5 daqiqada `GET /api/hr/ping` yuboradi — hodisa
bo'lmasa ham (markaz admin panelida filial kartochkasida "HR: 3 daqiqa oldin" ko'rinadi). Natija holatga yoziladi:
javob — `lastSeenAt` yangilanadi, filial nomi yangilanadi, `lastError` tozalanadi va kutib turgan navbat darhol
yuboriladi; 401 / 403 — `lastError: 'unauthorized'`; javob yo'q — `'network'`; boshqa xato — markaz kodi. Hodisa
muvaffaqiyatli yuborilganda ham `lastSeenAt` yangilanadi. `PUT /nyff` `force` bilan (markaz javob bermay) saqlansa —
`lastError: 'network'`, `lastSeenAt: null`.

**Markaz shartnomasi** (NYFF `API.md` — "HR tizimi"): sarlavha `X-Hr-Key: <filialning HR kaliti>` (NYFF admin panel →
Filiallar → «HR kaliti»; shakli `br_<filial>.<maxfiy qism>`). `GET /api/hr/ping` → `{ branch: { id, name } }`;
`POST /api/hr/events` `{ events: { employeeNo, occurredAt, status, device }[] }` (1..200) → `{ saved, ignored }`; kalit
noto'g'ri — `401`. Markaz `(filial, xodim, occurredAt)` bo'yicha takrorni tashlaydi — qayta yuborish xavfsiz.

## HR davomat admin panelda — `/central`

NYFF ulansa (2026-12-22) oylik, ish rejasi, jarima, ruxsat va to'lovlar NYFF admin panelining "HR davomat" bo'limida
yuritiladi; bu yerda xodim, yuz rasmi, terminal va o'tishlar qoladi. Alohida yoqish shart emas.

`GET /central` →

```ts
{
  hr: boolean;                 // true — oylik va davomat sozlamalari admin panelda (UI ularni ko'rsatmaydi)
  syncedAt: string | null;     // markaz bilan oxirgi muvaffaqiyatli almashinuv
  pending: number;             // markazga hali bormagan o'tishlar
  branchName: string | null;
  importError: string | null;  // markaz oylik ma'lumotlarini qabul qilmadi (kodi) — oylik hozircha shu yerda, 30 daqiqada bir uriniladi
  bot: { username: string; branchName: string; managers: number } | null;   // umumiy HR boti
}
```

`hr: true` bo'lganda:

- `/plans`, `/penalties`, `/leaves`, `/payments` — `GET` dan boshqasi `409 HR_CENTRAL`;
- `/staff` — `salary`, `overtimeRate` 0, `planId: null`, `plan` — markazdagi reja (`id: 0`) yoki `null`; yuborilgan oylik
  maydonlari yozilmaydi, bu yerdagidan boshqa qiymat bo'lsa — `409 HR_CENTRAL`. Ko'chirish tugamaguncha `DELETE` — `409 HR_MOVING`;
- `/attendance` — kunlar markazdagi reja va ruxsatlar bilan hisoblanadi, `staff/:id` da `salary: null`.

**Markazga nima boradi** (NYFF `API.md` 16.3, `src/central`): `POST /api/hr/sync` — xodimlar (tabel raqami, F.I.Sh., holati;
faqat o'zgarganda) va hamma o'tishlar (vaqti, holati, yorlig'i; ≤ 500 tadan, yangisi birinchi) — yangi o'tishda darhol,
aks holda daqiqada bir. Rasm, telefon, manzil yuborilmaydi. Javobda reja va ruxsatlar keladi, **oylik summasi kelmaydi**.
Internet uzilsa o'tishlar kutadi (`access_events.nyffSent`), davomat oxirgi olingan reja bilan ko'rsatiladi. Markaz
bazasi zaxiradan tiklangan yoki filial ma'lumoti tozalangan bo'lsa (`needEvents`) — hamma o'tish qayta yuboriladi.

**Ko'chirish.** Birinchi ulanishda shu yerdagi oylik, reja, jarima, ruxsat va to'lovlar bir marta markazga o'tadi
(`POST /api/hr/import`; oylik umuman yuritilmagan bo'lsa — ko'chirishsiz), shundan keyin `hr: true`. Ko'chirish boshlanishi
bilan bu yerdagi oylik yopiladi (`hr.moving`) va javob kelmasa, dastur qayta ishga tushsa ham yopiq turadi — markaz aniq rad
etmaguncha yoki NYFF uzilmaguncha. Faqat server manzili almashsa — hech narsa ochilmaydi. Bu yerdagi jadvallar o'chirilmaydi: NYFF uzilsa (`DELETE /nyff`) dastur yana
mustaqil ishlaydi — lekin admin panelda keyin kiritilganlari bu yerda bo'lmaydi,
bu yerda kiritilganlari ham admin panelga o'tmaydi. Markaz eski versiyada bo'lsa (`404`) hech
narsa o'zgarmaydi, daqiqada bir qayta so'raladi.

**Umumiy bot** (NYFF `API.md` 15.5): `POST /api/hr/bot/sync` har 5 soniyada — bot sozlamalari, xodimlarning Start / Stop
so'rovlari va admin kiritgan to'lov / ruxsat xabarlari (xodimga shu yerdan yuboriladi).

## Terminal uchun (UI ishlatmaydi)

- `POST /device-events` — terminal push (autentifikatsiyasiz, faqat ro'yxatdagi qurilma IP'laridan).
- `GET /health` → `{ ok: true }`.
