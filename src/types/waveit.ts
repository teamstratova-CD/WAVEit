export type CardStatus = 'unactivated' | 'active' | 'suspended' | 'retired';
export type NfcStatus = 'not_programmed' | 'programmed' | 'tested' | 'locked';
export type KeyStatus = 'unused' | 'consumed' | 'revoked';
export type GenerationStatus = 'generating' | 'completed' | 'failed';
export type ScanSource = 'qr' | 'nfc' | 'direct';
export type DeviceCategory = 'mobile' | 'tablet' | 'desktop' | 'unknown';
export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export interface ProductType {
  slug: string;
  name: string;
  description: string;
  defaultDimensions?: string;
  nfcCompatible?: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  adminActionId?: string;
}

export interface DomainConfig {
  id: string;
  hostname: string;
  protocol: 'https' | 'http';
  verificationStatus: 'pending' | 'verified' | 'failed';
  httpsStatus?: 'pending' | 'active' | 'unverified';
  isDefault: boolean;
  isActive: boolean;
  notes?: string;
  createdAt: string;
  verifiedAt?: string;
}

export interface Batch {
  id: string;
  batchCode: string;
  batchName: string;
  productTypeSlug: string;
  productTypeName?: string;
  prefix?: string;
  domainId?: string;
  hostname?: string;
  requestedQuantity: number;
  generatedQuantity: number;
  generationStatus: GenerationStatus;
  manufacturingReference?: string;
  notes?: string;
  idempotencyKey?: string;
  archivedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CardRecord {
  cardCode: string;
  batchId: string;
  batchName?: string;
  productTypeSlug: string;
  productTypeName?: string;
  domainId?: string;
  hostname?: string;
  permanentUrl: string;
  customerId?: string;
  customerName?: string;
  nfcStatus: NfcStatus;
  keyIssuedAt?: string;
  keyReplacedCount?: number;
  historyChannelId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicRedirect {
  cardCode: string;
  cardStatus: CardStatus;
  destinationUrl: string;
  destinationType?: string;
  productTypeName: string;
  permanentUrl: string;
  scanCount: number;
  lastScannedAt?: string;
  lastActionId?: string;
  activatedAt?: string;
  lastDestinationUpdateAt?: string;
  suspendedAt?: string;
  retiredAt?: string;
  activeProfileId?: string;
  activeProfileMode?: 'card' | 'redirect';
  updatedAt: string;
}

export interface MergedProduct extends CardRecord {
  cardStatus: CardStatus;
  destinationUrl: string;
  destinationType?: string;
  scanCount: number;
  lastScannedAt?: string;
  activatedAt?: string;
  lastDestinationUpdateAt?: string;
  suspendedAt?: string;
  retiredAt?: string;
}

export interface ActivationLock {
  keyHash: string;
  cardCode: string;
  batchId: string;
  keyStatus: KeyStatus;
  keyHint?: string;
  createdBy: string;
  createdAt: string;
  consumedAt?: string;
  revokedAt?: string;
  historyChannelId?: string;
  adminActionId?: string;
}

export interface CustomerRecord {
  id: string;
  customerName: string;
  businessName?: string;
  email?: string;
  emailVerified?: boolean;
  phone?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivationRegistration {
  keyHash: string;
  cardCode: string;
  fullName: string;
  email: string;
  phone: string;
  registeredAt: string;
  actionId: string;
}

export interface ScanEvent {
  id?: string;
  cardCode: string;
  source: ScanSource;
  deviceCategory: DeviceCategory;
  browserCategory: string;
  referrer?: string;
  destinationSnapshot: string;
  scannedAt: string;
}

export interface DestinationHistoryEntry {
  id?: string;
  cardCode: string;
  previousDestination: string;
  newDestination: string;
  changedByType: 'owner' | 'admin';
  changedById: string;
  changedAt: string;
  actionId?: string;
  actionType?: string;
  profileLabel?: string;
}

export interface AuditLogEntry {
  id?: string;
  actorType: 'admin' | 'owner' | 'system';
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export type ProfileLinkPlatform =
  | 'website'
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'linkedin'
  | 'whatsapp'
  | 'x'
  | 'youtube'
  | 'email'
  | 'phone'
  | 'custom';

export interface ProfileLink {
  id: string;
  platform: ProfileLinkPlatform;
  label: string;
  url: string;
}

export interface DigitalProfile {
  id: string;
  profileLabel: string;
  displayName: string;
  handle?: string;
  role?: string;
  company?: string;
  bio?: string;
  destinationUrl?: string;
  mode: 'card' | 'redirect';
  avatarUrl?: string;
  accentColor: string;
  verifiedBadge?: boolean;
  links: ProfileLink[];
  sortOrder: number;
  updatedAt: string;
}

export interface PublicProfile {
  cardCode: string;
  profileId: string;
  profileLabel: string;
  displayName: string;
  handle?: string;
  role?: string;
  company?: string;
  bio?: string;
  destinationUrl?: string;
  mode: 'card' | 'redirect';
  avatarUrl?: string;
  accentColor: string;
  verifiedBadge?: boolean;
  links: ProfileLink[];
  lastActionId?: string;
  updatedAt: string;
}

export interface OwnerVault {
  vaultId: string;
  cardCode: string;
  ownerEmail?: string;
  productTypeName?: string;
  permanentUrl?: string;
  destinationUrl: string;
  destinationType?: string;
  recoveryEmailMasked?: string;
  history?: Array<{
    previous: string;
    next: string;
    changedAt: string;
  }>;
  profiles?: DigitalProfile[];
  activeProfileId?: string;
  historyChannelId?: string;
  activatedAt?: string;
  lastDestinationUpdateAt?: string;
  updatedAt: string;
}

export interface OwnerEmailKeyEntry {
  cardCode: string;
  credentialHash: string;
}

export interface OwnerEmailKeyRecord {
  emailKey: string;
  cardEntries: OwnerEmailKeyEntry[];
  lastActionId?: string;
  updatedAt: string;
}

export interface PlatformSettings {
  settingKey: string;
  supportEmail?: string;
  supportPhone?: string;
  supportWhatsapp?: string;
  brandName?: string;
  tagline?: string;
  timezone?: string;
  defaultQrSize?: number;
  defaultQrFg?: string;
  defaultQrBg?: string;
  defaultQrEc?: QrErrorCorrection;
  defaultQrMargin?: number;
  updatedAt: string;
  updatedBy?: string;
  adminActionId?: string;
}

export interface GeneratedKeyPair {
  cardCode: string;
  permanentUrl: string;
  activationKey: string;
  keyHash: string;
  keyHint: string;
}

export interface AbuseReport {
  id?: string;
  cardCode: string;
  reason: string;
  details: string;
  reporterEmail?: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: string;
}

export interface SupportTicket {
  id?: string;
  name: string;
  email: string;
  cardCode?: string;
  subject: string;
  message: string;
  status: 'open' | 'closed';
  emailDelivered?: boolean;
  emailProvider?: string;
  source?: 'public' | 'admin';
  adminActionId?: string;
  resolvedAt?: string;
  updatedAt?: string;
  createdAt: string;
}

export interface QrSettings {
  size: number;
  foreground: string;
  background: string;
  errorCorrectionLevel: QrErrorCorrection;
  margin: number;
}
