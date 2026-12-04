'use client';

import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Toast } from '@ui/Toast';
import {
  deleteChatSessionAction,
  getChatSessionMessagesAction,
  sendAiChatMessageAction,
} from '../actions/ai-chat.action';

const QUICK_PROMPTS = [
  'Tanggal 1 bulan ini berapa total uang masuk dan keluar?',
  'Ringkas aktivitas transaksi finance terbaru hari ini.',
  'Ada formulir publik apa saja yang aktif dan berapa total pendaftarnya?',
  'Bantu jelaskan SOP verifikasi pembayaran berdasarkan FAQ internal.',
];

export function AiChatWorkspace({
  initialSessions = [],
  enabledProviders = [],
  maxInputChars = 4000,
  accessibleModules = [],
  adminName = 'Admin',
}) {
  const [sessions, setSessions] = useState(initialSessions);
  const [activeSessionId, setActiveSessionId] = useState(initialSessions[0]?.id || null);
  const [messages, setMessages] = useState([]);
  const [loadingSession, setLoadingSession] = useState(false);
  const [input, setInput] = useState('');
  const [preferredProvider, setPreferredProvider] = useState('auto');
  const [sending, setSending] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [toast, setToast] = useState({ open: false, type: 'error', title: '', message: '' });
  const scrollEndRef = useRef(null);

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingSession(true);
    getChatSessionMessagesAction(activeSessionId)
      .then((res) => {
        if (!cancelled && res?.ok) {
          setMessages(res.messages || []);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSessionId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setMobileSidebarOpen(false);
  };

  const handleDeleteSession = async (sessionId, e) => {
    e.stopPropagation();
    const res = await deleteChatSessionAction(sessionId);
    if (!res?.ok) {
      setToast({
        open: true,
        type: 'error',
        title: 'Gagal Menghapus Sesi',
        message: res?.error || 'Error.',
      });
      return;
    }
    const remaining = sessions.filter((s) => s.id !== sessionId);
    setSessions(remaining);
    if (activeSessionId === sessionId) {
      setActiveSessionId(remaining[0]?.id || null);
    }
  };

  const handleSend = async (customText = null) => {
    const text = String(customText !== null ? customText : input).trim();
    if (!text || sending) return;
    if (text.length > maxInputChars) {
      setToast({
        open: true,
        type: 'error',
        title: 'Batas Karakter Terlampaui',
        message: `Maksimal ${maxInputChars} karakter per pesan.`,
      });
      return;
    }

    setSending(true);
    if (customText === null) setInput('');

    const optimisticId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: optimisticId,
        role: 'user',
        content: text,
        created_at: new Date().toISOString(),
      },
    ]);

    try {
      const res = await sendAiChatMessageAction({
        session_id: activeSessionId,
        message: text,
        preferred_provider: preferredProvider,
      });

      if (res?.createdSession) {
        setSessions((prev) => [res.createdSession, ...prev]);
        setActiveSessionId(res.createdSession.id);
      }

      if (!res?.ok) {
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== optimisticId),
          ...(res?.userMessage ? [res.userMessage] : []),
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: res?.error || 'Gagal mendapatkan balasan dari AI.',
            status: res?.status || 'failed',
            created_at: new Date().toISOString(),
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        ...(res.userMessage ? [res.userMessage] : []),
        ...(res.assistantMessage ? [res.assistantMessage] : []),
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const copyAnswer = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast({
        open: true,
        type: 'success',
        title: 'Disalin',
        message: 'Jawaban AI disalin ke clipboard.',
      });
    } catch {
      // Abaikan
    }
  };

  return (
    <div className="flex h-[calc(100vh-140px)] min-h-[540px] flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated lg:flex-row">
      {/* Sidebar Daftar Sesi (Desktop-First, Toggleable di Mobile) */}
      <aside
        className={`${
          mobileSidebarOpen ? 'flex' : 'hidden'
        } w-full shrink-0 flex-col border-b border-border-subtle bg-surface-muted/40 lg:flex lg:w-72 lg:border-b-0 lg:border-r`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border-subtle p-3">
          <Button size="sm" className="w-full justify-center" onClick={handleNewChat}>
            <Icon name="Plus" size={14} />
            <span>Chat Baru</span>
          </Button>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="rounded-md p-1.5 text-text-muted hover:bg-surface-muted lg:hidden"
          >
            <Icon name="X" size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sessions.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-text-muted">
              Belum ada sesi chat. Mulai percakapan baru di samping.
            </p>
          ) : (
            sessions.map((sess) => {
              const active = sess.id === activeSessionId;
              return (
                <div
                  key={sess.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setActiveSessionId(sess.id);
                    setMobileSidebarOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setActiveSessionId(sess.id);
                  }}
                  className={`group flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs cursor-pointer transition-colors ${
                    active
                      ? 'bg-accent/10 text-accent font-semibold border border-accent/30'
                      : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="MessageSquare" size={13} className="shrink-0" />
                    <span className="truncate">{sess.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSession(sess.id, e)}
                    className="opacity-0 group-hover:opacity-100 rounded p-1 text-text-muted hover:text-danger transition-opacity"
                    title="Hapus sesi"
                  >
                    <Icon name="Trash2" size={12} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-border-subtle p-3 space-y-1.5 text-[11px] text-text-muted">
          <div className="flex items-center gap-1.5 font-semibold text-text-secondary">
            <Icon name="ShieldCheck" size={13} className="text-accent" />
            <span>Akses Data RBAC ({adminName})</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {accessibleModules.length > 0 ? (
              accessibleModules.map((mod) => (
                <Badge key={mod} variant="neutral">
                  {mod}
                </Badge>
              ))
            ) : (
              <span>Hanya Chat Umum & FAQ</span>
            )}
          </div>
        </div>
      </aside>

      {/* Area Chat Utama */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Topbar Chat */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5 bg-surface-elevated">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              className="rounded-md border border-border-subtle p-1.5 text-text-secondary hover:bg-surface-muted lg:hidden"
              title="Daftar Sesi"
            >
              <Icon name="Menu" size={15} />
            </button>
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-accent/10 p-1.5 text-accent">
                <Icon name="Bot" size={16} />
              </div>
              <div>
                <h2 className="text-xs font-bold text-text-primary">AI Assistant Workspace</h2>
                <p className="text-[11px] text-text-muted">
                  Dilindungi 6-Layer Security Guard · Multi-Account Failover Aktif
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] text-text-muted hidden sm:inline">Provider:</label>
            <select
              value={preferredProvider}
              onChange={(e) => setPreferredProvider(e.target.value)}
              className="rounded-md border border-border-strong bg-surface-muted/50 px-2.5 py-1 text-xs font-medium text-text-primary focus:border-accent focus:outline-none"
            >
              <option value="auto">Otomatis (Failover Prioritas)</option>
              {enabledProviders.map((p) => (
                <option key={p.id} value={p.provider_code}>
                  {p.display_name} ({p.default_model})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Daftar Pesan */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
          {loadingSession ? (
            <p className="text-center text-xs text-text-muted py-12">Memuat riwayat percakapan...</p>
          ) : messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-8 text-center space-y-5">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-border-subtle bg-surface-muted text-accent">
                <Icon name="Bot" size={24} />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-text-primary">
                  Halo, {adminName}. Ada yang bisa dibantu?
                </h3>
                <p className="text-xs text-text-muted">
                  Tanyakan ringkasan data operasional sesuai hak akses Anda, cari SOP/FAQ internal, atau diskusikan pekerjaan Anda.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-left">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="rounded-lg border border-border-subtle bg-surface-muted/40 p-3 text-xs text-text-secondary hover:border-accent hover:text-text-primary transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isWarn =
                msg.status === 'unauthorized_data' ||
                msg.status === 'security_blocked' ||
                msg.status === 'failed';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] lg:max-w-[76%] rounded-xl px-4 py-3 text-xs leading-relaxed ${
                      isUser
                        ? 'bg-accent text-white'
                        : isWarn
                          ? 'border border-danger/40 bg-danger/5 text-text-primary'
                          : 'border border-border-subtle bg-surface-muted/40 text-text-primary'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <div className="prose prose-xs max-w-none dark:prose-invert break-words">
                        <ReactMarkdown>{msg.content}</ReactMarkdown>
                      </div>
                    )}

                    {!isUser && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-2 text-[10px] text-text-muted">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {msg.provider_code && (
                            <span className="font-mono">
                              {msg.provider_code} · {msg.model_name}
                            </span>
                          )}
                          {Number(msg.total_tokens || 0) > 0 && (
                            <span>· {msg.total_tokens} tok</span>
                          )}
                          {Number(msg.latency_ms || 0) > 0 && (
                            <span>· {msg.latency_ms} ms</span>
                          )}
                          {msg.status === 'failover_recovered' && (
                            <Badge variant="info">Failover</Badge>
                          )}
                          {msg.status === 'unauthorized_data' && (
                            <Badge variant="warning">RBAC Guard</Badge>
                          )}
                          {msg.status === 'security_blocked' && (
                            <Badge variant="danger">Security Guard</Badge>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => copyAnswer(msg.content)}
                          className="inline-flex items-center gap-1 text-text-secondary hover:text-accent"
                        >
                          <Icon name="Copy" size={11} />
                          <span>Salin</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-xl border border-border-subtle bg-surface-muted/40 px-4 py-3 text-xs text-text-muted flex items-center gap-2">
                <Icon name="Activity" size={14} className="animate-pulse text-accent" />
                <span>AI sedang memproses permintaan...</span>
              </div>
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Input Composer */}
        <div className="border-t border-border-subtle bg-surface-elevated p-3">
          <div className="mx-auto max-w-4xl space-y-1.5">
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ketik pertanyaan Anda... (Enter untuk kirim, Shift+Enter untuk baris baru)"
                className="flex-1 resize-none rounded-lg border border-border-strong bg-surface-muted/30 px-3.5 py-2.5 text-xs text-text-primary focus:border-accent focus:outline-none"
                disabled={sending}
              />
              <Button
                type="button"
                onClick={() => handleSend()}
                loading={sending}
                disabled={!input.trim() || sending}
              >
                <Icon name="Send" size={14} />
                <span className="hidden sm:inline">Kirim</span>
              </Button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-text-muted px-1">
              <span>Pertanyaan data internal divalidasi otomatis terhadap RBAC akun Anda.</span>
              <span className={input.length > maxInputChars ? 'text-danger font-semibold' : ''}>
                {input.length} / {maxInputChars} karakter
              </span>
            </div>
          </div>
        </div>
      </div>

      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((p) => ({ ...p, open: false }))}
      />
    </div>
  );
}
