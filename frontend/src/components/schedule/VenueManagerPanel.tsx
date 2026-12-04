import { useState } from 'react';
import { Clock, Edit3, MapPin, Plus, Trash2, Wrench } from 'lucide-react';
import { ConfirmDialog } from '../common/ConfirmDialog';
import type { Venue } from '../../types/scheduling';
import {
  formatTimeInput,
  normalizeTimeString,
  validateVenue,
} from '../../utils/schedulingPreview';

interface VenueManagerPanelProps {
  venues: Venue[];
  onChangeVenues: (nextVenues: Venue[]) => void;
}

interface VenueFormState {
  venueId: string;
  name: string;
  courtNumber: string;
  dailyStartTime: string;
  dailyEndTime: string;
  maintenanceWindows: Array<[string, string]>;
}

function toDatetimeLocalValue(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2})/.exec(iso);
  return m ? m[1].replace(' ', 'T') : '';
}

function fromDatetimeLocalValue(val: string): string {
  if (!val) return '';
  return val.length === 16 ? `${val}:00` : val;
}

function defaultMaintenancePair(): [string, string] {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return [`${y}-${m}-${d}T12:30:00`, `${y}-${m}-${d}T13:30:00`];
}

export function VenueManagerPanel({ venues, onChangeVenues }: VenueManagerPanelProps) {
  const nextAutoId = venues.reduce((max, v) => Math.max(max, v.venueId), 0) + 1;

  const [editingVenueId, setEditingVenueId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<VenueFormState>({
    venueId: String(nextAutoId),
    name: '',
    courtNumber: String(nextAutoId),
    dailyStartTime: '09:00',
    dailyEndTime: '18:00',
    maintenanceWindows: [],
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Venue | null>(null);

  const openAddForm = () => {
    const autoId = venues.reduce((max, v) => Math.max(max, v.venueId), 0) + 1;
    setEditingVenueId(null);
    setForm({
      venueId: String(autoId),
      name: '',
      courtNumber: String(autoId),
      dailyStartTime: '09:00',
      dailyEndTime: '18:00',
      maintenanceWindows: [],
    });
    setErrors([]);
    setFormOpen(true);
  };

  const openEditForm = (venue: Venue) => {
    setEditingVenueId(venue.venueId);
    setForm({
      venueId: String(venue.venueId),
      name: venue.name,
      courtNumber: String(venue.courtNumber),
      dailyStartTime: formatTimeInput(venue.dailyStartTime),
      dailyEndTime: formatTimeInput(venue.dailyEndTime),
      maintenanceWindows: venue.maintenanceWindows.map(([s, e]) => [s, e]),
    });
    setErrors([]);
    setFormOpen(true);
  };

  const handleSaveVenue = () => {
    const parsed: Venue = {
      venueId: Number(form.venueId),
      name: form.name.trim(),
      courtNumber: Number(form.courtNumber),
      dailyStartTime: normalizeTimeString(form.dailyStartTime, '09:00:00'),
      dailyEndTime: normalizeTimeString(form.dailyEndTime, '18:00:00'),
      maintenanceWindows: form.maintenanceWindows.map(([s, e]) => [s, e]),
    };

    const otherVenues =
      editingVenueId === null ? venues : venues.filter((v) => v.venueId !== editingVenueId);
    const validation = validateVenue(parsed, otherVenues);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    if (editingVenueId === null) {
      onChangeVenues([...venues, parsed]);
    } else {
      onChangeVenues(venues.map((v) => (v.venueId === editingVenueId ? parsed : v)));
    }
    setFormOpen(false);
    setEditingVenueId(null);
    setErrors([]);
  };

  const handleAddMaintenance = () => {
    setForm((prev) => ({
      ...prev,
      maintenanceWindows: [...prev.maintenanceWindows, defaultMaintenancePair()],
    }));
  };

  const handleUpdateMaintenance = (index: number, pos: 0 | 1, rawValue: string) => {
    const normalized = fromDatetimeLocalValue(rawValue);
    setForm((prev) => {
      const next = prev.maintenanceWindows.map((win, idx) =>
        idx === index ? (pos === 0 ? [normalized, win[1]] : [win[0], normalized]) as [string, string] : win,
      );
      return { ...prev, maintenanceWindows: next };
    });
  };

  const handleRemoveMaintenance = (index: number) => {
    setForm((prev) => ({
      ...prev,
      maintenanceWindows: prev.maintenanceWindows.filter((_, idx) => idx !== index),
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div>
          <h3 className="text-sm font-semibold text-white">Venues &amp; Courts</h3>
          <p className="text-xs text-slate-400">
            Configure physical courts, pitches, or tables matching{' '}
            <code className="font-mono text-[#00D4FF]">python_engine.scheduling.Venue</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Venue</span>
        </button>
      </div>

      {formOpen && (
        <div className="rounded-2xl border border-[#00D4FF]/40 bg-[#0A1324] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">
              {editingVenueId === null ? 'New Venue / Court' : `Edit Venue #${editingVenueId}`}
            </h4>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          {errors.length > 0 && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
              <ul className="list-disc space-y-1 pl-4">
                {errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block text-xs">
              <span className="text-slate-400">Venue ID</span>
              <input
                type="number"
                min={1}
                value={form.venueId}
                onChange={(e) => setForm((p) => ({ ...p, venueId: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </label>
            <label className="block text-xs lg:col-span-2">
              <span className="text-slate-400">Venue Name</span>
              <input
                type="text"
                placeholder="e.g. Main Arena Court 1"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </label>
            <label className="block text-xs">
              <span className="text-slate-400">Court Number</span>
              <input
                type="number"
                min={1}
                value={form.courtNumber}
                onChange={(e) => setForm((p) => ({ ...p, courtNumber: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs">
                <span className="text-slate-400">Open</span>
                <input
                  type="time"
                  value={form.dailyStartTime}
                  onChange={(e) => setForm((p) => ({ ...p, dailyStartTime: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-2 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-400">Close</span>
                <input
                  type="time"
                  value={form.dailyEndTime}
                  onChange={(e) => setForm((p) => ({ ...p, dailyEndTime: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-2 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#1E293B] pt-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <Wrench className="h-3.5 w-3.5 text-amber-400" />
                <span>Maintenance / Unavailable Windows ({form.maintenanceWindows.length})</span>
              </div>
              <button
                type="button"
                onClick={handleAddMaintenance}
                className="rounded-lg border border-[#1E293B] bg-[#080D18] px-2.5 py-1 text-[11px] font-medium text-[#00D4FF] hover:border-[#00D4FF]/50"
              >
                + Add Window
              </button>
            </div>

            {form.maintenanceWindows.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No maintenance blackouts configured for this venue.
              </p>
            ) : (
              <div className="space-y-2">
                {form.maintenanceWindows.map(([wStart, wEnd], idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-[#1E293B] bg-[#080D18] p-2.5"
                  >
                    <label className="flex-1 text-[11px] text-slate-400">
                      <span>Start</span>
                      <input
                        type="datetime-local"
                        value={toDatetimeLocalValue(wStart)}
                        onChange={(e) => handleUpdateMaintenance(idx, 0, e.target.value)}
                        className="mt-1 w-full rounded border border-[#1E293B] bg-[#0D1424] px-2 py-1 text-xs text-white"
                      />
                    </label>
                    <label className="flex-1 text-[11px] text-slate-400">
                      <span>End</span>
                      <input
                        type="datetime-local"
                        value={toDatetimeLocalValue(wEnd)}
                        onChange={(e) => handleUpdateMaintenance(idx, 1, e.target.value)}
                        className="mt-1 w-full rounded border border-[#1E293B] bg-[#0D1424] px-2 py-1 text-xs text-white"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveMaintenance(idx)}
                      aria-label={`Remove maintenance window ${idx + 1}`}
                      className="mt-4 rounded-lg border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveVenue}
              className="rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950 hover:brightness-110"
            >
              {editingVenueId === null ? 'Create Venue' : 'Save Venue'}
            </button>
          </div>
        </div>
      )}

      {venues.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424]/60 p-8 text-center text-xs text-slate-400">
          No venues configured yet. Add at least one venue/court to schedule matches.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {venues.map((venue) => (
            <div
              key={venue.venueId}
              className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#00D4FF]" />
                    <span className="text-sm font-semibold text-white">{venue.name}</span>
                    <span className="rounded border border-[#1E293B] bg-[#080D18] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      ID #{venue.venueId}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>Court #{venue.courtNumber}</span>
                    <span className="inline-flex items-center gap-1 font-mono text-slate-300">
                      <Clock className="h-3 w-3 text-[#00D4FF]" />
                      {formatTimeInput(venue.dailyStartTime)} – {formatTimeInput(venue.dailyEndTime)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditForm(venue)}
                    aria-label={`Edit venue ${venue.name}`}
                    className="rounded-lg border border-[#1E293B] bg-[#080D18] p-1.5 text-slate-300 hover:border-[#00D4FF]/50 hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(venue)}
                    aria-label={`Delete venue ${venue.name}`}
                    className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-1.5 text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="border-t border-[#1E293B]/80 pt-2.5 text-[11px]">
                <div className="font-medium text-slate-400">
                  Maintenance Windows: {venue.maintenanceWindows.length}
                </div>
                {venue.maintenanceWindows.length > 0 && (
                  <ul className="mt-1 space-y-1 font-mono text-[10px] text-amber-300">
                    {venue.maintenanceWindows.map(([s, e], i) => (
                      <li key={i}>
                        {s.replace('T', ' ').slice(0, 16)} → {e.replace('T', ' ').slice(0, 16)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Venue?"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.name}" (Venue #${deleteTarget.venueId}, Court #${deleteTarget.courtNumber}) from this tournament's scheduling workspace?`
            : ''
        }
        confirmLabel="Delete Venue"
        onConfirm={() => {
          if (deleteTarget) {
            onChangeVenues(venues.filter((v) => v.venueId !== deleteTarget.venueId));
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
