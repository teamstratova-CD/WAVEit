import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, Plus, RotateCcw, Trash2, Info } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../components/AuthContext';
import { useToast } from '../../components/ToastContext';
import {
  createAdminSupportTicket,
  deleteAdminSupportTicket,
  listSupportTickets,
  updateSupportTicketStatus,
} from '../../services/waveitApi';
import type { SupportTicket } from '../../types/waveit';
import { DEFAULT_SUPPORT_EMAIL } from '../../utils/supportEmail';

export function AdminSupportPage() {
  const { adminUser } = useAuth();
  const { notify } = useToast();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [publicInboxAccessible, setPublicInboxAccessible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SupportTicket | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [cardCode, setCardCode] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await listSupportTickets();
      setTickets(res.tickets);
      setPublicInboxAccessible(res.publicInboxAccessible);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCount = tickets.filter((t) => t.status === 'open').length;
  const closedCount = tickets.filter((t) => t.status === 'closed').length;
  const visible = tickets.filter((t) => (filter === 'all' ? true : t.status === filter));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    setSaving(true);
    try {
      const created = await createAdminSupportTicket(
        { name, email, cardCode, subject, message },
        adminUser.uid
      );
      setTickets((prev) => [created, ...prev]);
      setName('');
      setEmail('');
      setCardCode('');
      setSubject('');
      setMessage('');
      setShowAddForm(false);
      notify('Support inquiry logged.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to log inquiry.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (ticket: SupportTicket) => {
    if (!ticket.id) return;
    const nextStatus = ticket.status === 'open' ? 'closed' : 'open';
    setBusyId(ticket.id);
    try {
      await updateSupportTicketStatus(ticket.id, nextStatus, ticket.source || 'admin');
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? {
                ...t,
                status: nextStatus,
                resolvedAt: nextStatus === 'closed' ? new Date().toISOString() : '',
              }
            : t
        )
      );
      notify(nextStatus === 'closed' ? 'Inquiry marked resolved.' : 'Inquiry reopened.', 'success');
    } catch {
      notify('Could not update inquiry status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id || !adminUser) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteAdminSupportTicket(deleteTarget.id, adminUser.uid);
      setTickets((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      notify('Inquiry deleted.', 'success');
    } catch {
      notify('Could not delete inquiry.', 'error');
    } finally {
      setBusyId(null);
      setDeleteTarget(null);
    }
  };

  return (
    <AdminLayout
      title="Support Inquiries"
      breadcrumb="Admin / Support"
      actions={
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] text-white text-xs sm:text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Log Inquiry
        </button>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="text-xs text-slate-500">Total inquiries</div>
            <div className="text-2xl font-bold tabular-nums mt-1">{tickets.length}</div>
          </div>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="text-xs text-slate-500">Open</div>
            <div className="text-2xl font-bold tabular-nums text-amber-600 mt-1">{openCount}</div>
          </div>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="text-xs text-slate-500">Resolved</div>
            <div className="text-2xl font-bold tabular-nums text-emerald-600 mt-1">{closedCount}</div>
          </div>
        </div>

        {!publicInboxAccessible && (
          <div className="flex items-start gap-2.5 bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-xl p-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              Customer submissions from the public Support form are delivered to{' '}
              <strong>{DEFAULT_SUPPORT_EMAIL}</strong> when an email provider key is configured, and
              saved securely in Firestore&apos;s <span className="font-mono">support_tickets</span>{' '}
              collection (protected from public listing). You can log and track any customer
              follow-ups right here.
            </div>
          </div>
        )}

        {showAddForm && (
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-sm font-semibold">Log a customer inquiry</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="adm-sup-name" className="block text-xs text-slate-500 mb-1">
                  Sender name
                </label>
                <input
                  id="adm-sup-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label htmlFor="adm-sup-email" className="block text-xs text-slate-500 mb-1">
                  Sender email
                </label>
                <input
                  id="adm-sup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="adm-sup-card" className="block text-xs text-slate-500 mb-1">
                  Product ID (optional)
                </label>
                <input
                  id="adm-sup-card"
                  value={cardCode}
                  onChange={(e) => setCardCode(e.target.value)}
                  placeholder="WV8K4M2X"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm uppercase"
                />
              </div>
              <div>
                <label htmlFor="adm-sup-subj" className="block text-xs text-slate-500 mb-1">
                  Subject
                </label>
                <input
                  id="adm-sup-subj"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="adm-sup-msg" className="block text-xs text-slate-500 mb-1">
                Inquiry details
              </label>
              <textarea
                id="adm-sup-msg"
                required
                minLength={10}
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save inquiry'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center gap-2">
          {(['all', 'open', 'closed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer transition-colors ${
                filter === tab
                  ? 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]'
                  : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab === 'closed' ? 'Resolved' : tab}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
              Loading inquiries...
            </div>
          ) : visible.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
              No {filter === 'all' ? '' : filter === 'closed' ? 'resolved ' : 'open '}support
              inquiries yet.
            </div>
          ) : (
            visible.map((t) => {
              const replyHref = `mailto:${encodeURIComponent(t.email)}?subject=${encodeURIComponent(
                `Re: ${t.subject}`
              )}`;
              return (
                <article
                  key={t.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t.subject}
                        </h3>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            t.status === 'open'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          }`}
                        >
                          {t.status === 'open' ? 'Open' : 'Resolved'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                        <span>{t.name}</span>
                        <span>·</span>
                        <span>{t.email}</span>
                        {t.cardCode && (
                          <>
                            <span>·</span>
                            <Link
                              to={`/admin/products/${t.cardCode}`}
                              className="font-mono text-[#2563EB] hover:underline"
                            >
                              {t.cardCode}
                            </Link>
                          </>
                        )}
                        <span>·</span>
                        <span>{new Date(t.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {t.message}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <a
                      href={replyHref}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      Reply via Email
                    </a>
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => handleToggleStatus(t)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
                    >
                      {t.status === 'open' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Mark resolved
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Reopen
                        </>
                      )}
                    </button>
                    {t.source !== 'public' && t.id && (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => setDeleteTarget(t)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete support inquiry?"
        description={`Remove "${deleteTarget?.subject || ''}" permanently from your admin support list?`}
        confirmLabel="Delete inquiry"
        danger
        busy={Boolean(deleteTarget?.id && busyId === deleteTarget.id)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}
