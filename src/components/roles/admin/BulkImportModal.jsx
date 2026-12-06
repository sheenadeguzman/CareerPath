/**
 * @file BulkImportModal.jsx
 * @description Modal dialog component para sa bulk import ng alumni records gamit ang CSV o JSON files.
 * May kasamang validation engine para i-audit ang data integrity (tulad ng duplicate checks sa DB/sheet, format checks).
 * Nag-ge-generate din ito ng temporary login credentials (temporary password na katugma ng studentId) para sa imported records.
 */

import React, { useState, useRef } from 'react';
import { FileSpreadsheet, Upload, RefreshCw, Check, X, AlertTriangle } from 'lucide-react';
import { BSC_PROGRAMS, DEPARTMENT_TO_PROGRAMS } from '../../../bscData';

/**
 * BulkImportModal Component
 * @param {Object} props
 * @param {Array} props.alumniList - Kasalukuyang roster ng alumni sa database para sa duplicate detection.
 * @param {Object} props.activeUser - Ang active user para sa role validation.
 * @param {Function} props.onImportAlumni - Callback trigger para i-save ang bulk arrays sa database.
 * @param {Function} props.setShowImportModal - State mutator para isara ang modal.
 * @param {Function} props.triggerToast - Trigger para sa pagpapakita ng toast notification.
 */
// Default na CSV template helper text na ipinapakita sa copy-paste box
const SAMPLE_CSV = `studentId,name,email,program,yearGraduated
BSC-2026-101,Ronaldo Vilas,ronaldo.vilas@example.com,Bachelor of Science in Information Technology,2026
BSC-2026-102,Sonia Lara,sonia.lara@example.com,Bachelor of Science in Hospitality Management,2026
BSC-2026-103,Manny Pac,manny.pac@example.com,Bachelor of Science in Agriculture,2026`;

export default function BulkImportModal({ alumniList = [], activeUser, onImportAlumni, setShowImportModal, triggerToast }) {
  // State para pamahalaan ang loading indicator habang isinasagawa ang import
  const [isImporting, setIsImporting] = useState(false);
  // Naglalaman ng mga parsed, formatted, at validated rows para sa table preview
  const [importPreview, setImportPreview] = useState([]);
  // Nag-a-imbak ng error messages na natagpuan habang binabasa o pino-proseso ang file
  const [importError, setImportError] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  // Ref para sa nakatagong file input element
  const fileInputRef = useRef(null);

  const [isDragging, setIsDragging] = useState(false);
  const [pastedText, setPastedText] = useState(SAMPLE_CSV);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      simulateParsing(files[0]);
    }
  };

  const simulateParsing = (file) => {
    handleFileChange({ target: { files: [file] } });
  };

  const parseCSVText = (text) => {
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
    if (lines.length < 2) {
      throw new Error('CSV text has no records.');
    }

    const headers = lines[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
    
    const studentIdIdx = headers.findIndex(h => /student_?id|student|^id$/i.test(h));
    const firstNameIdx = headers.findIndex(h => /first_?name|first/i.test(h));
    const lastNameIdx = headers.findIndex(h => /last_?name|last/i.test(h));
    const nameIdx = headers.findIndex(h => /^name$|full_?name/i.test(h));
    const emailIdx = headers.findIndex(h => /email|mail/i.test(h));
    const programIdx = headers.findIndex(h => /program|course|degree/i.test(h));
    const yearIdx = headers.findIndex(h => /year_?graduated|year|graduated/i.test(h));
    const statusIdx = headers.findIndex(h => /employment_?status|status/i.test(h));

    const missing = [];
    if (studentIdIdx === -1) missing.push('Student ID / Student / ID');
    if (emailIdx === -1) missing.push('Email / Mail');
    if (programIdx === -1) missing.push('Program / Course / Degree');
    if (yearIdx === -1) missing.push('Graduation Year / Year');
    if (nameIdx === -1 && (firstNameIdx === -1 || lastNameIdx === -1)) {
      missing.push('Name (or both First Name and Last Name)');
    }
    if (missing.length > 0) {
      throw new Error(`Invalid CSV mapping. The following required columns are missing: ${missing.join(', ')}`);
    }

    const formatted = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = [];
      let current = '';
      let inQuotes = false;
      const line = lines[i];
      
      for (let cidx = 0; cidx < line.length; cidx++) {
        const char = line[cidx];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          cols.push(current.trim().replace(/^["']|["']$/g, ''));
          current = '';
        } else {
          current += char;
        }
      }
      cols.push(current.trim().replace(/^["']|["']$/g, ''));

      if (cols.length > 0 && cols[0] !== '') {
        const rowStudentId = studentIdIdx !== -1 && cols[studentIdIdx] ? cols[studentIdIdx] : `BSC-2026-${120 + i}`;
        
        const rowName = nameIdx !== -1 && cols[nameIdx] ? cols[nameIdx] : '';
        let rowFirst = firstNameIdx !== -1 && cols[firstNameIdx] ? cols[firstNameIdx] : '';
        let rowLast = lastNameIdx !== -1 && cols[lastNameIdx] ? cols[lastNameIdx] : '';

        if (rowName && !rowFirst && !rowLast) {
          const parts = rowName.trim().split(/\s+/);
          rowFirst = parts[0] || 'First';
          rowLast = parts.slice(1).join(' ') || 'Last';
        } else {
          if (!rowFirst) rowFirst = 'First';
          if (!rowLast) rowLast = 'Last';
        }

        const rowEmail = emailIdx !== -1 && cols[emailIdx] ? cols[emailIdx] : `${rowStudentId.toLowerCase()}@gmail.com`;
        const rowProg = programIdx !== -1 && cols[programIdx] ? cols[programIdx] : 'Bachelor of Science in Information Technology';
        const officialProg = getBSCProgram(rowProg) || rowProg;
        const rowYear = yearIdx !== -1 && cols[yearIdx] ? parseInt(cols[yearIdx]) || 2026 : 2026;
        const rowStatus = statusIdx !== -1 && cols[statusIdx] ? cols[statusIdx] : 'No Response';

        formatted.push({
          studentId: rowStudentId.trim(),
          firstName: rowFirst.trim(),
          lastName: rowLast.trim(),
          email: rowEmail.trim(),
          program: officialProg.trim(),
          yearGraduated: rowYear,
          employmentStatus: rowStatus.trim()
        });
      }
    }
    return formatted;
  };

  const handlePasteSubmit = async (e) => {
    e.preventDefault();
    setIsImporting(true);
    setImportError('');
    setImportPreview([]);

    setTimeout(async () => {
      try {
        const textToParse = pastedText.trim() || SAMPLE_CSV;
        const formatted = parseCSVText(textToParse);

        const dummyValidated = formatted.map((row, idx) => ({
          ...row,
          alerts: validateRow(row, idx, formatted, alumniList, activeUser)
        }));

        setImportPreview(dummyValidated);
      } catch (err) {
        setImportError(err.message || 'CSV Text parse failed.');
      } finally {
        setIsImporting(false);
      }
    }, 500);
  };

  /**
   * Helper to resolve standard program names for BSC programs.
   */
  const getBSCProgram = (progStr) => {
    if (!progStr) return null;
    const clean = progStr.trim().toLowerCase();
    
    // Exact or contains match in BSC_PROGRAMS
    const directMatch = BSC_PROGRAMS.find(p => 
      clean.includes(p.toLowerCase()) || p.toLowerCase().includes(clean)
    );
    if (directMatch) return directMatch;

    // Abbreviation/shortcut match
    if (/bsit|info.*tech|information.*technology/i.test(clean)) {
      return 'Bachelor of Science in Information Technology';
    }
    if (/bshtm|htm|hospitality|tourism/i.test(clean)) {
      return 'Bachelor of Science in Hospitality and Tourism Management';
    }
    if (/industrial/i.test(clean)) {
      return 'Bachelor of Science in Industrial Technology';
    }
    if (/agriculture|bsa/i.test(clean)) {
      return 'Bachelor of Science in Agriculture';
    }
    if (/beed|elementary/i.test(clean)) {
      return 'Bachelor of Elementary Education';
    }
    if (/bsed|secondary/i.test(clean)) {
      return 'Bachelor of Secondary Education';
    }
    return null;
  };

  /**
   * Nagpapatunay sa isang parsed row base sa syntax rules at records sa existing database.
   * @param {Object} row - Ang data ng row na naglalaman ng mga detalye ng mag-aaral.
   * @param {number} index - Index ng row sa loob ng parsed list.
   * @param {Array} listSoFar - Buong array ng parsed rows mula sa kasalukuyang file.
   * @param {Array} existingAlumni - Kasalukuyang records sa database.
   * @param {Object} user - Ang active user para sa role validation.
   * @returns {Array} Listahan ng mga alert na may error/warning types at kaukulang mensahe.
   */
  const validateRow = (row, index, listSoFar, existingAlumni, user) => {
    const alerts = [];
    
    // 1. Email format check gamit ang standard email regex
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!row.email || !emailRegex.test(row.email)) {
      alerts.push({ type: 'error', message: 'Invalid email address format' });
    }
    
    // 2. Duplicate Student ID check sa loob mismo ng uploaded sheet
    const duplicateInSheet = listSoFar.some((item, idx) => item.studentId.trim().toLowerCase() === row.studentId.trim().toLowerCase() && idx !== index);
    if (duplicateInSheet) {
      alerts.push({ type: 'error', message: 'Duplicate Student ID in this sheet' });
    }
    
    // 3. Duplicate Student ID check laban sa main database ng system
    const duplicateInDb = existingAlumni.some(al => al.studentId.trim().toLowerCase() === row.studentId.trim().toLowerCase());
    if (duplicateInDb) {
      alerts.push({ type: 'error', message: 'Student ID already exists in database' });
    }

    // 4. Duplicate Email check laban sa database (tinuturing na warning imbes na critical error)
    const emailInDb = existingAlumni.some(al => al.email.trim().toLowerCase() === row.email.trim().toLowerCase());
    if (emailInDb) {
      alerts.push({ type: 'warning', message: 'Email address already exists in database' });
    }

    // 5. Degree program validation laban sa mga pre-defined allowed lists ng BSC
    const isProgramValid = BSC_PROGRAMS.some(allowed => 
      row.program && (
        row.program.trim().toLowerCase().startsWith(allowed.toLowerCase()) ||
        row.program.trim().toLowerCase().includes(allowed.toLowerCase()) ||
        allowed.toLowerCase().includes(row.program.trim().toLowerCase())
      )
    );
    if (!isProgramValid) {
      alerts.push({ type: 'error', message: `Program is not offered by Batanes State College (BSC)` });
    }

    // 6. Chairperson department verification
    if (user?.role === 'Department Chairperson' && user?.program) {
      const chairProg = user.program;
      const normalizedAl = (row.program || '').toLowerCase();
      const normalizedChair = chairProg.toLowerCase();
      
      let matchesChair = false;
      if (normalizedAl === normalizedChair || normalizedAl.includes(normalizedChair) || normalizedChair.includes(normalizedAl)) {
        matchesChair = true;
      } else {
        const allowed = DEPARTMENT_TO_PROGRAMS[chairProg] || [];
        matchesChair = allowed.some(allowedProg => {
          const normalizedAllowed = allowedProg.toLowerCase();
          return normalizedAl.includes(normalizedAllowed) || normalizedAllowed.includes(normalizedAl);
        });
      }

      if (!matchesChair) {
        alerts.push({ type: 'error', message: `Program does not belong to your department (${chairProg})` });
      }
    }

    return alerts;
  };

  /**
   * Event handler para sa mga file upload. Inaalam ang file format (.json o .csv),
   * binabasa ang content nang asynchronous, pino-proseso ang records, at ina-update ang preview list.
   * @param {Event} e - Input change event
   */
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImportPreview([]);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result;
        
        let formatted = [];

        // Sumusuporta sa parehong JSON at CSV files
        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed)) {
            if (parsed.length > 0) {
              const firstItem = parsed[0];
              const hasId = firstItem.studentId !== undefined || firstItem.student_id !== undefined || firstItem.id !== undefined || firstItem.studentNumber !== undefined;
              const hasEmail = firstItem.email !== undefined || firstItem.emailAddress !== undefined || firstItem.email_address !== undefined;
              const hasProgram = firstItem.program !== undefined || firstItem.degree !== undefined || firstItem.course !== undefined;
              const hasYear = firstItem.yearGraduated !== undefined || firstItem.year_graduated !== undefined || firstItem.graduated !== undefined || firstItem.year !== undefined;
              const hasName = firstItem.name !== undefined || firstItem.fullName !== undefined || firstItem.full_name !== undefined ||
                ((firstItem.firstName !== undefined || firstItem.first_name !== undefined) && (firstItem.lastName !== undefined || firstItem.last_name !== undefined));

              const missingJson = [];
              if (!hasId) missingJson.push('studentId / student_id / id');
              if (!hasEmail) missingJson.push('email / emailAddress');
              if (!hasProgram) missingJson.push('program / degree / course');
              if (!hasYear) missingJson.push('yearGraduated / graduated / year');
              if (!hasName) missingJson.push('name / fullName / (firstName + lastName)');

              if (missingJson.length > 0) {
                throw new Error(`Invalid JSON schema. The first record is missing required keys: ${missingJson.join(', ')}`);
              }
            }
            // Ina-map ang mga JSON property sa mga standard field ng database
            formatted = parsed.map((item, idx) => {
              const studentId = item.studentId || item.student_id || `BSC-2026-${120 + idx}`;
              const fullNameVal = item.name || item.fullName || item.full_name || '';
              let first = item.firstName || item.first_name || '';
              let last = item.lastName || item.last_name || '';
              
              if (fullNameVal && !first && !last) {
                const parts = fullNameVal.trim().split(/\s+/);
                first = parts[0] || 'First';
                last = parts.slice(1).join(' ') || 'Last';
              } else {
                if (!first) first = 'First';
                if (!last) last = 'Last';
              }

              return {
                studentId,
                firstName: first,
                lastName: last,
                email: item.email || `${studentId.toLowerCase()}@gmail.com`,
                program: getBSCProgram(item.program || item.degree || 'Bachelor of Science in Information Technology') || (item.program || item.degree || 'Bachelor of Science in Information Technology').trim(),
                yearGraduated: parseInt(item.yearGraduated || item.graduated || item.year) || 2026,
                employmentStatus: item.employmentStatus || item.status || 'No Response'
              };
            });
          } else {
            throw new Error('Selected JSON is not lists/array format []');
          }
        } else {
          formatted = parseCSVText(text);
        }

        // Pinapatakbo ang integrity validation rules para sa lahat ng loaded records
        const validatedRows = formatted.map((row, idx) => ({
          ...row,
          alerts: validateRow(row, idx, formatted, alumniList, activeUser)
        }));

        setImportPreview(validatedRows);

      } catch (err) {
        console.error(err);
        setImportError(err?.message || 'Error occurred while loading/parsing the selected file.');
      }
    };
    reader.readAsText(file);
  };

  /**
   * Sine-save ang validated list ng alumni sa database.
   * Humihinto agad kung may mga hindi pa nareresolbang critical errors.
   */
  const hasErrors = importPreview.some(row => (row.alerts || []).some(a => a.type === 'error'));
  const errorCount = importPreview.reduce((acc, row) => acc + (row.alerts || []).filter(a => a.type === 'error').length, 0);
  const warningCount = importPreview.reduce((acc, row) => acc + (row.alerts || []).filter(a => a.type === 'warning').length, 0);

  const filteredPreview = importPreview.filter(row => {
    const nameStr = `${row.firstName} ${row.lastName}`.toLowerCase();
    const matchesSearch = nameStr.includes(searchFilter.toLowerCase()) ||
                          row.studentId.toLowerCase().includes(searchFilter.toLowerCase());
    
    const rowAlerts = row.alerts || [];
    const hasRowErrors = rowAlerts.some(a => a.type === 'error');
    const hasRowWarnings = rowAlerts.some(a => a.type === 'warning');
    
    let matchesStatus = true;
    if (statusFilter === 'Errors') {
      matchesStatus = hasRowErrors;
    } else if (statusFilter === 'Warnings') {
      matchesStatus = hasRowWarnings;
    } else if (statusFilter === 'Clean') {
      matchesStatus = !hasRowErrors && !hasRowWarnings;
    }
    
    return matchesSearch && matchesStatus;
  });

  const validRows = importPreview.filter(row => !(row.alerts || []).some(a => a.type === 'error'));

  const executeBulkImport = async () => {
    if (validRows.length === 0 || !onImportAlumni) return;

    setIsImporting(true);
    try {
      // Tinatanggal ang temporary UI alerts field bago ipadala ang payload sa API
      const rowsToImport = validRows.map(({ alerts, ...rest }) => rest);
      await onImportAlumni(rowsToImport);
      
      const skippedCount = importPreview.length - validRows.length;
      if (skippedCount > 0) {
        triggerToast(`SUCCESS! Batch imported ${validRows.length} alumni profiles. Skipped ${skippedCount} invalid records.`);
      } else {
        triggerToast(`SUCCESS! Batch imported ${validRows.length} alumni profiles. Initial temporal accounts have been activated.`);
      }
      setShowImportModal(false);
      setImportPreview([]);
      setSearchFilter('');
      setStatusFilter('All');
    } catch (err) {
      alert('Error saving imported records. Please re-check the formatting.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2.5 sm:p-4 animate-fade-in font-sans">
      <div className="bg-white w-full max-w-3xl max-h-[90dvh] shadow-2xl rounded-2xl overflow-hidden flex flex-col border border-slate-100 relative">
        
        {/* FIXED MODAL HEADER - Header ng modal na nakapako sa itaas */}
        <div className="sticky top-0 bg-white border-b border-slate-150 px-6 py-4 flex items-center justify-between z-10 no-print-resume">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#cca43b]" />
            <div>
              <h2 className="text-sm font-extrabold text-[#7c191e] uppercase tracking-wide">Import Alumni Roster with Integrity Validator</h2>
              <span className="block text-[10px] text-slate-400 font-bold mt-0.5">Bulk-register student credentials with automatic duplicate checks and email validation</span>
            </div>
          </div>
          <button 
            onClick={() => {
              setShowImportModal(false);
              setImportPreview([]);
              setImportError('');
            }}
            className="p-1.5 hover:bg-slate-100 text-slate-500 rounded-lg transition"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SCROLLABLE MODAL BODY - Katawan ng modal na pwedeng i-scroll */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs font-semibold">
          {/* Explanatory Banner (Mga detalye tungkol sa security at credentials) */}
          <div className="bg-[#7c191e]/5 border-2 border-[#7c191e]/15 text-slate-800 p-4 rounded-xl space-y-1.5">
            <span className="font-extrabold uppercase tracking-wider text-[#7c191e] block">⚠️ Security &amp; Credentials Notice</span>
            <p className="leading-relaxed font-semibold">
              Each successfully imported graduate will be issued a temporal account. Their initial temporary login password will automatically be set to <code>bsc123</code>. They will be forced to configure their security credentials on their very first portal entrance.
            </p>
          </div>

          {/* Upload and Paste inputs rendered when preview roster is empty */}
          {importPreview.length === 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Drag and Drop File Upload */}
              <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-150 space-y-3 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-[#7c191e] uppercase tracking-wider block">Excel / CSV File Upload</span>
                
                <div 
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`h-40 border-2 border-dashed rounded-xl flex flex-col items-center justify-center p-4 text-center cursor-pointer transition ${
                    isDragging ? 'bg-[#7c191e]/10 border-[#7c191e]' : 'bg-white border-slate-200 hover:bg-slate-100/50'
                  }`}
                >
                  <input 
                    type="file" 
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept=".csv,.json"
                    className="hidden" 
                  />
                  <Upload className="w-6 h-6 text-slate-400 mx-auto animate-bounce" />
                  <span className="block text-slate-700 font-extrabold text-[10px] mt-1">Click to browse or drop file here</span>
                  <span className="block text-[9px] text-slate-400 mt-0.5">Supports .CSV and .JSON rosters</span>
                </div>
              </div>

              {/* Raw CSV Text Paste Section */}
              <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-150 space-y-3 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-[#7c191e] uppercase tracking-wider block">Raw Text CSV Simulation Input</span>
                  <span className="block text-[9px] text-slate-400 mt-0.5">Paste CSV text rows directly below:</span>
                </div>

                <div className="space-y-2">
                  <textarea
                    rows={4}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder="studentId,name,email,program,yearGraduated..."
                    className="w-full p-2 bg-white border border-slate-250 rounded-lg text-[9px] font-mono text-slate-700 focus:outline-none focus:border-[#7c191e] resize-none"
                  />

                  <button
                    onClick={handlePasteSubmit}
                    disabled={isImporting}
                    className="w-full py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-[9px] rounded-lg transition uppercase flex items-center justify-center gap-1 cursor-pointer"
                  >
                    Parse CSV Text Rows
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* Mensahe ng Error (Error Notification) */}
          {importError && (
            <div className="p-3 bg-rose-50 text-rose-700 border border-rose-100 rounded-lg font-bold">
              {importError}
            </div>
          )}

          {/* Gabay sa inaasahang Format ng Template */}
          {importPreview.length === 0 && (
            <div className="space-y-2.5 bg-slate-50 p-4 rounded-xl border border-slate-150">
              <span className="font-bold text-slate-650 block uppercase tracking-wider text-[10px]">Expected Column Fields (CSV Header):</span>
              <code className="block bg-white p-2.5 rounded border border-slate-200 text-slate-505 font-mono text-[10px] break-all select-all">
                studentId,name,email,program,yearGraduated
              </code>
              
              <div className="pt-2 flex justify-between items-center text-[10px] text-slate-400">
                <span>💡 Tip: Click below to load specimen data to preview immediately!</span>
                <button
                  type="button"
                  onClick={() => {
                    const dummy = [
                      { studentId: 'BSC-2026-191', firstName: 'Juan', lastName: 'Dela Cruz', email: 'juan.delacruz@gmail.com', program: 'Bachelor of Science in Information Technology', yearGraduated: 2026 },
                      { studentId: 'BSC-2026-192', firstName: 'Patricia', lastName: 'Castillo', email: 'p.castillo@gmail.com', program: 'Bachelor of Science in Hospitality and Tourism Management', yearGraduated: 2026 },
                      { studentId: 'BSC-2026-193', firstName: 'Kiko', lastName: 'Basco', email: 'kiko.basco@gmail.com', program: 'Bachelor of Science in Agriculture', yearGraduated: 2026 },
                      { studentId: 'BSC-2026-101', firstName: 'Duplicate', lastName: 'User', email: 'duplicate@gmail.com', program: 'Bachelor of Science in Information Technology', yearGraduated: 2026 } // duplicate SID database demo
                    ];
                    // Nagdaragdag ng mga validation sa specimen data
                    const dummyValidated = dummy.map((row, idx) => ({
                      ...row,
                      alerts: validateRow(row, idx, dummy, alumniList, activeUser)
                    }));
                    setImportPreview(dummyValidated);
                  }}
                  className="text-[#7c191e] hover:underline font-bold cursor-pointer"
                >
                  Load specimen data
                </button>
              </div>
            </div>
          )}

          {/* Live Table Preview at Validation Indicators */}
          {importPreview.length > 0 && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-650 block uppercase tracking-wider">
                  📋 Roster Preview ({importPreview.length} records):
                </span>
                
                <div className="flex gap-2">
                  {errorCount > 0 && (
                    <span className="bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
                      <AlertTriangle className="w-3 h-3 text-rose-600" /> {errorCount} Critical Errors
                    </span>
                  )}
                  {warningCount > 0 && (
                    <span className="bg-amber-100 text-amber-805 border border-amber-200 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-amber-605" /> {warningCount} Warnings
                    </span>
                  )}
                  {errorCount === 0 && warningCount === 0 && (
                    <span className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      ✔️ All Records Valid
                    </span>
                  )}

                  <button
                    onClick={() => {
                      setImportPreview([]);
                      setSearchFilter('');
                      setStatusFilter('All');
                    }}
                    className="text-rose-650 hover:underline text-[10px] font-bold ml-2 cursor-pointer"
                  >
                    Clear roster
                  </button>
                </div>
              </div>

              {/* Filtering Controls */}
              <div className="flex flex-col sm:flex-row gap-2 border-b border-slate-150 pb-3">
                <input
                  type="text"
                  placeholder="Filter preview by name or Student ID..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-semibold focus:outline-none focus:border-[#7c191e]"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-semibold cursor-pointer focus:outline-none"
                >
                  <option value="All">All Statuses ({importPreview.length})</option>
                  <option value="Errors">With Critical Errors ({errorCount})</option>
                  <option value="Warnings">With Warnings ({warningCount})</option>
                  <option value="Clean">Clean / Valid Only ({importPreview.length - errorCount - warningCount})</option>
                </select>
              </div>

              <div className="border border-slate-150 rounded-lg overflow-auto bg-white max-h-[220px]">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 font-bold text-slate-400 uppercase tracking-widest text-[9px]">
                      <th className="p-2.5 pl-4">Student ID / Name</th>
                      <th className="p-2.5">Email Address</th>
                      <th className="p-2.5">Degree Program</th>
                      <th className="p-2.5">Validation Audit</th>
                      <th className="p-2.5 pr-4 text-right">Grad Year</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-semibold text-slate-650">
                    {filteredPreview.length > 0 ? (
                      filteredPreview.map((row, rIdx) => {
                        const rowErrors = (row.alerts || []).filter(a => a.type === 'error');
                        const hasRowErrors = rowErrors.length > 0;
                        
                        return (
                          <tr key={rIdx} className={`hover:bg-slate-50/50 ${hasRowErrors ? 'bg-rose-50/20' : ''}`}>
                            <td className="p-2.5 pl-4">
                              <span className="block text-slate-800 font-extrabold">{row.firstName} {row.lastName}</span>
                              <span className="block text-[9px] text-[#7c191e] font-mono">{row.studentId}</span>
                            </td>
                            <td className="p-2.5 font-medium truncate max-w-[140px]" title={row.email}>{row.email}</td>
                            <td className="p-2.5 font-medium break-all">{row.program}</td>
                            <td className="p-2.5">
                              {row.alerts && row.alerts.length > 0 ? (
                                <div className="space-y-0.5">
                                  {row.alerts.map((alert, aIdx) => (
                                    <span 
                                      key={aIdx} 
                                      className={`block text-[9px] px-1.5 py-0.5 rounded font-extrabold leading-tight ${
                                        alert.type === 'error' 
                                          ? 'bg-rose-50 border border-rose-100 text-rose-700' 
                                          : 'bg-amber-50 border border-amber-100 text-amber-700'
                                      }`}
                                    >
                                      {alert.message}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-emerald-700 text-[10px] font-bold">✔️ Clean</span>
                              )}
                            </td>
                            <td className="p-2.5 pr-4 text-right font-extrabold text-slate-800">{row.yearGraduated}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan="5" className="p-8 text-center text-slate-400 font-semibold">
                          No records match the current filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
 
        {/* FIXED MODAL FOOTER - Footer ng modal na nakapako sa ibaba */}
        <div className="sticky bottom-0 bg-slate-50 border-t border-slate-100 px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 z-10 no-print-resume">
          <div className="text-[10px] text-slate-400 font-bold max-w-sm">
            {hasErrors && (
              <span className="text-amber-650 flex items-center gap-1 font-extrabold">
                ⚠️ Note: {errorCount} records with critical errors will be filtered out and skipped.
              </span>
            )}
          </div>
          
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setShowImportModal(false);
                setImportPreview([]);
                setImportError('');
              }}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-350 text-slate-700 font-bold rounded-lg transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importPreview.length === 0 || isImporting || validRows.length === 0}
              onClick={executeBulkImport}
              className={`px-4 py-2 text-white font-extrabold rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer ${
                importPreview.length === 0 || validRows.length === 0
                  ? 'bg-slate-300 cursor-not-allowed text-slate-400' 
                  : 'bg-[#7c191e] hover:bg-[#7c191e]/90 text-white shadow-md'
              }`}
            >
              {isImporting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Processing Credentials...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" /> Import {validRows.length} Valid Rows
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
