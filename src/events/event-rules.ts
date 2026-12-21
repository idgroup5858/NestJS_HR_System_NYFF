import type { AttendanceStatus } from '../common/enums';

/** Qurilmaning tugma bayroqlari ("Qurilmalar" sahifasidagi Kirish/Chiqish, Tushlik, Qo'shimcha ish). */
export interface DeviceButtons {
  checkEnabled: boolean;
  breakEnabled: boolean;
  overtimeEnabled: boolean;
}

/** Terminal tugma rejimidami — kamida bitta tugma guruhi yoqilgan. */
export function hasButtons(device: DeviceButtons): boolean {
  return device.checkEnabled || device.breakEnabled || device.overtimeEnabled;
}

/**
 * Hodisa hisobga olinmaydimi: terminal tugma rejimida, lekin tugma bosilmagan (`rawStatus` yo'q). Terminal bunday
 * paytda ham yuzni tanib hodisa yuboradi (masalan, kassa oldida turgan odam qayta-qayta tanilsa) — bu kelib-ketish
 * emas. Bunday hodisa tarixda (Hodisalar ro'yxatida) qoladi, lekin davomat, oylik va Telegramga ta'sir qilmaydi.
 * Tugmasi yo'q terminalda tugmasiz hodisa — oddiy holat (navbat bilan kirish/chiqish), u hisobga olinadi.
 */
export function isIgnoredEvent(device: DeviceButtons, rawStatus: AttendanceStatus | null): boolean {
  return rawStatus === null && hasButtons(device);
}
