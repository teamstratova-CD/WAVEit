import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mail, Phone, MessageCircle } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { getPublicSettings, listProductTypes, DEFAULT_PRODUCT_TYPES } from '../services/waveitApi';
import type { PlatformSettings, ProductType } from '../types/waveit';

const HERO_IMG = '/src/assets/images/hero_waveit_smart_card_1798178005815.jpg';
const STAND_IMG = '/src/assets/images/product_google_review_stand_1798178005645.jpg';
const CARDS_IMG = '/src/assets/images/product_nfc_cards_stack_1798178004882.jpg';
const KEYCHAIN_IMG = '/src/assets/images/product_nfc_keychain_1798178006109.jpg';

const STEPS = [
  {
    num: '01',
    title: 'Scan or tap your product',
    body: 'Use any smartphone camera to scan the permanent QR code or tap the built-in NFC chip.',
  },
  {
    num: '02',
    title: 'Enter your activation key',
    body: 'Verify ownership with the single-use private key included inside your product packaging.',
  },
  {
    num: '03',
    title: 'Set your destination link',
    body: 'Paste your Google Review link, Instagram profile, WhatsApp chat, menu, or website.',
  },
  {
    num: '04',
    title: 'Update anytime without reprinting',
    body: 'Change your destination in seconds from your portal while keeping the same physical product.',
  },
];

const BENEFITS = [
  {
    title: 'Permanent QR codes',
    body: 'Every printed code points to a permanent WAVEit address, so physical stock never expires.',
  },
  {
    title: 'Editable destinations',
    body: 'Switch a card from a Google Review page to a seasonal menu or website in one save.',
  },
  {
    title: 'No application required',
    body: 'Visitors are redirected directly in their native browser with zero installs or sign-ins.',
  },
  {
    title: 'NFC compatible',
    body: 'Program NTAG213, NTAG215, or NTAG216 chips with the exact same permanent redirect URL.',
  },
  {
    title: 'Single-use activation security',
    body: 'Unactivated inventory stays locked until the buyer verifies their private hashed activation key.',
  },
  {
    title: 'Owner management portal',
    body: 'Customers manage their own product using their Product ID and a password—no account clutter.',
  },
];

export function LandingPage() {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [productTypes, setProductTypes] = useState<Array<Omit<ProductType, 'createdAt' | 'updatedAt'>>>(
    DEFAULT_PRODUCT_TYPES
  );

  useEffect(() => {
    getPublicSettings().then(setSettings).catch(() => {});
    listProductTypes()
      .then((list) => {
        const active = list.filter((p) => p.isActive);
        if (active.length > 0) setProductTypes(active);
      })
      .catch(() => {});
  }, []);

  const hasSupportContact = Boolean(
    settings?.supportEmail || settings?.supportPhone || settings?.supportWhatsapp
  );

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="bg-white border-b border-slate-200/80">
        <div className="max-w-[1200px] mx-auto px-6 py-16 lg:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="text-[clamp(2.4rem,4.5vw,3.75rem)] font-bold leading-[1.06] tracking-[-0.03em] text-[#0F172A] [text-wrap:balance]">
              One Tap. Endless Possibilities.
            </h1>
            <p className="text-[17px] leading-[1.65] text-slate-600 max-w-[52ch]">
              Transform ordinary products into smart digital experiences with WAVEit dynamic QR
              and NFC technology. Print once, update destinations anytime.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/activate"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
              >
                Activate My Product
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/manage"
                className="inline-flex items-center justify-center px-6 py-3 rounded-lg border border-slate-300 bg-white text-[#0F172A] text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Manage My Product
              </Link>
            </div>
            <p className="text-xs text-slate-500 pt-2">
              Compatible with QR cameras and standard NTAG NFC tags · No app download needed
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 to-slate-800">
              <img
                src={HERO_IMG}
                alt="WAVEit matte black NFC smart card beside a frosted acrylic QR table stand"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-[1200px] mx-auto px-6 py-20 lg:py-24">
        <div className="max-w-2xl mb-14">
          <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A] mb-3 [text-wrap:balance]">
            How WAVEit works
          </h2>
          <p className="text-base text-slate-600 leading-relaxed">
            Every physical product ships ready to link. Buyers choose their destination only after
            it arrives in their hands.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 border-t border-slate-200 pt-10">
          {STEPS.map((step) => (
            <div key={step.num} className="space-y-3">
              <div className="font-mono text-sm font-medium text-[#2563EB] tabular-nums">
                {step.num}
              </div>
              <h3 className="text-lg font-semibold text-[#0F172A] tracking-[-0.015em]">
                {step.title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Hardware Showcase (Asymmetric Bento) */}
      <section id="products" className="bg-white border-y border-slate-200/80 py-20 lg:py-24">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div className="max-w-xl">
              <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A] mb-3 [text-wrap:balance]">
                Supported smart product formats
              </h2>
              <p className="text-base text-slate-600">
                One dynamic redirect infrastructure powers every card, stand, menu, and keychain
                format you manufacture.
              </p>
            </div>
            <Link
              to="/admin"
              className="text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
            >
              Open manufacturer dashboard →
            </Link>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-14">
            <article className="border border-slate-200 rounded-xl overflow-hidden bg-[#F8FAFC] flex flex-col">
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200">
                <img
                  src={STAND_IMG}
                  alt="Frosted acrylic NFC tabletop review stand on a cafe counter"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2 flex-1">
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Google Review & Table Stands
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Built for restaurants, cafes, clinics, and front desks to capture reviews and
                  display live menus.
                </p>
              </div>
            </article>

            <article className="border border-slate-200 rounded-xl overflow-hidden bg-[#F8FAFC] flex flex-col">
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200">
                <img
                  src={CARDS_IMG}
                  alt="Fanned stack of matte navy, black, and white CR80 PVC smart cards"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2 flex-1">
                <h3 className="text-base font-semibold text-[#0F172A]">
                  PVC Smart & Business Cards
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Standard CR80 cards (85.60 × 53.98 mm) for digital profiles, WhatsApp, Instagram,
                  and Facebook links.
                </p>
              </div>
            </article>

            <article className="border border-slate-200 rounded-xl overflow-hidden bg-[#F8FAFC] flex flex-col">
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200">
                <img
                  src={KEYCHAIN_IMG}
                  alt="Minimalist matte black resin NFC keychain tags with brushed steel rings"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2 flex-1">
                <h3 className="text-base font-semibold text-[#0F172A]">
                  NFC Keychains & Custom Tags
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Durable everyday tags and stickers engineered for NTAG213, NTAG215, and NTAG216
                  chips.
                </p>
              </div>
            </article>
          </div>

          {/* Complete supported catalog list */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-5 border-t border-slate-200 pt-10">
            {productTypes.map((pt) => (
              <div key={pt.slug} className="py-2 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-[#0F172A]">{pt.name}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{pt.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="max-w-[1200px] mx-auto px-6 py-20 lg:py-24">
        <div className="max-w-xl mb-12">
          <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A] mb-3">
            Built for reliable daily redirects
          </h2>
          <p className="text-base text-slate-600">
            Keep printed products accurate as your business grows, changes domains, or updates
            campaigns.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {BENEFITS.map((b) => (
            <div key={b.title} className="space-y-2 pt-5 border-t border-slate-200">
              <h3 className="text-base font-semibold text-[#0F172A]">{b.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{b.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Support */}
      <section className="bg-[#0F172A] text-white">
        <div className="max-w-[1200px] mx-auto px-6 py-16 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-3xl font-bold tracking-[-0.025em] [text-wrap:balance]">
              Need help activating or managing a product?
            </h2>
            <p className="text-slate-300 text-base leading-relaxed max-w-[54ch]">
              Our support team assists with lost activation keys, password recovery, and bulk
              manufacturing orders.
            </p>
            {hasSupportContact && (
              <div className="flex flex-wrap gap-6 pt-2 text-sm text-slate-200">
                {settings?.supportEmail && (
                  <a
                    href={`mailto:${settings.supportEmail}`}
                    className="inline-flex items-center gap-2 hover:text-white"
                  >
                    <Mail className="w-4 h-4 text-blue-400" aria-hidden="true" />
                    {settings.supportEmail}
                  </a>
                )}
                {settings?.supportPhone && (
                  <a
                    href={`tel:${settings.supportPhone}`}
                    className="inline-flex items-center gap-2 hover:text-white"
                  >
                    <Phone className="w-4 h-4 text-blue-400" aria-hidden="true" />
                    {settings.supportPhone}
                  </a>
                )}
                {settings?.supportWhatsapp && (
                  <span className="inline-flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-blue-400" aria-hidden="true" />
                    {settings.supportWhatsapp}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
            <Link
              to="/support"
              className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
            >
              Contact Support
            </Link>
            <Link
              to="/report-abuse"
              className="inline-flex items-center justify-center px-6 py-3 rounded-lg border border-slate-600 text-slate-200 text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Report Abuse
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
