import React, { useEffect, useState } from 'react';
import { X, Search, Eye, CheckCircle2, Clock, AlertCircle, GraduationCap, ArrowUpRight, Mail, Loader2 } from 'lucide-react';
import AlumniProfileModal from '../AlumniProfileModal';
import { calculateProfileCompleteness } from '../../../utils/tracerCompleteness';

const TONE_STYLES = {
  emerald: {
    icon: CheckCircle2,
    iconBox: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    bar: 'bg-emerald-600'
  },
  amber: {
    icon: Clock,
    iconBox: 'bg-amber-50 text-amber-600 border-amber-200',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    bar: 'bg-amber-500'
  },
  slate: {
    icon: AlertCircle,
    iconBox: 'bg-slate-100 text-slate-600 border-slate-200',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    bar: 'bg-slate-400'
  }
};

export default function CohortAlumniModal({ cohort, onClose, onOpenDirectory, onTriggerEmail }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAlumni, setSelectedAlumni] = useState(null);
  const [sendingIds, setSendingIds] = useState({});

  useEffect(() => {
    setSearchQuery('');
    setSelectedAlumni(null);
    setSendingIds({});
  }, [cohort]);

  useEffect(() => {
    if (!cohort) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !selectedAlumni) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cohort, selectedAlumni, onClose]);

  if (!cohort) return null;

  const tone = TONE_STYLES[cohort.tone] || TONE_STYLES.slate;
  const HeaderIcon = tone.icon;
  const sourceList = cohort.alumniList || [];

  const q = searchQuery.trim().toLowerCase();
  const filteredList = q
    ? sourceList.filter((al) =>
        (al.name || '').toLowerCase().includes(q) ||
        (al.studentId || '').toLowerCase().includes(q) ||
        (al.program || '').toLowerCase().includes(q) ||
        (al.email || '').toLowerCase().includes(q)
      )
    : sourceList;

  const getStatusLabel = (al, progress) => {
    if (progress === 0 || !al.hasLoggedIn || !al.employmentStatus || al.employmentStatus === 'No Response' || al.employmentStatus === 'Not Yet Answered') {
      return 'Not Yet Answered';
    }
    return al.employmentStatus;
  };

  const handleSendReminder = async (e, al) => {
    e.stopPropagation();
    if (!onTriggerEmail || sendingIds[al.studentId]) return;
    setSendingIds((prev) => ({ ...prev, [al.studentId]: true }));
    try {
      await onTriggerEmail(al.studentId);
    } finally {
      setSendingIds((prev) => {
        const next = { ...prev };
        delete next[al.studentId];
        return next;
      });
    }
  };

  const renderActionButtons = (al, progress) => {
    const isSending = Boolean(sendingIds[al.studentId]);
    return (
      <div className="inline-flex items-center justify-end gap-1.5">
        {progress < 100 && onTriggerEmail && (
          <button
            type="button"
            disabled={isSending}
            onClick={(e) => handleSendReminder(e, al)}
            title="Send email reminder to complete profile"
            aria-label={`Send reminder to ${al.name}`}
            className="px-2.5 py-1.5 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 disabled:opacity-60 rounded-lg text-[10px] font-bold transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            {isSending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mail className="w-3 h-3" />}
            {isSending ? 'Sending...' : 'Send Reminder'}
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedAlumni(al);
          }}
          title="View profile"
          aria-label={`View ${al.name}`}
          className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-[#7c191e] hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <Eye className="w-4 h-4" />
        </button>
      </div>
    );
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 font-sans"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={cohort.title}
          className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0 bg-slate-50/70">
            <div className="flex items-start gap-3 min-w-0">
              <div className={`p-2.5 rounded-xl border shrink-0 ${tone.iconBox}`}>
                <HeaderIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-800 truncate">
                    {cohort.title}
                  </h2>
                  <span className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${tone.badge}`}>
                    {sourceList.length} {sourceList.length === 1 ? 'grad' : 'grads'}
                  </span>
                </div>
                {cohort.subtitle && (
                  <p className="text-xs text-slate-500 mt-0.5 truncate">{cohort.subtitle}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search toolbar */}
          <div className="px-4 sm:px-6 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 bg-white">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, Student ID, program, or email..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7c191e]/20 focus:border-[#7c191e]/40 text-slate-700"
              />
            </div>
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">
              Showing {filteredList.length} of {sourceList.length}
            </span>
          </div>

          {/* Content list */}
          <div className="flex-1 overflow-y-auto min-h-0">
            {filteredList.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2">
                <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-slate-700">
                  {sourceList.length === 0
                    ? 'No alumni currently fall under this status.'
                    : 'No matching alumni found for your search.'}
                </p>
                <p className="text-xs text-slate-500">
                  {sourceList.length === 0
                    ? 'Check your department or batch year filters, or view another status card.'
                    : 'Try clearing or adjusting your search keyword.'}
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card Layout */}
                <div className="sm:hidden divide-y divide-slate-100">
                  {filteredList.map((al) => {
                    const progress = calculateProfileCompleteness(al);
                    const statusLabel = getStatusLabel(al, progress);
                    return (
                      <div
                        key={al.studentId}
                        onClick={() => setSelectedAlumni(al)}
                        className="p-4 hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-800 truncate">{al.name}</p>
                            <p className="text-[11px] font-mono text-slate-500">{al.studentId}</p>
                          </div>
                          {renderActionButtons(al, progress)}
                        </div>
                        <p className="text-xs text-slate-600">
                          {al.program || 'Unassigned Program'} · Class of {al.yearGraduated || 'N/A'}
                        </p>
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden max-w-[120px]">
                              <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${progress}%` }} />
                            </div>
                            <span className="text-[11px] font-bold text-slate-600">{progress}%</span>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                            {statusLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table Layout */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-500 uppercase tracking-wider z-10">
                      <tr>
                        <th className="py-2.5 px-4">Student ID</th>
                        <th className="py-2.5 px-4">Name</th>
                        <th className="py-2.5 px-4">Program &amp; Batch</th>
                        <th className="py-2.5 px-4">Progress</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredList.map((al) => {
                        const progress = calculateProfileCompleteness(al);
                        const statusLabel = getStatusLabel(al, progress);
                        return (
                          <tr
                            key={al.studentId}
                            onClick={() => setSelectedAlumni(al)}
                            className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                          >
                            <td className="py-3 px-4 font-mono font-semibold text-slate-600 whitespace-nowrap">
                              {al.studentId}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-800">{al.name}</div>
                              {al.email && <div className="text-[11px] text-slate-400 truncate max-w-[200px]">{al.email}</div>}
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              <div className="line-clamp-1">{al.program || '—'}</div>
                              <div className="text-[11px] text-slate-400">Class of {al.yearGraduated || 'N/A'}</div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${progress}%` }} />
                                </div>
                                <span className="font-bold text-slate-700 text-[11px]">{progress}%</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-600 border border-slate-200">
                                {statusLabel}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {renderActionButtons(al, progress)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <p className="text-[11px] text-slate-500">
              Click any alumnus row to view full profile details.
            </p>
            <div className="flex items-center gap-2 ml-auto">
              {onOpenDirectory && (
                <button
                  type="button"
                  onClick={onOpenDirectory}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-[#7c191e] bg-[#7c191e]/10 hover:bg-[#7c191e]/15 transition-colors cursor-pointer"
                >
                  Open Alumni Profiles
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 text-white hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {selectedAlumni && (
        <AlumniProfileModal
          alumni={selectedAlumni}
          onClose={() => setSelectedAlumni(null)}
        />
      )}
    </>
  );
}
