import { useState, type FormEvent } from 'react';
import { Check, Loader2, Send, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api';
import type {
  HelperBotMessage,
  HelperBotProposal,
  MonitoringOverview,
  ProjectRecord,
} from '../lib/types';
import { WORLD_IMAGES, WorldImage } from './WorldAssets';

const QUICK_PROMPTS = [
  'Explain my server health in plain English',
  'How do I point my own domain to NAO ONE?',
  'Which framework should I pick for a simple portfolio?',
  'How do I safely restore an earlier app version?',
];

export function HelperBotView({
  projects,
  monitoring,
  onApproveProposal,
}: {
  projects: ProjectRecord[];
  monitoring: MonitoringOverview | null;
  onApproveProposal: (project: ProjectRecord | null, proposal: HelperBotProposal) => void;
}) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approvedIds, setApprovedIds] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<HelperBotMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hi! I am your NAO ONE Helper Bot. Pick a project above if you want me to look at its setup, or ask me anything about publishing, errors, domains, or server health.',
      createdAt: new Date().toISOString(),
    },
  ]);

  const selectedProject = projects.find((p) => p.id === selectedProjectId) || null;

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setError(null);
    const userMsg: HelperBotMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      let recentLogs: string[] = [];
      if (selectedProject) {
        try {
          const logRes = await api.getProjectLogs(selectedProject.slug);
          recentLogs = logRes.jobs[0]?.logs || [];
        } catch {
          recentLogs = [];
        }
      }
      const res = await api.askHelperBot(trimmed, {
        projectName: selectedProject?.name,
        framework: selectedProject?.framework,
        status: selectedProject?.status,
        recentLogs: recentLogs.slice(-12),
        healthSummary: monitoring
          ? `${monitoring.healthLabel} — CPU ${monitoring.cpuPercent}%, RAM ${monitoring.memoryPercent}%, ${monitoring.liveHostedCount} live static apps`
          : undefined,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          proposal: res.proposal || null,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Helper Bot could not respond right now.');
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="space-y-6">
      <section className="world-panel flex flex-col items-start justify-between gap-4 rounded-2xl p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <WorldImage
            src={WORLD_IMAGES.mascot}
            alt="Helper Bot pixel mascot"
            className="h-16 w-16 shrink-0 rounded-xl border border-[#DFD8C8] bg-[#F4F1EA]"
          />
          <div>
            <p className="text-xs font-semibold text-[#0D8078]">Helper Bot · Operations Guide</p>
            <h1 className="text-2xl font-bold tracking-tight">Ask for plain-English help</h1>
            <p className="mt-0.5 text-xs text-[#5C6474]">
              Helper Bot never deletes projects, exposes secrets, or modifies servers without your approval.
            </p>
          </div>
        </div>

        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          aria-label="Context project"
          className="w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-xs font-medium sm:w-56"
        >
          <option value="">General platform help</option>
          {projects
            .filter((p) => p.status !== 'archived')
            .map((p) => (
              <option key={p.id} value={p.id}>
                Context: {p.name}
              </option>
            ))}
        </select>
      </section>

      <div className="world-panel flex flex-col rounded-xl overflow-hidden">
        <div className="max-h-[460px] flex-1 space-y-4 overflow-y-auto p-6">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#1D5BD6] text-white'
                    : 'border border-[#DFD8C8] bg-[#FAF8F3] text-[#1E2430]'
                }`}
              >
                {m.content}
              </div>

              {m.proposal && m.proposal.requiresApproval && (
                <div className="mt-2 w-full max-w-[85%] rounded-xl border border-[#C96A08]/40 bg-[#FDF2E4] p-4">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#964E04]" />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-[#964E04]">
                        Approval Required · {m.proposal.title}
                      </div>
                      <p className="mt-1 text-xs text-[#1E2430]">{m.proposal.summary}</p>
                      {m.proposal.details && (
                        <p className="mt-1 text-[11px] text-[#5C6474]">{m.proposal.details}</p>
                      )}
                      {approvedIds[m.id] ? (
                        <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E633D]">
                          <Check className="h-3.5 w-3.5" />
                          <span>Opened for your review</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setApprovedIds((prev) => ({ ...prev, [m.id]: true }));
                            onApproveProposal(selectedProject, m.proposal!);
                          }}
                          className="world-btn-primary mt-3 rounded-lg px-3 py-1.5 text-xs font-semibold"
                        >
                          Review & Continue
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#5C6474]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0D8078]" />
              <span>Helper Bot is thinking...</span>
            </div>
          )}
        </div>

        <div className="border-t border-[#EBE6DA] bg-[#FAF8F3] p-4 space-y-3">
          {error && (
            <div role="alert" className="rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 px-3 py-2 text-xs text-[#8E1B1B]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(q)}
                className="rounded-lg border border-[#DFD8C8] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#5C6474] hover:border-[#0D8078] hover:text-[#1E2430]"
              >
                {q}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about logs, domains, frameworks, or health..."
              aria-label="Message Helper Bot"
              className="flex-1 rounded-lg border border-[#DFD8C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#1D5BD6] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
