import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDestinationUrl, detectDestinationType } from './urlValidator';
import {
  generateCardCode,
  generateActivationKey,
  generateHistoryChannelId,
  normalizeCardCode,
  normalizeActivationKey,
  buildPermanentUrl,
  getKeyHint,
  maskEmail,
} from './codes';
import {
  hashActivationKey,
  deriveOwnerCredentialHash,
  normalizeOwnerEmail,
  deriveOwnerEmailKey,
  validatePasswordStrength,
} from './crypto';
import { canTransitionStatus, calculateActivationRate } from './statusLifecycle';
import { sanitizeCsvCell, buildCsvContent } from './csvExport';
import {
  detectDeviceCategory,
  detectBrowserCategory,
  parseScanSource,
  aggregateScansByDay,
} from './analytics';
import {
  verifyAdminCredentials,
  timingSafeEqualHex,
  setActiveAdminToken,
  getActiveAdminToken,
} from './adminAuth';
import { validateCustomerRegistration } from './registrationValidator';
import {
  buildVCardString,
  createDefaultProfile,
  duplicateProfile,
  getInitials,
  isDigitalBusinessCard,
  normalizeProfileLinkUrl,
  removeProfile,
  reorderProfiles,
  validateDigitalProfile,
} from './digitalProfile';
import {
  buildSupportMailtoUrl,
  DEFAULT_SUPPORT_EMAIL,
  validateSupportInquiry,
} from './supportEmail';
import {
  ADMIN_SESSION_STORAGE_KEY,
  clearAdminSession,
  clearOwnerSession,
  loadAdminSession,
  loadOwnerSession,
  OWNER_SESSION_STORAGE_KEY,
  saveAdminSession,
  saveOwnerSession,
  type StorageLike,
} from './sessionStorage';

test('validateDestinationUrl accepts valid https and http URLs', () => {
  const okHttps = validateDestinationUrl('https://g.page/r/example/review');
  assert.equal(okHttps.valid, true);
  assert.equal(okHttps.normalizedUrl, 'https://g.page/r/example/review');

  const okHttp = validateDestinationUrl('http://example.com/menu');
  assert.equal(okHttp.valid, true);

  const bareDomain = validateDestinationUrl('www.stratova.me');
  assert.equal(bareDomain.valid, true);
  assert.equal(bareDomain.normalizedUrl, 'https://www.stratova.me/');

  const bareApex = validateDestinationUrl('stratova.me');
  assert.equal(bareApex.valid, true);
  assert.equal(bareApex.normalizedUrl, 'https://stratova.me/');

  const similarPathNotLoop = validateDestinationUrl('https://example.com/c/WV47RHFR-docs', {
    cardCode: 'WV47RHFR',
  });
  assert.equal(similarPathNotLoop.valid, true);
});

test('validateDestinationUrl rejects dangerous schemes, credentials, and loops', () => {
  assert.equal(validateDestinationUrl('javascript:alert(1)').valid, false);
  assert.equal(validateDestinationUrl('data:text/html,<script>alert(1)</script>').valid, false);
  assert.equal(validateDestinationUrl('file:///etc/passwd').valid, false);
  assert.equal(validateDestinationUrl('mailto:test@example.com').valid, false);
  assert.equal(validateDestinationUrl('https://user:pass@example.com').valid, false);
  assert.equal(
    validateDestinationUrl('https://tap.waveit.test/c/WV8K4M2X', {
      cardCode: 'WV8K4M2X',
      ownHosts: ['tap.waveit.test'],
    }).valid,
    false
  );
  assert.equal(
    validateDestinationUrl('https://example.com/c/WV8K4M2X', {
      cardCode: 'WV8K4M2X',
    }).valid,
    false
  );
});

test('detectDestinationType classifies common destinations accurately', () => {
  assert.equal(detectDestinationType('https://g.page/r/abc/review'), 'Google Review');
  assert.equal(detectDestinationType('https://instagram.com/waveit'), 'Instagram');
  assert.equal(detectDestinationType('https://wa.me/123456789'), 'WhatsApp');
  assert.equal(detectDestinationType('https://facebook.com/cafe'), 'Facebook');
  assert.equal(detectDestinationType('https://example.com/dinner-menu'), 'Restaurant Menu');
  assert.equal(detectDestinationType('https://acme.org'), 'Website');
});

test('card codes and activation keys are well-formed and unique', () => {
  const codes = new Set<string>();
  const keys = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const code = generateCardCode('WV', 6);
    const key = generateActivationKey();
    assert.match(code, /^WV[2-9A-HJ-NP-Z]{6}$/);
    assert.match(key, /^WAVE-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    codes.add(code);
    keys.add(key);
  }
  assert.equal(codes.size, 100);
  assert.equal(keys.size, 100);
  assert.equal(normalizeCardCode(' wv8k4m2x '), 'WV8K4M2X');
  assert.equal(normalizeActivationKey(' wave-7k9m-x4p2-8r6t '), 'WAVE-7K9M-X4P2-8R6T');
  assert.equal(buildPermanentUrl('https://tap.example.com/', 'https', 'wv8k4m2x'), 'https://tap.example.com/c/WV8K4M2X');
  assert.equal(getKeyHint('WAVE-7K9M-X4P2-8R6T'), '••••-8R6T');
  assert.equal(maskEmail('owner@example.com'), 'o****@example.com');
});

test('crypto hashing binds activation keys to card codes and derives strong password hashes', async () => {
  const h1 = await hashActivationKey('WV123456', 'WAVE-ABCD-EFGH-JKLM');
  const h2 = await hashActivationKey('WV123456', 'WAVE-ABCD-EFGH-JKLM');
  const hOtherCard = await hashActivationKey('WV999999', 'WAVE-ABCD-EFGH-JKLM');
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, hOtherCard);

  const p1 = await deriveOwnerCredentialHash('WV123456', 'SecretPass9', 1000);
  const p2 = await deriveOwnerCredentialHash('WV123456', 'SecretPass9', 1000);
  const pWrong = await deriveOwnerCredentialHash('WV123456', 'WrongPass9', 1000);
  assert.equal(p1.length, 64);
  assert.equal(p1, p2);
  assert.notEqual(p1, pWrong);

  assert.equal(validatePasswordStrength('short1').valid, false);
  assert.equal(validatePasswordStrength('onlyletters').valid, false);
  assert.equal(validatePasswordStrength('StrongPass2026').valid, true);
});

test('owner email key derivation normalizes email case and produces deterministic unique 64-hex hashes', async () => {
  assert.equal(normalizeOwnerEmail('  Alex.Sharma@Example.COM  '), 'alex.sharma@example.com');
  const k1 = await deriveOwnerEmailKey('Owner@Example.com', 'SecretPass9', 1000);
  const k2 = await deriveOwnerEmailKey('  owner@example.com ', 'SecretPass9', 1000);
  const kWrongPass = await deriveOwnerEmailKey('owner@example.com', 'OtherPass9', 1000);
  const kOtherEmail = await deriveOwnerEmailKey('other@example.com', 'SecretPass9', 1000);
  assert.match(k1, /^[a-f0-9]{64}$/);
  assert.equal(k1, k2);
  assert.notEqual(k1, kWrongPass);
  assert.notEqual(k1, kOtherEmail);
});

test('status lifecycle enforces allowed transitions and safe activation rate math', () => {
  assert.equal(canTransitionStatus('unactivated', 'active'), true);
  assert.equal(canTransitionStatus('unactivated', 'suspended'), false);
  assert.equal(canTransitionStatus('active', 'suspended'), true);
  assert.equal(canTransitionStatus('suspended', 'active'), true);
  assert.equal(canTransitionStatus('retired', 'active'), false);
  assert.equal(canTransitionStatus('retired', 'suspended'), false);

  assert.equal(calculateActivationRate(0, 0), 0);
  assert.equal(calculateActivationRate(25, 100), 25);
  assert.equal(calculateActivationRate(1, 3), 33.3);
});

test('csvExport neutralizes spreadsheet formula injection', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(sanitizeCsvCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(sanitizeCsvCell('@HYPERLINK("x")'), '"\'@HYPERLINK(""x"")"');
  assert.equal(sanitizeCsvCell('Coffee, Shop'), '"Coffee, Shop"');
  const csv = buildCsvContent(['Card ID', 'Note'], [['WV123', '=1+1']]);
  assert.equal(csv, "Card ID,Note\r\nWV123,'=1+1");
});

test('analytics helpers classify user agents and aggregate daily scans', () => {
  assert.equal(detectDeviceCategory('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile'), 'mobile');
  assert.equal(detectDeviceCategory('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), 'tablet');
  assert.equal(detectDeviceCategory('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Chrome/120'), 'desktop');
  assert.equal(detectBrowserCategory('Mozilla/5.0 Chrome/120 Safari/537.36 Edg/120.0'), 'Edge');
  assert.equal(parseScanSource('qr'), 'qr');
  assert.equal(parseScanSource('NFC'), 'nfc');
  assert.equal(parseScanSource('other'), 'direct');

  const today = new Date().toISOString();
  const series = aggregateScansByDay(
    [
      { cardCode: 'WV111111', source: 'qr', deviceCategory: 'mobile', browserCategory: 'Safari', destinationSnapshot: 'https://example.com', scannedAt: today },
    ],
    7
  );
  assert.equal(series.length, 7);
  assert.equal(series[series.length - 1].scans, 1);
});

test('adminAuth verifies configured credentials via PBKDF2-SHA256 and rejects invalid attempts', async () => {
  assert.equal(timingSafeEqualHex('abcd', 'abcd'), true);
  assert.equal(timingSafeEqualHex('abcd', 'abce'), false);
  assert.equal(timingSafeEqualHex('abc', 'abcd'), false);

  const ok = await verifyAdminCredentials('Shashank', 'Shashank123');
  assert.equal(ok.valid, true);
  assert.equal(ok.adminUser?.username, 'Shashank');
  assert.equal(ok.adminUser?.role, 'super_admin');
  assert.equal(ok.adminToken?.length, 64);

  const okCase = await verifyAdminCredentials('  shashank  ', 'Shashank123');
  assert.equal(okCase.valid, true);
  assert.equal(okCase.adminToken, ok.adminToken);

  const badPass = await verifyAdminCredentials('Shashank', 'WrongPass');
  assert.equal(badPass.valid, false);
  assert.equal(badPass.adminToken, undefined);

  const badUser = await verifyAdminCredentials('admin', 'Shashank123');
  assert.equal(badUser.valid, false);
  assert.equal(badUser.adminToken, undefined);

  const empty = await verifyAdminCredentials('', '');
  assert.equal(empty.valid, false);

  setActiveAdminToken(ok.adminToken || null);
  assert.equal(getActiveAdminToken(), ok.adminToken);
  setActiveAdminToken(null);
  assert.equal(getActiveAdminToken(), null);
});

test('validateCustomerRegistration validates and normalizes full name, email, and phone', () => {
  const ok = validateCustomerRegistration({
    fullName: '  Alex   Sharma ',
    email: '  Alex@Example.COM ',
    phone: ' +91  98765 43210 ',
  });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.normalized, {
    fullName: 'Alex Sharma',
    email: 'alex@example.com',
    phone: '+91 98765 43210',
  });

  assert.equal(validateCustomerRegistration({ fullName: 'A', email: 'a@b.co', phone: '9876543210' }).valid, false);
  assert.equal(validateCustomerRegistration({ fullName: 'Alex', email: 'not-an-email', phone: '9876543210' }).valid, false);
  assert.equal(validateCustomerRegistration({ fullName: 'Alex', email: 'alex@example.com', phone: '12345' }).valid, false);
  assert.equal(validateCustomerRegistration({ fullName: 'Alex', email: 'alex@example.com', phone: '98765abc10' }).valid, false);
});

test('digitalProfile helpers detect product type, normalize links, manage profiles, and build vCard', () => {
  assert.equal(isDigitalBusinessCard({ productTypeSlug: 'digital-business-card' }), true);
  assert.equal(isDigitalBusinessCard({ productTypeName: 'Digital Business Card' }), true);
  assert.equal(isDigitalBusinessCard({ productTypeName: 'Google Review Card' }), false);

  assert.equal(getInitials('Alex Sharma'), 'AS');
  assert.equal(getInitials('WAVEit'), 'WA');

  assert.deepEqual(normalizeProfileLinkUrl('email', 'hello@stratova.me'), {
    valid: true,
    normalizedUrl: 'mailto:hello@stratova.me',
  });
  assert.equal(normalizeProfileLinkUrl('phone', '+91 98765 43210').normalizedUrl, 'tel:+919876543210');
  assert.equal(normalizeProfileLinkUrl('whatsapp', '+1 (555) 123-4567').normalizedUrl, 'https://wa.me/15551234567');
  assert.equal(normalizeProfileLinkUrl('website', 'javascript:alert(1)').valid, false);

  const p1 = createDefaultProfile({
    profileLabel: 'Work',
    displayName: 'Alex Sharma',
    role: 'Founder',
    company: 'Stratova',
    mode: 'card',
    links: [{ id: 'lnk1', platform: 'email', label: 'Email', url: 'alex@stratova.me' }],
    sortOrder: 0,
  });
  const p2 = duplicateProfile(p1, 1);
  assert.notEqual(p1.id, p2.id);
  assert.equal(p2.profileLabel, 'Work Copy');

  const reordered = reorderProfiles([p1, p2], p2.id, 'up');
  assert.equal(reordered[0].id, p2.id);
  assert.equal(reordered[0].sortOrder, 0);
  assert.equal(reordered[1].sortOrder, 1);

  const cannotDeleteLast = removeProfile([p1], p1.id, p1.id);
  assert.ok(cannotDeleteLast.error);

  const removedActive = removeProfile([p1, p2], p1.id, p1.id);
  assert.equal(removedActive.profiles.length, 1);
  assert.equal(removedActive.activeProfileId, p2.id);

  const validCard = validateDigitalProfile(p1);
  assert.equal(validCard.valid, true);
  assert.equal(validCard.normalized?.links[0].url, 'mailto:alex@stratova.me');

  const invalidRedirect = validateDigitalProfile({ ...p1, mode: 'redirect', destinationUrl: '' });
  assert.equal(invalidRedirect.valid, false);

  const vcf = buildVCardString(validCard.normalized!);
  assert.match(vcf, /^BEGIN:VCARD/);
  assert.match(vcf, /FN:Alex Sharma/);
  assert.match(vcf, /ORG:Stratova/);
  assert.match(vcf, /EMAIL:alex@stratova.me/);
  assert.match(vcf, /END:VCARD$/);
});

test('supportEmail validates inquiries and builds pre-filled mailto fallback URLs', () => {
  assert.equal(DEFAULT_SUPPORT_EMAIL, 'teamstratova@gmail.com');
  assert.equal(
    validateSupportInquiry({
      name: 'Sam Patel',
      email: 'sam@example.com',
      subject: 'Card help',
      message: 'Need assistance resetting my NFC card.',
    }).valid,
    true
  );
  assert.equal(
    validateSupportInquiry({
      name: 'S',
      email: 'sam@example.com',
      subject: 'Hi',
      message: 'Short',
    }).valid,
    false
  );

  const mailto = buildSupportMailtoUrl({
    ticketId: 'sup_123',
    name: 'Sam Patel',
    email: 'sam@example.com',
    cardCode: 'WV8K4M2X',
    subject: 'Activation help',
    message: 'Need help activating my card.',
  });
  assert.ok(mailto.startsWith('mailto:teamstratova%40gmail.com?'));
  assert.ok(mailto.includes('WV8K4M2X'));
  assert.ok(mailto.includes('sup_123'));
});

test('sessionStorage helpers persist, expire, validate, and clear admin and owner sessions safely', () => {
  const createMemoryStorage = (): StorageLike & { store: Map<string, string> } => {
    const store = new Map<string, string>();
    return {
      store,
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => {
        store.set(k, v);
      },
      removeItem: (k) => {
        store.delete(k);
      },
    };
  };

  const mem = createMemoryStorage();
  const token = 'a'.repeat(64);
  const emailKey = 'b'.repeat(64);
  const credHash = 'c'.repeat(64);
  const now = 1_700_000_000_000;

  saveAdminSession({ adminToken: token, username: 'Shashank', ttlMs: 1000 }, mem, now);
  assert.equal(loadAdminSession(mem, now + 500)?.adminToken, token);
  assert.equal(loadAdminSession(mem, now + 1500), null);
  assert.equal(mem.store.has(ADMIN_SESSION_STORAGE_KEY), false);

  saveAdminSession({ adminToken: token, username: 'Shashank' }, mem, now);
  clearAdminSession(mem);
  assert.equal(loadAdminSession(mem, now), null);

  mem.setItem(ADMIN_SESSION_STORAGE_KEY, '{"version":1,"adminToken":"bad"}');
  assert.equal(loadAdminSession(mem, now), null);
  assert.equal(mem.store.has(ADMIN_SESSION_STORAGE_KEY), false);

  saveOwnerSession(
    {
      ownerEmail: 'Owner@Example.com',
      emailKey,
      activeCardCode: 'WV123456',
      cardRefs: [{ cardCode: 'WV123456', credentialHash: credHash }],
      ttlMs: 1000,
    },
    mem,
    now
  );
  const loadedOwner = loadOwnerSession(mem, now + 200);
  assert.equal(loadedOwner?.ownerEmail, 'owner@example.com');
  assert.equal(loadedOwner?.activeCardCode, 'WV123456');
  assert.equal(loadedOwner?.cardRefs.length, 1);

  assert.equal(loadOwnerSession(mem, now + 2000), null);
  assert.equal(mem.store.has(OWNER_SESSION_STORAGE_KEY), false);

  saveOwnerSession(
    {
      ownerEmail: 'owner@example.com',
      emailKey,
      activeCardCode: 'WV123456',
      cardRefs: [{ cardCode: 'WV123456', credentialHash: credHash }],
    },
    mem,
    now
  );
  clearOwnerSession(mem);
  assert.equal(loadOwnerSession(mem, now), null);
});

test('generateHistoryChannelId produces unique 256-bit lowercase hex capability IDs', () => {
  const c1 = generateHistoryChannelId();
  const c2 = generateHistoryChannelId();
  assert.match(c1, /^[a-f0-9]{64}$/);
  assert.match(c2, /^[a-f0-9]{64}$/);
  assert.notEqual(c1, c2);
});



