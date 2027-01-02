import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FileText, Fuel, PackagePlus, Printer, Receipt, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  ALL_TRIP_STATUSES,
  computeTripCosts,
  contFormatOk,
  contValid,
  daysTo,
  DEFAULT_CURRENCY,
  DEFAULT_DIESEL_PRICE,
  DEFAULT_FUEL_RATE_PER_KM,
  driverInfo,
  fmtCont,
  fmtDate,
  fmtMoney,
  generatePaybillNo,
  generateTripNo,
  isoCheck,
  newId,
  nextWaybillFromBase,
  normCont,
  OPEN_STATUSES,
  parseWaybillSequence,
  placeName,
  routeText,
  STATUS_STAMP,
  toLocalInput,
  truckInfo,
} from '../lib/fleet';
import { clearDraft, loadDraft, saveDraft } from '../lib/localStore';
import {
  CustomerPaymentStatus,
  DriverPaymentStatus,
  PaymentMethod,
  PrintTarget,
  Trip,
  TripStatus,
  TripType,
} from '../types';

interface TripModalProps {
  trip?: Trip | null;
  defaults?: { truckId?: string; driverId?: string; contId?: string };
  onClose: () => void;
  onPrint: (target: PrintTarget) => void;
}

interface TripFormValues {
  truckId: string;
  driverId: string;
  fromId: string;
  newFrom: string;
  toId: string;
  newTo: string;
  status: TripStatus;
  tripNo: string;
  containerId: string;
  newCont: string;
  customer: string;
  cargo: string;
  reference: string;
  loadedAt: string;
  departedAt: string;
  deliveredAt: string;
  distanceKm: string;
  fuelRatePerKm: string;
  dieselPricePerLiter: string;
  driverAllowance: string;
  maintenanceCost: string;
  repairCost: string;
  otherExpense: string;
  otherExpenseNote: string;
  tripBudget: string;
  saleAmount: string;
  paybillNo: string;
  jobNo: string;
  tripType: TripType;
  via: string;
  kmOilChange: string;
  secondaryEnabled: boolean;
  secondaryContainerNo: string;
  secondaryCustomer: string;
  secondaryCargo: string;
  secondaryReference: string;
  secondaryFrom: string;
  secondaryTo: string;
  secondarySaleAmount: string;
  secondaryNotes: string;
  customerPaymentMethod: PaymentMethod;
  customerPaymentStatus: CustomerPaymentStatus;
  customerPaymentRef: string;
  driverPaymentMethod: PaymentMethod;
  driverPaymentStatus: DriverPaymentStatus;
  driverPaymentRef: string;
  notes: string;
}

export const TripModal: React.FC<TripModalProps> = ({ trip, defaults, onClose, onPrint }) => {
  const { data, derived, putRecord, deleteRecord, showToast } = useFleet();
  const { profile, branding, updateBranding } = useAuth();
  const autoSaveEnabled = profile?.autoSave !== false;

  const autoWaybillEnabled = branding.waybillAuto !== false;
  const suggestedNextWaybill = useMemo(() => {
    if (!autoWaybillEnabled || !branding.waybillStart) return '';
    return nextWaybillFromBase(branding.waybillStart, data.trips);
  }, [autoWaybillEnabled, branding.waybillStart, data.trips]);

  const draftKey = trip ? `trip_${trip.id}` : 'trip_new';

  const [values, setValues] = useState<TripFormValues>(() => {
    const base: TripFormValues = {
      truckId: trip?.truckId || defaults?.truckId || '',
      driverId: trip?.driverId || defaults?.driverId || '',
      fromId: trip?.fromId || '',
      newFrom: '',
      toId: trip?.toId || '',
      newTo: '',
      status: trip?.status || branding.defaultTripStatus || 'Planned',
      tripNo: trip?.tripNo || '',
      containerId: trip?.containerId || defaults?.contId || '',
      newCont: '',
      customer: trip?.customer || '',
      cargo: trip?.cargo || '',
      reference: trip?.reference || (!trip && autoWaybillEnabled && branding.waybillStart ? nextWaybillFromBase(branding.waybillStart, data.trips) : ''),
      loadedAt: toLocalInput(trip?.loadedAt),
      departedAt: toLocalInput(trip?.departedAt),
      deliveredAt: toLocalInput(trip?.deliveredAt),
      distanceKm: trip?.distanceKm ? String(trip.distanceKm) : '',
      fuelRatePerKm: String(
        trip?.fuelRatePerKm && trip.fuelRatePerKm > 0
          ? trip.fuelRatePerKm
          : branding.defaultFuelRate || DEFAULT_FUEL_RATE_PER_KM
      ),
      dieselPricePerLiter: String(
        trip?.dieselPricePerLiter !== undefined && trip.dieselPricePerLiter >= 0
          ? trip.dieselPricePerLiter
          : branding.defaultDieselPrice ?? DEFAULT_DIESEL_PRICE
      ),
      driverAllowance: trip?.driverAllowance ? String(trip.driverAllowance) : '',
      maintenanceCost: trip?.maintenanceCost ? String(trip.maintenanceCost) : '',
      repairCost: trip?.repairCost ? String(trip.repairCost) : '',
      otherExpense: trip?.otherExpense ? String(trip.otherExpense) : '',
      otherExpenseNote: trip?.otherExpenseNote || '',
      tripBudget: trip?.tripBudget ? String(trip.tripBudget) : '',
      saleAmount: trip?.saleAmount ? String(trip.saleAmount) : '',
      paybillNo: trip?.paybillNo || '',
      jobNo: trip?.jobNo || '',
      tripType: trip?.tripType || 'One-way',
      via: trip?.via || '',
      kmOilChange: trip?.kmOilChange || '',
      secondaryEnabled: Boolean(trip?.secondaryEnabled),
      secondaryContainerNo: trip?.secondaryContainerNo || '',
      secondaryCustomer: trip?.secondaryCustomer || '',
      secondaryCargo: trip?.secondaryCargo || '',
      secondaryReference: trip?.secondaryReference || '',
      secondaryFrom: trip?.secondaryFrom || '',
      secondaryTo: trip?.secondaryTo || '',
      secondarySaleAmount: trip?.secondarySaleAmount ? String(trip.secondarySaleAmount) : '',
      secondaryNotes: trip?.secondaryNotes || '',
      customerPaymentMethod: trip?.customerPaymentMethod || '',
      customerPaymentStatus: trip?.customerPaymentStatus || '',
      customerPaymentRef: trip?.customerPaymentRef || '',
      driverPaymentMethod: trip?.driverPaymentMethod || '',
      driverPaymentStatus: trip?.driverPaymentStatus || '',
      driverPaymentRef: trip?.driverPaymentRef || '',
      notes: trip?.notes || '',
    };

    if (!trip) {
      const savedDraft = loadDraft<TripFormValues>(draftKey);
      if (savedDraft && !defaults?.truckId && !defaults?.driverId && !defaults?.contId) {
        return {
          ...base,
          ...savedDraft,
          reference: savedDraft.reference || base.reference,
        };
      }
      // Smart auto-fill from truck when opened via plate button
      if (base.truckId) {
        const t = data.trucks.find((x) => x.id === base.truckId);
        if (t) {
          const lt = derived.lastTripTruck[t.id];
          if (!base.driverId && lt?.driverId && data.drivers.some((d) => d.id === lt.driverId)) {
            base.driverId = lt.driverId;
          }
          const info = truckInfo(t, derived);
          if (!base.fromId && info.placeId && derived.placesById[info.placeId]) {
            base.fromId = info.placeId;
          }
        }
      }
    }
    return base;
  });

  const [error, setError] = useState('');
  const [ackWarnings, setAckWarnings] = useState(false);
  const [warningList, setWarningList] = useState<string[]>([]);
  const [editingTruckCity, setEditingTruckCity] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [autoState, setAutoState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const firstRender = useRef(true);
  const autoTimer = useRef<number | null>(null);

  const currency = branding.currency || DEFAULT_CURRENCY;

  const costPreview = useMemo(
    () =>
      computeTripCosts({
        distanceKm: Number(values.distanceKm) || 0,
        fuelRatePerKm: Number(values.fuelRatePerKm) || DEFAULT_FUEL_RATE_PER_KM,
        dieselPricePerLiter: Number(values.dieselPricePerLiter) || 0,
        driverAllowance: Number(values.driverAllowance) || 0,
        maintenanceCost: Number(values.maintenanceCost) || 0,
        repairCost: Number(values.repairCost) || 0,
        otherExpense: Number(values.otherExpense) || 0,
        tripBudget: Number(values.tripBudget) || 0,
      }),
    [
      values.distanceKm,
      values.fuelRatePerKm,
      values.dieselPricePerLiter,
      values.driverAllowance,
      values.maintenanceCost,
      values.repairCost,
      values.otherExpense,
      values.tripBudget,
    ]
  );

  const selectedTruck = useMemo(
    () => data.trucks.find((t) => t.id === values.truckId) || null,
    [data.trucks, values.truckId]
  );

  // Compute live truck/driver option groups
  const truckGroups = useMemo(() => {
    const items = [...data.trucks]
      .sort((a, b) => a.plate.localeCompare(b.plate))
      .map((t) => ({ t, info: truckInfo(t, derived) }));
    return {
      standing: items.filter((x) => x.info.s === 'Standing'),
      assigned: items.filter((x) => x.info.s === 'Assigned'),
      active: items.filter((x) => x.info.s === 'Loaded' || x.info.s === 'On the way'),
      unavailable: items.filter((x) => x.info.s === 'Maintenance' || x.info.s === 'Out of service'),
    };
  }, [data.trucks, derived]);

  const driverGroups = useMemo(() => {
    const items = [...data.drivers]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((d) => ({ d, info: driverInfo(d, derived) }));
    return {
      available: items.filter((x) => x.info.s === 'Available'),
      busy: items.filter((x) => x.info.s !== 'Available'),
    };
  }, [data.drivers, derived]);

  const contGroups = useMemo(() => {
    const sorted = [...data.containers].sort((a, b) => a.number.localeCompare(b.number));
    return {
      free: sorted.filter((c) => !derived.openCont[c.id]),
      open: sorted.filter((c) => Boolean(derived.openCont[c.id])),
    };
  }, [data.containers, derived]);

  const newContHint = useMemo(() => {
    const n = normCont(values.newCont);
    if (!n) return null;
    if (!contFormatOk(n)) return { bad: true, text: 'Expected 4 letters then 7 digits' };
    if (contValid(n)) return { bad: false, text: 'Check digit is correct' };
    return { bad: true, text: `Check digit should be ${isoCheck(n.slice(0, 10))}` };
  }, [values.newCont]);

  const computeWarnings = (v: TripFormValues): string[] => {
    const w: string[] = [];
    const t = data.trucks.find((x) => x.id === v.truckId);
    const d = data.drivers.find((x) => x.id === v.driverId);
    const c =
      v.containerId && v.containerId !== '__new'
        ? data.containers.find((x) => x.id === v.containerId)
        : null;
    const isOpen = OPEN_STATUSES.includes(v.status);
    const other = (m?: Trip) => (m && (!trip || m.id !== trip.id) ? m : null);

    if (t) {
      const ot = other(derived.openTruck[t.id]);
      if (isOpen && ot) {
        w.push(`${t.plate} is already on trip ${ot.tripNo} (${ot.status.toLowerCase()}, ${routeText(derived, ot)}).`);
      }
      if (t.status !== 'Active') w.push(`${t.plate} is marked "${t.status}".`);
      [['Istimara', t.istimara], ['Fahas', t.fahas]].forEach(([label, dt]) => {
        const n = daysTo(dt);
        if (n !== null && n < 0) w.push(`${t.plate}: ${label} expired on ${fmtDate(dt)}.`);
      });
    }

    if (d) {
      const od = other(derived.openDriver[d.id]);
      if (isOpen && od) {
        w.push(`${d.name} is already on trip ${od.tripNo} (${od.status.toLowerCase()}, ${routeText(derived, od)}).`);
      }
      if (d.status !== 'Active') w.push(`${d.name} is marked "${d.status}".`);
      [['Driving licence', d.licenseExpiry], ['Iqama', d.iqamaExpiry]].forEach(([label, dt]) => {
        const n = daysTo(dt);
        if (n !== null && n < 0) w.push(`${d.name}: ${label} expired on ${fmtDate(dt)}.`);
      });
    }

    if (c) {
      const oc = other(derived.openCont[c.id]);
      if (isOpen && oc) {
        w.push(`${fmtCont(c.number)} is already on trip ${oc.tripNo} (${oc.status.toLowerCase()}, ${routeText(derived, oc)}).`);
      }
    }

    if (v.containerId === '__new' && v.newCont && !contValid(normCont(v.newCont))) {
      w.push(`Container number ${fmtCont(normCont(v.newCont))} does not pass the ISO check-digit test.`);
    }
    if (v.fromId && v.fromId === v.toId && v.fromId !== '__new') {
      w.push('The trip starts and ends in the same place.');
    }
    return w;
  };

  // Auto-save draft for new trip OR auto-save edits for existing trip
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }

    if (autoTimer.current) window.clearTimeout(autoTimer.current);

    if (!trip) {
      saveDraft(draftKey, values);
      setAutoState('saved');
      return;
    }

    if (!autoSaveEnabled) return;

    // Don't auto-create inline places/containers while still typing
    if (values.fromId === '__new' || values.toId === '__new' || values.containerId === '__new') {
      return;
    }

    setAutoState('saving');
    autoTimer.current = window.setTimeout(async () => {
      try {
        const now = Date.now();
        const truck = data.trucks.find((x) => x.id === values.truckId);
        const driver = data.drivers.find((x) => x.id === values.driverId);
        const cont = data.containers.find((x) => x.id === values.containerId);
        const parseDt = (s: string) => (s ? new Date(s).getTime() : 0);
        const times = {
          loadedAt: parseDt(values.loadedAt),
          departedAt: parseDt(values.departedAt),
          deliveredAt: parseDt(values.deliveredAt),
        };
        const stampKey = STATUS_STAMP[values.status];
        if (stampKey && !times[stampKey]) times[stampKey] = now;

        const tripNoVal = values.tripNo.trim() || trip.tripNo;
        await putRecord('trips', trip.id, {
          ts: trip.ts,
          tripNo: tripNoVal,
          status: values.status,
          truckId: values.truckId,
          truckPlate: truck?.plate || (values.truckId ? trip.truckPlate : ''),
          driverId: values.driverId,
          driverName: driver?.name || (values.driverId ? trip.driverName : ''),
          containerId: values.containerId,
          containerNo: cont?.number || (values.containerId ? trip.containerNo : ''),
          customer: values.customer.trim(),
          cargo: values.cargo.trim(),
          reference: values.reference.trim(),
          fromId: values.fromId,
          fromName: values.fromId ? placeName(derived, values.fromId, trip.fromName) : '',
          toId: values.toId,
          toName: values.toId ? placeName(derived, values.toId, trip.toName) : '',
          loadedAt: times.loadedAt,
          departedAt: times.departedAt,
          deliveredAt: times.deliveredAt,
          distanceKm: costPreview.distanceKm,
          fuelRatePerKm: costPreview.fuelRatePerKm,
          dieselLiters: costPreview.dieselLiters,
          dieselPricePerLiter: costPreview.dieselPricePerLiter,
          dieselCost: costPreview.dieselCost,
          driverAllowance: costPreview.driverAllowance,
          maintenanceCost: costPreview.maintenanceCost,
          repairCost: costPreview.repairCost,
          otherExpense: costPreview.otherExpense,
          otherExpenseNote: values.otherExpenseNote.trim(),
          tripBudget: costPreview.tripBudget,
          totalCost: costPreview.totalCost,
          saleAmount: Math.max(0, Number(values.saleAmount) || 0),
          paybillNo:
            values.paybillNo.trim() ||
            trip.paybillNo ||
            generatePaybillNo({ tripNo: tripNoVal, ts: trip.ts }),
          jobNo: values.jobNo.trim(),
          tripType: values.tripType,
          via: values.via.trim(),
          kmOilChange: values.kmOilChange.trim(),
          secondaryEnabled: values.secondaryEnabled,
          secondaryContainerNo: values.secondaryContainerNo.trim(),
          secondaryCustomer: values.secondaryCustomer.trim(),
          secondaryCargo: values.secondaryCargo.trim(),
          secondaryReference: values.secondaryReference.trim(),
          secondaryFrom: values.secondaryFrom.trim(),
          secondaryTo: values.secondaryTo.trim(),
          secondarySaleAmount: Math.max(0, Number(values.secondarySaleAmount) || 0),
          secondaryNotes: values.secondaryNotes.trim(),
          customerPaymentMethod: values.customerPaymentMethod,
          customerPaymentStatus: values.customerPaymentStatus,
          customerPaymentRef: values.customerPaymentRef.trim().slice(0, 120),
          driverPaymentMethod: values.driverPaymentMethod,
          driverPaymentStatus: values.driverPaymentStatus,
          driverPaymentRef: values.driverPaymentRef.trim().slice(0, 120),
          notes: values.notes.trim(),
          sample: trip.sample,
          createdAt: trip.createdAt,
          updatedAt: now,
        });
        setAutoState('saved');
      } catch {
        setAutoState('idle');
      }
    }, 600);

    return () => {
      if (autoTimer.current) window.clearTimeout(autoTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  const handleTruckChange = (truckId: string) => {
    setAckWarnings(false);
    setWarningList([]);
    setValues((prev) => {
      const next = { ...prev, truckId };
      if (!trip && truckId) {
        const t = data.trucks.find((x) => x.id === truckId);
        if (t) {
          const lt = derived.lastTripTruck[t.id];
          if (!next.driverId && lt?.driverId && data.drivers.some((d) => d.id === lt.driverId)) {
            next.driverId = lt.driverId;
          }
          const info = truckInfo(t, derived);
          if (!next.fromId && info.placeId && derived.placesById[info.placeId]) {
            next.fromId = info.placeId;
          }
        }
      }
      return next;
    });
  };

  const resolvePlace = async (selId: string, newName: string, fallback: string) => {
    if (selId === '__new') {
      const trimmed = newName.trim();
      if (!trimmed) return { id: '', name: '' };
      const existing = data.places.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
      if (existing) return { id: existing.id, name: existing.name };
      const id = newId('p');
      const now = Date.now();
      await putRecord('places', id, {
        name: trimmed,
        region: '',
        type: 'City',
        notes: 'Added from trip form',
        createdAt: now,
        updatedAt: now,
      });
      return { id, name: trimmed };
    }
    if (!selId) return { id: '', name: '' };
    return { id: selId, name: placeName(derived, selId, fallback) };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      const now = Date.now();
      const fromP = await resolvePlace(values.fromId, values.newFrom, trip?.fromName || '');
      const toP = await resolvePlace(values.toId, values.newTo, trip?.toName || '');

      let contId = values.containerId === '__new' ? '' : values.containerId;
      let contNo = '';
      if (values.containerId === '__new') {
        const norm = normCont(values.newCont);
        if (norm) {
          const existingCont = data.containers.find((c) => c.number === norm);
          if (existingCont) contId = existingCont.id;
          else {
            contId = newId('c');
            await putRecord('containers', contId, {
              number: norm,
              size: '',
              type: '',
              line: '',
              notes: 'Added from trip form',
              createdAt: now,
              updatedAt: now,
            });
          }
          contNo = norm;
        }
      } else if (contId) {
        const c = data.containers.find((x) => x.id === contId);
        contNo = c ? c.number : trip?.containerId === contId ? trip.containerNo : '';
      }

      const truck = data.trucks.find((x) => x.id === values.truckId);
      const driver = data.drivers.find((x) => x.id === values.driverId);
      const parseDt = (s: string) => (s ? new Date(s).getTime() : 0);
      const times = {
        loadedAt: parseDt(values.loadedAt),
        departedAt: parseDt(values.departedAt),
        deliveredAt: parseDt(values.deliveredAt),
      };
      const stampKey = STATUS_STAMP[values.status];
      if (stampKey && !times[stampKey]) times[stampKey] = now;

      const ts = trip ? trip.ts : now;
      const tripNo = values.tripNo.trim() || generateTripNo(ts);
      const id = trip ? trip.id : newId('r');

      const paybillNoVal =
        values.paybillNo.trim() ||
        trip?.paybillNo ||
        generatePaybillNo({ tripNo, ts });

      await putRecord('trips', id, {
        ts,
        tripNo,
        status: values.status,
        truckId: values.truckId,
        truckPlate: truck?.plate || trip?.truckPlate || '',
        driverId: values.driverId,
        driverName: driver?.name || (values.driverId ? trip?.driverName || '' : ''),
        containerId: contId,
        containerNo: contNo,
        customer: values.customer.trim(),
        cargo: values.cargo.trim(),
        reference: values.reference.trim(),
        fromId: fromP.id,
        fromName: fromP.name,
        toId: toP.id,
        toName: toP.name,
        loadedAt: times.loadedAt,
        departedAt: times.departedAt,
        deliveredAt: times.deliveredAt,
        distanceKm: costPreview.distanceKm,
        fuelRatePerKm: costPreview.fuelRatePerKm,
        dieselLiters: costPreview.dieselLiters,
        dieselPricePerLiter: costPreview.dieselPricePerLiter,
        dieselCost: costPreview.dieselCost,
        driverAllowance: costPreview.driverAllowance,
        maintenanceCost: costPreview.maintenanceCost,
        repairCost: costPreview.repairCost,
        otherExpense: costPreview.otherExpense,
        otherExpenseNote: values.otherExpenseNote.trim(),
        tripBudget: costPreview.tripBudget,
        totalCost: costPreview.totalCost,
        saleAmount: Math.max(0, Number(values.saleAmount) || 0),
        paybillNo: paybillNoVal,
        jobNo: values.jobNo.trim(),
        tripType: values.tripType,
        via: values.via.trim(),
        kmOilChange: values.kmOilChange.trim(),
        secondaryEnabled: values.secondaryEnabled,
        secondaryContainerNo: values.secondaryContainerNo.trim(),
        secondaryCustomer: values.secondaryCustomer.trim(),
        secondaryCargo: values.secondaryCargo.trim(),
        secondaryReference: values.secondaryReference.trim(),
        secondaryFrom: values.secondaryFrom.trim(),
        secondaryTo: values.secondaryTo.trim(),
        secondarySaleAmount: Math.max(0, Number(values.secondarySaleAmount) || 0),
        secondaryNotes: values.secondaryNotes.trim(),
        customerPaymentMethod: values.customerPaymentMethod,
        customerPaymentStatus: values.customerPaymentStatus,
        customerPaymentRef: values.customerPaymentRef.trim().slice(0, 120),
        driverPaymentMethod: values.driverPaymentMethod,
        driverPaymentStatus: values.driverPaymentStatus,
        driverPaymentRef: values.driverPaymentRef.trim().slice(0, 120),
        notes: values.notes.trim(),
        sample: trip?.sample,
        createdAt: trip ? trip.createdAt : now,
        updatedAt: now,
      });

      const savedRef = values.reference.trim();
      if (!trip && autoWaybillEnabled && savedRef && parseWaybillSequence(savedRef)) {
        const curBase = parseWaybillSequence(branding.waybillStart || '');
        const newSeq = parseWaybillSequence(savedRef);
        const seriesChanged =
          !curBase ||
          !newSeq ||
          curBase.prefix.toLowerCase() !== newSeq.prefix.toLowerCase() ||
          curBase.suffix.toLowerCase() !== newSeq.suffix.toLowerCase();
        if (seriesChanged || savedRef !== suggestedNextWaybill) {
          updateBranding({ waybillStart: savedRef, waybillAuto: true });
        }
      }

      // If creating a new trip from a different city than the truck's last standing city,
      // automatically update the truck's standing location so future screens reflect the real location.
      if (!trip && truck && fromP.id) {
        const currentInfo = truckInfo(truck, derived);
        if (currentInfo.placeId !== fromP.id) {
          await putRecord('trucks', truck.id, {
            plate: truck.plate,
            type: truck.type,
            make: truck.make,
            year: truck.year,
            trailer: truck.trailer,
            baseId: truck.baseId,
            standingPlaceId: fromP.id,
            standingPlaceAt: now,
            status: truck.status,
            istimara: truck.istimara,
            fahas: truck.fahas,
            notes: truck.notes,
            sample: truck.sample,
            createdAt: truck.createdAt,
            updatedAt: now,
          });
        }
      }

      clearDraft(draftKey);
      showToast(`Trip ${tripNo} saved: ${truck?.plate || ''} · ${values.status.toLowerCase()}.`);
      onClose();
    } catch {
      setError('Could not save trip. Please try again.');
    }
  };

  const handleDelete = async () => {
    if (!trip) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await deleteRecord('trips', trip.id);
    clearDraft(draftKey);
    showToast('Trip deleted.');
    onClose();
  };

  const sortedPlaces = useMemo(
    () => [...data.places].sort((a, b) => a.name.localeCompare(b.name)),
    [data.places]
  );

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 text-[var(--ink)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-modal-title"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3.5">
          <div>
            <h2
              id="trip-modal-title"
              className="font-display text-2xl font-semibold uppercase tracking-wide leading-tight"
            >
              {trip ? `Edit trip ${trip.tripNo}` : 'New trip'}
            </h2>
            {autoState !== 'idle' && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--ink-2)]">
                {autoState === 'saving' ? (
                  'Auto-saving…'
                ) : (
                  <>
                    <Check size={12} className="text-[var(--ok)]" />
                    {trip ? 'Changes saved automatically' : 'Draft saved automatically'}
                  </>
                )}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {trip && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onPrint({
                      type: 'paybill',
                      trip: {
                        ...trip,
                        distanceKm: costPreview.distanceKm,
                        fuelRatePerKm: costPreview.fuelRatePerKm,
                        dieselLiters: costPreview.dieselLiters,
                        dieselPricePerLiter: costPreview.dieselPricePerLiter,
                        dieselCost: costPreview.dieselCost,
                        driverAllowance: costPreview.driverAllowance,
                        maintenanceCost: costPreview.maintenanceCost,
                        repairCost: costPreview.repairCost,
                        otherExpense: costPreview.otherExpense,
                        otherExpenseNote: values.otherExpenseNote.trim(),
                        tripBudget: costPreview.tripBudget,
                        totalCost: costPreview.totalCost,
                        paybillNo:
                          values.paybillNo.trim() ||
                          trip.paybillNo ||
                          generatePaybillNo({ tripNo: values.tripNo.trim() || trip.tripNo, ts: trip.ts }),
                        notes: values.notes.trim(),
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
                >
                  <Receipt size={13} />
                  Driver paybill
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPrint({
                      type: 'invoice',
                      trip: {
                        ...trip,
                        tripNo: values.tripNo.trim() || trip.tripNo,
                        jobNo: values.jobNo.trim(),
                        tripType: values.tripType,
                        via: values.via.trim(),
                        customer: values.customer.trim(),
                        cargo: values.cargo.trim(),
                        reference: values.reference.trim(),
                        saleAmount: Math.max(0, Number(values.saleAmount) || 0),
                        secondaryEnabled: values.secondaryEnabled,
                        secondaryContainerNo: values.secondaryContainerNo.trim(),
                        secondaryCustomer: values.secondaryCustomer.trim(),
                        secondaryCargo: values.secondaryCargo.trim(),
                        secondaryReference: values.secondaryReference.trim(),
                        secondaryFrom: values.secondaryFrom.trim(),
                        secondaryTo: values.secondaryTo.trim(),
                        secondarySaleAmount: Math.max(0, Number(values.secondarySaleAmount) || 0),
                        secondaryNotes: values.secondaryNotes.trim(),
                        notes: values.notes.trim(),
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded border border-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer whitespace-nowrap"
                  title="Print separate customer payment invoice (excludes internal trip costs)"
                >
                  <FileText size={13} />
                  Customer invoice
                </button>
                <button
                  type="button"
                  onClick={() => onPrint({ type: 'trip', trip })}
                  className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
                >
                  <Printer size={13} />
                  Manifest
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] cursor-pointer"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="mt-4 grid sm:grid-cols-2 gap-3.5">
          {/* Truck */}
          <label className="block">
            <span className="text-xs font-semibold">Truck</span>
            <select
              value={values.truckId}
              onChange={(e) => handleTruckChange(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">Select truck</option>
              {truckGroups.standing.length > 0 && (
                <optgroup label="Standing">
                  {truckGroups.standing.map(({ t, info }) => (
                    <option key={t.id} value={t.id}>
                      {t.plate} · {info.where}
                    </option>
                  ))}
                </optgroup>
              )}
              {truckGroups.assigned.length > 0 && (
                <optgroup label="Assigned to a planned trip">
                  {truckGroups.assigned.map(({ t, info }) => (
                    <option key={t.id} value={t.id}>
                      {t.plate} · {info.where}
                    </option>
                  ))}
                </optgroup>
              )}
              {truckGroups.active.length > 0 && (
                <optgroup label="On a trip">
                  {truckGroups.active.map(({ t, info }) => (
                    <option key={t.id} value={t.id}>
                      {t.plate} · {info.where}
                    </option>
                  ))}
                </optgroup>
              )}
              {truckGroups.unavailable.length > 0 && (
                <optgroup label="Not available">
                  {truckGroups.unavailable.map(({ t, info }) => (
                    <option key={t.id} value={t.id}>
                      {t.plate} · {info.where}
                    </option>
                  ))}
                </optgroup>
              )}
              {trip && trip.truckId && !data.trucks.some((t) => t.id === trip.truckId) && (
                <option value={trip.truckId}>{trip.truckPlate} (removed)</option>
              )}
            </select>
            {selectedTruck && (() => {
              const info = truckInfo(selectedTruck, derived);
              const canEditLoc = info.s === 'Standing' || info.s === 'Assigned';
              const moveTruckToCity = async (placeId: string) => {
                const now = Date.now();
                await putRecord('trucks', selectedTruck.id, {
                  plate: selectedTruck.plate,
                  type: selectedTruck.type,
                  make: selectedTruck.make,
                  year: selectedTruck.year,
                  trailer: selectedTruck.trailer,
                  baseId: selectedTruck.baseId,
                  standingPlaceId: placeId,
                  standingPlaceAt: now,
                  status: selectedTruck.status,
                  istimara: selectedTruck.istimara,
                  fahas: selectedTruck.fahas,
                  notes: selectedTruck.notes,
                  sample: selectedTruck.sample,
                  createdAt: selectedTruck.createdAt,
                  updatedAt: now,
                });
                if (!trip) {
                  setValues((p) => ({ ...p, fromId: placeId }));
                }
                setEditingTruckCity(false);
                const newName = placeId ? placeName(derived, placeId) : 'Not set';
                showToast(`${selectedTruck.plate} location updated to ${newName}.`);
              };
              return (
                <div className="mt-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-2)]">
                    <span>{info.where}</span>
                    {canEditLoc && (
                      <button
                        type="button"
                        onClick={() => setEditingTruckCity((v) => !v)}
                        className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {editingTruckCity ? 'Done' : 'Edit city'}
                      </button>
                    )}
                  </div>
                  {canEditLoc && editingTruckCity && (
                    <select
                      value={info.placeId || ''}
                      onChange={(e) => void moveTruckToCity(e.target.value)}
                      aria-label="Edit truck standing city"
                      className="w-full rounded-md border border-[var(--accent)]/50 bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="">Not set</option>
                      {sortedPlaces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.type && p.type !== 'City' ? ` · ${p.type}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })()}
          </label>

          {/* Driver */}
          <label className="block">
            <span className="text-xs font-semibold">Driver</span>
            <select
              value={values.driverId}
              onChange={(e) => {
                setAckWarnings(false);
                setValues((p) => ({ ...p, driverId: e.target.value }));
              }}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">Not chosen yet</option>
              {driverGroups.available.length > 0 && (
                <optgroup label="Available">
                  {driverGroups.available.map(({ d }) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {driverGroups.busy.length > 0 && (
                <optgroup label="Busy or not active">
                  {driverGroups.busy.map(({ d, info }) => (
                    <option key={d.id} value={d.id}>
                      {d.name} · {info.s}
                    </option>
                  ))}
                </optgroup>
              )}
              {trip && trip.driverId && !data.drivers.some((d) => d.id === trip.driverId) && (
                <option value={trip.driverId}>{trip.driverName} (removed)</option>
              )}
            </select>
          </label>

          {/* From */}
          <label className="block">
            <span className="text-xs font-semibold">From</span>
            <select
              value={values.fromId}
              onChange={(e) => setValues((p) => ({ ...p, fromId: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">Not set</option>
              {sortedPlaces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.type && p.type !== 'City' ? ` · ${p.type}` : ''}
                </option>
              ))}
              {trip && trip.fromId && !derived.placesById[trip.fromId] && (
                <option value={trip.fromId}>{trip.fromName} (removed)</option>
              )}
              <option value="__new">Other place…</option>
            </select>
          </label>

          {/* To */}
          <label className="block">
            <span className="text-xs font-semibold">To</span>
            <select
              value={values.toId}
              onChange={(e) => setValues((p) => ({ ...p, toId: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">Select destination</option>
              {sortedPlaces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.type && p.type !== 'City' ? ` · ${p.type}` : ''}
                </option>
              ))}
              {trip && trip.toId && !derived.placesById[trip.toId] && (
                <option value={trip.toId}>{trip.toName} (removed)</option>
              )}
              <option value="__new">Other place…</option>
            </select>
          </label>

          {values.fromId === '__new' && (
            <label className="block">
              <span className="text-xs font-semibold">New starting place</span>
              <input
                value={values.newFrom}
                onChange={(e) => setValues((p) => ({ ...p, newFrom: e.target.value }))}
                placeholder="City or site name"
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          )}

          {values.toId === '__new' && (
            <label className="block">
              <span className="text-xs font-semibold">New destination place</span>
              <input
                value={values.newTo}
                onChange={(e) => setValues((p) => ({ ...p, newTo: e.target.value }))}
                placeholder="City or site name"
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          )}

          {/* Trip Type & Via */}
          <div>
            <span className="text-xs font-semibold block">Trip type</span>
            <div className="mt-1 grid grid-cols-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)]/60 p-0.5">
              {(['One-way', 'Round trip'] as TripType[]).map((tt) => (
                <button
                  key={tt}
                  type="button"
                  onClick={() => setValues((p) => ({ ...p, tripType: tt }))}
                  className={`rounded px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    values.tripType === tt
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tt}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold">
              Via / Intermediate stop <span className="font-normal text-[var(--ink-2)]">optional</span>
            </span>
            <input
              value={values.via}
              onChange={(e) => setValues((p) => ({ ...p, via: e.target.value }))}
              placeholder="e.g. RUH-KHRJ, DMM"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          {/* Status & Trip No */}
          <label className="block">
            <span className="text-xs font-semibold">Status</span>
            <select
              value={values.status}
              onChange={(e) => setValues((p) => ({ ...p, status: e.target.value as TripStatus }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              {ALL_TRIP_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-semibold">Trip number</span>
            <input
              value={values.tripNo}
              onChange={(e) => setValues((p) => ({ ...p, tripNo: e.target.value }))}
              placeholder="Filled in when saved"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          {/* Container */}
          <label className="block">
            <span className="text-xs font-semibold">Container</span>
            <select
              value={values.containerId}
              onChange={(e) => setValues((p) => ({ ...p, containerId: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">No container</option>
              {contGroups.free.length > 0 && (
                <optgroup label="Free">
                  {contGroups.free.map((c) => (
                    <option key={c.id} value={c.id}>
                      {fmtCont(c.number)}
                      {c.size ? ` · ${c.size}` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {contGroups.open.length > 0 && (
                <optgroup label="On an open trip">
                  {contGroups.open.map((c) => (
                    <option key={c.id} value={c.id}>
                      {fmtCont(c.number)}
                      {c.size ? ` · ${c.size}` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              <option value="__new">New container number…</option>
            </select>
          </label>

          {values.containerId === '__new' && (
            <label className="block">
              <span className="text-xs font-semibold">New container number</span>
              <input
                value={values.newCont}
                onChange={(e) => setValues((p) => ({ ...p, newCont: e.target.value }))}
                placeholder="MSKU 123456 7"
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
              />
              {newContHint && (
                <small
                  className={`mt-1 block text-xs ${
                    newContHint.bad ? 'text-[var(--bad)]' : 'text-[var(--ok)]'
                  }`}
                >
                  {newContHint.text}
                </small>
              )}
            </label>
          )}

          {/* Customer / Cargo / Ref */}
          <label className="block">
            <span className="text-xs font-semibold">Customer</span>
            <input
              value={values.customer}
              onChange={(e) => setValues((p) => ({ ...p, customer: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold">Cargo</span>
            <input
              value={values.cargo}
              onChange={(e) => setValues((p) => ({ ...p, cargo: e.target.value }))}
              placeholder="What is on the truck"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span>Waybill or reference</span>
              {!trip && (
                <button
                  type="button"
                  onClick={() => {
                    if (suggestedNextWaybill) {
                      setValues((p) => ({ ...p, reference: suggestedNextWaybill }));
                    } else if (values.reference.trim() && parseWaybillSequence(values.reference.trim())) {
                      const saved = values.reference.trim();
                      updateBranding({ waybillStart: saved, waybillAuto: true });
                      showToast(`Waybill sequence set from ${saved}. Next trip will follow automatically.`);
                    }
                  }}
                  className="font-normal text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                  title={
                    suggestedNextWaybill
                      ? `Fill next number (${suggestedNextWaybill})`
                      : 'Set this number as the starting company sequence'
                  }
                >
                  {suggestedNextWaybill ? `Auto: ${suggestedNextWaybill}` : 'Set as sequence'}
                </button>
              )}
            </span>
            <input
              value={values.reference}
              onChange={(e) => setValues((p) => ({ ...p, reference: e.target.value }))}
              placeholder={
                !trip && !branding.waybillStart
                  ? 'e.g. WB-1001 or ZN-001 (auto-increments next trip)'
                  : undefined
              }
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            {!trip && (
              <small className="mt-1 block text-[11px] text-[var(--ink-2)]">
                {branding.waybillStart && autoWaybillEnabled
                  ? `Auto-sequence active (base: ${branding.waybillStart}). Edit anytime to start a new series.`
                  : 'Enter your company starting number once — every new trip will continue automatically.'}
              </small>
            )}
          </label>

          <label className="block">
            <span className="text-xs font-semibold">Job number</span>
            <input
              value={values.jobNo}
              onChange={(e) => setValues((p) => ({ ...p, jobNo: e.target.value }))}
              placeholder="e.g. JOB-1042"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          {/* Secondary / Combined Shipment */}
          <div className="sm:col-span-2 rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={values.secondaryEnabled}
                  onChange={(e) =>
                    setValues((p) => ({ ...p, secondaryEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <PackagePlus size={14} className="text-[var(--accent)]" />
                  Add secondary / combined shipment (small load or return container)
                </span>
              </label>
              {values.secondaryEnabled && (
                <span className="text-[11px] text-[var(--ink-2)]">
                  Combined onto the same truck trip
                </span>
              )}
            </div>

            {values.secondaryEnabled && (
              <div className="mt-3 grid sm:grid-cols-2 gap-3 border-t border-[var(--line)] pt-3">
                <label className="block">
                  <span className="text-xs font-semibold">2nd Container #</span>
                  <input
                    value={values.secondaryContainerNo}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, secondaryContainerNo: e.target.value }))
                    }
                    placeholder="e.g. MRKU7029592"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">2nd Customer / Shipper</span>
                  <input
                    value={values.secondaryCustomer}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, secondaryCustomer: e.target.value }))
                    }
                    placeholder="Optional second client name"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">2nd Shipment From</span>
                  <input
                    value={values.secondaryFrom}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, secondaryFrom: e.target.value }))
                    }
                    placeholder="e.g. DMM or JUBAIL"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">2nd Shipment To</span>
                  <input
                    value={values.secondaryTo}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, secondaryTo: e.target.value }))
                    }
                    placeholder="e.g. JED"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">2nd Cargo</span>
                  <input
                    value={values.secondaryCargo}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, secondaryCargo: e.target.value }))
                    }
                    placeholder="Goods description"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">2nd Waybill / DN / Ref</span>
                  <input
                    value={values.secondaryReference}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, secondaryReference: e.target.value }))
                    }
                    placeholder="Optional ref / DN #"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">
                    2nd Shipment payment ({currency}){' '}
                    <span className="font-normal text-[var(--ink-2)]">customer invoice</span>
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={values.secondarySaleAmount}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, secondarySaleAmount: e.target.value }))
                    }
                    placeholder="0.00"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                  <span className="mt-1 block text-[11px] text-[var(--ink-2)]">
                    Hidden from driver paybill · Auto-updates Sales &amp; Cost
                  </span>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">2nd Shipment notes</span>
                  <input
                    value={values.secondaryNotes}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, secondaryNotes: e.target.value }))
                    }
                    placeholder="e.g. POD shared with primary"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="sm:col-span-2 border-t border-[var(--line)] pt-3">
            <h3 className="font-display text-xs font-semibold uppercase tracking-[0.07em] text-[var(--ink-2)]">
              Times
            </h3>
          </div>

          <label className="block">
            <span className="text-xs font-semibold">Loaded at</span>
            <input
              type="datetime-local"
              value={values.loadedAt}
              onChange={(e) => setValues((p) => ({ ...p, loadedAt: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold">Departed at</span>
            <input
              type="datetime-local"
              value={values.departedAt}
              onChange={(e) => setValues((p) => ({ ...p, departedAt: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold">Delivered at</span>
            <input
              type="datetime-local"
              value={values.deliveredAt}
              onChange={(e) => setValues((p) => ({ ...p, deliveredAt: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            <small className="mt-1 block text-xs text-[var(--ink-2)]">
              Leave empty to stamp the current time automatically when marked with that status.
            </small>
          </label>

          <div className="sm:col-span-2 border-t border-[var(--line)] pt-4 mt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold uppercase tracking-[0.07em] text-[var(--ink)]">
                <Fuel size={15} className="text-[var(--accent)]" />
                Distance, Diesel & Trip Costs ({currency})
              </h3>
              <span className="font-mono-tab text-[11px] text-[var(--ink-2)]">
                Formula: Distance × {costPreview.fuelRatePerKm} L/km
              </span>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold">Distance covered (km)</span>
            <input
              type="number"
              min="0"
              step="0.1"
              value={values.distanceKm}
              onChange={(e) => setValues((p) => ({ ...p, distanceKm: e.target.value }))}
              placeholder="e.g. 950"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-xs font-semibold">Rate (L / km)</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={values.fuelRatePerKm}
                onChange={(e) => setValues((p) => ({ ...p, fuelRatePerKm: e.target.value }))}
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Diesel price / L</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={values.dieselPricePerLiter}
                onChange={(e) => setValues((p) => ({ ...p, dieselPricePerLiter: e.target.value }))}
                placeholder="e.g. 1.66"
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-semibold">Driver allowance / trip pay</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values.driverAllowance}
              onChange={(e) => setValues((p) => ({ ...p, driverAllowance: e.target.value }))}
              placeholder="0.00"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold">Maintenance cost</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values.maintenanceCost}
              onChange={(e) => setValues((p) => ({ ...p, maintenanceCost: e.target.value }))}
              placeholder="Oil, tyres, service…"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold">Repair cost</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values.repairCost}
              onChange={(e) => setValues((p) => ({ ...p, repairCost: e.target.value }))}
              placeholder="Breakdown, parts…"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold">Other trip expense</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values.otherExpense}
              onChange={(e) => setValues((p) => ({ ...p, otherExpense: e.target.value }))}
              placeholder="Tolls, port fee…"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold">
              Other expense note <span className="font-normal text-[var(--ink-2)]">optional</span>
            </span>
            <input
              value={values.otherExpenseNote}
              onChange={(e) => setValues((p) => ({ ...p, otherExpenseNote: e.target.value }))}
              placeholder="e.g. Gate pass, weighing"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold">
              Total trip amount / advance <span className="font-normal text-[var(--ink-2)]">optional</span>
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values.tripBudget}
              onChange={(e) => setValues((p) => ({ ...p, tripBudget: e.target.value }))}
              placeholder="Amount allocated for trip"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold">
              KM / Oil change <span className="font-normal text-[var(--ink-2)]">optional</span>
            </span>
            <input
              value={values.kmOilChange}
              onChange={(e) => setValues((p) => ({ ...p, kmOilChange: e.target.value }))}
              placeholder="e.g. 859380 · Oil Changed 750"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold">
              Total payment for trip / shipment ({currency}){' '}
              <span className="font-normal text-[var(--ink-2)]">customer invoice</span>
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values.saleAmount}
              onChange={(e) => setValues((p) => ({ ...p, saleAmount: e.target.value }))}
              placeholder="Total shipment payment billed to customer"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            <span className="mt-1 block text-[11px] text-[var(--ink-2)]">
              Hidden from driver paybill · Auto-updates Sales & Cost
            </span>
          </label>

          {/* Payment Method: Customer & Driver (Cash or Online / Bank) */}
          <div className="sm:col-span-2 grid sm:grid-cols-2 gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/35 p-3.5">
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ok)]">
                Payment from Customer
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['Cash', 'Online / Bank'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      setValues((p) => ({
                        ...p,
                        customerPaymentMethod: p.customerPaymentMethod === m ? '' : m,
                      }))
                    }
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      values.customerPaymentMethod === m
                        ? 'border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]'
                        : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  aria-label="Customer payment status"
                  value={values.customerPaymentStatus}
                  onChange={(e) =>
                    setValues((p) => ({
                      ...p,
                      customerPaymentStatus: e.target.value as CustomerPaymentStatus,
                    }))
                  }
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">Status…</option>
                  <option value="Paid">Paid</option>
                  <option value="Invoiced">Invoiced</option>
                  <option value="Pending">Pending</option>
                </select>
                <input
                  maxLength={120}
                  value={values.customerPaymentRef}
                  onChange={(e) =>
                    setValues((p) => ({ ...p, customerPaymentRef: e.target.value }))
                  }
                  placeholder="Ref / INV / Bank"
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 font-mono-tab text-xs focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2 sm:border-l sm:border-[var(--line)] sm:pl-3">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                Payment given to Driver
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['Cash', 'Online / Bank'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      setValues((p) => ({
                        ...p,
                        driverPaymentMethod: p.driverPaymentMethod === m ? '' : m,
                      }))
                    }
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      values.driverPaymentMethod === m
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  aria-label="Driver payment status"
                  value={values.driverPaymentStatus}
                  onChange={(e) =>
                    setValues((p) => ({
                      ...p,
                      driverPaymentStatus: e.target.value as DriverPaymentStatus,
                    }))
                  }
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">Status…</option>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </select>
                <input
                  maxLength={120}
                  value={values.driverPaymentRef}
                  onChange={(e) =>
                    setValues((p) => ({ ...p, driverPaymentRef: e.target.value }))
                  }
                  placeholder="Transfer / Cash ref"
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 font-mono-tab text-xs focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="sm:col-span-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)]/60 p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div>
              <span className="block text-[var(--ink-2)]">Diesel calculated</span>
              <strong className="mt-0.5 block font-mono-tab text-sm text-[var(--ink)]">
                {costPreview.dieselLiters.toLocaleString('en-US', { maximumFractionDigits: 2 })} L
              </strong>
            </div>
            <div>
              <span className="block text-[var(--ink-2)]">Diesel cost</span>
              <strong className="mt-0.5 block font-mono-tab text-sm text-[var(--ink)]">
                {fmtMoney(costPreview.dieselCost, currency)}
              </strong>
            </div>
            <div>
              <span className="block text-[var(--ink-2)]">Total trip cost</span>
              <strong className="mt-0.5 block font-mono-tab text-sm text-[var(--accent)]">
                {fmtMoney(costPreview.totalCost, currency)}
              </strong>
            </div>
            <div>
              <span className="block text-[var(--ink-2)]">
                {costPreview.tripBudget > 0
                  ? costPreview.balance >= 0
                    ? 'Balance remaining'
                    : 'Over budget'
                  : 'Trip advance'}
              </span>
              <strong
                className={`mt-0.5 block font-mono-tab text-sm ${
                  costPreview.tripBudget > 0
                    ? costPreview.balance >= 0
                      ? 'text-[var(--ok)]'
                      : 'text-[var(--bad)]'
                    : 'text-[var(--ink-2)]'
                }`}
              >
                {costPreview.tripBudget > 0
                  ? fmtMoney(Math.abs(costPreview.balance), currency)
                  : 'Not set'}
              </strong>
            </div>
            {(() => {
              const combinedSale =
                (Number(values.saleAmount) || 0) +
                (values.secondaryEnabled ? Number(values.secondarySaleAmount) || 0 : 0);
              const profit = combinedSale - costPreview.totalCost;
              return (
                <div>
                  <span className="block text-[var(--ink-2)]">
                    {combinedSale > 0 ? (profit >= 0 ? 'Trip profit' : 'Trip loss') : 'Profit / Loss'}
                  </span>
                  <strong
                    className={`mt-0.5 block font-mono-tab text-sm ${
                      combinedSale > 0
                        ? profit >= 0
                          ? 'text-[var(--ok)]'
                          : 'text-[var(--bad)]'
                        : 'text-[var(--ink-2)]'
                    }`}
                  >
                    {combinedSale > 0
                      ? `${profit >= 0 ? '+' : '-'}${fmtMoney(Math.abs(profit), currency)}`
                      : 'Add sale'}
                  </strong>
                </div>
              );
            })()}
          </div>

          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold">Remarks</span>
            <textarea
              rows={2}
              value={values.notes}
              onChange={(e) => setValues((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Delays, damage, driver instructions"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
        </div>

        {warningList.length > 0 && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[var(--warn)] bg-[var(--warn-soft)] px-4 py-3 text-xs text-[var(--warn)]"
          >
            <strong className="block mb-1">Check before saving</strong>
            <ul className="list-disc pl-4 space-y-0.5">
              {warningList.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-3 text-xs text-[var(--bad)]">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-4">
          {trip && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium cursor-pointer ${
                confirmDelete
                  ? 'border-[var(--bad)] bg-[var(--bad)] text-white'
                  : 'border-[var(--bad)] text-[var(--bad)] hover:bg-[var(--bad-soft)]'
              }`}
            >
              <Trash2 size={13} />
              {confirmDelete ? 'Confirm delete' : 'Delete trip'}
            </button>
          )}
          <div className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--line)] px-4 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            {trip && autoSaveEnabled ? 'Done' : 'Cancel'}
          </button>
          <button
            type="submit"
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            {trip ? 'Save & close' : 'Create trip'}
          </button>
        </div>
      </form>
    </div>
  );
};
