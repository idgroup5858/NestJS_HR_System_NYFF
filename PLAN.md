# NYFF HR — reja va ishlar ro'yxati

> **Bosilmagan va takror bosilgan tugma (2026-12-25):** juftlash qoidalari markazdagi hisob bilan bir xil qilindi (5.2):
> 16 soatdan uzun smena juft emas (1-kuni «Chiqish», 2-kuni «Kirish» unutilsa 36 soatlik bitta smena — uch barobar pul
> chiqardi), faqat oxirgi «Kirish» yopiladi (Kirish×2, Chiqish×2 ikki marta hisoblanardi), o'sha tugma 10 daqiqa ichida
> yana bosilsa — takror, ruxsat yoki dam olish kuni kelgan odamning «Chiqish» i kechagi smenani yopmaydi. O'zgargani — faqat
> `calculator.ts`; API, baza va UI o'zgarmagan. Unit testlar 84 ta; tugmalari to'g'ri bosilgan kunlar avvalgidek chiqadi.
> Stavka tarixi, qo'lda yozilgan vaqt, "hozirgacha" summa, kunlik haqning 12 soatlik chegarasi va «Ishlamadi» holati — faqat
> markazda. **Filiallarga yangi versiyani
> o'rnatish shart emas:** oylik markaziy serverda hisoblanadi, bu tuzatish filialning o'z ekranlari (bosh sahifa, davomat,
> Excel) markaz bilan bir xil ko'rsatishi uchun — keyingi yangilanish bilan birga boradi. Installer yig'ilmagan.
>
> **Birlashtirildi (2026-12-23):** HR davomat / umumiy bot (13-bosqich) va 21-dekabrdagi tuzatish (`ignored`, xabar
> rejimlari) — bitta kodda. Hisobga olinmagan hodisa NYFF admin panelga ham yuborilmaydi; umumiy botning rejimlari ham
> `all` / `check` / `daily` (admin panelda tanlanadi). Migratsiya `UnsentIndex`. Unit testlar 75 ta. Installer — 0.2.3 (2026-12-25, juftlash tuzatishi bilan).
>
> **HR davomat admin panelda, umumiy bot (2026-12-22):** 13-bosqich tayyor — unit testlar 63 ta, uchidan-uchiga markaz + 3
> filial + soxta Telegram bilan tekshirilgan (uzilish, javob yo'qolishi, zaxiradan tiklanish holatlari ham). Real bot va terminal bilan — hali yo'q. O'rnatish tartibi:
> avval NYFF serveri, keyin har filialda yangi "NYFF HR" (manzil va kalit saqlanib qoladi), oxirida admin panelda bot tokeni.
>
> **Tuzatish (2026-12-21, o'rnatilgan exe'da topilgan 2 xato):** (1) Telegram'ning ikkinchi rejimi "kuniga faqat birinchi
> hodisa" edi — Chiqish hech qachon kelmasdi; endi **"Faqat Kirish va Chiqish"** (`eventMode = 'check'`, eski `first`
> o'zi shunga o'tadi). (2) Tugma rejimidagi terminal tugma bosilmasa ham yuzni tanib hodisa yuboradi — ular Telegramga
> to'xtovsiz ketardi va davomatda Kirish–Chiqish juftini buzardi; endi `access_events.ignored` (migratsiya
> `IgnoredEvents` — bazadagi eskilari ham belgilanadi): ro'yxatda qoladi, davomat / oylik / Telegram'ga ta'sir qilmaydi.
> Unit testlar 66 ta, `migration:generate --check` toza, uchidan-uchiga (vaqtinchalik baza + soxta Telegram va NYFF
> markazi, terminal kabi multipart push) 25 ta tekshiruv o'tdi; UI `tsc -b` toza, i18n 575/575. Installer
> `ElectronJS_HR_System_NYFF/dist/NYFF-HR-Setup-0.1.0.exe` qayta yig'ildi (ikonka endi tayyor `build/icon.ico` —
> electron-builder'ning wasm ikonka vositasi bu kompyuterda xotira ajrata olmadi; Electron README), `win-unpacked`
> toza bazada ishga tushib 4 ta migratsiyani qo'lladi. Git: har loyihada bittadan commit bor, bu tuzatish commit
> qilinmagan.
>
> **NYFF versiyasi (2026-11-04):** `C:\BACKEND APPS\NestJS_HR_System` dan nusxa (git tarixisiz, remote yo'q) — asli
> boshqa mijozlar uchun o'zgarmasdan qoladi. Farqi: 12-bosqich (NYFF markaziga Kirish / Chiqish hodisalarini
> yuborish), baza `hr_nyff`, UI — `ReactJS_HR_System_NYFF`, desktop — `ElectronJS_HR_System_NYFF` ("NYFF HR").
> 12-bosqich tayyor: unit testlar 55 ta (`npm test`, shundan NYFF qoidalari — 14), `nest build` va
> `migration:generate --check` toza; uchidan-uchiga (vaqtinchalik baza + soxta NYFF markazi, terminal push'i bilan)
> 40 ta tekshiruv — 3 marta ketma-ket o'tdi; UI — `tsc -b && vite build` toza, i18n 572/572, karta skrinshotlari
> (ulanmagan / aloqa yo'q / ulangan, uz va ru); installer `ElectronJS_HR_System_NYFF/dist/NYFF-HR-Setup-0.1.0.exe`
> yig'ildi va `win-unpacked` vaqtinchalik baza bilan ishga tushirib tekshirildi. Real terminal va haqiqiy NYFF markazi
> bilan — hali yo'q (markaz tomoni `NestJS_NYFF` da yozilmoqda). Hech narsa commit qilinmagan.
> Pastdagi 2026-10-21 holati — asl loyihaniki (nusxa olingan paytdagi).
>
> **Holat (2026-10-21):** 0–10 bosqichlar tayyor. Backend: 38 ta unit test; lokal Postgres va soxta terminal (mock) bilan uchidan-uchiga tekshirilgan (API 33 ta, qurilma oqimi 20 ta tekshiruv). UI: headless Chrome'da 19 ta ko'rinish (uz/ru, yorug'/qorong'i, telefon) — konsol xatosiz. Test ma'lumotlari o'chirilgan: birinchi ochilishda admin yaratiladi.
> **Keyingi qadam:** 11 — real DS-K1T343 terminal va Telegram bot bilan sinash (foydalanuvchi). Hech narsa commit qilinmagan (`git init` bor).
> Yangi ish faqat foydalanuvchi aniq **"boshla"** deganidan keyin boshlanadi. Savollarga javob berish — boshlashga ruxsat emas.
> Har bosqich tugaganda shu fayldagi katakchalarni (`[x]`) va yuqoridagi holatni yangilang.

## 1. Maqsad

Yuz orqali davomat (FaceID) va HR tizimini **noldan** yozish. Eski tizim (`C:\BACKEND APPS\FaceID_HR_System`) 4 qismdan iborat edi va murakkab edi. Yangisi:

- **bitta backend** — `C:\BACKEND APPS\NestJS_HR_System` (NestJS + PostgreSQL, TypeScript);
- **bitta UI** — `C:\BACKEND APPS\ReactJS_HR_System` (React + Vite, TypeScript, ERP dizayn tizimi).

Terminal bilan ishlaydigan kod (ISAPI) ham backendning **ichida** bo'ladi. Alohida ko'prik ilova (HikConnect), Java ISUP serveri — **yo'q**. Foydalanuvchi buni qat'iy talab qilgan.

## 2. Kelishilgan qarorlar

| Mavzu | Qaror |
|---|---|
| Kompaniya | Bitta o'rnatma = bitta kompaniya. Multi-tenant (`userId`) yo'q |
| Eski ma'lumotlar | Kerak emas. Yangi bo'sh baza |
| Ishlash muhiti | Faqat lokal tarmoq (LAN). ISUP/bulut yo'q |
| NYFF bilan bog'lanish (2026-11-04) | "Faqat LAN" dan yagona istisno — **ixtiyoriy** va faqat **tashqariga**: HR har NYFF filialida (kassir kompyuterida) o'rnatiladi, terminal hodisalarini o'zi qabul qiladi; Sozlamalar → "NYFF" da markaz manzili (`https://fast.newyork24.uz`) va filialning **HR kaliti** (NYFF admin panel → Filiallar → «HR kaliti») kiritilsa, terminalda **Kirish / Chiqish** tugmasi bosib o'tilgan hodisalar NYFF markaziga yuboriladi (NYFF kassir smenasini shunga qarab ochadi / yopadi — qoidalar NYFF `PLAN.md` da). Har hodisadan faqat `employeeNo`, `occurredAt`, `status`, `device` — **rasm, ism, oylik, davomat hisobi yuborilmaydi**; tugmasiz, tushlik, qo'shimcha ish va 24 soatdan eski hodisalar — yo'q. Navbat bazada (`nyff_outbox`): internet yo'q bo'lsa yoki dastur qayta ishga tushsa ham yo'qolmaydi; xatoda 10 s → 5 daqiqagacha kutib qayta; markaz qabul qilsa o'chadi. "Tirikman" — ishga tushganda va har 5 daqiqada `GET /api/hr/ping` (hodisa bo'lmasa ham; markaz admin panelida "HR: 3 daqiqa oldin"), natijasi HR holatida (`lastSeenAt`, `lastError`). Markaz HR'ga hech narsa yubormaydi va unga ulanmaydi (HR lokal tarmoqda). Sozlanmagan bo'lsa HR avvalgidek ishlaydi. Shartnoma — `API.md` "NYFF markazi". **2026-12-22 dan o'zgardi** — keyingi ikki qator |
| HR davomat admin panelda (2026-12-22) | Foydalanuvchi: "admin qismida HR davomat degan bo'lim ochasan … oylik belgilash hamma narsa shu yerda bo'ladi … ma'lumotlarni filiallardan olasan, rasmlari saqlanmasa ham mayli, faqat ism familiya". NYFF ulangan bo'lsa ism-familiya va hamma o'tishlar markazga boradi (rasm — yo'q); oylik, reja, jarima, ruxsat, to'lov faqat admin panelda, bu yerdagi ekranlari yashiriladi. Xodim qo'shish, yuz rasmi, terminal — shu yerda. Mavjud ma'lumot bir marta o'zi ko'chadi, bu yerdagi jadvallar o'chirilmaydi. Oylik summasi markazdan qaytmaydi (kassa kompyuterida ko'rinmasin). NYFF ulanmagan bo'lsa — avvalgidek mustaqil |
| Umumiy HR boti (2026-12-22) | "Hamma filial uchun bitta bot": token, til, rejim, rahbarlar — admin panelda; botni markaz tinglaydi, xabar va suratni filial o'zi yuboradi (🏢 filial nomi bilan). Umumiy bot ulanmaguncha filialning eski boti ishlayveradi. Obuna va navbat bot bo'yicha ajratilgan (`botId`) — bot almashsa hamma yangisida bir marta Start bosadi |
| Login | Bitta admin. Birinchi ishga tushishda yaratiladi, ro'yxatdan o'tish sahifasi yo'q |
| Til | O'zbek + rus, standart — o'zbekcha |
| Terminal | Hikvision **DS-K1T343 FWX** va eski modellari. Faqat yuz (karta/barmoq izi yo'q) |
| Davomat turi | Terminal tugmalari: Kirish/Chiqish, Tushlik, Qo'shimcha ish. Har biri har bir qurilma uchun tizimdan yoqiladi/o'chiriladi |
| Kategoriya | **Butunlay olib tashlanadi** |
| Xodim formasi | "Ishga kirgan sana" maydoni **yo'q** |
| Ish rejasisiz xodim | Har bir kirish-chiqishi yoziladi, jarima yo'q. Formada "Jarima" tugmasi ish rejasi tanlanmaguncha **disabled**. Oyligi — belgilangan qat'iy summa (davomatdan hisoblanmaydi). Kuniga 200–300 marta kirib-chiqadigan direktorlar uchun |
| Telegram tokeni | Kodga yozilmaydi, UI orqali kiritiladi |
| Telegram havolalari | 2 xil: **rahbar havolasi** (barcha hodisalar + moliya) va **har bir xodimning shaxsiy havolasi** (o'z kelib-ketishi, oyligi, ruxsati). Havolani ochib Start bosgan odam obuna bo'ladi |
| Telegram o'chirish | Xodim formasida "Telegram xabari" yoqib-o'chirgich (direktorlar uchun o'chirib qo'yiladi) |
| Xodim rasmi | Faqat bazada (`staff_photos`, bytea) — papka yo'q. Baza ko'chirilsa/zaxiralansa rasmlar ham birga ketadi. Terminaldan import ism + rasmni bazaga oladi. Eski versiya fayllari (`STORAGE_DIR`) migratsiyada bir marta bazaga ko'chiriladi |
| Hodisa rasmlari | Hech qayerda saqlanmaydi: terminal surati faqat Telegram navbatidagi xabarga (`telegram_outbox.photo`) qo'yiladi va yuborilgach (yoki bekor bo'lgach, eng ko'pi 7 kun) o'chiriladi. Xabar yuborilmaydigan hodisalarda surat olinmaydi. Hodisalar ro'yxatida xodimning asosiy rasmi ko'rsatiladi |
| Telegram rejimi | Telegram sahifasida: "Barcha hodisalar" (`all` — Kirish, Chiqish, tushlik, qo'shimcha ish) yoki "Faqat Kirish va Chiqish" (`check` — har bir Kirish va Chiqish, tushlik va qo'shimcha ishsiz). yoki "Kuniga bir marta Kirish va Chiqish" (`daily`, 2026-12-21 — xodimning shu kundagi birinchi Kirishi va birinchi Chiqishi, kuniga ko'pi bilan 2 xabar; davomat va NYFF'ga ta'sir qilmaydi). 2026-12-21 gacha ikkinchisi "kuniga faqat birinchi hodisa" (`first`) edi — Chiqish kelmasdi; saqlangan `first` endi `check` deb o'qiladi. To'lov/ruxsat xabarlariga ta'sir qilmaydi (`telegram.eventMode`) |
| Tugmasiz hodisa tugma rejimida (2026-12-21) | Terminalda tugma guruhi yoqilgan (`checkEnabled` / `breakEnabled` / `overtimeEnabled`), lekin hodisa tugmasiz kelsa (terminal tugma bosilmasa ham yuzni tanib yuboradi — kassa oldida turgan odam qayta-qayta) — `access_events.ignored = true`, hodisa kelgan paytda belgilanadi. Hodisalar ro'yxatida "Hisobga olinmadi" bo'lib qoladi; davomat, oylik, bosh sahifa, Telegram (ikkala rejimda ham) va NYFF'ga ta'sir qilmaydi, boshqa tugmasiz hodisalarning navbatli yo'nalishiga aralashmaydi. Tugmasi yo'q terminalda tugmasiz hodisa — avvalgidek hisobga olinadi. Migratsiyada bazadagi eskilari qurilmaning hozirgi tugma sozlamasi bo'yicha belgilanadi |
| Offline | Kompyuter o'chiq bo'lsa terminal hodisalarni o'zida saqlaydi. Kompyuter yonganda tizim ularni tortib oladi va **har biri** uchun Telegram xabar yuboradi |
| Hisob qoidalari | Eski tizimdagidek (5-bo'lim) |
| Portlar | Backend **3001**, UI dev server **5174**. Tayyor o'rnatmada UI'ni backend beradi — faqat 3001 |
| Desktop | `C:\BACKEND APPS\ElectronJS_HR_System` (ERP Electron bilan bir xil tuzilish): backend `utilityProcess` da, Windows bilan yashirin ishga tushadi, tray'da qoladi, tushsa qayta ko'tariladi; NSIS o'rnatuvchi firewall'ni ochadi. Sozlamalar `%APPDATA%\HR System\config.json` |
| Baza | Lokal PostgreSQL 18, `localhost:5432` |
| Bosilmagan tugma (2026-12-25) | Kirgandan keyin 16 soat o'tsa smena hisoblanmaydi (keyingi «Chiqish» unga ulanmaydi), unutilgan tugma uchun pul yo'q; vaqtni admin NYFF admin panelida qo'lda yozadi (bu yerda emas — filial ekranida bunday kun ochiq qoladi). O'sha tugma 10 daqiqa ichida yana bosilsa — takror. Qoidalar markaz bilan bir xil: `calculator.ts` ↔ `NestJS_NYFF/src/domain/hr-attendance.ts` |
| Hodisa dublikati (amalga oshirishda) | Kalit `(qurilma, tabel raqami, vaqt)` — `serialNo` kelmasa yoki terminal jurnali tozalansa ham ishlaydi |
| Qurilma o'chirilsa | Hodisalar (davomat tarixi) saqlanadi, `deviceName` bilan |
| Xodim ↔ terminal | Har o'zgarish `device_staff` navbatiga yoziladi; o'chiq terminalga keyin (onlayn bo'lganda / 5 daqiqada) yuboriladi |
| Terminal auth | Digest (Basic zaxira) — real DS-K1T343MFWX (V4.48.40) da ishlaydi. Terminal nonce'ni ~60 s da eskirtiradi va eskirgan nonce'ga **challenge'siz 401** qaytaradi: klient 25 s dan eski nonce'ni ishlatmaydi va bunday 401 da keshni tashlab qayta ulanadi (2026-10-21 tuzatilgan, testlar bor) |

## 3. Texnologiyalar

**Backend** (foydalanuvchining NestJS standarti — `C:\BACKEND APPS\NestJS_ERP_System` bilan bir xil):
NestJS 11, TypeORM 0.3 + `pg`, migratsiyalar (`synchronize` o'chiq), `@nestjs/config`, `@nestjs/jwt`, `@nestjs/schedule`, `@nestjs/serve-static`, `class-validator`/`class-transformer`, `multer`, `sharp`, `bcrypt`. Node 24. Vaqt zonasi `Asia/Tashkent`.

**Frontend:** Vite, React 19, TypeScript, Tailwind v4, `lucide-react`, `clsx` + `tailwind-merge`, `react-router-dom` 7, `xlsx` (Excel), brauzer orqali chop etish (PDF). Dev serverda `/api` → `localhost:3001` proxy.

**Dizayn:** `C:\BACKEND APPS\ReactJS_Erp_System\src` dan TypeScript'ga o'girib ko'chiriladi:
- `index.css` — OKLCH dizayn tokenlari (`--surface`, `--fg`, `--primary`, …), `@theme inline`, dark mode `.dark` klassi;
- `theme/` — `ThemeProvider` (yorug'/qorong'i/tizim), `appearance.js` (10 ta accent rang). HR'da accent faqat brauzerda saqlanadi (serverda emas);
- `ui/` — Button, Form, Modal, Dropdown, Tabs, Table, Badge, Alert, Feedback (Spinner/Skeleton/EmptyState), Layout (Card/PageHeader), Pagination, SearchField, Tooltip, ThemeToggle, LanguageToggle;
- `lib/cn.js`, ilova qobig'i: `navbar/NavbarContent.jsx`, `main/SidebarTabContent.jsx`, `main/menuItems.js`;
- `i18n/` — `t()` tizimi. HR'da kalit **o'zbekcha** matn, rus tarjimasi lug'atda.

## 4. Arxitektura

```
Terminal ──ISAPI (xodim, yuz, tugmalar, soat)──▶ NestJS :3001 ◀──▶ PostgreSQL
Terminal ──hodisa POST /api/device-events────────▶ NestJS ──▶ Telegram (long polling)
                                                    └─ React UI (static, dist/)
```

### 4.1 Backend modullari
`auth`, `settings`, `staff`, `plans`, `penalties` (jarima), `devices` (ISAPI klient), `events` (xom hodisalar + qabul + sinxronlash), `attendance` (hisob-kitob), `leaves` (ruxsat), `payments` (moliya), `telegram`.

### 4.2 Hodisalar — asosiy dizayn qarori
Eski tizim yozuvni hodisa kelgan zahoti o'zgartirardi (kirish → yangi qator, chiqish → ochiq qatorni yopish). Hodisalar kechikib yoki aralash tartibda kelsa (offline sinxronlash) bu buziladi. Yangi tizimda:

1. **Har bir hodisa xom holda saqlanadi** — `access_events` jadvali, unikal kalit `(deviceId, serialNo, occurredAt)` (terminal jurnali tozalansa `serialNo` qaytadan boshlanadi, shuning uchun vaqt ham kalitda).
2. **Davomat har safar xom hodisalardan hisoblanadi** (sof funksiyalar, unit testlar bilan). Tartib va kechikish ahamiyatsiz.
3. Hodisada `attendanceStatus` bo'lmasa (terminalda hamma tugma o'chiq) — o'sha kun hodisalari vaqt bo'yicha saralanib navbat bilan kirish/chiqish deb olinadi.
4. Xodim topilmasa yoki ishdan bo'shatilgan bo'lsa ham xom hodisa saqlanadi (`staffId = null`), lekin davomat va Telegramga ta'sir qilmaydi.
5. Rasm: push so'rovidagi fayl qismidan, bo'lmasa hodisaning `pictureURL` manzilidan olinadi va faqat Telegram xabari bilan navbatga qo'yiladi (saqlanmaydi). Terminalda topilmasa — rasmsiz.

### 4.3 Offline sinxronlash
- Har bir qurilmada `lastSyncAt` kursori.
- **Backend ishga tushganda**, **qurilma offline → online bo'lganda** va **har 5 daqiqada**: `POST /ISAPI/AccessControl/AcsEvent` bilan `lastSyncAt − 2 daqiqa` dan hozirgacha sahifalab (`searchResultPosition`, `responseStatusStrg = MORE`) tortiladi; dublikatlar unikal kalit orqali tashlanadi.
- Sinxronlangan yangi hodisalar uchun ham Telegram xabari ketadi: haqiqiy vaqt + "qurilmadan sinxronlandi" belgisi.
- Qurilma soati kompyuterga moslanadi (ulanganda va kuniga bir marta), aks holda offline hodisalar vaqti noto'g'ri bo'ladi.

### 4.4 Qurilma holati
- Har 60 soniyada `GET /ISAPI/System/deviceInfo` → `online`, `lastSeenAt`.
- Offline → online o'tishida: soatni moslash, tugmalarni qayta qo'llash, `httpHosts` ni qayta yozish, sinxronlash.
- Server IP'si har bir qurilma uchun avtomatik aniqlanadi: o'sha qurilma IP'siga `dgram` socket `connect` qilinib `socket.address()` olinadi (bir nechta tarmoq kartasi bo'lsa ham to'g'ri interfeys tanlanadi).
- `POST /api/device-events` autentifikatsiyasiz, lekin faqat ro'yxatdagi qurilma IP'laridan qabul qilinadi.

### 4.5 Telegram
- `settings`: `botToken`, `botUsername` (`getMe` dan), `managerToken`.
- Havolalar: rahbar `https://t.me/<bot>?start=M-<managerToken>`, xodim `https://t.me/<bot>?start=S-<staff.telegramToken>`. Token qayta yaratilsa eski havola bekor bo'ladi.
- Long polling (`getUpdates`, offset saqlanadi) — tashqi manzil kerak emas, faqat internet. `/start <kod>` → obuna, `/stop` → obunani bekor qilish.
- Chiquvchi xabarlar **DB'dagi navbat** (`telegram_outbox`) orqali: sekinlashtirilgan, 429 da `retry_after` ga amal qiladi, qayta ishga tushganda yo'qolmaydi.
- Kimga nima ketadi:
  - hodisa → rahbarlar + xodimning o'zi (agar `staff.telegramNotify` yoqilgan bo'lsa);
  - to'lov qo'shildi/o'chirildi → rahbarlar + xodim;
  - ruxsat berildi/bekor qilindi → xodim.

## 5. Hisob-kitob qoidalari (eski tizimdan; juftlash 2026-12-25 da o'zgargan — 5.2)

Manbalar: `FaceID_HR_System/HR/Apps/Controllers/EventControl.js` (juftlash), `FaceID_HR_System/hr-ui/components/pages/Staff.tsx` 1129–1356 (oylik/jarima), `.../Templates/Finance.tsx` (to'langanlarni ayirish).

### 5.1 Ish rejasi (Plan)
- `shift`: `day` (Kun) / `night` (Tun) / `full` (To'liq).
- `payType`: `monthly` (Oylik) / `daily` (Kunlik) / `hourly` (Soatbay).
- Vaqtlar (`HH:MM`): `checkIn`, `checkOut`, `breakStart` (abetga kirish), `breakEnd` (abetdan chiqish), `overtimeIn`, `overtimeOut`.
- Jarima bayroqlari: `checkPenalty`, `breakPenalty`, `overtimePenalty`.
- Hafta kunlari (7 ta boolean).

### 5.2 Hodisalarni juftlash (segmentlar)
Faqat ish rejasidagi ish kunida va rejada tegishli vaqt bo'lsa hisobga olinadi.

| Hodisa | Amal | Reja vaqti | Jarima bayrog'i |
|---|---|---|---|
| `checkIn` (Kirish) | yangi segment ochadi | `checkIn` | `checkPenalty` |
| `breakIn` (Tushlikdan qaytish) | yangi segment ochadi | `breakEnd` | `breakPenalty` |
| `overtimeIn` (Qo'shimcha ishga keldi) | yangi segment ochadi | `overtimeIn` | `overtimePenalty` |
| `checkOut` (Chiqish) | oxirgi segmentni yopadi | `checkOut` | `checkPenalty` |
| `breakOut` (Tushlikka chiqish) | oxirgi segmentni yopadi | `breakStart` | `breakPenalty` |
| `overtimeOut` (Qo'shimcha ishdan ketdi) | oxirgi segmentni yopadi | `overtimeOut` | `overtimePenalty` |

Yopiladigan segment: faqat **oxirgi ochilgani** — `day` smenada shu sanadagi, `night`/`full` smenada shu yoki kechagi sanadagi — va ochilganiga `max(16 soat, kunlikReja + 4 soat)` dan ko'p bo'lmagan bo'lsa. Segment sanasi = ochilgan sana.

- **Tugma bosilmagan:** yopilmagan kirish chiqishsiz, kirishsiz chiqish esa kirishsiz segment bo'lib qoladi — ko'rinadi, lekin vaqt va pul hisoblanmaydi. Oldingi yopilmagan kirishga keyingi chiqishlar ulanmaydi.
- **Ruxsat yoki dam olish kuni kelgan:** kirishi ham, unga tegishli chiqishi ham hisobga olinmaydi; oldingi yopilmagan smena shu chiqish bilan yopilmaydi.
- **Takror:** undan oldin bosilgani ham o'sha tugma bo'lsa va orasi 10 daqiqadan oshmasa — hisobga olinmaydi (Kirishda ham, Chiqishda ham birinchisi qoladi), hodisalar ro'yxatida ko'rinadi.

### 5.3 Vaqtlar
Har bir yopilgan segment uchun:
- `work = out − in` (`night`/`full` da manfiy bo'lsa +24 soat); jami ish vaqtiga qo'shiladi.
- Segment `overtimeIn` bilan ochilgan bo'lsa → qo'shimcha vaqtga ham qo'shiladi, qo'shimcha segmentlar soni +1.
- Jarima vaqti (ruxsat segmentlarida emas): kirish bayrog'i yoqilgan bo'lsa `in − rejaVaqti` (±12 soatga normallashtiriladi), musbat bo'lsa qo'shiladi; chiqish bayrog'i yoqilgan bo'lsa `out − rejaVaqti2`, manfiy bo'lsa moduli qo'shiladi.
- `normal = work − overtime`.
- `kunlikReja = checkOut − checkIn` (manfiy bo'lsa +24 soat); `rejaVaqti = oraliqdagi ish kunlari × kunlikReja`.

### 5.4 Oylik
`money` = xodim oyligi, `kunlikSoat = kunlikReja / 3600`:
- `monthly`: `soatlikStavka = money / (oydagi ish kunlari × kunlikSoat)`;
- `daily`: `soatlikStavka = money / kunlikSoat`;
- `hourly`: `soatlikStavka = money`.

`ishlangan = soatlikStavka × workSoat`.

**Jarima:** shu `payType` dagi jarima qoidalari chegara (daqiqa) bo'yicha kamayish tartibida saralanadi; `jarimaDaqiqa ≥ chegara` bo'lgan birinchisi olinadi. Turi `fixed` → summa; `percent` → `money × foiz / 100`.

**Qo'shimcha ish haqi** (`overtimeRate > 0` va qo'shimcha vaqt bor bo'lsa): `overtimeType = hourly` → `qo'shimchaSoat × overtimeRate`; `overtimeType = bonus` → `overtimeRate × qo'shimchaSegmentlarSoni`.

**Natija:** `jami = ishlangan − jarima + qo'shimcha`.
**Moliya oynasida:** `to'lanishi kerak = jami − (shu oydagi Avans + Oylik to'lovlari)` (Qarz va Bonus ayirilmaydi). Manfiy bo'lsa — ortiqcha to'lov.

### 5.5 Ruxsat (dam olish)
- `days` (sanalar oralig'i): oraliqdagi har bir ish kunida reja bo'yicha to'liq virtual segment (`checkIn` → `checkOut`), jarimasiz. Oylikka faqat UI'dagi "Ruxsat kunlari bilan" yoqilganda qo'shiladi.
- `hours` (bir kun, soat oralig'i): o'sha kuni kirish va chiqish jarimalari hisoblanmaydi.
- "Barchasi" — hamma faol xodimga bir xil ruxsat.

### 5.6 Ish rejasisiz xodim
Hodisalar ro'yxat sifatida ko'rsatiladi (navbat bilan kirish/chiqish), kunlik birinchi kirish / oxirgi chiqish / ichkarida bo'lgan vaqt. Jarima yo'q, oylik = `money` (qat'iy).

### 5.7 Moliya
- To'lov turi: `advance` (Avans), `debt` (Qarz), `bonus` (Bonus), `salary` (Oylik). Usuli: `cash` (Naqd), `card` (Karta), `corporate` (Korporativ).
- Telegram xabarida: shu oydagi Avans + Oylik yig'indisi va barcha Qarzlar yig'indisi.
- Umumiy: oylik byudjeti (faol xodimlar oyliklari yig'indisi), shu oy to'langan, qolgan, qarzdorlar ro'yxati.

### 5.8 Bosh sahifa
Bugun: xodimlar soni, kelganlar, kelmaganlar (bugun ish kuni, hodisa yo'q), qoidabuzarlar (jarima vaqti > 0). So'nggi 10 kun grafigi.

## 6. ISAPI (terminal bilan aloqa)

Manba: `FaceID_HR_System/HikConnect/Hikvision/Servis/Servis.js` va `Help.js` (ishlab turgan kod).

- **Autentifikatsiya:** Digest (Basic — zaxira). Ishlamasa, eski koddagi sessiya orqali kirish (`/ISAPI/Security/sessionLogin`, `Help.js` dagi parol xeshi) qo'shiladi. Terminallar HTTPS da o'z-o'zidan imzolangan sertifikat bilan ishlashi mumkin — `rejectUnauthorized: false`.
- Qurilma: `ip`, `port` (80), `useHttps`, `username`, `password`.

| Vazifa | So'rov |
|---|---|
| Ma'lumot / holat | `GET /ISAPI/System/deviceInfo` |
| Soatni moslash | `PUT /ISAPI/System/time` (XML, `timeZone` = `CST-5:00:00`) |
| Davomat rejimi | `PUT /ISAPI/AccessControl/Configuration/attendanceMode?format=json` (`disable` yoki `manual` + `reqAttendanceStatus`) |
| Tugmalar | `PUT /ISAPI/AccessControl/keyCfg/{1..6}/attendance?format=json` — 1 Kirish, 2 Chiqish, 3 Tushlikka chiqish (`breakOut`), 4 Tushlikdan qaytish (`breakIn`), 5 Qo'shimcha ishga keldi, 6 Qo'shimcha ishdan ketdi |
| Tugma rejalari | `PUT /ISAPI/AccessControl/Attendance/planTemplate/{1..3}` va `weekPlan/{1..3}` |
| Hodisa manzili | `PUT /ISAPI/Event/notification/httpHosts/1` (XML; `url=/api/device-events`, `ipAddress`=server IP, `portNo`=3001) |
| Xodim yozish | `POST /ISAPI/AccessControl/UserInfo/Record?format=json`; mavjud bo'lsa `PUT .../UserInfo/Modify?format=json` |
| Xodim o'chirish | `PUT /ISAPI/AccessControl/UserInfo/Delete?format=json`; ishlamasa `UserInfoDetail/Delete` |
| Xodimlar ro'yxati | `POST /ISAPI/AccessControl/UserInfo/Search?format=json` |
| Yuz yuklash | `PUT /ISAPI/Intelligent/FDLib/FDSetUp?format=json` (multipart: `FaceDataRecord` JSON `{faceLibType:"blackFD",FDID:"1",FPID:employeeNo}` + `FaceImage` JPEG); zaxira `POST .../FDLib/FaceDataRecord` |
| Yuzni olish | `POST /ISAPI/Intelligent/FDLib/FDSearch?format=json` → `faceURL` → `GET` |
| Hodisalar | `POST /ISAPI/AccessControl/AcsEvent?format=json` (`major: 5`, `minor: 0`, vaqt oralig'i, sahifalash) |

- Yuz rasmi yuborishdan oldin `sharp` bilan 480×640, JPEG, ≤ 200 KB.
- Terminaldagi ism: `Ism Familiya` (eski tizimdagi `"<userId> Ism"` hiylasi kerak emas).
- Hodisani qabul qilish formatlari: multipart maydon `AccessControllerEvent` yoki `event_log` (JSON matn) + rasm fayli; xom JSON; zaxira sifatida XML matndan regex bilan `employeeNoString`, `serialNo`, `dateTime`, `attendanceStatus`.
- Qabul qilinadigan hodisa: `employeeNoString` bor, `majorEventType = 5` (muvaffaqiyatli tasdiqlash, masalan `subEventType 75` — yuz).

## 7. Ma'lumotlar modeli (taxminiy)

- `admins` — login, parol xeshi.
- `settings` — kalit/qiymat (Telegram tokeni, rahbar tokeni, polling offset, kompaniya nomi).
- `plans` — 5.1.
- `penalties` — `payType`, `thresholdMinutes`, `amount`, `kind` (`fixed`/`percent`).
- `staff` — `employeeNo` (unikal), ism, familiya, otasining ismi, tug'ilgan sana, jins, telefon, manzil, `salary`, `overtimeRate`, `overtimeType` (`hourly`/`bonus`), `planId` (ixtiyoriy), `penaltyEnabled` (rejasiz — har doim false), `telegramNotify`, `telegramToken`, `uid` (markaz uchun doimiy belgi), `hasPhoto`, `photoVersion`, `status` (`active`/`dismissed`), `dismissedAt`.
- `staff_photos` — `staffId` (PK, xodim o'chsa birga o'chadi), `data` (JPEG bytea, 480×640 ≤ 200 KB).
- `devices` — 6-bo'lim maydonlari + `name`, `serialNo`, `model`, `mac`, `checkEnabled`, `breakEnabled`, `overtimeEnabled`, `online`, `lastSeenAt`, `lastSyncAt`, `lastError`. Parol API javobida qaytarilmaydi.
- `access_events` — `deviceId`, `serialNo`, `occurredAt` (timestamptz), `date`, `time`, `employeeNo`, `staffId`, `attendanceStatus` (null bo'lishi mumkin), `ignored` (tugma rejimida tugmasiz — hisobga olinmaydi), `label`, `source` (`push`/`sync`), `pictureUrl` (terminaldagi manzil; surat saqlanmaydi), `nyffSent` (markazga borgan); unikal `(deviceId, employeeNo, occurredAt)`.
- `leaves` — `staffId`, `type` (`days`/`hours`), `dateFrom`, `dateTo`, `date`, `timeFrom`, `timeTo`, `comment`.
- `payments` — `staffId`, `type`, `amount`, `method`, `comment`, `date`, `time`, `salarySnapshot`.
- `telegram_subscribers` — `botId`, `chatId`, `kind` (`manager`/`staff`), `staffId`, Telegram ismi.
- `telegram_outbox` — `botId`, `chatId`, `text`, `photo` (bytea, faqat `pending` paytida), `status`, `attempts`, `nextAttemptAt`.

DB'da qiymatlar inglizcha kodlar bilan saqlanadi, UI tarjima qiladi.

## 8. API (prefiks `/api`, oddiy HTTP status kodlari, DTO validatsiya)

Eski tizimdagi `{ statusCode }` uslubi ko'chirilmaydi. Asosiy guruhlar:

- `auth`: `GET /auth/status` (admin bormi), `POST /auth/setup`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/password`.
- `staff`: CRUD, `POST /staff/:id/photo`, `GET /staff/:id/photo`, `POST /staff/:id/sync` (qurilmalarga yuborish), `POST /staff/:id/dismiss`, `POST /staff/:id/restore`, `GET /staff/next-employee-no`, `GET /devices/:id/users` + `POST /devices/:id/import` (terminaldan import).
- `plans`, `penalties`: CRUD.
- `devices`: CRUD, `POST /devices/:id/apply` (tugmalar + soat + httpHosts), `POST /devices/:id/sync-events`, holat.
- `events`: ro'yxat (sana, xodim, qidiruv, sahifalash).
- `attendance`: kunlik ro'yxat, oylik jadval, xodim bo'yicha xulosa (vaqtlar + oylik), bosh sahifa ko'rsatkichlari.
- `leaves`: CRUD (+ hammaga).
- `payments`: CRUD, oylik xulosa, umumiy moliya.
- `telegram`: token sozlash, havolalar, obunachilar, rahbar tokenini yangilash.
- `POST /device-events` — terminal push (autentifikatsiyasiz, IP tekshiruvi).

Rasm `<img>` orqali ochilishi uchun JWT `?token=` query parametri bilan ham qabul qilinadi.

## 9. UI sahifalari

1. Kirish / birinchi sozlash (admin yaratish).
2. **Bosh sahifa** — 5.8.
3. **Xodimlar** — ro'yxat, qo'shish/tahrirlash (rasm, ish rejasi ixtiyoriy, jarima tugmasi rejasiz disabled, Telegram tugmasi, shaxsiy Telegram havolasi), qurilmalarga yuborish, terminaldan import, xodim oynasi (davomat + oylik hisobi), PDF profil, Excel.
4. **Davomat** — hodisalar ro'yxati + oylik jadval, Excel.
5. **Ish rejasi** — CRUD.
6. **Jarima** — CRUD.
7. **Qurilmalar** — CRUD, holat, tugmalarni yoqish/o'chirish, sinxronlash.
8. **Moliya** — Umumiy, Oyliklar (to'lov formasi), Ruxsat, Ishdan bo'shatilganlar (tarixi bilan).
9. **Telegram** — bot tokeni, rahbar havolasi, obunachilar.
10. **Sozlamalar** — tema, accent rang, til. **Profil** — parolni o'zgartirish.

## 10. Bosqichlar

- [x] **0. Kontrakt** — [API.md](API.md).
- [x] **1. Backend skeleti** — NestJS loyiha, `.env`, TypeORM + Postgres ulanishi, birinchi migratsiya, global validatsiya, xatolar formati, `git init`.
- [x] **2. Auth + settings** — birinchi sozlash, login, JWT guard, parolni o'zgartirish.
- [x] **3. CRUD** — plans, penalties, staff (rasm bilan), leaves, payments.
- [x] **4. ISAPI klient** — Digest auth, deviceInfo, soat, tugmalar, httpHosts, xodim/yuz yozish va o'chirish, ro'yxat, yuzni olish, AcsEvent.
- [x] **5. Hodisalar** — `/api/device-events`, xom saqlash, rasm, qurilma holati (60 s), offline sinxronlash (boot, online bo'lganda, har 5 daqiqa).
- [x] **6. Davomat hisobi** — sof funksiyalar (juftlash, vaqtlar, oylik, jarima, ruxsat) + unit testlar 5-bo'lim bo'yicha.
- [x] **7. Telegram** — polling, obuna havolalari, outbox navbati, xabar shablonlari (uz/ru). Real bot bilan sinalmagan.
- [x] **8. UI skeleti** — Vite + TS, ERP dizayn tizimini ko'chirish, i18n (uz/ru), qobiq (navbar + sidebar), auth sahifalari, API klient.
- [x] **9. UI sahifalari** — 9-bo'limdagi hammasi.
- [x] **10. Birlashtirish** — backend `dist/` ni beradi (SPA fallback), uchidan-uchiga tekshiruv, [README.md](README.md).
- [ ] **11. Real terminal testi** (foydalanuvchi) — 11-bo'lim.
- [x] **12. NYFF markazi (2026-11-04, NYFF versiyasi)** — `src/nyff` (`NyffService` — navbat va yuborish, `nyff.logic.ts`
  — sof qoidalar + unit testlar, `nyff.client.ts`), `nyff_outbox` (migratsiya `NyffOutbox`), `EventsService.ingest` da
  navbatga qo'yish, "tirikman" ping (ishga tushganda va har 5 daqiqada), `/api/nyff` (holat, saqlash, sinov, uzish),
  5 ta xato kodi; UI — Sozlamalar → "NYFF" kartasi;
  desktop — "NYFF HR" (`uz.idgroup.hr.nyff`, baza `hr_nyff`). Uchidan-uchiga: soxta NYFF markazi + vaqtinchalik baza.
- [x] **13. HR davomat admin panelda va umumiy bot (2026-12-22)** — `src/central` (`CentralService` — almashinuv va bir
  martalik ko'chirish, `central.terms.ts` — markaz shartlari, `LocalPayGuard`, `/api/central`), `src/telegram/central-bot*`
  (umumiy bot), migratsiya `HrCentral` (`staff.uid`, `access_events.nyffSent`, obuna va navbatda `botId`), xato kodlari
  `HR_CENTRAL`, `TELEGRAM_CENTRAL`; UI — oylik ekranlari yashiriladi, admin panelga yo'naltiruvchi eslatma. Markaz tomoni —
  `NestJS_NYFF` 39-bosqich.
  **Server manzili (2026-12-23):** standart manzil — `https://fast.newyork24.uz` (`newyork24.uz` ishlamaydi: DNS boshqa
  kompyuterga qaragan). Filialda saqlanib qolgan eski manzil yangilanishda bir marta almashadi — migratsiya `NyffDomain`.

**Keyinroq (ixtiyoriy):** xodimlar ro'yxatida qurilma sinxron belgisi (`pendingDevices`), "rejasiz" filtri, terminal Digest'ni rad etsa `sessionLogin` zaxirasi.

## 11. Real terminal testi (foydalanuvchi bajaradi)

Talablar: kompyuter va terminal bitta tarmoqda; kompyuter IP'si o'zgarmas; Windows Firewall'da 3001 ochiq; terminal IP, admin login/paroli.

1. Qurilmani qo'shish → holat "online", model va seriya ko'rinadi.
2. Tugmalarni yoqish/o'chirish → terminal ekranida o'zgaradi.
3. Xodim qo'shish + rasm → terminalda xodim va yuz paydo bo'ladi.
4. Kirish/chiqish (tugmali va tugmasiz) → hodisa tizimda va Telegramda.
5. Kompyuterni o'chirib, bir necha kirish-chiqish qilish, qayta yoqish → hodisalar sinxronlanadi, Telegramga "sinxronlandi" belgisi bilan keladi.
6. Xodimni ishdan bo'shatish → terminaldan o'chadi; qayta tiklash → qaytadi.
7. Terminaldan import → oldin terminalda bor xodimlar tizimga tushadi.

## 12. Eski tizimdagi xatolar (takrorlanmasin)

- Hodisa portlari mos kelmagan (5173 ↔ 4501), `.env` yuklanmagan, secretlar kodda (Telegram tokeni, JWT, DB paroli).
- Hodisa endpointlari autentifikatsiyasiz edi.
- `null` segmentga yozish (`getEvent.status2`), rasm bo'lmasa `req.files[0]` xatosi.
- `Op.iLike` MySQL'da ishlamagan.
- Hisob-kitob mantig'i frontendda 6 joyda nusxalangan — endi faqat backendda, bitta servisda.
- Hodisa mantig'i 3 faylda nusxalangan.

## 13. Ma'lumot uchun yo'llar

- Eski tizim: `C:\BACKEND APPS\FaceID_HR_System` (`HR` — backend, `hr-ui` — UI, `HikConnect` — ISAPI).
- ERP dizayn tizimi: `C:\BACKEND APPS\ReactJS_Erp_System\src`.
- NestJS uslubi: `C:\BACKEND APPS\NestJS_ERP_System`.
- UI loyihasi alohida sessiyada ochilsa, uning `CLAUDE.md` fayliga `@../NestJS_HR_System/PLAN.md` yoziladi.
