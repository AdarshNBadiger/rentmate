import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import { LoadingSpinner } from '../components/ProtectedRoute';
import { useStore } from '../context/StoreContext';
import { formatDateTime, statusBadgeClass } from '../utils/format';

export function SecurityDashboardPanel() {
  const { showToast } = useStore();

  const [info, setInfo] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [records, setRecords] = useState([]);
  const [logs, setLogs] = useState([]);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Interactive AES-256-GCM Encrypt / Decrypt Workbench state
  const [originalText, setOriginalText] = useState(
    'Customer KYC: Ananya Kulkarni | DL-KA03-20210045891 | Koramangala, Bengaluru'
  );
  const [recordLabel, setRecordLabel] = useState('Admin AES-256-GCM Demo');
  const [associatedData, setAssociatedData] = useState('rentmate-pii-v1');

  const [ciphertext, setCiphertext] = useState('');
  const [nonce, setNonce] = useState('');
  const [authTag, setAuthTag] = useState('');
  const [activeRecordId, setActiveRecordId] = useState('');

  const [decryptedText, setDecryptedText] = useState('');
  const [encryptionStatus, setEncryptionStatus] = useState({
    state: 'idle', // idle | encrypted | decrypted | error
    message: 'Ready — enter plaintext and click Encrypt to generate AES-256-GCM ciphertext with a fresh 96-bit nonce.',
  });
  const [working, setWorking] = useState(false);

  const loadSecurityData = async (sev = severityFilter) => {
    try {
      const [infoRes, recRes, logRes] = await Promise.all([
        api.get('/security/info'),
        api.get('/security/records'),
        api.get('/security/logs', { params: { severity: sev, limit: 80 } }),
      ]);
      setInfo(infoRes.data.algorithm_info);
      setMetrics(infoRes.data.metrics);
      setRecords(recRes.data.records || []);
      setLogs(logRes.data.logs || []);
    } catch (err) {
      showToast(getApiError(err, 'Failed to load security telemetry'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSecurityData(severityFilter);
  }, [severityFilter]);

  const handleEncrypt = async () => {
    if (!originalText.trim()) {
      showToast('Please enter original text to encrypt.', 'error');
      return;
    }
    setWorking(true);
    setDecryptedText('');
    try {
      const { data } = await api.post('/security/encrypt', {
        plaintext: originalText,
        label: recordLabel || 'Admin Demo Payload',
        associated_data: associatedData || null,
        save_to_vault: true,
      });
      setCiphertext(data.ciphertext);
      setNonce(data.nonce);
      setAuthTag(data.auth_tag);
      setActiveRecordId(data.record_id || '');
      setEncryptionStatus({
        state: 'encrypted',
        message: `Encrypted with ${data.algorithm} (${data.key_bits}-bit key, unique ${data.nonce_bits}-bit nonce, ${data.tag_bits}-bit auth tag) & stored in MongoDB.`,
      });
      showToast('Data encrypted with AES-256-GCM & saved to vault!');
      await loadSecurityData();
    } catch (err) {
      const msg = getApiError(err, 'Encryption failed');
      setEncryptionStatus({ state: 'error', message: msg });
      showToast(msg, 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleDecrypt = async () => {
    if (!ciphertext.trim() || !nonce.trim() || !authTag.trim()) {
      showToast('Ciphertext, Nonce, and Authentication Tag are all required for AES-256-GCM decryption.', 'error');
      return;
    }
    setWorking(true);
    try {
      const { data } = await api.post('/security/decrypt', {
        ciphertext: ciphertext.trim(),
        nonce: nonce.trim(),
        auth_tag: authTag.trim(),
        associated_data: associatedData || null,
        record_id: activeRecordId || null,
      });
      setDecryptedText(data.plaintext);
      setEncryptionStatus({
        state: 'decrypted',
        message: 'Decrypted & Authenticated — 128-bit GHASH authentication tag verified intact!',
      });
      showToast('Decryption & authenticity verification succeeded!');
      await loadSecurityData();
    } catch (err) {
      const msg = getApiError(err, 'Decryption failed — integrity check rejected.');
      setDecryptedText('');
      setEncryptionStatus({
        state: 'error',
        message: `INTEGRITY CHECK FAILED: ${msg}`,
      });
      showToast(msg, 'error');
      await loadSecurityData();
    } finally {
      setWorking(false);
    }
  };

  const handleSimulateTamper = () => {
    if (!ciphertext) {
      showToast('Encrypt some text first to test tamper detection.', 'info');
      return;
    }
    // Flip a character in ciphertext to demonstrate GCM tamper detection
    const flipped =
      ciphertext[0] === 'A' ? 'B' + ciphertext.slice(1) : 'A' + ciphertext.slice(1);
    setCiphertext(flipped);
    setDecryptedText('');
    setEncryptionStatus({
      state: 'idle',
      message: 'Ciphertext intentionally modified! Now click "Decrypt" to observe AES-256-GCM tamper detection block it.',
    });
    showToast('Modified 1 character in ciphertext. Click Decrypt to verify tamper blocking!', 'info');
  };

  const loadRecordIntoWorkbench = (rec) => {
    setCiphertext(rec.ciphertext);
    setNonce(rec.nonce);
    setAuthTag(rec.auth_tag);
    setActiveRecordId(rec.id);
    setAssociatedData(rec.aad_used ? associatedData : '');
    setDecryptedText('');
    setEncryptionStatus({
      state: 'encrypted',
      message: `Loaded vaulted payload "${rec.label}" from MongoDB. Click Decrypt to verify & reveal plaintext.`,
    });
  };

  const handleDeleteRecord = async (recId) => {
    try {
      await api.delete(`/security/records/${recId}`);
      showToast('Vault record deleted.', 'info');
      await loadSecurityData();
    } catch (err) {
      showToast(getApiError(err, 'Delete failed'), 'error');
    }
  };

  const copyText = (val, name) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    showToast(`${name} copied to clipboard`, 'info');
  };

  if (loading) return <LoadingSpinner label="Initializing AES-256-GCM Security Dashboard..." />;

  const statusBannerStyle =
    encryptionStatus.state === 'decrypted'
      ? 'border-brand-accent bg-brand-accentPale text-brand-accent'
      : encryptionStatus.state === 'encrypted'
      ? 'border-brand-primary bg-brand-primaryPale text-brand-primary'
      : encryptionStatus.state === 'error'
      ? 'border-brand-borderDark bg-brand-errorPale text-brand-error'
      : 'border-brand-border bg-brand-surfaceHover text-textSecondary';

  return (
    <div className="space-y-6">
      {/* Top Security Metrics */}
      {metrics && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rm-card p-4">
            <p className="text-xs font-semibold text-textSecondary">Cipher Suite</p>
            <p className="mt-1 text-lg font-extrabold text-brand-primary">AES-256-GCM</p>
            <p className="text-[11px] text-brand-accentDark font-semibold">AEAD • 96-bit Nonce • 128-bit Tag</p>
          </div>
          <div className="rm-card p-4">
            <p className="text-xs font-semibold text-textSecondary">Encrypted Vault Records</p>
            <p className="mt-1 text-2xl font-extrabold text-textPrimary">
              {metrics.stored_encrypted_records}
            </p>
            <p className="text-[11px] text-textSecondary">Stored in MongoDB</p>
          </div>
          <div className="rm-card p-4">
            <p className="text-xs font-semibold text-textSecondary">Users with Encrypted PII</p>
            <p className="mt-1 text-2xl font-extrabold text-brand-accentDark">
              {metrics.users_with_encrypted_pii}
            </p>
            <p className="text-[11px] text-textSecondary">Phone, Address &amp; KYC ID</p>
          </div>
          <div className="rm-card p-4">
            <p className="text-xs font-semibold text-textSecondary">Security Audit Events</p>
            <p className="mt-1 text-2xl font-extrabold text-textPrimary">
              {metrics.total_security_logs}
            </p>
            <p className="text-[11px] text-brand-error font-semibold">
              {metrics.blocked_or_failed_events} blocked / warning
            </p>
          </div>
        </div>
      )}

      {/* 6. Encryption Status Bar */}
      <div className={`flex items-center gap-3 rounded-xl border px-4 py-3.5 text-sm font-semibold ${statusBannerStyle}`}>
        {encryptionStatus.state === 'error' ? (
          <ShieldAlert className="h-5 w-5 shrink-0 text-brand-error" />
        ) : encryptionStatus.state === 'decrypted' ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-accentDark" />
        ) : encryptionStatus.state === 'encrypted' ? (
          <Lock className="h-5 w-5 shrink-0 text-brand-primary" />
        ) : (
          <ShieldCheck className="h-5 w-5 shrink-0 text-textSecondary" />
        )}
        <div className="flex-1">
          <span className="mr-2 rounded bg-white/80 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
            Status: {encryptionStatus.state}
          </span>
          <span>{encryptionStatus.message}</span>
        </div>
      </div>

      {/* Main Interactive AES-256-GCM Workbench */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 1. Original Text Input + 2. Encrypt Button + 5. Decrypted Output */}
        <div className="rm-card space-y-4 p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-brand-border pb-3">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-textPrimary">
              <Lock className="h-5 w-5 text-brand-primary" />
              1. Original Text Input &amp; Encrypt
            </h2>
            <span className="rounded bg-brand-accentPale px-2 py-0.5 text-[10px] font-bold text-brand-accent">
              Backend-Only Keys
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-textSecondary">Vault Record Label</label>
              <input
                value={recordLabel}
                onChange={(e) => setRecordLabel(e.target.value)}
                placeholder="e.g. KYC Record Test"
                className="rm-input mt-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-textSecondary">
                Optional AAD (Associated Data)
              </label>
              <input
                value={associatedData}
                onChange={(e) => setAssociatedData(e.target.value)}
                placeholder="Optional context binding"
                className="rm-input mt-1 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-textSecondary">
              Original Plaintext Input
            </label>
            <textarea
              rows={4}
              value={originalText}
              onChange={(e) => setOriginalText(e.target.value)}
              placeholder="Enter sensitive text (e.g. phone, address, KYC ID, contract secret)..."
              className="rm-input mt-1 font-mono text-xs"
            />
          </div>

          {/* 2. Encrypt Button */}
          <button
            type="button"
            onClick={handleEncrypt}
            disabled={working}
            className="rm-btn-primary w-full py-3 text-sm font-bold"
          >
            <Lock className="h-4 w-4" />
            {working ? 'Processing on Backend...' : '2. Encrypt with AES-256-GCM'}
          </button>

          {/* 5. Decrypted Text Output */}
          <div className="border-t border-brand-border pt-4">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-accentDark">
                <Unlock className="h-4 w-4" />
                5. Decrypted Text Output
              </label>
              {decryptedText && decryptedText === originalText && (
                <span className="rounded-full bg-brand-accentPale px-2 py-0.5 text-[10px] font-bold text-brand-accent">
                  Exact Match ✓
                </span>
              )}
            </div>
            <div className="mt-1.5 min-h-[88px] rounded-lg border border-brand-border bg-brand-accentPale/60 p-3 font-mono text-xs text-textPrimary whitespace-pre-wrap break-words">
              {decryptedText || (
                <span className="text-textMuted">
                  Decrypted plaintext will appear here after backend authentication tag verification...
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: 3. Encrypted Text Output (Ciphertext + Nonce + Auth Tag) + 4. Decrypt Button */}
        <div className="rm-card space-y-4 p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-brand-border pb-3">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-textPrimary">
              <KeyRound className="h-5 w-5 text-brand-primary" />
              3. Encrypted Output &amp; 4. Decrypt
            </h2>
            <button
              type="button"
              onClick={handleSimulateTamper}
              className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 transition"
              title="Modify 1 character of ciphertext to verify GCM tamper rejection"
            >
              <AlertTriangle className="h-3.5 w-3.5" /> Test Tamper Detection
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-textSecondary">
                Encrypted Ciphertext (Base64)
              </label>
              <button
                type="button"
                onClick={() => copyText(ciphertext, 'Ciphertext')}
                className="flex items-center gap-1 text-[11px] font-semibold text-brand-primary hover:underline"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </div>
            <textarea
              rows={3}
              value={ciphertext}
              onChange={(e) => setCiphertext(e.target.value)}
              placeholder="AES-256-GCM Base64 ciphertext appears here..."
              className="rm-input mt-1 font-mono text-xs bg-brand-surfaceHover"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-textSecondary">
                  Unique Nonce / IV (96-bit)
                </label>
                <button
                  type="button"
                  onClick={() => copyText(nonce, 'Nonce')}
                  className="text-[11px] font-semibold text-brand-primary hover:underline"
                >
                  Copy
                </button>
              </div>
              <input
                value={nonce}
                onChange={(e) => setNonce(e.target.value)}
                placeholder="12-byte Base64 nonce"
                className="rm-input mt-1 font-mono text-xs bg-brand-surfaceHover"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-textSecondary">
                  Authentication Tag (128-bit)
                </label>
                <button
                  type="button"
                  onClick={() => copyText(authTag, 'Auth Tag')}
                  className="text-[11px] font-semibold text-brand-primary hover:underline"
                >
                  Copy
                </button>
              </div>
              <input
                value={authTag}
                onChange={(e) => setAuthTag(e.target.value)}
                placeholder="16-byte Base64 GHASH tag"
                className="rm-input mt-1 font-mono text-xs bg-brand-surfaceHover"
              />
            </div>
          </div>

          {/* 4. Decrypt Button */}
          <button
            type="button"
            onClick={handleDecrypt}
            disabled={working || !ciphertext}
            className="rm-btn-cta w-full py-3 text-sm font-bold"
          >
            <Unlock className="h-4 w-4" />
            {working ? 'Verifying Auth Tag...' : '4. Decrypt & Verify Integrity'}
          </button>

          {/* 7. Algorithm Information Card */}
          {info && (
            <div className="rounded-lg border border-brand-border bg-brand-primaryPale/40 p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-primary">
                <ShieldCheck className="h-4 w-4" /> 7. Cryptographic Algorithm Information
              </h3>
              <dl className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-textSecondary">Symmetric Cipher</dt>
                  <dd className="font-bold text-textPrimary">{info.symmetric_cipher}</dd>
                </div>
                <div>
                  <dt className="text-textSecondary">Key / Nonce / Tag Size</dt>
                  <dd className="font-bold text-textPrimary">
                    {info.key_size_bits}-bit / {info.nonce_size_bits}-bit / {info.auth_tag_size_bits}-bit
                  </dd>
                </div>
                <div>
                  <dt className="text-textSecondary">Password Hashing</dt>
                  <dd className="font-bold text-textPrimary">{info.password_hashing}</dd>
                </div>
                <div>
                  <dt className="text-textSecondary">Key Management</dt>
                  <dd className="font-bold text-brand-accentDark">{info.key_management}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Stored Encrypted Vault Records */}
      <div className="rm-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-textPrimary">
            <Database className="h-4 w-4 text-brand-primary" />
            Stored AES-256-GCM Payloads in MongoDB ({records.length})
          </h3>
          <button
            type="button"
            onClick={() => loadSecurityData()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-brand-surfaceHover font-bold uppercase text-textSecondary">
              <tr>
                <th className="px-3 py-2.5">Label</th>
                <th className="px-3 py-2.5">Ciphertext (Preview)</th>
                <th className="px-3 py-2.5">96-bit Nonce</th>
                <th className="px-3 py-2.5">128-bit Auth Tag</th>
                <th className="px-3 py-2.5">Created</th>
                <th className="px-3 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {records.map((rec) => (
                <tr key={rec.id} className="hover:bg-brand-surfaceHover">
                  <td className="px-3 py-2.5 font-semibold text-textPrimary">{rec.label}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-textSecondary max-w-[180px] truncate">
                    {rec.ciphertext}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-brand-primary">
                    {rec.nonce}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-brand-accentDark">
                    {rec.auth_tag}
                  </td>
                  <td className="px-3 py-2.5 text-textSecondary whitespace-nowrap">
                    {formatDateTime(rec.created_at)}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => loadRecordIntoWorkbench(rec)}
                      className="mr-2 rounded bg-brand-primaryPale px-2 py-1 font-bold text-brand-primary hover:bg-brand-primaryPale"
                    >
                      Load to Decrypt
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(rec.id)}
                      className="rounded p-1 text-brand-error hover:bg-brand-errorPale"
                      title="Delete record"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Security Audit Logs */}
      <div className="rm-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-textPrimary">
            <Activity className="h-4 w-4 text-brand-accentDark" />
            Security Audit Logs (`security_logs` collection)
          </h3>
          <div className="flex items-center gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded border border-brand-borderDark bg-white px-2.5 py-1 text-xs font-semibold"
            >
              <option value="all">All Severities</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
            <button
              type="button"
              onClick={() => loadSecurityData()}
              className="rm-btn-secondary py-1 px-2.5 text-xs"
            >
              Refresh
            </button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-brand-surfaceHover font-bold uppercase text-textSecondary">
              <tr>
                <th className="px-3 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Action</th>
                <th className="px-3 py-2.5">Actor</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Severity</th>
                <th className="px-3 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-brand-surfaceHover">
                  <td className="px-3 py-2 text-textSecondary whitespace-nowrap">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="px-3 py-2 font-mono font-bold text-textPrimary">{log.action}</td>
                  <td className="px-3 py-2 text-textSecondary">{log.user_email || 'Anonymous'}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(
                        log.status
                      )}`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`font-bold uppercase text-[10px] ${
                        log.severity === 'critical'
                          ? 'text-brand-error'
                          : log.severity === 'warning'
                          ? 'text-amber-600'
                          : 'text-textSecondary'
                      }`}
                    >
                      {log.severity}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-textSecondary max-w-xs truncate">
                    {JSON.stringify(log.details || {})}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function SecurityDashboardPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 rounded-xl bg-gradient-to-r from-brand-secondaryDark via-brand-primaryDark to-brand-primary p-6 text-white shadow-lg">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-accent/20 px-3 py-1 text-xs font-bold text-brand-accentDark border border-brand-accent">
          <ShieldCheck className="h-4 w-4" /> ADMINISTRATOR CRYPTOGRAPHIC SECURITY MODULE
        </span>
        <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
          RentMate AES-256-GCM Security &amp; Encryption Dashboard
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-brand-primaryPale sm:text-sm">
          Live authenticated encryption &amp; decryption workbench using backend-isolated 256-bit keys,
          unique 96-bit CSPRNG nonces, and 128-bit GHASH authentication tags.
        </p>
      </div>
      <SecurityDashboardPanel />
    </div>
  );
}
