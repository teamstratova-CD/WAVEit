import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  orderBy,
  limit,
  where,
  writeBatch,
  runTransaction,
  increment,
  onSnapshot,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getActiveAdminToken } from '../utils/adminAuth';
import type {
  AbuseReport,
  ActivationLock,
  ActivationRegistration,
  AuditLogEntry,
  Batch,
  CardRecord,
  CustomerRecord,
  DestinationHistoryEntry,
  DigitalProfile,
  DomainConfig,
  GeneratedKeyPair,
  MergedProduct,
  NfcStatus,
  OwnerEmailKeyEntry,
  OwnerEmailKeyRecord,
  OwnerVault,
  PlatformSettings,
  ProductType,
  PublicProfile,
  PublicRedirect,
  ScanEvent,
  SupportTicket,
} from '../types/waveit';
import {
  buildPermanentUrl,
  generateActionId,
  generateActivationKey,
  generateCardCode,
  generateHistoryChannelId,
  getKeyHint,
  maskEmail,
  normalizeCardCode,
} from '../utils/codes';
import {
  deriveOwnerCredentialHash,
  deriveOwnerEmailKey,
  hashActivationKey,
  normalizeOwnerEmail,
  validatePasswordStrength,
} from '../utils/crypto';
import { detectDestinationType, validateDestinationUrl } from '../utils/urlValidator';
import { validateCustomerRegistration } from '../utils/registrationValidator';
import {
  createDefaultProfile,
  isDigitalBusinessCard,
  MAX_PROFILES_PER_CARD,
  validateDigitalProfile,
} from '../utils/digitalProfile';
import { DEFAULT_SUPPORT_EMAIL, validateSupportInquiry } from '../utils/supportEmail';

function requireAdminToken(): string {
  const token = getActiveAdminToken();
  if (!token) {
    throw new Error('Administrator session required. Please sign in again.');
  }
  return token;
}

function adminCol(name: string) {
  return collection(db, 'admin_workspace', requireAdminToken(), name);
}

function adminDoc(name: string, id: string) {
  return doc(db, 'admin_workspace', requireAdminToken(), name, id);
}

const COMMAND_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function buildCommandExpiresAt(): Timestamp {
  return Timestamp.fromMillis(Date.now() + COMMAND_TTL_MS);
}

function queueAdminCommand(
  wb: ReturnType<typeof writeBatch>,
  actionType: string
): string {
  const actionId = generateActionId('adm');
  wb.set(doc(db, 'admin_commands', actionId), {
    actionId,
    adminToken: requireAdminToken(),
    actionType,
    createdAt: new Date().toISOString(),
    expiresAt: buildCommandExpiresAt(),
  });
  return actionId;
}

export const DEFAULT_PRODUCT_TYPES: Array<Omit<ProductType, 'createdAt' | 'updatedAt'>> = [
  { slug: 'google-review-card', name: 'Google Review Card', description: 'Direct customers to leave a Google Review with one tap or scan.', defaultDimensions: '85.60 × 53.98 mm (CR80)', nfcCompatible: true, isActive: true },
  { slug: 'nfc-smart-card', name: 'NFC Smart Card', description: 'Programmable smart card for dynamic links, offers, and profiles.', defaultDimensions: '85.60 × 53.98 mm (CR80)', nfcCompatible: true, isActive: true },
  { slug: 'digital-business-card', name: 'Digital Business Card', description: 'Share contact profiles and portfolios with a reusable smart card.', defaultDimensions: '85.60 × 53.98 mm (CR80)', nfcCompatible: true, isActive: true },
  { slug: 'nfc-keychain', name: 'NFC Keychain', description: 'Compact durable keychain tag with embedded NTAG chip.', defaultDimensions: '35 × 35 mm', nfcCompatible: true, isActive: true },
  { slug: 'instagram-card', name: 'Instagram Card', description: 'Send visitors straight to an Instagram profile or campaign.', defaultDimensions: '85.60 × 53.98 mm (CR80)', nfcCompatible: true, isActive: true },
  { slug: 'whatsapp-card', name: 'WhatsApp Card', description: 'Open a direct WhatsApp business chat instantly.', defaultDimensions: '85.60 × 53.98 mm (CR80)', nfcCompatible: true, isActive: true },
  { slug: 'facebook-card', name: 'Facebook Card', description: 'Connect customers with a Facebook page or event.', defaultDimensions: '85.60 × 53.98 mm (CR80)', nfcCompatible: true, isActive: true },
  { slug: 'restaurant-menu-card', name: 'Restaurant Menu Card', description: 'Dynamic tabletop QR and NFC menu cards updated anytime.', defaultDimensions: '85.60 × 53.98 mm (CR80)', nfcCompatible: true, isActive: true },
  { slug: 'acrylic-table-stand', name: 'Acrylic Table Stand', description: 'Premium countertop stand ideal for cafes, salons, and receptions.', defaultDimensions: '80 × 100 mm', nfcCompatible: true, isActive: true },
  { slug: 'website-redirect-card', name: 'Website Redirect Card', description: 'Route scans to any website, landing page, or booking portal.', defaultDimensions: '85.60 × 53.98 mm (CR80)', nfcCompatible: true, isActive: true },
  { slug: 'custom-qr-nfc', name: 'Custom QR & NFC Product', description: 'Bespoke smart packaging, stickers, badges, and signage.', defaultDimensions: 'Custom', nfcCompatible: true, isActive: true },
];

export async function getPublicSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'public'));
    if (snap.exists()) {
      return snap.data() as PlatformSettings;
    }
  } catch {
    // Return clean empty defaults if not yet configured
  }
  return {
    settingKey: 'public',
    brandName: 'WAVEit',
    tagline: 'One Tap. Endless Possibilities.',
    supportEmail: DEFAULT_SUPPORT_EMAIL,
    supportPhone: '',
    supportWhatsapp: '',
    timezone: 'UTC',
    defaultQrSize: 1024,
    defaultQrFg: '#0F172A',
    defaultQrBg: '#FFFFFF',
    defaultQrEc: 'M',
    defaultQrMargin: 4,
    updatedAt: new Date().toISOString(),
  };
}

export async function savePublicSettings(
  settings: Partial<PlatformSettings>,
  actorUid: string
): Promise<void> {
  const path = 'platform_settings/public';
  try {
    const now = new Date().toISOString();
    const existing = await getPublicSettings();
    const wb = writeBatch(db);
    const adminActionId = queueAdminCommand(wb, 'settings_updated');
    const merged: PlatformSettings = {
      ...existing,
      ...settings,
      settingKey: 'public',
      updatedAt: now,
      updatedBy: actorUid,
      adminActionId,
    };
    wb.set(doc(db, 'platform_settings', 'public'), merged);
    wb.set(adminDoc('audit_logs', generateActionId('log')), {
      actorType: 'admin',
      actorId: actorUid,
      action: 'settings_updated',
      entityType: 'platform_settings',
      entityId: 'public',
      summary: 'Updated platform configuration and support details.',
      createdAt: now,
    });
    await wb.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listProductTypes(): Promise<ProductType[]> {
  try {
    const q = query(collection(db, 'product_types'), orderBy('name', 'asc'), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs.map((d) => d.data() as ProductType);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'product_types');
  }
}

export async function seedDefaultProductTypesIfEmpty(): Promise<number> {
  const existing = await listProductTypes();
  if (existing.length > 0) return 0;
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  const adminActionId = queueAdminCommand(batch, 'seed_product_types');
  for (const pt of DEFAULT_PRODUCT_TYPES) {
    batch.set(doc(db, 'product_types', pt.slug), {
      ...pt,
      createdAt: now,
      updatedAt: now,
      adminActionId,
    });
  }
  await batch.commit();
  return DEFAULT_PRODUCT_TYPES.length;
}

export async function upsertProductType(
  pt: Omit<ProductType, 'createdAt' | 'updatedAt'>,
  actorUid: string,
  isNew: boolean
): Promise<void> {
  const path = `product_types/${pt.slug}`;
  try {
    const now = new Date().toISOString();
    const ref = doc(db, 'product_types', pt.slug);
    const snap = await getDoc(ref);
    const createdAt = snap.exists() ? (snap.data() as ProductType).createdAt : now;
    const wb = writeBatch(db);
    const adminActionId = queueAdminCommand(wb, isNew ? 'product_type_created' : 'product_type_updated');
    wb.set(ref, {
      ...pt,
      createdAt,
      updatedAt: now,
      adminActionId,
    });
    wb.set(adminDoc('audit_logs', generateActionId('log')), {
      actorType: 'admin',
      actorId: actorUid,
      action: isNew ? 'product_type_created' : 'product_type_updated',
      entityType: 'product_type',
      entityId: pt.slug,
      summary: `${isNew ? 'Created' : 'Updated'} product type "${pt.name}".`,
      createdAt: now,
    });
    await wb.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductType(
  slug: string,
  name: string,
  actorUid: string
): Promise<void> {
  const safeSlug = slug.trim().toLowerCase();
  const path = `product_types/${safeSlug}`;

  const [batchesSnap, cardsSnap] = await Promise.all([
    getDocs(query(adminCol('batches'), where('productTypeSlug', '==', safeSlug), limit(5))),
    getDocs(query(adminCol('cards'), where('productTypeSlug', '==', safeSlug), limit(5))),
  ]);

  if (!batchesSnap.empty || !cardsSnap.empty) {
    const parts: string[] = [];
    if (!batchesSnap.empty) {
      parts.push(`${batchesSnap.size}${batchesSnap.size === 5 ? '+' : ''} batch(es)`);
    }
    if (!cardsSnap.empty) {
      parts.push(`${cardsSnap.size}${cardsSnap.size === 5 ? '+' : ''} product(s)`);
    }
    throw new Error(
      `Cannot delete "${name}" because it is currently used by ${parts.join(' and ')}.`
    );
  }

  const ref = doc(db, 'product_types', safeSlug);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error(`Product type "${name}" was not found.`);
  }
  const existingData = snap.data() as ProductType;
  const now = new Date().toISOString();

  try {
    // Stamp an admin_commands delete proof onto the document first, then delete it.
    const markWb = writeBatch(db);
    const deleteActionId = queueAdminCommand(markWb, 'product_type_delete');
    markWb.update(ref, {
      adminActionId: deleteActionId,
      updatedAt: now,
    });
    await markWb.commit();

    await deleteDoc(ref);

    await writeAuditLog({
      actorType: 'admin',
      actorId: actorUid,
      action: 'product_type_deleted',
      entityType: 'product_type',
      entityId: safeSlug,
      summary: `Deleted product type "${existingData.name || name}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function writeAuditLog(
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>
): Promise<void> {
  const id = generateActionId('log');
  const target =
    entry.actorType === 'admin' && getActiveAdminToken()
      ? adminDoc('audit_logs', id)
      : doc(db, 'audit_logs', id);
  await setDoc(target, {
    ...entry,
    summary: entry.summary.slice(0, 320),
    createdAt: new Date().toISOString(),
  });
}

// ---- Public Redirect & Scan Tracking ----

export async function getPublicRedirect(cardCode: string): Promise<PublicRedirect | null> {
  const code = normalizeCardCode(cardCode);
  if (!code || code.length < 4) return null;
  try {
    const snap = await getDoc(doc(db, 'public_redirects', code));
    if (!snap.exists()) return null;
    return snap.data() as PublicRedirect;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `public_redirects/${code}`);
  }
}

export function subscribePublicRedirect(
  cardCode: string,
  onUpdate: (redirect: PublicRedirect | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const code = normalizeCardCode(cardCode);
  if (!code || code.length < 4) return () => {};
  return onSnapshot(
    doc(db, 'public_redirects', code),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as PublicRedirect);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function recordPublicScanNonBlocking(
  card: PublicRedirect,
  _sourceParam: string | null
): Promise<void> {
  const now = new Date().toISOString();

  // Lean scan tracking: increment counter and update lastScannedAt on the existing
  // public_redirects document instead of creating an unbounded scan_events doc per scan.
  await updateDoc(doc(db, 'public_redirects', card.cardCode), {
    scanCount: increment(1),
    lastScannedAt: now,
    updatedAt: now,
  }).catch(() => {});
}

// ---- Customer Activation Flow ----

export async function verifyActivationKey(
  cardCode: string,
  activationKey: string
): Promise<{ valid: boolean; keyHash?: string; error?: string; card?: PublicRedirect }> {
  const code = normalizeCardCode(cardCode);
  const card = await getPublicRedirect(code);
  if (!card) {
    return { valid: false, error: 'This WAVEit product could not be found.' };
  }
  if (card.cardStatus === 'active') {
    return { valid: false, error: 'This product has already been activated. Use Manage My Product to edit your link.' };
  }
  if (card.cardStatus === 'suspended') {
    return { valid: false, error: 'This WAVEit product is temporarily unavailable.' };
  }
  if (card.cardStatus === 'retired') {
    return { valid: false, error: 'This WAVEit product has been retired and cannot be activated.' };
  }

  const keyHash = await hashActivationKey(code, activationKey);
  try {
    const lockSnap = await getDoc(doc(db, 'activation_locks', keyHash));
    if (!lockSnap.exists()) {
      return { valid: false, error: 'Invalid activation key. Please check the key included with your product.' };
    }
    const lock = lockSnap.data() as ActivationLock;
    if (lock.cardCode !== code) {
      return { valid: false, error: 'This activation key does not belong to this product.' };
    }
    if (lock.keyStatus === 'consumed') {
      return { valid: false, error: 'This activation key has already been used.' };
    }
    if (lock.keyStatus === 'revoked') {
      return { valid: false, error: 'This activation key has been replaced or revoked.' };
    }
    return { valid: true, keyHash, card };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `activation_locks/${keyHash}`);
  }
}

export async function completeCardActivation(params: {
  cardCode: string;
  keyHash: string;
  destinationUrl: string;
  destinationType?: string;
  password: string;
  customerDetails: {
    fullName: string;
    email: string;
    phone: string;
  };
  recoveryEmail?: string;
}): Promise<{ success: boolean; vault?: OwnerVault; credentialHash?: string; ownerEmail?: string; emailKey?: string; error?: string }> {
  const code = normalizeCardCode(params.cardCode);
  const regCheck = validateCustomerRegistration(params.customerDetails);
  if (!regCheck.valid || !regCheck.normalized) {
    return { success: false, error: regCheck.error || 'Please complete your customer details first.' };
  }
  const customerInfo = regCheck.normalized;

  const ownHosts = typeof window !== 'undefined' ? [window.location.host, window.location.hostname] : [];
  const urlCheck = validateDestinationUrl(params.destinationUrl, { cardCode: code, ownHosts });
  if (!urlCheck.valid) {
    return { success: false, error: urlCheck.error };
  }

  const pwdCheck = validatePasswordStrength(params.password);
  if (!pwdCheck.valid) {
    return { success: false, error: pwdCheck.error };
  }

  const normalizedEmail = normalizeOwnerEmail(customerInfo.email);
  const credentialHash = await deriveOwnerCredentialHash(code, params.password);
  const emailKey = await deriveOwnerEmailKey(normalizedEmail, params.password);
  const actionId = generateActionId('actv');
  const now = new Date().toISOString();
  const destType = params.destinationType || detectDestinationType(urlCheck.normalizedUrl);
  const recoveryEmailSource = params.recoveryEmail?.trim() || customerInfo.email;
  const recoveryMasked = recoveryEmailSource ? maskEmail(recoveryEmailSource) : '';

  try {
    let resultVault: OwnerVault | undefined;

    await runTransaction(db, async (tx) => {
      const cardRef = doc(db, 'public_redirects', code);
      const lockRef = doc(db, 'activation_locks', params.keyHash);
      const regRef = doc(db, 'activation_registrations', params.keyHash);
      const proofRef = doc(db, 'card_auth_proofs', code);
      const cmdRef = doc(db, 'owner_commands', actionId);
      const vaultRef = doc(db, 'owner_vaults', credentialHash);
      const emailKeyRef = doc(db, 'owner_email_keys', emailKey);
      const historyEntryId = generateActionId('dh');
      const historyRef = doc(db, 'destination_history', historyEntryId);
      const auditRef = doc(db, 'audit_logs', generateActionId('log'));

      const cardSnap = await tx.get(cardRef);
      const lockSnap = await tx.get(lockRef);
      const emailKeySnap = await tx.get(emailKeyRef);

      if (!cardSnap.exists()) throw new Error('Product not found.');
      const card = cardSnap.data() as PublicRedirect;
      if (card.cardStatus !== 'unactivated') {
        throw new Error('This product has already been activated.');
      }
      if (!lockSnap.exists()) {
        throw new Error('Activation key is invalid.');
      }
      const lock = lockSnap.data() as ActivationLock;
      if (lock.keyStatus !== 'unused' || lock.cardCode !== code) {
        throw new Error('Activation key is already consumed or revoked.');
      }

      tx.set(cmdRef, {
        actionId,
        cardCode: code,
        actionType: 'activate',
        keyHash: params.keyHash,
        newDestinationUrl: urlCheck.normalizedUrl,
        createdAt: now,
        expiresAt: buildCommandExpiresAt(),
      });

      tx.update(lockRef, {
        keyStatus: 'consumed',
        consumedAt: now,
      });

      tx.set(regRef, {
        keyHash: params.keyHash,
        cardCode: code,
        fullName: customerInfo.fullName,
        email: customerInfo.email,
        phone: customerInfo.phone,
        registeredAt: now,
        actionId,
      });

      tx.update(cardRef, {
        cardStatus: 'active',
        destinationUrl: urlCheck.normalizedUrl,
        destinationType: destType,
        lastActionId: actionId,
        activatedAt: now,
        lastDestinationUpdateAt: now,
        updatedAt: now,
      });

      tx.set(proofRef, {
        cardCode: code,
        credentialHash,
        hasRecoveryEmail: Boolean(recoveryMasked),
        recoveryEmailMasked: recoveryMasked,
        passwordUpdatedAt: now,
        createdAt: now,
      });

      const initialProfiles: DigitalProfile[] | undefined = isDigitalBusinessCard({
        productTypeName: card.productTypeName,
      })
        ? [
            createDefaultProfile({
              profileLabel: 'Primary',
              displayName: customerInfo.fullName,
              destinationUrl: urlCheck.normalizedUrl,
              mode: 'redirect',
              links: [
                {
                  id: generateActionId('lnk').slice(0, 14),
                  platform: 'email',
                  label: 'Email',
                  url: `mailto:${customerInfo.email}`,
                },
                {
                  id: generateActionId('lnk').slice(0, 14),
                  platform: 'phone',
                  label: 'Call',
                  url: `tel:${customerInfo.phone.replace(/\s+/g, '')}`,
                },
                {
                  id: generateActionId('lnk').slice(0, 14),
                  platform: 'website',
                  label: 'Website',
                  url: urlCheck.normalizedUrl,
                },
              ],
              sortOrder: 0,
            }),
          ]
        : undefined;

      const historyChannelId =
        lock.historyChannelId && /^[a-f0-9]{64}$/.test(lock.historyChannelId)
          ? lock.historyChannelId
          : undefined;

      resultVault = {
        vaultId: credentialHash,
        cardCode: code,
        ownerEmail: normalizedEmail,
        productTypeName: card.productTypeName,
        permanentUrl: card.permanentUrl,
        destinationUrl: urlCheck.normalizedUrl,
        destinationType: destType,
        recoveryEmailMasked: recoveryMasked,
        history: [{ previous: '', next: urlCheck.normalizedUrl, changedAt: now }],
        ...(historyChannelId ? { historyChannelId } : {}),
        ...(initialProfiles
          ? {
              profiles: initialProfiles,
              activeProfileId: initialProfiles[0].id,
            }
          : {}),
        activatedAt: now,
        lastDestinationUpdateAt: now,
        updatedAt: now,
      };
      tx.set(vaultRef, resultVault);

      const existingEntries: OwnerEmailKeyEntry[] = emailKeySnap.exists()
        ? ((emailKeySnap.data() as OwnerEmailKeyRecord).cardEntries || [])
        : [];
      const mergedEntries: OwnerEmailKeyEntry[] = [
        ...existingEntries.filter((e) => e.cardCode !== code),
        { cardCode: code, credentialHash },
      ].slice(-50);
      tx.set(emailKeyRef, {
        emailKey,
        cardEntries: mergedEntries,
        lastActionId: actionId,
        updatedAt: now,
      } satisfies OwnerEmailKeyRecord);

      const activationHistoryPayload: DestinationHistoryEntry = {
        cardCode: code,
        previousDestination: '',
        newDestination: urlCheck.normalizedUrl,
        changedByType: 'owner',
        changedById: code,
        actionId,
        actionType: 'card_activated',
        changedAt: now,
      };
      tx.set(historyRef, activationHistoryPayload);
      if (historyChannelId) {
        tx.set(
          doc(db, 'destination_history_channels', historyChannelId, 'entries', historyEntryId),
          activationHistoryPayload
        );
      }

      tx.set(auditRef, {
        actorType: 'owner',
        actorId: code,
        action: 'card_activated',
        entityType: 'card',
        entityId: code,
        summary: `Product ${code} activated with destination type ${destType}.`,
        createdAt: now,
      });
    });

    return { success: true, vault: resultVault, credentialHash, ownerEmail: normalizedEmail, emailKey };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Activation failed. Please try again.';
    if (msg.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.WRITE, `public_redirects/${code}`);
    }
    return { success: false, error: msg };
  }
}

// ---- Customer Management Portal ----

export async function loginOwnerByEmail(
  email: string,
  password: string,
  legacyCardCode?: string
): Promise<{
  success: boolean;
  ownerEmail?: string;
  emailKey?: string;
  cards?: Array<{
    cardCode: string;
    credentialHash: string;
    vault: OwnerVault;
    redirect: PublicRedirect;
  }>;
  error?: string;
}> {
  const genericError = 'Invalid email or password.';
  const normalizedEmail = normalizeOwnerEmail(email);
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail) || !password) {
    return { success: false, error: genericError };
  }

  const emailKey = await deriveOwnerEmailKey(normalizedEmail, password);
  const loadedCards: Array<{
    cardCode: string;
    credentialHash: string;
    vault: OwnerVault;
    redirect: PublicRedirect;
  }> = [];

  try {
    const keySnap = await getDoc(doc(db, 'owner_email_keys', emailKey));
    if (keySnap.exists()) {
      const record = keySnap.data() as OwnerEmailKeyRecord;
      const entries = (record.cardEntries || []).slice(0, 50);

      const results = await Promise.all(
        entries.map(async (entry) => {
          const code = normalizeCardCode(entry.cardCode);
          if (!code || !entry.credentialHash) return null;
          const [vaultSnap, redirectSnap] = await Promise.all([
            getDoc(doc(db, 'owner_vaults', entry.credentialHash)).catch(() => null),
            getDoc(doc(db, 'public_redirects', code)).catch(() => null),
          ]);
          if (!vaultSnap?.exists() || !redirectSnap?.exists()) return null;
          const vault = vaultSnap.data() as OwnerVault;
          const redirect = redirectSnap.data() as PublicRedirect;
          if (vault.cardCode !== code || redirect.cardStatus === 'unactivated') return null;
          return { cardCode: code, credentialHash: entry.credentialHash, vault, redirect };
        })
      );

      for (const item of results) {
        if (item) loadedCards.push(item);
      }
    }

    // Seamless backward-compat bridge for cards activated before email index existed
    // when the owner opens their saved /manage/:cardId link.
    if (loadedCards.length === 0 && legacyCardCode) {
      const legacyCode = normalizeCardCode(legacyCardCode);
      if (legacyCode) {
        const legacyHash = await deriveOwnerCredentialHash(legacyCode, password);
        const [vaultSnap, redirectSnap] = await Promise.all([
          getDoc(doc(db, 'owner_vaults', legacyHash)).catch(() => null),
          getDoc(doc(db, 'public_redirects', legacyCode)).catch(() => null),
        ]);
        if (vaultSnap?.exists() && redirectSnap?.exists()) {
          const vault = vaultSnap.data() as OwnerVault;
          const redirect = redirectSnap.data() as PublicRedirect;
          const emailMatches =
            !vault.ownerEmail || normalizeOwnerEmail(vault.ownerEmail) === normalizedEmail;
          if (vault.cardCode === legacyCode && redirect.cardStatus !== 'unactivated' && emailMatches) {
            // Silently link into owner_email_keys so future plain /manage logins work automatically
            const actionId = generateActionId('lnk');
            const now = new Date().toISOString();
            await runTransaction(db, async (tx) => {
              const emailKeyRef = doc(db, 'owner_email_keys', emailKey);
              const cmdRef = doc(db, 'owner_commands', actionId);
              const vRef = doc(db, 'owner_vaults', legacyHash);
              const existingKeySnap = await tx.get(emailKeyRef);
              const prevEntries: OwnerEmailKeyEntry[] = existingKeySnap.exists()
                ? ((existingKeySnap.data() as OwnerEmailKeyRecord).cardEntries || [])
                : [];
              const merged: OwnerEmailKeyEntry[] = [
                ...prevEntries.filter((e) => e.cardCode !== legacyCode),
                { cardCode: legacyCode, credentialHash: legacyHash },
              ].slice(-50);
              tx.set(cmdRef, {
                actionId,
                cardCode: legacyCode,
                actionType: 'link_email_key',
                authProof: legacyHash,
                createdAt: now,
                expiresAt: buildCommandExpiresAt(),
              });
              tx.set(emailKeyRef, {
                emailKey,
                cardEntries: merged,
                lastActionId: actionId,
                updatedAt: now,
              } satisfies OwnerEmailKeyRecord);
              if (!vault.ownerEmail) {
                tx.update(vRef, { ownerEmail: normalizedEmail, updatedAt: now });
              }
            }).catch(() => {});

            loadedCards.push({
              cardCode: legacyCode,
              credentialHash: legacyHash,
              vault: vault.ownerEmail ? vault : { ...vault, ownerEmail: normalizedEmail },
              redirect,
            });
          }
        }
      }
    }

    if (loadedCards.length === 0) {
      return { success: false, error: genericError };
    }

    return {
      success: true,
      ownerEmail: normalizedEmail,
      emailKey,
      cards: loadedCards,
    };
  } catch {
    return { success: false, error: genericError };
  }
}

export async function restoreOwnerSessionFromRefs(params: {
  ownerEmail: string;
  emailKey: string;
  cardRefs: Array<{ cardCode: string; credentialHash: string }>;
}): Promise<
  Array<{
    cardCode: string;
    credentialHash: string;
    vault: OwnerVault;
    redirect: PublicRedirect;
  }>
> {
  const emailKeySnap = await getDoc(doc(db, 'owner_email_keys', params.emailKey)).catch(() => null);
  const refs = emailKeySnap?.exists()
    ? ((emailKeySnap.data() as OwnerEmailKeyRecord).cardEntries || []).slice(0, 50)
    : params.cardRefs.slice(0, 50);

  const results = await Promise.all(
    refs.map(async (entry) => {
      const code = normalizeCardCode(entry.cardCode);
      if (!code || !/^[a-f0-9]{64}$/.test(entry.credentialHash)) return null;
      const [vaultSnap, redirectSnap] = await Promise.all([
        getDoc(doc(db, 'owner_vaults', entry.credentialHash)).catch(() => null),
        getDoc(doc(db, 'public_redirects', code)).catch(() => null),
      ]);
      if (!vaultSnap?.exists() || !redirectSnap?.exists()) return null;
      const vault = vaultSnap.data() as OwnerVault;
      const redirect = redirectSnap.data() as PublicRedirect;
      if (vault.cardCode !== code || redirect.cardStatus === 'unactivated') return null;
      return { cardCode: code, credentialHash: entry.credentialHash, vault, redirect };
    })
  );

  return results.filter(
    (
      item
    ): item is {
      cardCode: string;
      credentialHash: string;
      vault: OwnerVault;
      redirect: PublicRedirect;
    } => Boolean(item)
  );
}

export async function updateOwnerDestination(params: {
  cardCode: string;
  credentialHash: string;
  newDestinationUrl: string;
  destinationType?: string;
}): Promise<{ success: boolean; vault?: OwnerVault; redirect?: PublicRedirect; error?: string }> {
  const code = normalizeCardCode(params.cardCode);
  const ownHosts = typeof window !== 'undefined' ? [window.location.host, window.location.hostname] : [];
  const urlCheck = validateDestinationUrl(params.newDestinationUrl, { cardCode: code, ownHosts });
  if (!urlCheck.valid) return { success: false, error: urlCheck.error };

  const actionId = generateActionId('upd');
  const now = new Date().toISOString();
  const destType = params.destinationType || detectDestinationType(urlCheck.normalizedUrl);

  try {
    let updatedVault: OwnerVault | undefined;
    let updatedRedirect: PublicRedirect | undefined;

    await runTransaction(db, async (tx) => {
      const cardRef = doc(db, 'public_redirects', code);
      const vaultRef = doc(db, 'owner_vaults', params.credentialHash);
      const cmdRef = doc(db, 'owner_commands', actionId);
      const historyEntryId = generateActionId('dh');
      const historyRef = doc(db, 'destination_history', historyEntryId);
      const auditRef = doc(db, 'audit_logs', generateActionId('log'));

      const cardSnap = await tx.get(cardRef);
      const vaultSnap = await tx.get(vaultRef);
      if (!cardSnap.exists() || !vaultSnap.exists()) {
        throw new Error('Unable to verify product ownership. Please sign in again.');
      }

      const card = cardSnap.data() as PublicRedirect;
      const vault = vaultSnap.data() as OwnerVault;
      if (card.cardStatus !== 'active') {
        throw new Error('Only active products can update their destination URL.');
      }
      const prevDest = card.destinationUrl;

      tx.set(cmdRef, {
        actionId,
        cardCode: code,
        actionType: 'update_destination',
        authProof: params.credentialHash,
        newDestinationUrl: urlCheck.normalizedUrl,
        createdAt: now,
        expiresAt: buildCommandExpiresAt(),
      });

      tx.update(cardRef, {
        destinationUrl: urlCheck.normalizedUrl,
        destinationType: destType,
        lastDestinationUpdateAt: now,
        lastActionId: actionId,
        updatedAt: now,
      });

      const nextHistory = [
        { previous: prevDest, next: urlCheck.normalizedUrl, changedAt: now },
        ...(vault.history || []),
      ].slice(0, 20);

      updatedVault = {
        ...vault,
        destinationUrl: urlCheck.normalizedUrl,
        destinationType: destType,
        history: nextHistory,
        lastDestinationUpdateAt: now,
        updatedAt: now,
      };
      tx.update(vaultRef, {
        destinationUrl: urlCheck.normalizedUrl,
        destinationType: destType,
        history: nextHistory,
        lastDestinationUpdateAt: now,
        updatedAt: now,
      });

      const updateHistoryPayload: DestinationHistoryEntry = {
        cardCode: code,
        previousDestination: prevDest,
        newDestination: urlCheck.normalizedUrl,
        changedByType: 'owner',
        changedById: code,
        actionId,
        actionType: 'destination_updated',
        changedAt: now,
      };
      tx.set(historyRef, updateHistoryPayload);
      if (vault.historyChannelId && /^[a-f0-9]{64}$/.test(vault.historyChannelId)) {
        tx.set(
          doc(db, 'destination_history_channels', vault.historyChannelId, 'entries', historyEntryId),
          updateHistoryPayload
        );
      }

      tx.set(auditRef, {
        actorType: 'owner',
        actorId: code,
        action: 'destination_updated',
        entityType: 'card',
        entityId: code,
        summary: `Owner updated destination for ${code}.`,
        createdAt: now,
      });

      updatedRedirect = {
        ...card,
        destinationUrl: urlCheck.normalizedUrl,
        destinationType: destType,
        lastDestinationUpdateAt: now,
        updatedAt: now,
      };
    });

    return { success: true, vault: updatedVault, redirect: updatedRedirect };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update destination.';
    if (msg.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.UPDATE, `public_redirects/${code}`);
    }
    return { success: false, error: msg };
  }
}

// ---- Digital Business Card Multi-Profile APIs ----

export async function getPublicProfile(cardCode: string): Promise<PublicProfile | null> {
  const code = normalizeCardCode(cardCode);
  if (!code || code.length < 4) return null;
  try {
    const snap = await getDoc(doc(db, 'public_profiles', code));
    if (!snap.exists()) return null;
    return snap.data() as PublicProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `public_profiles/${code}`);
  }
}

export async function saveOwnerProfiles(params: {
  cardCode: string;
  credentialHash: string;
  profiles: DigitalProfile[];
  activeProfileId: string;
}): Promise<{
  success: boolean;
  vault?: OwnerVault;
  redirect?: PublicRedirect;
  error?: string;
}> {
  const code = normalizeCardCode(params.cardCode);
  if (!params.profiles.length) {
    return { success: false, error: 'You must keep at least one profile.' };
  }
  if (params.profiles.length > MAX_PROFILES_PER_CARD) {
    return {
      success: false,
      error: `You can store up to ${MAX_PROFILES_PER_CARD} profiles per Digital Business Card.`,
    };
  }

  const ownHosts = typeof window !== 'undefined' ? [window.location.host, window.location.hostname] : [];
  const normalizedProfiles: DigitalProfile[] = [];
  for (let i = 0; i < params.profiles.length; i++) {
    const res = validateDigitalProfile(params.profiles[i], { cardCode: code, ownHosts });
    if (!res.valid || !res.normalized) {
      return { success: false, error: res.error || 'One of your profiles has invalid details.' };
    }
    normalizedProfiles.push({ ...res.normalized, sortOrder: i });
  }

  const activeProfile =
    normalizedProfiles.find((p) => p.id === params.activeProfileId) || normalizedProfiles[0];
  const activeDestUrl =
    activeProfile.mode === 'redirect'
      ? activeProfile.destinationUrl || ''
      : activeProfile.destinationUrl || '';
  const activeDestType =
    activeProfile.mode === 'card'
      ? 'Digital Card'
      : activeDestUrl
      ? detectDestinationType(activeDestUrl)
      : 'Website';

  if (activeProfile.mode === 'redirect' && !activeDestUrl) {
    return {
      success: false,
      error: 'Enter a valid destination URL before setting a Direct Redirect profile live.',
    };
  }

  const actionId = generateActionId('prf');
  const now = new Date().toISOString();

  try {
    let updatedVault: OwnerVault | undefined;
    let updatedRedirect: PublicRedirect | undefined;

    await runTransaction(db, async (tx) => {
      const cardRef = doc(db, 'public_redirects', code);
      const profileRef = doc(db, 'public_profiles', code);
      const vaultRef = doc(db, 'owner_vaults', params.credentialHash);
      const cmdRef = doc(db, 'owner_commands', actionId);
      const historyEntryId = generateActionId('dh');
      const historyRef = doc(db, 'destination_history', historyEntryId);
      const auditRef = doc(db, 'audit_logs', generateActionId('log'));

      const cardSnap = await tx.get(cardRef);
      const vaultSnap = await tx.get(vaultRef);
      if (!cardSnap.exists() || !vaultSnap.exists()) {
        throw new Error('Unable to verify product ownership. Please sign in again.');
      }

      const card = cardSnap.data() as PublicRedirect;
      const vault = vaultSnap.data() as OwnerVault;
      if (card.cardStatus !== 'active') {
        throw new Error('Only active Digital Business Cards can update live profiles.');
      }

      tx.set(cmdRef, {
        actionId,
        cardCode: code,
        actionType: 'update_profile',
        authProof: params.credentialHash,
        newDestinationUrl: activeDestUrl,
        createdAt: now,
        expiresAt: buildCommandExpiresAt(),
      });

      const publicProfilePayload: PublicProfile = {
        cardCode: code,
        profileId: activeProfile.id,
        profileLabel: activeProfile.profileLabel,
        displayName: activeProfile.displayName,
        handle: activeProfile.handle || '',
        role: activeProfile.role || '',
        company: activeProfile.company || '',
        bio: activeProfile.bio || '',
        destinationUrl: activeDestUrl,
        mode: activeProfile.mode,
        avatarUrl: activeProfile.avatarUrl || '',
        accentColor: activeProfile.accentColor,
        verifiedBadge: Boolean(activeProfile.verifiedBadge),
        links: activeProfile.links,
        lastActionId: actionId,
        updatedAt: now,
      };
      tx.set(profileRef, publicProfilePayload);

      tx.update(cardRef, {
        destinationUrl: activeDestUrl,
        destinationType: activeDestType,
        activeProfileId: activeProfile.id,
        activeProfileMode: activeProfile.mode,
        lastDestinationUpdateAt: now,
        lastActionId: actionId,
        updatedAt: now,
      });

      const prevDest = card.destinationUrl || '';
      const didSwitchOrChangeTarget =
        activeProfile.id !== vault.activeProfileId ||
        activeProfile.mode !== card.activeProfileMode ||
        activeDestUrl !== prevDest;
      const nextHistory = didSwitchOrChangeTarget
        ? [
            {
              previous: prevDest,
              next: activeDestUrl || `Smart Card: ${activeProfile.profileLabel}`,
              changedAt: now,
            },
            ...(vault.history || []),
          ].slice(0, 20)
        : vault.history || [];

      updatedVault = {
        ...vault,
        profiles: normalizedProfiles,
        activeProfileId: activeProfile.id,
        destinationUrl: activeDestUrl,
        destinationType: activeDestType,
        history: nextHistory,
        lastDestinationUpdateAt: now,
        updatedAt: now,
      };
      tx.update(vaultRef, {
        profiles: normalizedProfiles,
        activeProfileId: activeProfile.id,
        destinationUrl: activeDestUrl,
        destinationType: activeDestType,
        history: nextHistory,
        lastDestinationUpdateAt: now,
        updatedAt: now,
      });

      if (didSwitchOrChangeTarget) {
        const profileHistoryPayload: DestinationHistoryEntry = {
          cardCode: code,
          previousDestination: prevDest,
          newDestination: activeDestUrl,
          changedByType: 'owner',
          changedById: code,
          actionId,
          actionType:
            activeProfile.id !== vault.activeProfileId ? 'profile_switched' : 'profile_updated',
          profileLabel: activeProfile.profileLabel.slice(0, 60),
          changedAt: now,
        };
        tx.set(historyRef, profileHistoryPayload);
        if (vault.historyChannelId && /^[a-f0-9]{64}$/.test(vault.historyChannelId)) {
          tx.set(
            doc(
              db,
              'destination_history_channels',
              vault.historyChannelId,
              'entries',
              historyEntryId
            ),
            profileHistoryPayload
          );
        }
      }

      tx.set(auditRef, {
        actorType: 'owner',
        actorId: code,
        action: 'profile_updated',
        entityType: 'card',
        entityId: code,
        summary: `Updated Digital Business Card profiles for ${code}; active: "${activeProfile.profileLabel}" (${activeProfile.mode}).`,
        createdAt: now,
      });

      updatedRedirect = {
        ...card,
        destinationUrl: activeDestUrl,
        destinationType: activeDestType,
        activeProfileId: activeProfile.id,
        activeProfileMode: activeProfile.mode,
        lastDestinationUpdateAt: now,
        updatedAt: now,
      };
    });

    return { success: true, vault: updatedVault, redirect: updatedRedirect };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to save profiles.';
    if (msg.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.UPDATE, `public_profiles/${code}`);
    }
    return { success: false, error: msg };
  }
}

export async function changeOwnerPassword(params: {
  cardCode: string;
  currentCredentialHash: string;
  newPassword: string;
  ownerEmail?: string | null;
  currentEmailKey?: string | null;
}): Promise<{
  success: boolean;
  newCredentialHash?: string;
  newEmailKey?: string;
  vault?: OwnerVault;
  error?: string;
}> {
  const code = normalizeCardCode(params.cardCode);
  const pwdCheck = validatePasswordStrength(params.newPassword);
  if (!pwdCheck.valid) return { success: false, error: pwdCheck.error };

  const newCredentialHash = await deriveOwnerCredentialHash(code, params.newPassword);
  if (newCredentialHash === params.currentCredentialHash) {
    return { success: false, error: 'New password must be different from your current password.' };
  }

  const normalizedEmail = params.ownerEmail ? normalizeOwnerEmail(params.ownerEmail) : '';
  const newEmailKey = normalizedEmail
    ? await deriveOwnerEmailKey(normalizedEmail, params.newPassword)
    : undefined;

  const actionId = generateActionId('pwd');
  const now = new Date().toISOString();

  try {
    let nextVault: OwnerVault | undefined;
    await runTransaction(db, async (tx) => {
      const oldVaultRef = doc(db, 'owner_vaults', params.currentCredentialHash);
      const newVaultRef = doc(db, 'owner_vaults', newCredentialHash);
      const proofRef = doc(db, 'card_auth_proofs', code);
      const cmdRef = doc(db, 'owner_commands', actionId);
      const auditRef = doc(db, 'audit_logs', generateActionId('log'));

      const oldEmailKeyRef = params.currentEmailKey
        ? doc(db, 'owner_email_keys', params.currentEmailKey)
        : null;
      const newEmailKeyRef = newEmailKey ? doc(db, 'owner_email_keys', newEmailKey) : null;

      // All reads before writes
      const oldVaultSnap = await tx.get(oldVaultRef);
      const oldEmailKeySnap = oldEmailKeyRef ? await tx.get(oldEmailKeyRef) : null;
      const newEmailKeySnap =
        newEmailKeyRef && newEmailKeyRef.path !== oldEmailKeyRef?.path
          ? await tx.get(newEmailKeyRef)
          : oldEmailKeySnap;

      if (!oldVaultSnap.exists()) throw new Error('Session expired. Please sign in again.');
      const oldVault = oldVaultSnap.data() as OwnerVault;
      const effectiveEmail = normalizedEmail || oldVault.ownerEmail || '';

      tx.set(cmdRef, {
        actionId,
        cardCode: code,
        actionType: 'change_password',
        authProof: params.currentCredentialHash,
        newCredentialHash,
        createdAt: now,
        expiresAt: buildCommandExpiresAt(),
      });

      tx.update(proofRef, {
        credentialHash: newCredentialHash,
        passwordUpdatedAt: now,
        lastActionId: actionId,
      });

      nextVault = {
        ...oldVault,
        vaultId: newCredentialHash,
        ...(effectiveEmail ? { ownerEmail: effectiveEmail } : {}),
        updatedAt: now,
      };
      tx.set(newVaultRef, nextVault);
      tx.delete(oldVaultRef);

      if (oldEmailKeyRef && oldEmailKeySnap?.exists()) {
        const prev = (oldEmailKeySnap.data() as OwnerEmailKeyRecord).cardEntries || [];
        const withoutCard = prev.filter((e) => e.cardCode !== code);
        tx.set(oldEmailKeyRef, {
          emailKey: params.currentEmailKey!,
          cardEntries: withoutCard,
          lastActionId: actionId,
          updatedAt: now,
        } satisfies OwnerEmailKeyRecord);
      }

      if (newEmailKeyRef && newEmailKey) {
        const baseEntries = newEmailKeySnap?.exists()
          ? ((newEmailKeySnap.data() as OwnerEmailKeyRecord).cardEntries || [])
          : [];
        const nextEntries: OwnerEmailKeyEntry[] = [
          ...baseEntries.filter((e) => e.cardCode !== code),
          { cardCode: code, credentialHash: newCredentialHash },
        ].slice(-50);
        tx.set(newEmailKeyRef, {
          emailKey: newEmailKey,
          cardEntries: nextEntries,
          lastActionId: actionId,
          updatedAt: now,
        } satisfies OwnerEmailKeyRecord);
      }

      tx.set(auditRef, {
        actorType: 'owner',
        actorId: code,
        action: 'password_changed',
        entityType: 'card',
        entityId: code,
        summary: `Owner rotated management password for ${code}.`,
        createdAt: now,
      });
    });

    return { success: true, newCredentialHash, newEmailKey, vault: nextVault };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to update password.';
    return { success: false, error: msg };
  }
}

// ---- Public Forms (Abuse Report & Support Ticket) ----

export async function submitAbuseReport(input: {
  cardCode: string;
  reason: string;
  details: string;
  reporterEmail?: string;
}): Promise<void> {
  const id = generateActionId('ab');
  try {
    await setDoc(doc(db, 'abuse_reports', id), {
      cardCode: normalizeCardCode(input.cardCode),
      reason: input.reason.trim().slice(0, 100),
      details: input.details.trim().slice(0, 1200),
      reporterEmail: (input.reporterEmail || '').trim().slice(0, 254),
      status: 'open',
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `abuse_reports/${id}`);
  }
}

export async function submitSupportTicket(input: {
  id?: string;
  name: string;
  email: string;
  cardCode?: string;
  subject: string;
  message: string;
  emailDelivered?: boolean;
  emailProvider?: string;
}): Promise<{ ticketId: string; record: SupportTicket }> {
  const check = validateSupportInquiry(input);
  if (!check.valid) {
    throw new Error(check.error || 'Please check your support request details.');
  }
  const id = input.id && /^sup_[a-zA-Z0-9_-]+$/.test(input.id) ? input.id : generateActionId('sup');
  const record: SupportTicket = {
    name: input.name.trim().slice(0, 120),
    email: input.email.trim().slice(0, 254),
    cardCode: input.cardCode ? normalizeCardCode(input.cardCode).slice(0, 32) : '',
    subject: input.subject.trim().slice(0, 160),
    message: input.message.trim().slice(0, 1500),
    status: 'open',
    emailDelivered: Boolean(input.emailDelivered),
    emailProvider: (input.emailProvider || 'none').slice(0, 32),
    source: 'public',
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'support_tickets', id), record);
    return { ticketId: id, record: { id, ...record } };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `support_tickets/${id}`);
  }
}

// ---- Admin APIs ----

export async function listDomains(): Promise<DomainConfig[]> {
  try {
    const snap = await getDocs(query(adminCol('domains'), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => d.data() as DomainConfig);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'domains');
  }
}

export async function addDomain(
  input: { hostname: string; protocol: 'https' | 'http'; notes?: string; setDefault?: boolean },
  actorUid: string
): Promise<DomainConfig> {
  const cleanHost = input.hostname.trim().toLowerCase().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const id = generateActionId('dom');
  const now = new Date().toISOString();
  try {
    const existing = await listDomains();
    const shouldBeDefault = Boolean(input.setDefault) || existing.length === 0;
    const batch = writeBatch(db);
    if (shouldBeDefault) {
      for (const d of existing) {
        if (d.isDefault) {
          batch.update(adminDoc('domains', d.id), { isDefault: false });
        }
      }
    }
    const record: DomainConfig = {
      id,
      hostname: cleanHost,
      protocol: input.protocol,
      verificationStatus: 'pending',
      httpsStatus: 'pending',
      isDefault: shouldBeDefault,
      isActive: true,
      notes: input.notes?.trim() || '',
      createdAt: now,
    };
    batch.set(adminDoc('domains', id), record);
    await batch.commit();
    await writeAuditLog({
      actorType: 'admin',
      actorId: actorUid,
      action: 'domain_added',
      entityType: 'domain',
      entityId: id,
      summary: `Added domain configuration ${cleanHost}.`,
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `domains/${id}`);
  }
}

export async function setDefaultDomain(domainId: string, actorUid: string): Promise<void> {
  try {
    const existing = await listDomains();
    const target = existing.find((d) => d.id === domainId);
    if (!target) throw new Error('Domain not found.');
    const batch = writeBatch(db);
    for (const d of existing) {
      batch.update(adminDoc('domains', d.id), { isDefault: d.id === domainId });
    }
    await batch.commit();
    await writeAuditLog({
      actorType: 'admin',
      actorId: actorUid,
      action: 'default_domain_changed',
      entityType: 'domain',
      entityId: domainId,
      summary: `Set default domain for future batches to ${target.hostname}. Existing products unchanged.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `domains/${domainId}`);
  }
}

export async function listBatches(): Promise<Batch[]> {
  try {
    const snap = await getDocs(query(adminCol('batches'), orderBy('createdAt', 'desc'), limit(200)));
    return snap.docs.map((d) => d.data() as Batch);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'batches');
  }
}

export async function getBatch(batchId: string): Promise<Batch | null> {
  try {
    const snap = await getDoc(adminDoc('batches', batchId));
    return snap.exists() ? (snap.data() as Batch) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `batches/${batchId}`);
  }
}

export async function createBatchWithProducts(
  input: {
    batchName: string;
    productTypeSlug: string;
    productTypeName: string;
    quantity: number;
    prefix: string;
    domainId?: string;
    hostname: string;
    protocol: 'https' | 'http';
    manufacturingReference?: string;
    notes?: string;
    idempotencyKey: string;
  },
  actorUid: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ batch: Batch; keys: GeneratedKeyPair[] }> {
  // Idempotency check
  const existingCheck = await getDocs(
    query(adminCol('batches'), where('idempotencyKey', '==', input.idempotencyKey), limit(1))
  );
  if (!existingCheck.empty) {
    throw new Error('This batch request was already processed. Please start a new batch if you need more products.');
  }

  const batchId = generateActionId('bat');
  const batchCode = `BAT-${new Date().toISOString().slice(2, 7).replace('-', '')}-${generateActionId('').slice(-4).toUpperCase()}`;
  const now = new Date().toISOString();

  const batchRecord: Batch = {
    id: batchId,
    batchCode,
    batchName: input.batchName.trim(),
    productTypeSlug: input.productTypeSlug,
    productTypeName: input.productTypeName,
    prefix: input.prefix.trim().toUpperCase() || 'WV',
    domainId: input.domainId || '',
    hostname: input.hostname,
    requestedQuantity: input.quantity,
    generatedQuantity: 0,
    generationStatus: 'generating',
    manufacturingReference: input.manufacturingReference?.trim() || '',
    notes: input.notes?.trim() || '',
    idempotencyKey: input.idempotencyKey,
    createdBy: actorUid,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(adminDoc('batches', batchId), batchRecord);

  const generatedCodes = new Set<string>();
  const keys: GeneratedKeyPair[] = [];

  for (let i = 0; i < input.quantity; i++) {
    let code = generateCardCode(batchRecord.prefix, 6);
    while (generatedCodes.has(code)) {
      code = generateCardCode(batchRecord.prefix, 6);
    }
    generatedCodes.add(code);

    const activationKey = generateActivationKey();
    const keyHash = await hashActivationKey(code, activationKey);
    const permanentUrl = buildPermanentUrl(input.hostname, input.protocol, code);
    keys.push({
      cardCode: code,
      permanentUrl,
      activationKey,
      keyHash,
      keyHint: getKeyHint(activationKey),
    });
  }

  // Write in chunks of 75 products (4 ops per product + 1 admin_command = 301 ops < 500 Firestore limit)
  const chunkSize = 75;
  let completed = 0;
  try {
    for (let i = 0; i < keys.length; i += chunkSize) {
      const slice = keys.slice(i, i + chunkSize);
      const wb = writeBatch(db);
      const adminActionId = queueAdminCommand(wb, 'batch_created');

      for (const item of slice) {
        const historyChannelId = generateHistoryChannelId();
        wb.set(adminDoc('cards', item.cardCode), {
          cardCode: item.cardCode,
          batchId,
          batchName: batchRecord.batchName,
          productTypeSlug: batchRecord.productTypeSlug,
          productTypeName: batchRecord.productTypeName,
          domainId: batchRecord.domainId,
          hostname: input.hostname,
          permanentUrl: item.permanentUrl,
          customerId: '',
          customerName: '',
          nfcStatus: 'not_programmed',
          keyIssuedAt: now,
          keyReplacedCount: 0,
          historyChannelId,
          createdAt: now,
          updatedAt: now,
        } satisfies CardRecord);

        wb.set(doc(db, 'public_redirects', item.cardCode), {
          cardCode: item.cardCode,
          cardStatus: 'unactivated',
          destinationUrl: '',
          destinationType: '',
          productTypeName: input.productTypeName,
          permanentUrl: item.permanentUrl,
          scanCount: 0,
          lastActionId: adminActionId,
          updatedAt: now,
        } satisfies PublicRedirect);

        const lockData: ActivationLock = {
          keyHash: item.keyHash,
          cardCode: item.cardCode,
          batchId,
          keyStatus: 'unused',
          keyHint: item.keyHint,
          createdBy: actorUid,
          createdAt: now,
          historyChannelId,
          adminActionId,
        };
        wb.set(doc(db, 'activation_locks', item.keyHash), lockData);
        wb.set(adminDoc('activation_locks', item.keyHash), lockData);
      }
      await wb.commit();
      completed += slice.length;
      if (onProgress) onProgress(completed, keys.length);
    }

    const doneAt = new Date().toISOString();
    const completedBatch: Batch = {
      ...batchRecord,
      generatedQuantity: completed,
      generationStatus: 'completed',
      updatedAt: doneAt,
    };
    await updateDoc(adminDoc('batches', batchId), {
      generatedQuantity: completed,
      generationStatus: 'completed',
      updatedAt: doneAt,
    });

    await writeAuditLog({
      actorType: 'admin',
      actorId: actorUid,
      action: 'batch_created',
      entityType: 'batch',
      entityId: batchId,
      summary: `Generated batch "${batchRecord.batchName}" (${completed} ${input.productTypeName} products).`,
    });

    return { batch: completedBatch, keys };
  } catch (error) {
    await updateDoc(adminDoc('batches', batchId), {
      generatedQuantity: completed,
      generationStatus: 'failed',
      updatedAt: new Date().toISOString(),
    }).catch(() => {});
    handleFirestoreError(error, OperationType.WRITE, `batches/${batchId}`);
  }
}

export async function updateBatchMeta(
  batchId: string,
  updates: { batchName?: string; notes?: string; archivedAt?: string },
  actorUid: string
): Promise<void> {
  try {
    await updateDoc(adminDoc('batches', batchId), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    await writeAuditLog({
      actorType: 'admin',
      actorId: actorUid,
      action: updates.archivedAt ? 'batch_archived' : 'batch_updated',
      entityType: 'batch',
      entityId: batchId,
      summary: updates.archivedAt
        ? `Archived batch ${batchId}. Live products remain operational.`
        : `Updated batch ${batchId} details.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `batches/${batchId}`);
  }
}

async function fetchPublicRedirectsForCodes(codes: string[]): Promise<Map<string, PublicRedirect>> {
  const redirectMap = new Map<string, PublicRedirect>();
  const capped = codes.slice(0, 150);
  const concurrency = 15;
  for (let i = 0; i < capped.length; i += concurrency) {
    const slice = capped.slice(i, i + concurrency);
    const snaps = await Promise.all(
      slice.map((code) => getDoc(doc(db, 'public_redirects', code)).catch(() => null))
    );
    for (const snap of snaps) {
      if (snap && snap.exists()) {
        redirectMap.set(snap.id, snap.data() as PublicRedirect);
      }
    }
  }
  return redirectMap;
}

export async function listMergedProducts(options?: { batchId?: string }): Promise<MergedProduct[]> {
  try {
    await syncActivationRegistrationsToAdmin().catch(() => {});
    const cardsRef = adminCol('cards');
    const cardQuery = options?.batchId
      ? query(cardsRef, where('batchId', '==', options.batchId), limit(500))
      : query(cardsRef, orderBy('createdAt', 'desc'), limit(500));

    const cardsSnap = await getDocs(cardQuery);
    const cards = cardsSnap.docs.map((d) => d.data() as CardRecord);
    const redirectMap = await fetchPublicRedirectsForCodes(cards.map((c) => c.cardCode));

    const merged: MergedProduct[] = cards.map((c) => {
      const r = redirectMap.get(c.cardCode);
      return {
        ...c,
        cardStatus: r?.cardStatus ?? 'unactivated',
        destinationUrl: r?.destinationUrl ?? '',
        destinationType: r?.destinationType ?? '',
        scanCount: r?.scanCount ?? 0,
        lastScannedAt: r?.lastScannedAt,
        activatedAt: r?.activatedAt,
        lastDestinationUpdateAt: r?.lastDestinationUpdateAt,
        suspendedAt: r?.suspendedAt,
        retiredAt: r?.retiredAt,
      };
    });

    return merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cards');
  }
}

export async function getMergedProduct(cardCode: string): Promise<MergedProduct | null> {
  const code = normalizeCardCode(cardCode);
  try {
    await syncActivationRegistrationsToAdmin(code).catch(() => {});
    const [cardSnap, redirSnap] = await Promise.all([
      getDoc(adminDoc('cards', code)),
      getDoc(doc(db, 'public_redirects', code)),
    ]);
    if (!cardSnap.exists()) return null;
    const c = cardSnap.data() as CardRecord;
    const r = redirSnap.exists() ? (redirSnap.data() as PublicRedirect) : undefined;
    return {
      ...c,
      cardStatus: r?.cardStatus ?? 'unactivated',
      destinationUrl: r?.destinationUrl ?? '',
      destinationType: r?.destinationType ?? '',
      scanCount: r?.scanCount ?? 0,
      lastScannedAt: r?.lastScannedAt,
      activatedAt: r?.activatedAt,
      lastDestinationUpdateAt: r?.lastDestinationUpdateAt,
      suspendedAt: r?.suspendedAt,
      retiredAt: r?.retiredAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `cards/${code}`);
  }
}

export async function adminUpdateProductDestination(
  cardCode: string,
  previousDestination: string,
  newDestination: string,
  actorUid: string
): Promise<void> {
  const code = normalizeCardCode(cardCode);
  const urlCheck = validateDestinationUrl(newDestination, { cardCode: code });
  if (!urlCheck.valid) throw new Error(urlCheck.error);
  const now = new Date().toISOString();
  const destType = detectDestinationType(urlCheck.normalizedUrl);

  const cardSnap = await getDoc(adminDoc('cards', code));
  const historyChannelId = cardSnap.exists()
    ? (cardSnap.data() as CardRecord).historyChannelId
    : undefined;

  const historyEntryId = generateActionId('dh');
  const wb = writeBatch(db);
  const adminActionId = queueAdminCommand(wb, 'admin_destination_updated');
  wb.update(doc(db, 'public_redirects', code), {
    destinationUrl: urlCheck.normalizedUrl,
    destinationType: destType,
    lastDestinationUpdateAt: now,
    lastActionId: adminActionId,
    updatedAt: now,
  });
  const historyPayload: DestinationHistoryEntry = {
    cardCode: code,
    previousDestination,
    newDestination: urlCheck.normalizedUrl,
    changedByType: 'admin',
    changedById: actorUid,
    actionId: adminActionId,
    actionType: 'admin_destination_updated',
    changedAt: now,
  };
  wb.set(adminDoc('destination_history', historyEntryId), historyPayload);
  if (historyChannelId && /^[a-f0-9]{64}$/.test(historyChannelId)) {
    wb.set(
      doc(db, 'destination_history_channels', historyChannelId, 'entries', historyEntryId),
      historyPayload
    );
  }
  wb.set(adminDoc('audit_logs', generateActionId('log')), {
    actorType: 'admin',
    actorId: actorUid,
    action: 'admin_destination_updated',
    entityType: 'card',
    entityId: code,
    summary: `Admin updated destination for ${code}.`,
    createdAt: now,
  });
  await wb.commit();
}

export async function adminChangeCardStatus(
  cardCode: string,
  newStatus: 'active' | 'suspended' | 'retired',
  actorUid: string
): Promise<void> {
  const code = normalizeCardCode(cardCode);
  const now = new Date().toISOString();
  const wb = writeBatch(db);
  const adminActionId = queueAdminCommand(wb, `card_${newStatus}`);
  const patch: Record<string, unknown> = {
    cardStatus: newStatus,
    lastActionId: adminActionId,
    updatedAt: now,
  };
  if (newStatus === 'suspended') patch.suspendedAt = now;
  if (newStatus === 'retired') patch.retiredAt = now;

  wb.update(doc(db, 'public_redirects', code), patch);
  wb.set(adminDoc('audit_logs', generateActionId('log')), {
    actorType: 'admin',
    actorId: actorUid,
    action: `card_${newStatus}`,
    entityType: 'card',
    entityId: code,
    summary: `Changed product ${code} status to ${newStatus}.`,
    createdAt: now,
  });
  await wb.commit();
}

export async function adminUpdateNfcStatus(
  cardCode: string,
  nfcStatus: NfcStatus,
  actorUid: string
): Promise<void> {
  const code = normalizeCardCode(cardCode);
  await updateDoc(adminDoc('cards', code), {
    nfcStatus,
    updatedAt: new Date().toISOString(),
  });
  await writeAuditLog({
    actorType: 'admin',
    actorId: actorUid,
    action: 'nfc_status_updated',
    entityType: 'card',
    entityId: code,
    summary: `Updated NFC status for ${code} to ${nfcStatus}.`,
  });
}

export async function adminReplaceActivationKey(
  cardCode: string,
  batchId: string,
  actorUid: string
): Promise<{ activationKey: string; keyHint: string }> {
  const code = normalizeCardCode(cardCode);
  const now = new Date().toISOString();
  const locksSnap = await getDocs(
    query(adminCol('activation_locks'), where('cardCode', '==', code), limit(20))
  );

  const newKey = generateActivationKey();
  const newKeyHash = await hashActivationKey(code, newKey);
  const keyHint = getKeyHint(newKey);

  const wb = writeBatch(db);
  const adminActionId = queueAdminCommand(wb, 'activation_key_replaced');

  for (const d of locksSnap.docs) {
    const lock = d.data() as ActivationLock;
    if (lock.keyStatus === 'unused') {
      wb.update(doc(db, 'activation_locks', lock.keyHash), {
        keyStatus: 'revoked',
        revokedAt: now,
        adminActionId,
      });
      wb.update(adminDoc('activation_locks', lock.keyHash), {
        keyStatus: 'revoked',
        revokedAt: now,
        adminActionId,
      });
    }
  }
  const cardSnap = await getDoc(adminDoc('cards', code));
  const existingCard = cardSnap.exists() ? (cardSnap.data() as CardRecord) : undefined;
  const historyChannelId =
    existingCard?.historyChannelId && /^[a-f0-9]{64}$/.test(existingCard.historyChannelId)
      ? existingCard.historyChannelId
      : generateHistoryChannelId();

  const newLock: ActivationLock = {
    keyHash: newKeyHash,
    cardCode: code,
    batchId,
    keyStatus: 'unused',
    keyHint,
    createdBy: actorUid,
    createdAt: now,
    historyChannelId,
    adminActionId,
  };
  wb.set(doc(db, 'activation_locks', newKeyHash), newLock);
  wb.set(adminDoc('activation_locks', newKeyHash), newLock);

  const currentCount = existingCard?.keyReplacedCount ?? 0;
  wb.update(adminDoc('cards', code), {
    keyIssuedAt: now,
    keyReplacedCount: currentCount + 1,
    historyChannelId,
    updatedAt: now,
  });

  wb.set(adminDoc('audit_logs', generateActionId('log')), {
    actorType: 'admin',
    actorId: actorUid,
    action: 'activation_key_replaced',
    entityType: 'card',
    entityId: code,
    summary: `Replaced activation key for ${code}; previous unused keys revoked.`,
    createdAt: now,
  });
  await wb.commit();
  return { activationKey: newKey, keyHint };
}

export async function adminResetCustomerAccess(
  cardCode: string,
  batchId: string,
  actorUid: string
): Promise<{ activationKey: string; keyHint: string }> {
  const code = normalizeCardCode(cardCode);
  const now = new Date().toISOString();
  const newKey = generateActivationKey();
  const newKeyHash = await hashActivationKey(code, newKey);
  const keyHint = getKeyHint(newKey);

  const locksSnap = await getDocs(
    query(adminCol('activation_locks'), where('cardCode', '==', code), limit(20))
  );

  const wb = writeBatch(db);
  const adminActionId = queueAdminCommand(wb, 'customer_access_reset');

  for (const d of locksSnap.docs) {
    const lock = d.data() as ActivationLock;
    if (lock.keyStatus === 'unused') {
      wb.update(doc(db, 'activation_locks', lock.keyHash), {
        keyStatus: 'revoked',
        revokedAt: now,
        adminActionId,
      });
      wb.update(adminDoc('activation_locks', lock.keyHash), {
        keyStatus: 'revoked',
        revokedAt: now,
        adminActionId,
      });
    }
  }
  wb.update(doc(db, 'public_redirects', code), {
    cardStatus: 'unactivated',
    destinationUrl: '',
    destinationType: '',
    lastActionId: adminActionId,
    updatedAt: now,
  });
  const cardSnap = await getDoc(adminDoc('cards', code));
  const existingCard = cardSnap.exists() ? (cardSnap.data() as CardRecord) : undefined;
  const historyChannelId =
    existingCard?.historyChannelId && /^[a-f0-9]{64}$/.test(existingCard.historyChannelId)
      ? existingCard.historyChannelId
      : generateHistoryChannelId();

  wb.update(adminDoc('cards', code), {
    customerId: '',
    customerName: '',
    keyIssuedAt: now,
    historyChannelId,
    updatedAt: now,
  });
  const newLock: ActivationLock = {
    keyHash: newKeyHash,
    cardCode: code,
    batchId,
    keyStatus: 'unused',
    keyHint,
    createdBy: actorUid,
    createdAt: now,
    historyChannelId,
    adminActionId,
  };
  wb.set(doc(db, 'activation_locks', newKeyHash), newLock);
  wb.set(adminDoc('activation_locks', newKeyHash), newLock);
  wb.set(adminDoc('audit_logs', generateActionId('log')), {
    actorType: 'admin',
    actorId: actorUid,
    action: 'customer_access_reset',
    entityType: 'card',
    entityId: code,
    summary: `Performed factory reset on ${code}: reset status to unactivated and issued fresh activation key.`,
    createdAt: now,
  });

  await wb.commit();
  return { activationKey: newKey, keyHint };
}

async function fetchLiveActivationLocks(locks: ActivationLock[]): Promise<ActivationLock[]> {
  const chunkSize = 30;
  const liveMap = new Map<string, ActivationLock>();
  for (let i = 0; i < locks.length; i += chunkSize) {
    const slice = locks.slice(i, i + chunkSize);
    const snaps = await Promise.all(
      slice.map((lock) => getDoc(doc(db, 'activation_locks', lock.keyHash)).catch(() => null))
    );
    snaps.forEach((snap, idx) => {
      if (snap && snap.exists()) {
        liveMap.set(slice[idx].keyHash, snap.data() as ActivationLock);
      }
    });
  }

  const merged: ActivationLock[] = [];
  const driftUpdates: Promise<unknown>[] = [];

  for (const local of locks) {
    const live = liveMap.get(local.keyHash);
    if (!live) {
      merged.push(local);
      continue;
    }
    const next: ActivationLock = {
      ...local,
      keyStatus: live.keyStatus,
      consumedAt: live.consumedAt ?? local.consumedAt,
      revokedAt: live.revokedAt ?? local.revokedAt,
    };
    merged.push(next);

    if (
      live.keyStatus !== local.keyStatus ||
      (live.consumedAt && live.consumedAt !== local.consumedAt) ||
      (live.revokedAt && live.revokedAt !== local.revokedAt)
    ) {
      const patch: Record<string, string> = { keyStatus: live.keyStatus };
      if (live.consumedAt) patch.consumedAt = live.consumedAt;
      if (live.revokedAt) patch.revokedAt = live.revokedAt;
      driftUpdates.push(updateDoc(adminDoc('activation_locks', local.keyHash), patch).catch(() => {}));
    }
  }

  if (driftUpdates.length > 0) {
    await Promise.all(driftUpdates);
  }
  return merged;
}

async function syncActivationRegistrationsToAdmin(targetCardCode?: string): Promise<void> {
  const q = targetCardCode
    ? query(adminCol('activation_locks'), where('cardCode', '==', normalizeCardCode(targetCardCode)), limit(20))
    : query(adminCol('activation_locks'), orderBy('createdAt', 'desc'), limit(300));
  const snap = await getDocs(q);
  const rawLocks = snap.docs.map((d) => d.data() as ActivationLock);
  if (rawLocks.length === 0) return;

  const syncedLocks = await fetchLiveActivationLocks(rawLocks);
  const consumedLocks = syncedLocks.filter((l) => l.keyStatus === 'consumed');
  if (consumedLocks.length === 0) return;

  const chunkSize = 20;
  for (let i = 0; i < consumedLocks.length; i += chunkSize) {
    const slice = consumedLocks.slice(i, i + chunkSize);
    await Promise.all(
      slice.map(async (lock) => {
        try {
          const customerId = `reg_${lock.cardCode}_${lock.keyHash.slice(0, 8)}`;
          const [cardSnap, custSnap, regSnap] = await Promise.all([
            getDoc(adminDoc('cards', lock.cardCode)),
            getDoc(adminDoc('customers', customerId)),
            getDoc(doc(db, 'activation_registrations', lock.keyHash)),
          ]);
          if (!regSnap.exists()) return;
          const reg = regSnap.data() as ActivationRegistration;

          const cardData = cardSnap.exists() ? (cardSnap.data() as CardRecord) : null;
          const needsCustomer = !custSnap.exists();
          const needsCardLink = Boolean(cardData && cardData.customerId !== customerId);
          if (!needsCustomer && !needsCardLink) return;

          const now = new Date().toISOString();
          const wb = writeBatch(db);
          if (needsCustomer) {
            const record: CustomerRecord = {
              id: customerId,
              customerName: reg.fullName,
              businessName: '',
              email: reg.email,
              emailVerified: false,
              phone: reg.phone,
              notes: `Registered during product activation (${reg.cardCode}).`,
              createdAt: reg.registeredAt || now,
              updatedAt: now,
            };
            wb.set(adminDoc('customers', customerId), record);
            wb.set(adminDoc('audit_logs', generateActionId('log')), {
              actorType: 'system',
              actorId: reg.cardCode,
              action: 'customer_registered',
              entityType: 'customer',
              entityId: customerId,
              summary: `Linked newly activated product ${reg.cardCode} to customer "${reg.fullName}".`,
              createdAt: now,
            });
          }
          if (needsCardLink) {
            wb.update(adminDoc('cards', lock.cardCode), {
              customerId,
              customerName: reg.fullName,
              updatedAt: now,
            });
          }
          await wb.commit();
        } catch {
          // Ignore individual sync hiccups so admin pages still render cleanly
        }
      })
    );
  }
}

export async function listActivationLocks(): Promise<ActivationLock[]> {
  try {
    const snap = await getDocs(
      query(adminCol('activation_locks'), orderBy('createdAt', 'desc'), limit(300))
    );
    const localLocks = snap.docs.map((d) => d.data() as ActivationLock);
    return await fetchLiveActivationLocks(localLocks);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activation_locks');
  }
}

export async function listCustomers(): Promise<CustomerRecord[]> {
  try {
    await syncActivationRegistrationsToAdmin().catch(() => {});
    const snap = await getDocs(query(adminCol('customers'), orderBy('createdAt', 'desc'), limit(200)));
    return snap.docs.map((d) => d.data() as CustomerRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'customers');
  }
}

export async function saveCustomer(
  input: Omit<CustomerRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actorUid: string
): Promise<CustomerRecord> {
  const id = input.id || generateActionId('cust');
  const now = new Date().toISOString();
  const ref = adminDoc('customers', id);
  const existing = input.id ? await getDoc(ref) : null;
  const record: CustomerRecord = {
    id,
    customerName: input.customerName.trim(),
    businessName: input.businessName?.trim() || '',
    email: input.email?.trim() || '',
    emailVerified: Boolean(input.emailVerified),
    phone: input.phone?.trim() || '',
    notes: input.notes?.trim() || '',
    createdAt: existing?.exists() ? (existing.data() as CustomerRecord).createdAt : now,
    updatedAt: now,
  };
  await setDoc(ref, record);
  await writeAuditLog({
    actorType: 'admin',
    actorId: actorUid,
    action: input.id ? 'customer_updated' : 'customer_created',
    entityType: 'customer',
    entityId: id,
    summary: `${input.id ? 'Updated' : 'Created'} customer "${record.customerName}".`,
  });
  return record;
}

export async function assignCustomerToCard(
  cardCode: string,
  customerId: string,
  customerName: string,
  actorUid: string
): Promise<void> {
  const code = normalizeCardCode(cardCode);
  await updateDoc(adminDoc('cards', code), {
    customerId,
    customerName,
    updatedAt: new Date().toISOString(),
  });
  await writeAuditLog({
    actorType: 'admin',
    actorId: actorUid,
    action: 'customer_assigned',
    entityType: 'card',
    entityId: code,
    summary: `Assigned ${code} to customer "${customerName}".`,
  });
}

export async function listScanEvents(_maxCount = 500): Promise<ScanEvent[]> {
  // Per-scan event logging is disabled to save Firestore storage; aggregate scan counts
  // and lastScannedAt timestamps are stored directly on each product's public_redirects doc.
  return [];
}

export async function listDestinationHistory(
  cardCode?: string,
  historyChannelId?: string
): Promise<DestinationHistoryEntry[]> {
  try {
    const q = cardCode
      ? query(adminCol('destination_history'), where('cardCode', '==', normalizeCardCode(cardCode)), limit(100))
      : query(adminCol('destination_history'), orderBy('changedAt', 'desc'), limit(150));
    const snap = await getDocs(q);
    const merged = new Map<string, DestinationHistoryEntry>();
    for (const d of snap.docs) {
      const entry = { id: d.id, ...(d.data() as DestinationHistoryEntry) };
      merged.set(entry.actionId ? `${entry.actionId}:${entry.newDestination}` : d.id, entry);
    }

    if (historyChannelId && /^[a-f0-9]{64}$/.test(historyChannelId)) {
      const chSnap = await getDocs(
        query(
          collection(db, 'destination_history_channels', historyChannelId, 'entries'),
          orderBy('changedAt', 'desc'),
          limit(100)
        )
      ).catch(() => null);
      if (chSnap) {
        for (const d of chSnap.docs) {
          const entry = { id: d.id, ...(d.data() as DestinationHistoryEntry) };
          merged.set(entry.actionId ? `${entry.actionId}:${entry.newDestination}` : d.id, entry);
        }
      }
    }

    return Array.from(merged.values()).sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'destination_history');
  }
}

export function subscribeDestinationHistoryForCard(
  cardCode: string,
  historyChannelId: string | undefined,
  onUpdate: (entries: DestinationHistoryEntry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const code = normalizeCardCode(cardCode);
  let adminEntries: DestinationHistoryEntry[] = [];
  let channelEntries: DestinationHistoryEntry[] = [];

  const emitMerged = () => {
    const map = new Map<string, DestinationHistoryEntry>();
    for (const entry of [...adminEntries, ...channelEntries]) {
      const key = entry.actionId ? `${entry.actionId}:${entry.newDestination}` : entry.id || `${entry.changedAt}:${entry.newDestination}`;
      if (!map.has(key)) map.set(key, entry);
    }
    const sorted = Array.from(map.values()).sort((a, b) => b.changedAt.localeCompare(a.changedAt));
    onUpdate(sorted);
  };

  const unsubAdmin = onSnapshot(
    query(adminCol('destination_history'), where('cardCode', '==', code), limit(100)),
    (snap) => {
      adminEntries = snap.docs.map((d) => ({ id: d.id, ...(d.data() as DestinationHistoryEntry) }));
      emitMerged();
    },
    (err) => {
      if (onError) onError(err);
    }
  );

  let unsubChannel: () => void = () => {};
  if (historyChannelId && /^[a-f0-9]{64}$/.test(historyChannelId)) {
    unsubChannel = onSnapshot(
      query(
        collection(db, 'destination_history_channels', historyChannelId, 'entries'),
        orderBy('changedAt', 'desc'),
        limit(100)
      ),
      (snap) => {
        channelEntries = snap.docs.map((d) => ({ id: d.id, ...(d.data() as DestinationHistoryEntry) }));
        emitMerged();
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  }

  return () => {
    unsubAdmin();
    unsubChannel();
  };
}

export async function listAuditLogs(cardCode?: string): Promise<AuditLogEntry[]> {
  try {
    const q = cardCode
      ? query(adminCol('audit_logs'), where('entityId', '==', normalizeCardCode(cardCode)), limit(100))
      : query(adminCol('audit_logs'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as AuditLogEntry) }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'audit_logs');
  }
}

export async function listAbuseReports(): Promise<AbuseReport[]> {
  try {
    const snap = await getDocs(query(collection(db, 'abuse_reports'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as AbuseReport) }));
  } catch {
    // Abuse reports contain reporter emails and stay protected without verified backend auth
    return [];
  }
}

export async function listSupportTickets(): Promise<{
  tickets: SupportTicket[];
  publicInboxAccessible: boolean;
}> {
  const merged = new Map<string, SupportTicket>();
  let publicInboxAccessible = false;

  // 1. Admin workspace tickets (accessible to password-only admin session)
  try {
    const wsSnap = await getDocs(
      query(adminCol('support_tickets'), orderBy('createdAt', 'desc'), limit(200))
    );
    for (const d of wsSnap.docs) {
      merged.set(d.id, {
        id: d.id,
        ...(d.data() as SupportTicket),
        source: (d.data() as SupportTicket).source || 'admin',
      });
    }
  } catch {
    // Ignore if admin token isn't active
  }

  // 2. Public top-level support_tickets (accessible when signed in with Firebase Auth admin)
  try {
    const pubSnap = await getDocs(
      query(collection(db, 'support_tickets'), orderBy('createdAt', 'desc'), limit(150))
    );
    publicInboxAccessible = true;
    for (const d of pubSnap.docs) {
      if (!merged.has(d.id)) {
        merged.set(d.id, {
          id: d.id,
          ...(d.data() as SupportTicket),
          source: 'public',
        });
      }
    }
  } catch {
    // Top-level support_tickets remain protected from non-Firebase-Auth reads to avoid exposing PII
  }

  const tickets = Array.from(merged.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  return { tickets, publicInboxAccessible };
}

export async function createAdminSupportTicket(
  input: {
    name: string;
    email: string;
    cardCode?: string;
    subject: string;
    message: string;
  },
  actorUid: string
): Promise<SupportTicket> {
  const check = validateSupportInquiry(input);
  if (!check.valid) {
    throw new Error(check.error || 'Please check the inquiry details.');
  }
  const id = generateActionId('sup');
  const now = new Date().toISOString();
  const record: SupportTicket = {
    name: input.name.trim().slice(0, 120),
    email: input.email.trim().slice(0, 254),
    cardCode: input.cardCode ? normalizeCardCode(input.cardCode).slice(0, 32) : '',
    subject: input.subject.trim().slice(0, 160),
    message: input.message.trim().slice(0, 1500),
    status: 'open',
    source: 'admin',
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(adminDoc('support_tickets', id), record);
  await writeAuditLog({
    actorType: 'admin',
    actorId: actorUid,
    action: 'support_ticket_logged',
    entityType: 'support_ticket',
    entityId: id,
    summary: `Logged support inquiry "${record.subject}" from ${record.name}.`,
  });
  return { id, ...record };
}

export async function updateAbuseReportStatus(id: string, status: 'open' | 'reviewed' | 'resolved'): Promise<void> {
  await updateDoc(doc(db, 'abuse_reports', id), { status });
}

export async function updateSupportTicketStatus(
  id: string,
  status: 'open' | 'closed',
  source: 'public' | 'admin' = 'admin'
): Promise<void> {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status,
    updatedAt: now,
    resolvedAt: status === 'closed' ? now : '',
  };
  if (source === 'public') {
    const wb = writeBatch(db);
    const adminActionId = queueAdminCommand(wb, 'support_ticket_updated');
    wb.update(doc(db, 'support_tickets', id), { ...patch, adminActionId });
    await wb.commit();
    return;
  }
  await updateDoc(adminDoc('support_tickets', id), patch);
}

export async function deleteAdminSupportTicket(id: string, actorUid: string): Promise<void> {
  await deleteDoc(adminDoc('support_tickets', id));
  await writeAuditLog({
    actorType: 'admin',
    actorId: actorUid,
    action: 'support_ticket_deleted',
    entityType: 'support_ticket',
    entityId: id,
    summary: `Removed support inquiry ${id}.`,
  });
}
