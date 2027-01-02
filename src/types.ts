export type CollectionKey =
  | 'trucks'
  | 'drivers'
  | 'containers'
  | 'places'
  | 'trips'
  | 'ledger'
  | 'documents';
export type EntityCollectionKey = Exclude<CollectionKey, 'trips' | 'ledger' | 'documents'>;

export type RouteKey =
  | 'dashboard'
  | 'monthly'
  | 'trips'
  | 'trucks'
  | 'drivers'
  | 'containers'
  | 'places'
  | 'driver-uploads'
  | 'maintenance'
  | 'sales'
  | 'documents'
  | 'print'
  | 'account';

export type UserRole = 'Owner' | 'Fleet Manager' | 'Dispatcher' | 'Driver Coordinator';

export type TruckStatus = 'Active' | 'In maintenance' | 'Out of service';
export type DriverStatus = 'Active' | 'On leave' | 'Inactive';
export type TripStatus = 'Planned' | 'Loaded' | 'On the way' | 'Delivered' | 'Cancelled';
export type TripType = 'One-way' | 'Round trip';
export type CompanyDocKind = 'pdf' | 'image' | 'text' | 'link';
export type PaymentMethod = 'Cash' | 'Online / Bank' | '';
export type CustomerPaymentStatus = 'Paid' | 'Pending' | 'Invoiced' | '';
export type DriverPaymentStatus = 'Paid' | 'Pending' | '';
export type FontPresetId = 'default' | 'inter' | 'poppins' | 'roboto' | 'jakarta' | 'cairo';
export type FontScaleId = 'compact' | 'normal' | 'large';
export type DriverUploadCategory =
  | 'Loaded Container'
  | 'Diesel Receipt'
  | 'Dashboard / Odometer'
  | 'POD / Delivery Note'
  | 'Location Check-in'
  | 'Damage / Issue'
  | 'Other Document';
export type DriverSubmissionStatus = 'Pending' | 'Reviewed' | 'Filed';

export interface BaseRecord {
  id: string;
  ownerId: string;
  sample?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Truck extends BaseRecord {
  plate: string;
  type: string;
  make: string;
  year: string;
  trailer: string;
  baseId: string;
  standingPlaceId?: string;
  standingPlaceAt?: number;
  status: TruckStatus;
  istimara: string;
  fahas: string;
  notes: string;
}

export interface Driver extends BaseRecord {
  name: string;
  iqama: string;
  nationality: string;
  phone: string;
  licenseNo: string;
  licenseExpiry: string;
  iqamaExpiry: string;
  status: DriverStatus;
  notes: string;
}

export interface Container extends BaseRecord {
  number: string;
  size: string;
  type: string;
  line: string;
  notes: string;
}

export interface Place extends BaseRecord {
  name: string;
  region: string;
  type: string;
  customerName?: string;
  contactPerson?: string;
  phone?: string;
  address?: string;
  mapUrl?: string;
  sharedBy?: string;
  notes: string;
}

export interface Trip extends BaseRecord {
  ts: number;
  tripNo: string;
  status: TripStatus;
  tripType?: TripType;
  truckId: string;
  truckPlate: string;
  driverId: string;
  driverName: string;
  containerId: string;
  containerNo: string;
  customer: string;
  cargo: string;
  reference: string;
  fromId: string;
  fromName: string;
  via?: string;
  toId: string;
  toName: string;
  loadedAt: number;
  departedAt: number;
  deliveredAt: number;
  distanceKm?: number;
  fuelRatePerKm?: number;
  dieselLiters?: number;
  dieselPricePerLiter?: number;
  dieselCost?: number;
  driverAllowance?: number;
  maintenanceCost?: number;
  repairCost?: number;
  otherExpense?: number;
  otherExpenseNote?: string;
  tripBudget?: number;
  totalCost?: number;
  saleAmount?: number;
  paybillNo?: string;
  jobNo?: string;
  kmOilChange?: string;
  // Secondary / combined shipment details (when first shipment/container is small)
  secondaryEnabled?: boolean;
  secondaryContainerNo?: string;
  secondaryCustomer?: string;
  secondaryCargo?: string;
  secondaryReference?: string;
  secondaryFrom?: string;
  secondaryTo?: string;
  secondarySaleAmount?: number;
  secondaryNotes?: string;
  // Payment methods (Cash or Online / Bank)
  customerPaymentMethod?: PaymentMethod;
  customerPaymentStatus?: CustomerPaymentStatus;
  customerPaymentRef?: string;
  driverPaymentMethod?: PaymentMethod;
  driverPaymentStatus?: DriverPaymentStatus;
  driverPaymentRef?: string;
  notes: string;
}

export type LedgerType = 'income' | 'expense';

export interface LedgerEntry extends BaseRecord {
  type: LedgerType;
  date: string;
  ts: number;
  category: string;
  title: string;
  party?: string;
  reference?: string;
  paymentMethod?: string;
  amount: number;
  tripId?: string;
  truckId?: string;
  notes?: string;
}

export interface CompanyDocument extends BaseRecord {
  title: string;
  category: string;
  kind: CompanyDocKind;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  url?: string;
  textContent?: string;
  dataUrl?: string;
  hasLocalFile?: boolean;
  notes?: string;
}

export interface DriverPortalConfig {
  portalCode: string;
  ownerId: string;
  companyName: string;
  active: boolean;
  driverLoginId?: string;
  driverAuthUid?: string;
  /** Used strictly for offline local-mode preview testing (never written to Firestore) */
  localDriverPasswordHash?: string;
  localDriverPasswordSalt?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DriverSubmission {
  id: string;
  ownerId: string;
  portalCode: string;
  submittedByUid: string;
  submittedByEmail?: string;
  driverName: string;
  truckPlate: string;
  containerNo: string;
  tripNo: string;
  category: DriverUploadCategory;
  monthKey: string;
  odometerKm?: number;
  dieselAmount?: number;
  dieselLiters?: number;
  locationText?: string;
  lat?: number;
  lng?: number;
  mapUrl?: string;
  notes?: string;
  attachmentName?: string;
  attachmentMime?: string;
  attachmentDataUrl?: string;
  status: DriverSubmissionStatus;
  filedRef?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FleetData {
  trucks: Truck[];
  drivers: Driver[];
  containers: Container[];
  places: Place[];
  trips: Trip[];
  ledger: LedgerEntry[];
  documents: CompanyDocument[];
}

export type SidebarStyleId =
  | 'striped'
  | 'horizontal'
  | 'diagonal'
  | 'grid'
  | 'dots'
  | 'gradient'
  | 'solid';
export type SidebarNavStyleId = 'pill' | 'bar' | 'solid';
export type HeaderStyleId = 'surface' | 'sidebar' | 'accent';
export type CardStyleId = 'bordered' | 'elevated' | 'bold' | 'flat';
export type TableDensityId = 'compact' | 'normal' | 'spacious';
export type SidebarWidthId = 'compact' | 'normal' | 'wide';
export type BgPresetId = 'default' | 'white' | 'warm' | 'cool' | 'gray';
export type CornerStyleId = 'sharp' | 'normal' | 'rounded';

export interface AppBranding {
  appName: string;
  tagline: string;
  logoDataUrl: string;
  address: string;
  phone: string;
  taxId: string;
  defaultTripStatus: 'Planned' | 'Loaded';
  currency: string;
  defaultFuelRate: number;
  defaultDieselPrice: number;
  accentColor?: string;
  sidebarColor?: string;
  sidebarStyle?: SidebarStyleId;
  sidebarLineOpacity?: number; // 0 to 30 (%)
  sidebarLineSize?: number; // 6 to 32 (px)
  sidebarLineColor?: string; // '' = auto contrast, or #hex
  sidebarNavStyle?: SidebarNavStyleId;
  sidebarShowCounts?: boolean;
  sidebarWidth?: SidebarWidthId;
  headerStyle?: HeaderStyleId;
  cardStyle?: CardStyleId;
  tableDensity?: TableDensityId;
  bgPreset?: BgPresetId;
  customBgColor?: string;
  customSurfaceColor?: string;
  customLineColor?: string;
  customInkColor?: string;
  cornerStyle?: CornerStyleId;
  fontFamily?: FontPresetId;
  fontSize?: FontScaleId;
  driverAppUrl?: string;
  waybillStart?: string;
  waybillAuto?: boolean;
}

export interface UserProfile {
  ownerId: string;
  fullName: string;
  email: string;
  username?: string;
  phone: string;
  company: string;
  branch: string;
  role: UserRole;
  autoSave: boolean;
}

export interface LocalAccount {
  id: string;
  email: string;
  username?: string;
  passwordHash: string;
  salt: string;
  profile: UserProfile;
  createdAt: number;
}

export interface AuthSession {
  mode: 'cloud' | 'local';
  uid: string;
  email: string;
  username?: string;
  emailVerified: boolean;
  provider: 'google' | 'password' | 'local';
  hasPassword?: boolean;
}

export interface TruckInfo {
  s: 'On the way' | 'Loaded' | 'Assigned' | 'Standing' | 'Maintenance' | 'Out of service';
  tone: 'out' | 'warn' | 'bad' | 'neutral';
  trip?: Trip;
  placeId: string;
  placeName: string;
  where: string;
  since: number;
}

export interface DriverInfo {
  s: string;
  tone: 'out' | 'warn' | 'ok' | 'neutral';
  trip: Trip | null;
}

export interface AttentionItem {
  sev: 'bad' | 'warn';
  rank: number;
  label: string;
  who: string;
  isPlate: boolean;
  text: string;
  kind: 'truck' | 'driver' | 'trip';
  id: string;
}

export interface DerivedFleet {
  placesById: Record<string, Place>;
  openTruck: Record<string, Trip>;
  openDriver: Record<string, Trip>;
  openCont: Record<string, Trip>;
  lastDeliveredTruck: Record<string, Trip>;
  lastTripTruck: Record<string, Trip>;
  lastTripDriver: Record<string, Trip>;
  lastTripCont: Record<string, Trip>;
}

export type PrintTarget =
  | { type: 'trip'; trip: Trip }
  | { type: 'paybill'; trip: Trip }
  | { type: 'invoice'; trip: Trip }
  | { type: 'driver'; driver: Driver }
  | { type: 'truck'; truck: Truck }
  | { type: 'container'; container: Container }
  | {
      type: 'report';
      kind: 'dashboard' | 'maintenance' | 'sales' | Exclude<CollectionKey, 'ledger' | 'documents'>;
      rows?: Record<string, unknown>[];
      filterSummary?: string;
    };

export type SyncStatus =
  | 'connecting'
  | 'live'
  | 'offline-cache'
  | 'local'
  | 'saving'
  | 'saved'
  | 'error';

export interface DesktopUpdateMeta {
  version: string;
  buildId: string;
  shortSha: string;
  builtAt: string;
  notes?: string;
  zipUrl?: string;
}

export interface DesktopAppInfo {
  version: string;
  buildId: string;
  shortSha: string;
  builtAt: string;
  notes?: string;
  githubRepo?: string;
  updateChannel?: string;
  hasLiveBundle?: boolean;
  updateAvailable?: boolean;
  remoteUpdate?: DesktopUpdateMeta | null;
}

export interface DesktopUpdateEvent {
  status: 'available' | 'up-to-date' | 'downloading' | 'applying' | 'error';
  progress?: number;
  message?: string;
  remote?: DesktopUpdateMeta | null;
}

export interface ZainDesktopBridge {
  isDesktop: boolean;
  getInfo: () => Promise<DesktopAppInfo>;
  checkForUpdates: () => Promise<{
    status: 'available' | 'up-to-date' | 'downloading' | 'not-configured' | 'error';
    remote?: DesktopUpdateMeta | null;
    message?: string;
  }>;
  applyUpdate: () => Promise<{ ok: boolean; message?: string }>;
  onUpdateStatus: (callback: (payload: DesktopUpdateEvent) => void) => () => void;
}

declare global {
  interface Window {
    zainDesktop?: ZainDesktopBridge;
  }
}

