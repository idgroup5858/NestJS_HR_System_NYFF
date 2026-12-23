# NYFF HR — backend

FaceID davomat va HR tizimining backendi: NestJS 11 + PostgreSQL. Terminal (Hikvision ISAPI) bilan ishlaydigan kod ham shu yerda. UI — `../ReactJS_HR_System_NYFF`, desktop — `../ElectronJS_HR_System_NYFF` ("NYFF HR").
Bu — HR tizimining **NYFF versiyasi** (asli — `../NestJS_HR_System`): ustiga NYFF markaziga Kirish / Chiqish hodisalarini yuborish (pastda).
Reja va qarorlar: [PLAN.md](PLAN.md), API: [API.md](API.md).

## Talablar

- Windows, Node.js 24, PostgreSQL 16+ (lokal).
- Terminal va kompyuter bitta lokal tarmoqda, kompyuter IP'si o'zgarmas.

## Birinchi o'rnatish

```bash
npm install
copy .env.example .env      # DB_PASSWORD ni to'ldiring
npm run build
npm run start:prod          # http://localhost:3001
```

- `hr_nyff` bazasi bo'lmasa avtomatik yaratiladi, migratsiyalar ishga tushishda o'zi qo'llanadi.
- UI: `../ReactJS_HR_System_NYFF` da `npm install && npm run build` — backend `dist/` ni o'zi beradi (`.env` → `UI_DIST`).
- Brauzerda birinchi ochilganda administrator yaratiladi.

## Ishlab chiqish

```bash
npm run start:dev           # backend :3001
# boshqa oynada, ../ReactJS_HR_System_NYFF:
npm run dev                 # UI :5174 (/api → :3001)
npm test                    # unit testlar (hisoblagich, push parser, ISAPI klient, NYFF navbati)
```

Entity o'zgarsa yangi migratsiya:

```bash
npm run migration:generate -- src/database/migrations/NomiShu
```

## Mijoz kompyuteriga o'rnatish

1. **Windows servisi** (kompyuter yoqilganda o'zi ishga tushadi) — [NSSM](https://nssm.cc) bilan:
   ```bat
   nssm install NyffHR "C:\Program Files\nodejs\node.exe" "dist\main.js"
   nssm set NyffHR AppDirectory "C:\HR\NestJS_HR_System_NYFF"
   nssm start NyffHR
   ```
   Postgres servisdan oldin ko'tarilmagan bo'lsa backend 60 soniyagacha kutadi.
2. **Firewall** — terminal hodisalari va boshqa kompyuterlar uchun:
   ```bat
   netsh advfirewall firewall add rule name="NYFF HR 3001" dir=in action=allow protocol=TCP localport=3001
   ```
3. Boshqa kompyuterlardan: `http://<kompyuter-IP>:3001` (Sozlamalar sahifasida ko'rsatiladi).

## Terminal ulash

"Qurilmalar" sahifasida IP, login va parol kiritiladi. Backend o'zi:
- terminal soatini moslaydi, tugmalarni (Kirish/Chiqish, Tushlik, Qo'shimcha ish) sozlaydi;
- hodisalarni `http://<kompyuter-IP>:3001/api/device-events` ga yuborishni yozadi;
- barcha faol xodimlarni yuzi bilan terminalga yozadi.

Har daqiqada terminal holati tekshiriladi. Kompyuter yoki terminal o'chib yonsa — o'tkazib yuborilgan hodisalar terminal jurnalidan tortib olinadi (Telegramga "sinxronlandi" belgisi bilan), kutilayotgan xodimlar yuboriladi.

## NYFF markazi (ixtiyoriy)

Sozlamalar → **NYFF**: server manzili (`https://fast.newyork24.uz`) va filialning **HR kaliti** (NYFF admin panel →
Filiallar → filial → «HR kaliti» → Nusxalash) → «Saqlash». Kalit markazda tekshiriladi, javobda filial nomi chiqadi
(markaz javob bermasa — «Baribir saqlash», internet bo'lganda o'zi ulanadi). Shundan keyin terminalda **Kirish** yoki
**Chiqish** tugmasi bosib o'tilgan har hodisa markazga ketadi (internet yo'q bo'lsa — navbatda kutadi). Hodisa
bo'lmasa ham HR ishga tushganda va har 5 daqiqada markazga "tirikman" (ping) yuboradi — NYFF admin panelida filial
kartochkasida "HR: 3 daqiqa oldin" ko'rinadi. Kartada: filial, aloqa holati, markaz oxirgi javob bergan vaqt,
navbatdagi hodisalar soni, oxirgi yuborilgan vaqt, oxirgi xato, «Sinov», «Uzish». Kirish / Chiqish tugmalari
terminalda yoqilgan bo'lishi kerak («Qurilmalar» → Kirish/Chiqish — standart yoqiq). Batafsil — [API.md](API.md)
«NYFF markazi».

NYFF ulanganda **oylik va davomat sozlamalari admin panelga o'tadi** («HR davomat»): mavjud oylik, reja, jarima, ruxsat
va to'lovlar bir marta o'zi ko'chadi, bu dasturda ular ko'rinmay qoladi; xodim qo'shish, yuz rasmi va terminallar — shu
yerda. Markazga ism-familiya va o'tish vaqtlari boradi, rasm bormaydi. Admin panelda umumiy HR boti ulansa (AI →
Telegram → «HR boti»), filial xabarlari o'sha botga ketadi, bu yerdagi bot sozlamalari yopiladi. Batafsil — [API.md](API.md)
«HR davomat admin panelda».

## Tuzilma

| Modul | Vazifasi |
|---|---|
| `auth` | Bitta admin, JWT (7 kun), global guard |
| `staff` | Xodimlar, rasm (480×640 ≤ 200 KB), bo'shatish/tiklash, terminaldan import |
| `devices` | Qurilmalar, ISAPI navbati, xodimlarni terminallarga sinxronlash (`device_staff`) |
| `isapi` | Terminal klienti (Digest auth, foydalanuvchi, yuz, tugmalar, hodisalar) |
| `events` | Push qabul qilish, xom hodisalar, offline sinxron, qurilma monitoringi |
| `attendance` | Davomat va oylik hisoblagichi (`calculator.ts` — sof funksiyalar) |
| `plans`, `penalties`, `leaves`, `payments` | Ish rejasi, jarima, ruxsat, moliya |
| `telegram` | Bot, obuna havolalari, xabar navbati (`telegram_outbox`) |
| `nyff` | NYFF markaziga Kirish / Chiqish hodisalari navbati (`nyff_outbox`), `/api/nyff` |
| `central` | HR davomat admin panelda: xodim va o'tishlarni markazga yuborish, reja va ruxsatlarni olish, bir martalik ko'chirish, `/api/central` |
