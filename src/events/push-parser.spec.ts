import { parsePush } from './push-parser';

describe('parsePush', () => {
  const event = {
    ipAddress: '192.168.1.64',
    macAddress: 'aa:bb:cc:dd:ee:ff',
    dateTime: '2026-10-21T09:05:12+05:00',
    eventType: 'AccessControllerEvent',
    AccessControllerEvent: {
      majorEventType: 5,
      subEventType: 75,
      name: 'Ali Valiyev',
      employeeNoString: '12',
      serialNo: 345,
      attendanceStatus: 'checkIn',
      label: 'Kirish',
    },
  };

  it('multipart maydonidagi JSON matn', () => {
    expect(parsePush({ AccessControllerEvent: JSON.stringify(event) })).toMatchObject({
      employeeNo: '12',
      serialNo: 345,
      time: '2026-10-21T09:05:12+05:00',
      attendanceStatus: 'checkIn',
      ipAddress: '192.168.1.64',
    });
  });

  it('event_log maydoni va xom JSON', () => {
    expect(parsePush({ event_log: JSON.stringify(event) })?.employeeNo).toBe('12');
    expect(parsePush(event)?.serialNo).toBe(345);
  });

  it('XML', () => {
    const xml = `<EventNotificationAlert><ipAddress>192.168.1.64</ipAddress><dateTime>2026-10-21T09:05:12+05:00</dateTime>
      <AccessControllerEvent><majorEventType>5</majorEventType><employeeNoString>7</employeeNoString><serialNo>9</serialNo>
      <attendanceStatus>undefined</attendanceStatus></AccessControllerEvent></EventNotificationAlert>`;
    expect(parsePush(xml)).toMatchObject({ employeeNo: '7', serialNo: 9, attendanceStatus: 'undefined' });
  });

  it('heartbeat, xodimsiz va boshqa turdagi hodisalar tashlanadi', () => {
    expect(parsePush({ eventType: 'heartBeat' })).toBeNull();
    expect(parsePush({ AccessControllerEvent: JSON.stringify({ ...event, AccessControllerEvent: { majorEventType: 5 } }) })).toBeNull();
    expect(
      parsePush({
        AccessControllerEvent: JSON.stringify({ ...event, AccessControllerEvent: { ...event.AccessControllerEvent, majorEventType: 3 } }),
      }),
    ).toBeNull();
  });
});
