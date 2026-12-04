import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FileUp, Upload, X } from 'lucide-react';
import type { Participant } from '../../types/tournament';
import { parseParticipantsImport } from '../../utils/participantImport';

interface ImportParticipantsModalProps {
  open: boolean;
  existingIds: Set<number>;
  onImport: (participants: Participant[]) => void;
  onClose: () => void;
}

const SAMPLE_CSV = `id,name,type,ranking,rating,memberIds
501,Vikram Rao,PLAYER,1,1820,
502,Karan Mehta,PLAYER,2,1750,
503,Phoenix Squad,TEAM,,,501;502`;

const SAMPLE_JSON = JSON.stringify(
  [
    { id: 601, name: 'Ananya Sen', type: 'PLAYER', ranking: 1, rating: 1920 },
    { id: 602, name: 'Riya Kapoor', type: 'PLAYER', ranking: 2, rating: 1860 },
    { id: 603, name: 'Velocity Club', type: 'TEAM', memberIds: [601, 602] },
  ],
  null,
  2,
);

export function ImportParticipantsModal({
  open,
  existingIds,
  onImport,
  onClose,
}: ImportParticipantsModalProps) {
  const [rawText, setRawText] = useState<string>('');

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseParticipantsImport(rawText, existingIds);
  }, [rawText, existingIds]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (!parsed || parsed.valid.length === 0) return;
    onImport(parsed.valid);
    setRawText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#1E293B] bg-[#0D1424] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#00D4FF]" />
            <h3 id="import-modal-title" className="text-base font-bold text-white">
              Import Participants (CSV / JSON)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]">
                <FileUp className="h-3.5 w-3.5" />
                <span>Upload .csv / .json</span>
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_CSV)}
                className="rounded-lg border border-[#1E293B] bg-[#080D18] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600 hover:text-white"
              >
                Load Sample CSV
              </button>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_JSON)}
                className="rounded-lg border border-[#1E293B] bg-[#080D18] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600 hover:text-white"
              >
                Load Sample JSON
              </button>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Duplicates rejected automatically
            </span>
          </div>

          <div>
            <label htmlFor="import-textarea" className="block text-xs font-medium text-slate-300">
              Paste CSV (<code className="font-mono">id,name,type,ranking,rating,memberIds</code>) or JSON array
            </label>
            <textarea
              id="import-textarea"
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste CSV or JSON participant records here..."
              className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] p-3 font-mono text-xs text-slate-200 placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
            />
          </div>

          {parsed && (
            <div className="space-y-3 rounded-xl border border-[#1E293B] bg-[#080D18] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-slate-400">
                  Detected: <strong className="text-white uppercase">{parsed.formatDetected}</strong>
                </span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {parsed.valid.length} valid
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {parsed.errors.length} error(s)
                  </span>
                </div>
              </div>

              {parsed.errors.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-rose-500/30 bg-rose-950/25 p-2.5 text-[11px] text-rose-200">
                  {parsed.errors.map((err, i) => (
                    <div key={`${err.row}-${i}`}>
                      Row {err.row}: {err.message}
                    </div>
                  ))}
                </div>
              )}

              {parsed.valid.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-2.5 text-[11px] text-emerald-200">
                  {parsed.valid.map((p) => (
                    <div key={p.id} className="font-mono">
                      #{p.id} [{p.type}] {p.name}
                      {p.type === 'PLAYER' ? ` (rank ${p.ranking}, rating ${p.rating})` : ` (members: ${p.memberIds.join(', ') || 'none'})`}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#1E293B] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!parsed || parsed.valid.length === 0}
              onClick={handleConfirmImport}
              className="rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Import {parsed?.valid.length ?? 0} Valid Entrant(s)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
