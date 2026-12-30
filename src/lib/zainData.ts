import {
  CompanyDocument,
  Container,
  Driver,
  FleetData,
  LedgerEntry,
  Place,
  Trip,
  Truck,
} from '../types';
import { normCont, round2 } from './fleet';

/**
 * Complete November 2026 operational dataset extracted verbatim from
 * Zain_Nov_2026_a69d3ce2.pdf (9 trucks, 9 drivers, 12 places/locations,
 * 29 trips including 12 combined/secondary-container trips, 34 petty cash
 * expenses totaling 8,941.00 SAR, and 13 company document records).
 */
export const ZAIN_NOV_2026_IMPORT_FLAG = 'zain_nov2026_real_v5_';
const ZAIN_NOV_2026_FIXED_TS = Date.UTC(2026, 10, 1, 9, 0, 0);

function dmyToTs(dmy: string): number {
  const [d, m, y] = dmy.split('/').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 9, 0, 0).getTime();
}

function dmyToIso(dmy: string): string {
  const [d, m, y] = dmy.split('/').map(Number);
  return `${y}-${String(m || 1).padStart(2, '0')}-${String(d || 1).padStart(2, '0')}`;
}

export function buildZainNov2026Data(ownerId: string): FleetData {
  const base = { ownerId, createdAt: ZAIN_NOV_2026_FIXED_TS, updatedAt: ZAIN_NOV_2026_FIXED_TS };

  const places: Place[] = [
    { id: 'zn_pl_jed', name: 'Jeddah', region: 'Western', type: 'City', notes: 'Code: JED', ...base },
    { id: 'zn_pl_ruh', name: 'Riyadh', region: 'Central', type: 'City', notes: 'Code: RUH', ...base },
    { id: 'zn_pl_khrj', name: 'Al Kharj', region: 'Central', type: 'City', notes: 'Code: RUH-KHRJ', ...base },
    { id: 'zn_pl_dmm', name: 'Dammam', region: 'Eastern', type: 'City', notes: 'Code: DMM', ...base },
    { id: 'zn_pl_jub', name: 'Jubail', region: 'Eastern', type: 'Port', notes: 'Code: JUB / JUBAIL', ...base },
    { id: 'zn_pl_rabigh', name: 'Rabigh', region: 'Western', type: 'City', notes: 'Code: RABIGH', ...base },
    { id: 'zn_pl_jordan', name: 'Jordan', region: 'Outside Saudi Arabia', type: 'Border crossing', notes: 'International car carrier route', ...base },
    { id: 'zn_pl_kuwait', name: 'Kuwait', region: 'Outside Saudi Arabia', type: 'City', notes: 'International car carrier route', ...base },
    {
      id: 'zn_pl_ama',
      name: 'AMA Location (Jeddah Sea Port)',
      region: 'Western',
      type: 'Port',
      customerName: 'AMA',
      address: 'Jeddah Sea Port Location',
      mapUrl: 'https://maps.google.com/maps?q=21.2944559%2C39.1778402&z=17&hl=en',
      sharedBy: 'Sir Sulaiman',
      notes: 'Jeddah Sea Port Location · Shared by Sir Sulaiman',
      ...base,
    },
    {
      id: 'zn_pl_west',
      name: 'West Group Yard Jeddah',
      region: 'Western',
      type: 'Warehouse',
      customerName: 'West Group',
      address: 'West Group Yard Location Jeddah',
      mapUrl: 'https://maps.app.goo.gl/yzhmUiYsfk4qFwedA?g_st=iw',
      sharedBy: 'Sir Sulaiman',
      notes: 'West Group Yard Location Jeddah · Shared by Sir Sulaiman',
      ...base,
    },
    {
      id: 'zn_pl_sqr',
      name: 'Square Root Logistics (Mansoor Mosad)',
      region: 'Western',
      type: 'Customer site',
      customerName: 'Square Root Logistics',
      contactPerson: 'Mansoor Mosad',
      address: 'Mansoor Mosad Location',
      mapUrl: 'https://maps.app.goo.gl/q1pVh7DCzp5LGdXd7?g_st=aw',
      sharedBy: 'Sir Sulaiman',
      notes: 'Mansoor Mosad Location · Shared by Sir Sulaiman',
      ...base,
    },
    {
      id: 'zn_pl_alcruh',
      name: 'ALC — RUH (Obeikan Printing Co.)',
      region: 'Central',
      type: 'Customer site',
      customerName: 'ALC / Obeikan Printing Co.',
      contactPerson: 'Sanovar Ali',
      phone: '0532857284',
      address: 'Obeikan Printing Co., 3rd Industrial City, Riyadh · Building No. 120, WH No. 22',
      mapUrl: 'https://goo.gl/maps/iLj6w6uKK41DCuKt6',
      sharedBy: 'Sir Sulaiman',
      notes: '3rd Industrial City, Riyadh · Building No. 120, WH No. 22 · Contact: Sanovar Ali (0532857284)',
      ...base,
    },
  ];

  const placeByCode: Record<string, { id: string; name: string }> = {
    JED: { id: 'zn_pl_jed', name: 'Jeddah' },
    RUH: { id: 'zn_pl_ruh', name: 'Riyadh' },
    DMM: { id: 'zn_pl_dmm', name: 'Dammam' },
    JUB: { id: 'zn_pl_jub', name: 'Jubail' },
    RABIGH: { id: 'zn_pl_rabigh', name: 'Rabigh' },
    Jordon: { id: 'zn_pl_jordan', name: 'Jordan' },
    Kuwait: { id: 'zn_pl_kuwait', name: 'Kuwait' },
  };

  const trucks: Truck[] = [
    { id: 'zn_tr_5257', plate: '5257 GTA', type: 'Flatbed', make: 'MAN', year: '2021', trailer: 'Flatbed', baseId: 'zn_pl_jed', status: 'Active', istimara: '', fahas: '2027-02-28', notes: 'Arabic Plate: ا ط ق · VIN: WMA06XZZ3MM872683 · Color: White · Driver (p5): SHER ULLAH · Dashboard sheet (p1) also listed: Imran Ullah', ...base },
    { id: 'zn_tr_7208', plate: '7208 GTA', type: 'Flatbed', make: 'MAN', year: '2021', trailer: 'Flatbed', baseId: 'zn_pl_jed', status: 'Active', istimara: '', fahas: '2027-02-28', notes: 'Arabic Plate: ا ط ق · VIN: WMA30KZZ7MM886877 · Color: White · Driver: Zahoor Uddin', ...base },
    { id: 'zn_tr_8616', plate: '8616 GTA', type: 'Flatbed', make: 'MAN', year: '2021', trailer: 'Flatbed', baseId: 'zn_pl_jed', status: 'Active', istimara: '', fahas: '2027-02-28', notes: 'Arabic Plate: ا ط ق · VIN: WMA06XZZ6MM875156 · Color: White · Driver: Shermanullah', ...base },
    { id: 'zn_tr_8617', plate: '8617 GTA', type: 'Flatbed', make: 'MAN', year: '2021', trailer: 'Flatbed', baseId: 'zn_pl_jed', status: 'Active', istimara: '', fahas: '2027-02-28', notes: 'Arabic Plate: ا ط ق · VIN: WMA06XZZ7MM875084 · Color: White · Driver (p5): Noor Rahman · Dashboard sheet (p1) also listed: Akhtar Ullah', ...base },
    { id: 'zn_tr_8713', plate: '8713 LTA', type: 'Flatbed', make: 'MAN', year: '2021', trailer: 'Flatbed', baseId: 'zn_pl_jed', status: 'Active', istimara: '', fahas: '2027-02-28', notes: 'Arabic Plate: ا ط ل · VIN: WMA06XZZ9MM873336 · Color: White · Driver: Saeed Rahman · Oil changed at 859,380.2 km', ...base },
    { id: 'zn_tr_8714', plate: '8714 LTA', type: 'Flatbed', make: 'MAN', year: '2021', trailer: 'Flatbed', baseId: 'zn_pl_jed', status: 'Active', istimara: '', fahas: '2027-02-28', notes: 'Arabic Plate: ا ط ل · VIN: WMA06XZZ4MM872868 · Color: White · Driver: Amjad Ali Khan · Oil changed at 859,380 km', ...base },
    { id: 'zn_tr_5268', plate: '5268 GXA', type: 'Flatbed', make: 'MAN', year: '2021', trailer: 'Flatbed', baseId: 'zn_pl_jed', status: 'Active', istimara: '', fahas: '', notes: 'OUTSOURCE · Arabic Plate: ا ط ل · VIN: WMA06XZZ2LM849328 · Color: White · Driver: Sadam Hussain', ...base },
    { id: 'zn_tr_8419', plate: '8419 EXA', type: 'Other', make: 'Car Carrier', year: '', trailer: 'Car Carrier', baseId: 'zn_pl_jordan', status: 'Active', istimara: '', fahas: '', notes: 'Car Carrier · Abu Kareem international route (Jordan–Kuwait–Jordan)', ...base },
    { id: 'zn_tr_8421', plate: '8421 EXA', type: 'Other', make: 'Car Carrier', year: '', trailer: 'Car Carrier', baseId: 'zn_pl_jordan', status: 'Active', istimara: '', fahas: '', notes: 'Car Carrier · Abu Kareem international route (Jordan–Kuwait–Jordan)', ...base },
  ];

  const drivers: Driver[] = [
    { id: 'zn_dr_sher', name: 'SHER ULLAH', iqama: '2555395553', nationality: '', phone: '0531654003', licenseNo: '1007', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'Emp ID: 1007 · Assigned truck: 5257 GTA', ...base },
    { id: 'zn_dr_zahoor', name: 'Zahoor Uddin', iqama: '2613237326', nationality: '', phone: '0595515324', licenseNo: '1006', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'Emp ID: 1006 · Assigned truck: 7208 GTA', ...base },
    { id: 'zn_dr_sherman', name: 'Shermanullah', iqama: '2516579121', nationality: '', phone: '0592969404', licenseNo: '1001', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'Emp ID: 1001 · Assigned truck: 8616 GTA · Nov 2026 advance paid: 500 SAR', ...base },
    { id: 'zn_dr_noor', name: 'Noor Rahman', iqama: '', nationality: '', phone: '', licenseNo: '1002', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'Emp ID: 1002 · Assigned truck: 8617 GTA', ...base },
    { id: 'zn_dr_saeed', name: 'Saeed Rahman', iqama: '2422188009', nationality: '', phone: '0597469275', licenseNo: '1005', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'Emp ID: 1005 · Assigned truck: 8713 LTA', ...base },
    { id: 'zn_dr_amjad', name: 'Amjad Ali Khan', iqama: '2484954769', nationality: '', phone: '0594041458', licenseNo: '1008', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'Emp ID: 1008 · Assigned truck: 8714 LTA · Nov 2026 advance paid: 0 SAR', ...base },
    { id: 'zn_dr_sadam', name: 'Sadam Hussain', iqama: '2592754184', nationality: '', phone: '0506338208', licenseNo: 'OUTSOURCE', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'OUTSOURCE driver · Assigned truck: 5268 GXA', ...base },
    { id: 'zn_dr_akhtaz', name: 'AKHTAZULLAH', iqama: '', nationality: '', phone: '', licenseNo: '', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'Car Carrier driver · Truck: 8419 EXA', ...base },
    { id: 'zn_dr_saif', name: 'SAIFULLAH', iqama: '', nationality: '', phone: '', licenseNo: '', licenseExpiry: '', iqamaExpiry: '', status: 'Active', notes: 'Car Carrier driver · Truck: 8421 EXA', ...base },
  ];

  // Raw trip tuples from Zain_Nov_2026_a69d3ce2.pdf page 2:
  // [sno, driverId, truckId, invNote, containerNo, secRef, client, dateDmy, from, via, to, km, comm, diesel, sale, exp, maint, details, kmOil]
  const rawTrips: Array<
    [
      number,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      number,
      number,
      number,
      number,
      number,
      number,
      string,
      string,
    ]
  > = [
    [1, 'zn_dr_saeed', 'zn_tr_8713', '195', 'CSGU6784364', '', 'SGS', '4/11/2026', 'JED', 'RUH', 'JED', 2000, 340, 1440, 4200, 1780, 0, '', ''],
    [2, 'zn_dr_zahoor', 'zn_tr_7208', 'CASH-DONE', 'GCXU6143819', '', 'ALC', '04/11/2026', 'JED', 'RUH', 'JED', 2000, 340, 1440, 3800, 1780, 0, '', ''],
    [3, 'zn_dr_sher', 'zn_tr_5257', '195', 'TRHU4296100', '', 'SGS', '04/11/2026', 'JED', 'RUH', 'JED', 2000, 340, 1440, 4200, 1780, 0, '', ''],
    [4, 'zn_dr_amjad', 'zn_tr_8714', 'CASH-DONE (Malik Receive POD)', 'MSBU2054354', 'MRKU7029592 DMM-JED', 'ALC', '05/11/2026', 'JED', 'DMM', 'JED', 3000, 510, 2160, 6500, 2670, 0, '', ''],
    [5, 'zn_dr_sherman', 'zn_tr_8616', 'CASH-DONE', 'TGBU3499563', '', 'ALC', '05/11/2026', 'JED', 'RUH', 'JED', 2000, 340, 1440, 3800, 1780, 0, '', ''],
    [6, 'zn_dr_saeed', 'zn_tr_8713', 'CASH-DONE', 'TSSU2332483', '', 'ALC', '08/11/2026', 'JED', 'RUH-KHRJ', 'JED', 2000, 340, 1440, 4000, 1780, 0, '', ''],
    [7, 'zn_dr_sher', 'zn_tr_5257', 'CASH-DONE (SIR SULAIMAN ACCOUNT)', 'WHSU8610644', '', 'ALC', '09/11/2026', 'JED', 'RUH', 'JED', 2000, 340, 1440, 3800, 1780, 0, '', ''],
    [8, 'zn_dr_zahoor', 'zn_tr_7208', 'CASH-DONE', 'CAAU9126344', 'MNBU4583532 JUBAIL-JED', 'ALC', '09/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6500, 2670, 0, '', ''],
    [9, 'zn_dr_sherman', 'zn_tr_8616', 'CASH-DONE · SECOND CONTAINER POD TO BE SHARE WITH JAWAD', 'CAJU5022219', 'FFAU7642480 JUBAIL-JED', 'ALC', '10/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6000, 2670, 0, '', ''],
    [10, 'zn_dr_amjad', 'zn_tr_8714', 'Malik Recieve This POD 196', 'CAAU9496694', 'TCKU6347066 JUBAIL-JED', 'ALC', '12/11/2026', 'RABIGH', 'DMM', 'JUB', 3000, 510, 2260, 6200, 2770, 0, '', ''],
    [11, 'zn_dr_saeed', 'zn_tr_8713', 'CASH-DONE', 'FFAU4388622', 'ACCIDENTAL TRIP', 'ALC', '13/11/2026', 'JED', 'DMM', 'JED', 4800, 810, 3100, 6200, 3910, 0, 'Accidental trip', ''],
    [12, 'zn_dr_sher', 'zn_tr_5257', 'CASH-DONE', 'SEKU4487903', 'HLBU1948670 JUBAIL-JED', 'ALC', '13/11/2026', 'JED', 'DMM', 'JUB', 3000, 510, 2160, 6000, 2670, 0, '', ''],
    [13, 'zn_dr_zahoor', 'zn_tr_7208', 'CASH-DONE', 'SEKU5516122', '', 'ALC', '14/11/2026', 'JED', 'RUH', 'JED', 2000, 340, 1440, 3700, 1780, 0, '', ''],
    [14, 'zn_dr_zahoor', 'zn_tr_7208', 'Both POD Handed Over 197', 'ECMU5642269', 'TEMU8653202 JUBAIL-JED', 'ALC', '18/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6200, 2670, 0, '', ''],
    [15, 'zn_dr_sherman', 'zn_tr_8616', '198', 'TLLU5035069', 'TEMU8518959 JUBAIL-JED', 'ALC', '18/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6200, 2670, 0, '', ''],
    [16, 'zn_dr_amjad', 'zn_tr_8714', '199', 'CMAU4276080', 'KSBU0062300 JUBAIL-JED', 'ALC', '18/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6200, 2670, 0, '', ''],
    [17, 'zn_dr_sher', 'zn_tr_5257', '200', 'CAAU7169326', 'BSIU9817200 JUBAIL-JED', 'ALC', '19/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6200, 2670, 0, '', ''],
    [18, 'zn_dr_saeed', 'zn_tr_8713', '201', 'CMAU6622860', 'SEGU4082900 JUBAIL-JED', 'ALC', '21/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6200, 2670, 0, '', ''],
    [19, 'zn_dr_zahoor', 'zn_tr_7208', 'CASH-DONE', 'MSDU6000292', '', 'ALC', '23/11/2026', 'JED', 'RUH', 'RABIGH', 2200, 370, 1590, 4200, 1960, 0, '', ''],
    [20, 'zn_dr_sherman', 'zn_tr_8616', 'CASH-DONE', 'CAIU4583401', '', 'ALC', '23/11/2026', 'JED', 'RUH', 'RABIGH', 2200, 370, 1590, 4200, 1960, 0, '', ''],
    [21, 'zn_dr_amjad', 'zn_tr_8714', 'CASH-DONE', 'TIIU5144047', '', 'ALC', '24/11/2026', 'JED', 'RUH', 'RABIGH', 2200, 370, 1590, 4200, 1960, 0, '', ''],
    [22, 'zn_dr_sher', 'zn_tr_5257', 'CASH-DONE', 'TXGU8499255', '', 'ALC', '24/11/2026', 'JED', 'RUH', 'RABIGH', 2200, 370, 1590, 4200, 1960, 0, '', ''],
    [23, 'zn_dr_saeed', 'zn_tr_8713', '202', 'TLLU5139994', '', 'ALC', '26/11/2026', 'JED', 'RUH', 'RABIGH', 2200, 370, 1590, 4300, 1960, 2210, '2 times tires repaired 500+ P', '859380.2 _ Oil Changed 710'],
    [24, 'zn_dr_zahoor', 'zn_tr_7208', '202', 'MSMU8670710', '', 'ALC', '27/11/2026', 'JED', 'RUH', 'RABIGH', 2200, 370, 1590, 4300, 1960, 0, '', ''],
    [25, 'zn_dr_sherman', 'zn_tr_8616', '203', 'TRHU7944552', 'TCNU5022190 JUBAIL-JED', 'ALC', '28/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6200, 2670, 910, '', 'Changed'],
    [26, 'zn_dr_amjad', 'zn_tr_8714', '202', 'MSDU8354593', '', 'ALC', '28/11/2026', 'RABIGH', 'RUH', 'RABIGH', 2300, 370, 1740, 4300, 2110, 910, '', '859380'],
    [27, 'zn_dr_sher', 'zn_tr_5257', '204', 'MRSU2032220', 'MRKU2454161 JUBAIL-JED', 'ALC', '29/11/2026', 'JED', 'RUH-KHRJ', 'DMM', 3000, 510, 2160, 6200, 2670, 0, '', ''],
    [28, 'zn_dr_akhtaz', 'zn_tr_8419', 'CASH-DONE', 'Car Carier', '', 'Abu Kareem', '23/11/2026', 'Jordon', 'Kuwait', 'Jordon', 0, 0, 0, 17500, 8500, 0, 'Car Carrier international round trip', ''],
    [29, 'zn_dr_saif', 'zn_tr_8421', 'CASH-DONE', 'Car Carier', '', 'Abu Kareem', '23/11/2026', 'Jordon', 'Kuwait', 'Jordon', 0, 0, 0, 17500, 8500, 0, 'Car Carrier international round trip', ''],
  ];

  const truckMap = Object.fromEntries(trucks.map((t) => [t.id, t]));
  const driverMap = Object.fromEntries(drivers.map((d) => [d.id, d]));

  const contSet = new Map<string, Container>();
  const ensureContainer = (raw: string, note = '') => {
    const clean = normCont(raw);
    if (!clean || clean === 'CARCARIER' || clean.length < 10) return '';
    const id = `zn_ct_${clean.toLowerCase()}`;
    if (!contSet.has(id)) {
      contSet.set(id, {
        id,
        number: clean,
        size: '40 ft',
        type: 'Dry',
        line: '',
        notes: note || 'From Zain Nov 2026 register',
        ...base,
      });
    }
    return id;
  };

  const trips: Trip[] = rawTrips.map((r) => {
    const [sno, driverId, truckId, invNote, contRaw, secRef, client, dateDmy, fromCode, via, toCode, km, comm, diesel, sale, exp, maint, details, kmOil] = r;
    const ts = dmyToTs(dateDmy);
    const truck = truckMap[truckId];
    const driver = driverMap[driverId];
    const fromPlace = placeByCode[fromCode] || { id: '', name: fromCode };
    const toPlace = placeByCode[toCode] || { id: '', name: toCode };
    const isRealCont = contRaw !== 'Car Carier';
    const contId = isRealCont ? ensureContainer(contRaw) : '';
    const contNo = isRealCont ? normCont(contRaw) : '';

    // Parse secondary container from DN/INV/Ref column (e.g. "MRKU7029592 DMM-JED")
    const secMatch = /^([A-Z]{4}\d{7})\s+([A-Z]+)-([A-Z]+)$/i.exec(secRef.trim());
    const secContNo = secMatch ? normCont(secMatch[1]) : '';
    const secFrom = secMatch ? secMatch[2].toUpperCase() : '';
    const secTo = secMatch ? secMatch[3].toUpperCase() : '';
    if (secContNo) ensureContainer(secContNo, `Secondary/return container (${secFrom}→${secTo})`);

    const isCarCarrier = !isRealCont;
    const otherExpense = isCarCarrier ? exp : 0;
    const dieselLiters = km > 0 ? round2(km * 0.69) : 0;
    const dieselPricePerLiter = dieselLiters > 0 && diesel > 0 ? round2(diesel / dieselLiters) : 0;

    const noteParts = [
      invNote ? `Invoice / Payment: ${invNote}` : '',
      !secMatch && secRef ? `Ref: ${secRef}` : '',
      details || '',
      isCarCarrier ? 'Car Carrier load' : '',
    ].filter(Boolean);

    const invMatch = /\b(1\d\d|2\d\d)\b/.exec(invNote);
    const isCashDone = /CASH-DONE/i.test(invNote);
    const jobNo = invMatch ? `INV-${invMatch[1]}` : isCashDone ? 'CASH-DONE' : '';
    const customerPaymentMethod: Trip['customerPaymentMethod'] = isCashDone
      ? 'Cash'
      : 'Online / Bank';
    const customerPaymentStatus: Trip['customerPaymentStatus'] = isCashDone
      ? 'Paid'
      : invMatch
        ? 'Invoiced'
        : 'Pending';
    const customerPaymentRef = invNote.slice(0, 120);
    const driverPaymentMethod: Trip['driverPaymentMethod'] = comm > 0 ? 'Cash' : '';
    const driverPaymentStatus: Trip['driverPaymentStatus'] = comm > 0 ? 'Paid' : '';

    return {
      id: `zn_trip_${String(sno).padStart(2, '0')}`,
      ts,
      tripNo: `ZN-2611-${String(sno).padStart(2, '0')}`,
      status: 'Delivered',
      tripType: 'Round trip',
      truckId,
      truckPlate: truck.plate,
      driverId,
      driverName: driver.name,
      containerId: contId,
      containerNo: contNo,
      customer: client,
      cargo: isCarCarrier ? 'Car Carrier' : 'Container',
      reference: secRef || invNote,
      fromId: fromPlace.id,
      fromName: fromPlace.name,
      via,
      toId: toPlace.id,
      toName: toPlace.name,
      loadedAt: ts,
      departedAt: ts + 3600_000,
      deliveredAt: ts + 86400_000,
      distanceKm: km,
      fuelRatePerKm: 0.69,
      dieselLiters,
      dieselPricePerLiter,
      dieselCost: diesel,
      driverAllowance: comm,
      maintenanceCost: maint,
      repairCost: 0,
      otherExpense,
      otherExpenseNote: isCarCarrier ? 'Car carrier trip expenses' : '',
      tripBudget: exp,
      totalCost: round2(exp + maint),
      saleAmount: sale,
      paybillNo: `PB-ZN-${String(sno).padStart(2, '0')}`,
      jobNo,
      kmOilChange: kmOil,
      secondaryEnabled: Boolean(secContNo),
      secondaryContainerNo: secContNo,
      secondaryCustomer: secContNo ? client : '',
      secondaryCargo: secContNo ? 'Container (Return / Combined)' : '',
      secondaryReference: secContNo ? secRef : '',
      secondaryFrom: secFrom,
      secondaryTo: secTo,
      secondarySaleAmount: 0,
      secondaryNotes: secContNo ? `Combined / return leg container from ${secFrom} to ${secTo}` : '',
      customerPaymentMethod,
      customerPaymentStatus,
      customerPaymentRef,
      driverPaymentMethod,
      driverPaymentStatus,
      driverPaymentRef: '',
      notes: noteParts.join(' · '),
      ...base,
    };
  });

  // 34 Petty Cash Expenses from page 4 (totaling exactly 8,941.00 SAR)
  const rawPetty: Array<[string, string, number, string, string]> = [
    ['SAEED UR REHMAN', 'FILTER AND ENGINE OIL', 1080, '1/11/2026', 'zn_tr_8713'],
    ['SHERMANULLAH', 'TYRE PUNCTURE', 60, '2/11/2026', 'zn_tr_8616'],
    ['ZAHOORUDDIN', 'TYRE PUNCTURE', 60, '9/11/2026', 'zn_tr_7208'],
    ['ZAHOORUDDIN', 'TYRE PUNCTURE', 50, '10/11/2026', 'zn_tr_7208'],
    ['SAEED UR REHMAN', 'TYRE PUNCTURE', 70, '12/11/2026', 'zn_tr_8713'],
    ['SHERMANULLAH', 'DIESEL (EMERGENCY)', 100, '16/11/2026', 'zn_tr_8616'],
    ['SHERMANULLAH', 'TYRE PUNCTURE', 70, '16/11/2026', 'zn_tr_8616'],
    ['AKHTHAZ', 'COMPRESSOR (ACCIDENTAL VEHICLE)', 640, '16/11/2026', 'zn_tr_8419'],
    ['AKHTHAZ', 'ENGINE PIPE (ACCIDENTAL VEHICLE)', 207, '16/11/2026', 'zn_tr_8419'],
    ['CAR CARIER', 'LOCKS AND NUTS', 130, '16/11/2026', 'zn_tr_8419'],
    ['AMJAD', 'OIL CHANGE', 930, '16/11/2026', 'zn_tr_8714'],
    ['AMJAD', 'COMPRESSOR RADIATOR', 250, '16/11/2026', 'zn_tr_8714'],
    ['AKHTHAZ', 'CAR CARRIER HOLDER', 50, '17/11/2026', 'zn_tr_8419'],
    ['AKHTHAZ', 'SAFETY LIGHTS', 160, '17/11/2026', 'zn_tr_8419'],
    ['AKHTHAZ', 'WIRES ITALY', 145, '17/11/2026', 'zn_tr_8419'],
    ['AKHTHAZ', 'CAR SWITCH', 30, '17/11/2026', 'zn_tr_8419'],
    ['4 DRIVERS', 'FOOD FOR 4 DRIVERS', 80, '17/11/2026', ''],
    ['2 DRIVERS', 'TWO VEHICLE DRIVERS STUFFS', 1339, '17/11/2026', ''],
    ['SHERMANULLAH', 'PUNCTURE', 70, '17/11/2026', 'zn_tr_8616'],
    ['SHERMANULLAH', 'DIESEL', 100, '17/11/2026', 'zn_tr_8616'],
    ['CAR CARIER', 'CAR CARRIER OIL', 500, '18/11/2026', 'zn_tr_8419'],
    ['CAR CARIER', 'CAR CARRIER WASHING', 460, '18/11/2026', 'zn_tr_8419'],
    ['CAR CARIER', 'CARRIER GREASING', 100, '18/11/2026', 'zn_tr_8419'],
    ['CAR CARIER', 'DIESEL FOR CAR CARRIER', 650, '18/11/2026', 'zn_tr_8419'],
    ['3 DRIVERS', 'LUNCH FOR THREE DRIVERS', 50, '18/11/2026', ''],
    ['AKHTHAZULLAH', 'FOOD', 130, '18/11/2026', 'zn_tr_8419'],
    ['SHERULLAH', 'VEHICLE LIGHTS', 80, '18/11/2026', 'zn_tr_5257'],
    ['AMJAD', 'NEW TYRE (USED) TYRE PUNCTURE', 350, '19/11/2026', 'zn_tr_8714'],
    ['AMJAD', 'PUNCTURE & HYDRAULIC', 80, '20/11/2026', 'zn_tr_8714'],
    ['SAEED UR REHMAN', 'TYRE PUNCTURE', 100, '21/11/2026', 'zn_tr_8713'],
    ['ZAHOORUDDIN', 'TYRE PUNCTURE WITH BULB', 90, '22/11/2026', 'zn_tr_7208'],
    ['SAEED UR REHMAN', 'TYRE PUNCTURE', 80, '27/11/2026', 'zn_tr_8713'],
    ['SAEED UR REHMAN', 'DIESEL', 300, '29/11/2026', 'zn_tr_8713'],
    ['AMJAD', 'DIESEL', 350, '29/11/2026', 'zn_tr_8714'],
  ];

  const ledger: LedgerEntry[] = rawPetty.map(([party, title, amount, dateDmy, truckId], idx) => {
    const up = title.toUpperCase();
    const category = up.includes('DIESEL')
      ? 'Diesel / Fuel'
      : up.includes('OIL') || up.includes('FILTER') || up.includes('GREAS') || up.includes('WASH')
        ? 'Maintenance'
        : up.includes('FOOD') || up.includes('LUNCH') || up.includes('STUFFS')
          ? 'Driver Allowance'
          : 'Repairs & Tyres';
    return {
      id: `zn_led_${String(idx + 1).padStart(2, '0')}`,
      type: 'expense',
      date: dmyToIso(dateDmy),
      ts: dmyToTs(dateDmy) + idx,
      category,
      title,
      party,
      reference: 'Nov 2026 Petty Cash',
      paymentMethod: 'Cash',
      amount,
      truckId,
      notes: 'CASH PAID (Zain Nov 2026 Petty Cash sheet)',
      ...base,
    };
  });

  const documents: CompanyDocument[] = [
    {
      id: 'zn_doc_nov2026_pdf',
      title: 'Zain Nov 2026 — Master Operations Sheet (PDF)',
      category: 'Operations',
      kind: 'pdf',
      mimeType: 'application/pdf',
      fileName: 'Zain_Nov_2026_a69d3ce2.pdf',
      url: '/assets/aistudio/Zain_Nov_2026_a69d3ce2.pdf',
      notes: 'Original 7-page Excel export containing Incentive Summary, 29 Trips, ALC Cash Payments, Petty Cash (8,941 SAR), Drivers/Vehicles, Important Locations, and Apr–Oct 2026 links.',
      ...base,
    },
    {
      id: 'zn_doc_prev_links',
      title: 'Previous Months Archive Links (Apr–Oct 2026)',
      category: 'Archive',
      kind: 'text',
      textContent: [
        'April 2026: https://docs.google.com/spreadsheets/d/10-C5G2aeyMapBzdTvpwkd1LJJ0fAkCHNkDdCxtBYtIc/edit?gid=2037753081#gid=2037753081',
        'May 2026: https://docs.google.com/spreadsheets/d/10azQpUdY-n6W-jbeiNkMsG-lWD0PRFltfqmPdWk4FEk/edit?gid=2037753081#gid=2037753081',
        'June 2026: https://docs.google.com/spreadsheets/d/1tXsOFuC64lTBfoeDRddS7wQ2xJnP-neX8WCCqYKxBZ8/edit?gid=2037753081#gid=2037753081',
        'July 2026: https://docs.google.com/spreadsheets/d/1OhFyHqTkZAZmIhpMK1JPJN0MraqVQmrvqeHBU919htU/edit?gid=2037753081#gid=2037753081',
        'August 2026: https://docs.google.com/spreadsheets/d/1F1A8slyDejtFZ86a81iWm_eoT3bAqTa-C7cZNBIsmEA/edit?gid=2037753081#gid=2037753081',
        'September 2026: https://docs.google.com/spreadsheets/d/1WGCd3FeW0bLNsRd46DAxgQftfPae-y2W9RbBNe0ozYg/edit?gid=2037753081#gid=2037753081',
        'October 2026: https://docs.google.com/spreadsheets/d/1bcQEQ6tTEIlGRXgi7aiLHSws_WPs3fdJCChNRw7VOIY/edit?gid=2037753081#gid=2037753081',
      ].join('\n'),
      notes: 'Historical Google Sheets links extracted from page 7 of Zain_Nov_2026.pdf.',
      ...base,
    },
    {
      id: 'zn_doc_locations',
      title: 'Important Locations & Google Maps Directory',
      category: 'Locations',
      kind: 'text',
      textContent: [
        '1. AMA Location — Jeddah Sea Port Location (From: Sir Sulaiman)',
        '   https://maps.google.com/maps?q=21.2944559%2C39.1778402&z=17&hl=en',
        '',
        '2. West Group — West Group Yard Location Jeddah (From: Sir Sulaiman)',
        '   https://maps.app.goo.gl/yzhmUiYsfk4qFwedA?g_st=iw',
        '',
        '3. Square Root Logistics (Mansoor Mosad) (From: Sir Sulaiman)',
        '   https://maps.app.goo.gl/q1pVh7DCzp5LGdXd7?g_st=aw',
        '',
        '4. ALC — RUH (From: Sir Sulaiman)',
        '   OBEIKAN PRINTING CO., 3RD INDUSTRIAL CITY, RIYADH',
        '   Building No. 120, WH No. 22',
        '   Contact Person: Sanovar Ali — 0532857284',
        '   https://goo.gl/maps/iLj6w6uKK41DCuKt6',
      ].join('\n'),
      notes: 'Key port, yard, and customer drop-off locations from page 6.',
      ...base,
    },
    {
      id: 'zn_doc_alc_cash',
      title: 'ALC Cash Payment Summary — Nov 2026',
      category: 'Invoice / Report',
      kind: 'text',
      textContent: [
        'S.NO | Driver | Plate | Container | Secondary / Ref | Route | Amount (SAR)',
        '2  | Zahoor Uddin   | 7208 GTA | GCXU6143819 | -                       | JED→RUH→JED    | 3,800',
        '4  | Amjad Khan     | 8714 LTA | MSBU2054354 | MRKU7029592 DMM-JED     | JED→DMM→JED    | 6,500',
        '5  | Shermanullah   | 8616 GTA | TGBU3499563 | -                       | JED→RUH→JED    | 3,800',
        '6  | Saeed Rahman   | 8713 LTA | TSSU2332483 | -                       | JED→RUH-KHRJ→JED | 4,000',
        '7  | SHER ULLAH     | 5257 GTA | WHSU8610644 | SIR SULAIMAN ACCOUNT    | JED→RUH→JED    | 3,800',
        '8  | Zahoor Uddin   | 7208 GTA | CAAU9126344 | MNBU4583532 JUBAIL-JED  | JED→RUH-KHRJ→DMM | 6,500',
        '9  | Shermanullah   | 8616 GTA | CAJU5022219 | FFAU7642480 JUBAIL-JED  | JED→RUH-KHRJ→DMM | 6,000',
        '11 | Saeed Rahman   | 8713 LTA | FFAU4388622 | ACCIDENTAL TRIP         | JED→DMM→JED    | 6,200',
        '12 | SHER ULLAH     | 5257 GTA | SEKU4487903 | HLBU1948670 JUBAIL-JED  | JED→DMM→JUB    | 6,000',
        '13 | Zahoor Uddin   | 7208 GTA | SEKU5516122 | -                       | JED→RUH→JED    | 3,700',
        '19 | Zahoor Uddin   | 7208 GTA | MSDU6000292 | -                       | JED→RUH→RABIGH | 4,200',
        '20 | Shermanullah   | 8616 GTA | CAIU4583401 | -                       | JED→RUH→RABIGH | 4,200',
        '21 | Amjad Khan     | 8714 LTA | TIIU5144047 | -                       | JED→RUH→RABIGH | 4,200',
        '22 | SHER ULLAH     | 5257 GTA | TXGU8499255 | -                       | JED→RUH→RABIGH | 4,200',
        'TOTAL: 67,100 SAR across 14 CASH-DONE trips',
      ].join('\n'),
      notes: 'Shah Saud — ALC Cash Payment summary extracted from page 3.',
      ...base,
    },
    {
      id: 'zn_doc_incentive',
      title: 'Driver Incentive & Advance Summary — Nov 2026',
      category: 'Driver / Vehicle',
      kind: 'text',
      textContent: [
        'S.No | Emp ID | Iqama       | Driver Name    | Advance Paid (SAR)',
        '1    | 1007   | 2555395553  | SHER ULLAH     | -',
        '2    | 1006   | 2613237326  | Zahoor Uddin   | -',
        '3    | 1001   | 2516579121  | Shermanullah   | 500',
        '4    | 1002   | -           | Noor Rahman    | -',
        '5    | 1005   | 2422188009  | Saeed Rahman   | -',
        '6    | 1008   | 2484954769  | Amjad Ali Khan | 0',
        '',
        'Dashboard plate assignments (page 1):',
        '1 | Zahoor Uddin  | 7208 GTA | ا ط ق',
        '2 | Amjad         | 8714 LTA | ا ط ل',
        '3 | Akhtar Ullah  | 8617 GTA | ا ط ق',
        '4 | Saeed Rahman  | 8713 LTA | ا ط ل',
        '5 | Shermanullah  | 8616 GTA | ا ط ق',
        '6 | Imran Ullah   | 5257 GTA | ا ط ق',
      ].join('\n'),
      notes: 'Extracted from page 1 Incentive Summary and Driver/Plate tables.',
      ...base,
    },
    {
      id: 'zn_doc_petty_summary',
      title: 'Petty Cash Balance Summary — Nov 2026',
      category: 'Invoice / Report',
      kind: 'text',
      textContent: [
        'PETTY CASH SUMMARY — NOVEMBER 2026 (Page 4)',
        'Total Petty Cash Expenses (34 rows): 8,941.00 SAR',
        '',
        'Cash Received / Side Notes on Sheet:',
        '  6,000.00 SAR',
        '  3,800.00 SAR',
        '  ────────────',
        '  9,800.00 SAR (Total cash)',
        ' -8,941.00 SAR (Total expenses)',
        '  ────────────',
        '    859.00 SAR (Sheet shows: -859)',
      ].join('\n'),
      notes: 'Extracted from page 4 right-hand petty cash summary column.',
      ...base,
    },
    {
      id: 'zn_doc_sheet_2026_04',
      title: 'Google Sheet — April 2026 Register',
      category: 'Archive',
      kind: 'link',
      url: 'https://docs.google.com/spreadsheets/d/10-C5G2aeyMapBzdTvpwkd1LJJ0fAkCHNkDdCxtBYtIc/edit?gid=2037753081#gid=2037753081',
      notes: 'Original April 2026 Google Sheet link from page 7 of Zain_Nov_2026.pdf (requires your Google account sign-in to open).',
      ...base,
    },
    {
      id: 'zn_doc_sheet_2026_05',
      title: 'Google Sheet — May 2026 Register',
      category: 'Archive',
      kind: 'link',
      url: 'https://docs.google.com/spreadsheets/d/10azQpUdY-n6W-jbeiNkMsG-lWD0PRFltfqmPdWk4FEk/edit?gid=2037753081#gid=2037753081',
      notes: 'Original May 2026 Google Sheet link from page 7 of Zain_Nov_2026.pdf (requires your Google account sign-in to open).',
      ...base,
    },
    {
      id: 'zn_doc_sheet_2026_06',
      title: 'Google Sheet — June 2026 Register',
      category: 'Archive',
      kind: 'link',
      url: 'https://docs.google.com/spreadsheets/d/1tXsOFuC64lTBfoeDRddS7wQ2xJnP-neX8WCCqYKxBZ8/edit?gid=2037753081#gid=2037753081',
      notes: 'Original June 2026 Google Sheet link from page 7 of Zain_Nov_2026.pdf (requires your Google account sign-in to open).',
      ...base,
    },
    {
      id: 'zn_doc_sheet_2026_07',
      title: 'Google Sheet — July 2026 Register',
      category: 'Archive',
      kind: 'link',
      url: 'https://docs.google.com/spreadsheets/d/1OhFyHqTkZAZmIhpMK1JPJN0MraqVQmrvqeHBU919htU/edit?gid=2037753081#gid=2037753081',
      notes: 'Original July 2026 Google Sheet link from page 7 of Zain_Nov_2026.pdf (requires your Google account sign-in to open).',
      ...base,
    },
    {
      id: 'zn_doc_sheet_2026_08',
      title: 'Google Sheet — August 2026 Register',
      category: 'Archive',
      kind: 'link',
      url: 'https://docs.google.com/spreadsheets/d/1F1A8slyDejtFZ86a81iWm_eoT3bAqTa-C7cZNBIsmEA/edit?gid=2037753081#gid=2037753081',
      notes: 'Original August 2026 Google Sheet link from page 7 of Zain_Nov_2026.pdf (requires your Google account sign-in to open).',
      ...base,
    },
    {
      id: 'zn_doc_sheet_2026_09',
      title: 'Google Sheet — September 2026 Register',
      category: 'Archive',
      kind: 'link',
      url: 'https://docs.google.com/spreadsheets/d/1WGCd3FeW0bLNsRd46DAxgQftfPae-y2W9RbBNe0ozYg/edit?gid=2037753081#gid=2037753081',
      notes: 'Original September 2026 Google Sheet link from page 7 of Zain_Nov_2026.pdf (requires your Google account sign-in to open).',
      ...base,
    },
    {
      id: 'zn_doc_sheet_2026_10',
      title: 'Google Sheet — October 2026 Register',
      category: 'Archive',
      kind: 'link',
      url: 'https://docs.google.com/spreadsheets/d/1bcQEQ6tTEIlGRXgi7aiLHSws_WPs3fdJCChNRw7VOIY/edit?gid=2037753081#gid=2037753081',
      notes: 'Original October 2026 Google Sheet link from page 7 of Zain_Nov_2026.pdf (requires your Google account sign-in to open).',
      ...base,
    },
  ];

  return {
    trucks,
    drivers,
    containers: Array.from(contSet.values()),
    places,
    trips,
    ledger,
    documents,
  };
}
