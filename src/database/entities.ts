import { Admin } from '../auth/admin.entity';
import { Device } from '../devices/device.entity';
import { DeviceStaff } from '../devices/device-staff.entity';
import { AccessEvent } from '../events/access-event.entity';
import { Leave } from '../leaves/leave.entity';
import { NyffOutbox } from '../nyff/nyff-outbox.entity';
import { Payment } from '../payments/payment.entity';
import { Penalty } from '../penalties/penalty.entity';
import { Plan } from '../plans/plan.entity';
import { Setting } from '../settings/setting.entity';
import { StaffPhoto } from '../staff/staff-photo.entity';
import { Staff } from '../staff/staff.entity';
import { TelegramOutbox, TelegramSubscriber } from '../telegram/telegram.entities';

export const ENTITIES = [
  Admin,
  Setting,
  Plan,
  Penalty,
  Staff,
  StaffPhoto,
  Device,
  DeviceStaff,
  AccessEvent,
  Leave,
  Payment,
  TelegramSubscriber,
  TelegramOutbox,
  NyffOutbox,
];
