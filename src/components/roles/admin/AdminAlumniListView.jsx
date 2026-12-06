/**
 * @file AdminAlumniListView.jsx
 * @description Nag-re-render ng search, filter, at table lists para sa lahat ng registered alumni.
 * Nag-o-offer ng quick action triggers para sa manu-manong registration, bulk file imports, nudge emails,
 * pagsusuri ng detalye ng profile, at limitadong pagbura ng profile.
 */

import React, { useState } from 'react';
import { Search, Eye, Upload, Download, PlusCircle, GraduationCap, Trash2, X, Printer, FileText, ChevronDown, FileSpreadsheet, AlertTriangle, CheckSquare, Mail } from 'lucide-react';
import { BSC_PROGRAMS, DEPARTMENT_TO_PROGRAMS, BSC_DEPARTMENTS } from '../../../bscData';
import { exportToPDF } from '../../../utils/pdfExport';
import { calculateProfileCompleteness } from '../../../utils/tracerCompleteness';

const isAlumnusInDepartment = (al, dept) => {
  if (!al || dept === 'All') return true;
  if (al.department) {
    const normDept = dept.toLowerCase();
    const normAlDept = al.department.toLowerCase();
    if (normAlDept === normDept || normAlDept.includes(normDept) || normDept.includes(normAlDept)) {
      return true;
    }
  }
  if (!al.program) return false;
  const normProg = al.program.toLowerCase();
  const normTargetDept = dept.toLowerCase();
  if (normProg === normTargetDept || normProg.includes(normTargetDept) || normTargetDept.includes(normProg)) {
    return true;
  }
  const allowed = DEPARTMENT_TO_PROGRAMS[dept] || [];
  return allowed.some(p => {
    const normAllowed = p.toLowerCase();
    return normProg.includes(normAllowed) || normAllowed.includes(normProg);
  });
};

export default function AdminAlumniListView({ 
  alumniList, 
  activeUser, 
  onTriggerEmail, 
  setViewingAlumni, 
  setShowImportModal, 
  setIsAddingAlumnus,
  onDeleteAlumni,
  onDeleteMultipleAlumni
}) {
  const isChairperson = activeUser.role === 'Department Chairperson';
  const chairProg = activeUser.program || '';

  // Mga lokal na state para sa pagsala (filter) ng mga alumni records
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedProgram, setSelectedProgram] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');

  const graduationYears = Array.from(new Set(alumniList.filter(a => a.yearGraduated).map(a => a.yearGraduated.toString()))).sort();

  const effectiveDepartment = isChairperson ? chairProg : selectedDepartment;
  const availablePrograms = effectiveDepartment === 'All'
    ? BSC_PROGRAMS
    : (DEPARTMENT_TO_PROGRAMS[effectiveDepartment] || BSC_PROGRAMS);

  const handleDepartmentChange = (dept) => {
    setSelectedDepartment(dept);
    if (dept !== 'All') {
      const allowed = DEPARTMENT_TO_PROGRAMS[dept] || [];
      if (selectedProgram !== 'All' && !allowed.includes(selectedProgram)) {
        setSelectedProgram('All');
      }
    }
  };

  // State para sa multi-select at bulk delete
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  // Karapatang magbura ng profile (Admin, Super Admin, o Department Chairperson)
  const canDelete = Boolean(onDeleteAlumni && (activeUser.role === 'Administrator' || activeUser.role === 'Super Admin' || activeUser.role === 'Department Chairperson'));

  // State pointer para sa alumnus na kukumpirmahin ang pagbura sa modal
  const [deletingAlumni, setDeletingAlumni] = useState(null);

  // State para sa custom export selection dropdown menu
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);

  // Helper function para sa pag-export ng directory patungong CSV
  const handleExportCSV = () => {
    let csvHeader = 'No.,Student_ID,Name,Program,Year_Graduated,Email,Phone,Employment_Status,Job_Title,Employer\n';
    let csvContent = filteredAlumni.map((a, idx) => {
      return `${idx + 1},"${a.studentId}","${a.name}","${a.program}","${a.yearGraduated}","${a.email || ''}","${a.phone || ''}","${a.employmentStatus || 'No Response'}","${a.jobTitle || ''}","${a.employerName || ''}"`;
    }).join('\n');

    const blob = new Blob([csvHeader + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const activeDeptName = isChairperson ? chairProg : selectedDepartment;
    const deptSlug = activeDeptName === 'All' ? 'All_Depts' : activeDeptName.replace(/[^a-zA-Z0-9]/g, '_');
    link.setAttribute('download', `BSC_Graduates_Directory_${deptSlug}_${selectedYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Logic para sa pagsala (filtering) ng alumni registries base sa search criteria
  const filteredAlumni = alumniList.filter(al => {
    if (!al.program) return false;
    const matchesSearch = al.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          al.studentId.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesProgram = selectedProgram === 'All' || 
                           al.program.toLowerCase() === selectedProgram.toLowerCase() ||
                           al.program.toLowerCase().includes(selectedProgram.toLowerCase()) ||
                           selectedProgram.toLowerCase().includes(al.program.toLowerCase());
    const progress = calculateProfileCompleteness(al);
    const isCompleted = progress >= 100;
    const isAnswered = progress > 0 && progress < 100;
    const isNotAnswered = progress === 0;

    const matchesStatus = selectedStatus === 'All' || 
                          (selectedStatus === 'Completed' && isCompleted) ||
                          (selectedStatus === 'Answered' && isAnswered) ||
                          (selectedStatus === 'Not Yet Answered' && isNotAnswered) ||
                          (al.employmentStatus === selectedStatus);
    
    // Pagsuri sa role ng Chairperson: limitahan ang pagtingin sa mga graduate lang ng kaniyang program/department
    if (isChairperson && !isAlumnusInDepartment(al, chairProg)) {
      return false;
    }

    // Department filter para sa Admin
    if (!isChairperson && !isAlumnusInDepartment(al, selectedDepartment)) {
      return false;
    }

    // Class Year filter
    const matchesYear = selectedYear === 'All' || (al.yearGraduated && al.yearGraduated.toString() === selectedYear);

    return matchesSearch && matchesProgram && matchesStatus && matchesYear;
  });

  // Helper properties para sa multi-select selection state
  const isAllSelected = filteredAlumni.length > 0 && filteredAlumni.every(al => selectedStudentIds.includes(al.studentId));
  const isPartiallySelected = selectedStudentIds.length > 0 && !isAllSelected;

  const handleSelectAll = () => {
    if (isAllSelected) {
      const currentFilteredIds = new Set(filteredAlumni.map(a => a.studentId));
      setSelectedStudentIds(prev => prev.filter(id => !currentFilteredIds.has(id)));
    } else {
      const combined = new Set([...selectedStudentIds, ...filteredAlumni.map(a => a.studentId)]);
      setSelectedStudentIds(Array.from(combined));
    }
  };

  const handleToggleSelect = (studentId) => {
    setSelectedStudentIds(prev => 
      prev.includes(studentId) 
        ? prev.filter(id => id !== studentId) 
        : [...prev, studentId]
    );
  };

  // Kumuha ng mga detalye ng alumni na kasalukuyang naka-select para sa modal preview
  const selectedAlumniDetails = alumniList.filter(al => selectedStudentIds.includes(al.studentId));

  return (
    <div className="space-y-6 font-sans">
      
      {/* Bar para sa mga Filter Controls sa Itaas */}
      <div className="bg-white p-5 rounded-xl shadow-xs border border-slate-100 space-y-4 font-sans no-print">
        {/* Top Row: Search bar and Action Buttons */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Input box para sa paghahanap (search) */}
          <div className="relative w-full flex-1 lg:max-w-lg">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              id="search-alumni"
              type="text"
              placeholder="Search graduate's name, student ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg pl-9 pr-3 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#7c191e] transition-colors shadow-3xs"
            />
          </div>

          {/* Quick action buttons block */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Print button accessible to all (Admin, Super Admin, Chairperson) */}
            <button
              onClick={() => window.print()}
              className="h-9 px-3.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-extrabold text-xs rounded-lg transition inline-flex items-center gap-1.5 uppercase shrink-0 cursor-pointer shadow-3xs"
            >
              <Printer className="w-4 h-4 text-[#7c191e]" /> Print
            </button>

            {/* Export Dropdown */}
            <div className="relative shrink-0">
              <button
                onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
                className="h-9 px-3.5 bg-[#7c191e] hover:bg-[#7c191e]/90 text-white font-extrabold text-xs rounded-lg transition inline-flex items-center gap-1.5 uppercase shadow-3xs cursor-pointer select-none"
              >
                <Download className="w-4 h-4" /> Export <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${exportDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {exportDropdownOpen && (
                <>
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setExportDropdownOpen(false)}
                  />
                  <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-lg shadow-lg z-20 py-1 animate-fade-in text-slate-750 text-xs font-extrabold font-sans">
                    <button
                      onClick={() => {
                        setExportDropdownOpen(false);
                        handleExportCSV();
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center gap-2 transition cursor-pointer text-slate-700 text-xs font-bold"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Export as CSV
                    </button>

                    <button
                      onClick={() => {
                        setExportDropdownOpen(false);
                        const activeDeptName = isChairperson ? chairProg : selectedDepartment;
                        const deptSlug = activeDeptName === 'All' ? 'All_Depts' : activeDeptName.replace(/[^a-zA-Z0-9]/g, '_');
                        exportToPDF('main-content-stage', `BSC_Graduates_Directory_${deptSlug}_${selectedYear}.pdf`);
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center gap-2 transition cursor-pointer text-slate-700 text-xs font-bold"
                    >
                      <FileText className="w-4 h-4 text-rose-600" /> Export as PDF
                    </button>
                  </div>
                </>
              )}
            </div>
            
            {(activeUser.role === 'Administrator' || activeUser.role === 'Super Admin') && (
              <>
                {/* Pag-import ng listahan (roster) */}
                <button
                  id="btn-import-alumni-opener"
                  onClick={() => setShowImportModal(true)}
                  className="h-9 px-3.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs rounded-lg transition inline-flex items-center gap-1.5 uppercase shrink-0 cursor-pointer shadow-3xs"
                  title="Bulk register from CSV/Excel rosters"
                >
                  <Upload className="w-4 h-4" /> Import CSV
                </button>
                
                {/* Manu-manong pagrehistro ng record */}
                <button
                  id="btn-add-alumnus"
                  onClick={() => setIsAddingAlumnus(true)}
                  className="h-9 px-3.5 bg-[#7c191e] hover:bg-[#7c191e]/90 text-white font-extrabold text-xs rounded-lg transition inline-flex items-center gap-1.5 uppercase shrink-0 cursor-pointer shadow-3xs"
                >
                  <PlusCircle className="w-4 h-4" /> Register Graduate
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bottom Row: Uniform Grid of Filter Dropdowns */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${!isChairperson ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3 pt-3.5 border-t border-slate-100`}>
          {/* Dropdown menu para sa Department (Admin only) */}
          {!isChairperson && (
            <div className="flex flex-col gap-1">
              <label htmlFor="filter-department" className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Department
              </label>
              <select
                id="filter-department"
                value={selectedDepartment}
                onChange={(e) => handleDepartmentChange(e.target.value)}
                className="w-full h-9 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg px-2.5 text-xs font-bold text-slate-700 cursor-pointer focus:outline-none focus:border-[#7c191e] truncate transition-colors shadow-3xs"
                title={selectedDepartment}
              >
                <option value="All">All Departments</option>
                {BSC_DEPARTMENTS.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          )}

          {/* Dropdown menu para sa Class Year */}
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-year" className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Class Year
            </label>
            <select
              id="filter-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full h-9 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg px-2.5 text-xs font-bold text-slate-700 cursor-pointer focus:outline-none focus:border-[#7c191e] truncate transition-colors shadow-3xs"
            >
              <option value="All">All Years</option>
              {graduationYears.map(yr => (
                <option key={yr} value={yr}>Class of {yr}</option>
              ))}
            </select>
          </div>

          {/* Dropdown menu para sa tinapos na program */}
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-program" className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Program Specialization
            </label>
            <select
              id="filter-program"
              value={isChairperson ? (chairProg || 'BS Information Technology') : selectedProgram}
              onChange={(e) => setSelectedProgram(e.target.value)}
              disabled={isChairperson}
              className="w-full h-9 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg px-2.5 text-xs font-bold text-slate-700 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:border-[#7c191e] truncate transition-colors shadow-3xs"
              title={selectedProgram}
            >
              {isChairperson ? (
                <option value={chairProg}>{chairProg}</option>
              ) : (
                <>
                  <option value="All">All Programs</option>
                  {availablePrograms.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </>
              )}
            </select>
          </div>

          {/* Dropdown menu para sa tracer employment status */}
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-status" className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Employment Status
            </label>
            <select
              id="filter-status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full h-9 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg px-2.5 text-xs font-bold text-slate-700 cursor-pointer focus:outline-none focus:border-[#7c191e] truncate transition-colors shadow-3xs"
            >
              <option value="All">All Statuses</option>
              <option value="Completed">Completed (100%)</option>
              <option value="Answered">Answered (In Progress)</option>
              <option value="Not Yet Answered">Not Yet Answered</option>
              <option value="Employed">Employed</option>
              <option value="Unemployed">Unemployed</option>
              <option value="Freelance">Freelance</option>
              <option value="Self-Employed">Self-Employed</option>
              <option value="Further Studies">Further Studies</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bar kapag may mga napiling Alumni para sa Bulk Actions */}
      {canDelete && selectedStudentIds.length > 0 && (
        <div className="bg-rose-50/90 border border-rose-200 p-3.5 px-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-fade-in no-print">
          <div className="flex items-center gap-2.5">
            <span className="bg-rose-600 text-white text-xs font-black px-2.5 py-0.5 rounded-full shadow-3xs">
              {selectedStudentIds.length}
            </span>
            <span className="text-xs font-bold text-rose-950">
              {selectedStudentIds.length === 1 ? 'alumnus selected' : 'Alumni selected'}
            </span>
            <button
              type="button"
              onClick={() => setSelectedStudentIds([])}
              className="text-xs text-rose-700 hover:text-rose-900 font-bold underline ml-2 cursor-pointer"
            >
              Deselect All
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBulkDeleteModal(true)}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-lg transition inline-flex items-center gap-1.5 uppercase shadow-xs cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> Delete Selected ({selectedStudentIds.length})
            </button>
          </div>
        </div>
      )}

      {/* Table para sa listahan ng mga Alumni (Roster Registry Table) */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-100 overflow-hidden font-sans">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-wrap justify-between items-center gap-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Showing {filteredAlumni.length} alumni
          </span>
          {selectedStudentIds.length > 0 && (
            <span className="text-xs font-extrabold text-rose-700">
              {selectedStudentIds.length} selected
            </span>
          )}
        </div>
        
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-400 capitalize tracking-wider bg-slate-100/50">
                {canDelete && (
                  <th className="p-3.5 pl-6 w-10 text-center">
                    <input 
                      type="checkbox"
                      checked={isAllSelected}
                      ref={el => { if (el) el.indeterminate = isPartiallySelected; }}
                      onChange={handleSelectAll}
                      title={isAllSelected ? "Deselect all" : "Select all"}
                      className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer accent-rose-600"
                    />
                  </th>
                )}
                <th className={`p-3.5 ${!canDelete ? 'pl-6' : ''}`}>Student ID / Name</th>
                <th className="p-3.5">Degree Program</th>
                <th className="p-3.5">Grad Year</th>
                <th className="p-3.5">Employment Status</th>
                <th className="p-3.5">Progress</th>
                <th className="p-3.5 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
              {filteredAlumni.map((al) => {
                const isSelected = selectedStudentIds.includes(al.studentId);
                return (
                  <tr 
                    key={al.studentId} 
                    className={`transition ${isSelected ? 'bg-rose-50/40' : 'hover:bg-slate-50/50'}`}
                  >
                    {canDelete && (
                      <td className="p-3.5 pl-6 w-10 text-center" onClick={(e) => e.stopPropagation()}>
                        <input 
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(al.studentId)}
                          title={`Select ${al.name}`}
                          className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer accent-rose-600"
                        />
                      </td>
                    )}
                    <td className={`p-3.5 ${!canDelete ? 'pl-6' : ''}`}>
                    <div className="flex items-center gap-3">
                      {al.avatar ? (
                        <img 
                          src={al.avatar} 
                          alt="Avatar" 
                          className="w-8 h-8 rounded-full object-cover shrink-0" 
                        />
                      ) : (
                        <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center text-xs text-[#1e4620] font-bold uppercase">
                          {al.firstName.charAt(0)}{al.lastName.charAt(0)}
                        </div>
                      )}
                      <div>
                        <span className="block font-bold text-slate-800">{al.name}</span>
                        <span className="block text-[10px] text-slate-400 font-mono select-all">{al.studentId}</span>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5 truncate max-w-[200px]" title={al.program}>{al.program}</td>
                  <td className="p-3.5 font-bold text-slate-600">{al.yearGraduated}</td>
                  <td className="p-3.5">
                    {(() => {
                      const prog = calculateProfileCompleteness(al);
                      const isUnanswered = prog === 0 || !al.hasLoggedIn || al.employmentStatus === 'No Response' || al.employmentStatus === 'Not Yet Answered';
                      if (isUnanswered) {
                        return <span className="px-2 py-0.5 bg-slate-100 text-slate-500 border border-slate-200 rounded-full font-bold text-[10px] uppercase">Not Yet Answered</span>;
                      }
                      if (al.employmentStatus === 'Employed') {
                        return <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-full font-bold text-[10px] uppercase">Employed</span>;
                      }
                      if (al.employmentStatus === 'Self-Employed') {
                        return <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-200 rounded-full font-bold text-[10px] uppercase">Self-Employed</span>;
                      }
                      if (al.employmentStatus === 'Freelance') {
                        return <span className="px-2 py-0.5 bg-violet-100 text-violet-800 border border-violet-200 rounded-full font-bold text-[10px] uppercase">Freelance</span>;
                      }
                      if (al.employmentStatus === 'Further Studies') {
                        return <span className="px-2 py-0.5 bg-blue-100 text-blue-800 border border-blue-200 rounded-full font-bold text-[10px] uppercase">Further Studies</span>;
                      }
                      if (al.employmentStatus === 'Unemployed') {
                        return <span className="px-2 py-0.5 bg-rose-100 text-rose-850 border border-rose-200 rounded-full font-bold text-[10px] uppercase">Unemployed</span>;
                      }
                      return <span className="px-2 py-0.5 bg-slate-100 text-slate-500 border border-slate-200 rounded-full font-bold text-[10px] uppercase">Not Yet Answered</span>;
                    })()}
                  </td>
                  <td className="p-3.5">
                    {(() => {
                      const prog = calculateProfileCompleteness(al);
                      return (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[10px]">{prog}%</span>
                            <div className="w-16 h-2 bg-slate-105 rounded-full overflow-hidden inline-block shrink-0 border border-slate-200/50">
                              <div 
                                className={`h-full rounded-full transition-all duration-500 ${
                                  prog >= 100 
                                    ? 'bg-emerald-600' 
                                    : prog > 0 
                                      ? 'bg-amber-500' 
                                      : 'bg-slate-300'
                                }`} 
                                style={{ width: `${prog}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            {prog >= 100 ? (
                              <span className="inline-block text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200 uppercase">
                                Completed
                              </span>
                            ) : prog > 0 ? (
                              <span className="inline-block text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200 uppercase">
                                Answered
                              </span>
                            ) : (
                              <span className="inline-block text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200 uppercase">
                                Not Yet Answered
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="p-3.5 pr-6 text-right">
                    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                    {/* Nagpapadala ng mabilis na email paalala kung hindi pa 100% ang profile completion */}
                    {calculateProfileCompleteness(al) < 100 && onTriggerEmail && (
                      <button
                        onClick={() => onTriggerEmail(al.studentId)}
                        className="p-1 px-2.5 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 rounded text-[10px] font-bold transition inline-flex items-center gap-1 cursor-pointer"
                        title="Send email reminder to complete profile"
                      >
                        <Mail className="w-3 h-3" /> Send Reminder
                      </button>
                    )}
                    
                    {/* Trigger button para sa detalye ng modal */}
                    <button
                      onClick={() => setViewingAlumni(al)}
                      className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition inline-flex items-center justify-center opacity-90 cursor-pointer"
                      title="View all variables details"
                      aria-label={`View ${al.name}`}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    
                    {/* Button para sa limitadong pagbura ng profile */}
                    {onDeleteAlumni && (activeUser.role === 'Administrator' || activeUser.role === 'Super Admin' || activeUser.role === 'Department Chairperson') && (
                      <button
                        onClick={() => setDeletingAlumni(al)}
                        className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition inline-flex items-center justify-center opacity-90 cursor-pointer"
                        title="Delete alumnus profile"
                        aria-label={`Delete ${al.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    </div>
                  </td>
                </tr>
              );
            })}
            </tbody>
          </table>

          {filteredAlumni.length === 0 && (
            <div className="text-center py-12 text-slate-400 font-medium text-xs">
              No matching alumni profiles found matching current trace query.
            </div>
          )}
        </div>
      </div>

      {/* Modal dialog para sa kumpirmasyon ng pagbura ng ISANG alumnus */}
      {deletingAlumni && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 font-sans animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden transform scale-100 transition-all duration-300">
            
            {/* Header ng Modal */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-rose-50/40">
              <div className="flex items-center gap-2.5 text-rose-700">
                <Trash2 className="w-5 h-5" />
                <h3 className="text-xs font-black uppercase tracking-wider">Confirm Deletion</h3>
              </div>
              <button 
                onClick={() => setDeletingAlumni(null)}
                className="text-slate-400 hover:text-slate-650 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Katawan ng Modal (Modal Body) */}
            <div className="p-5 space-y-4">
              <div className="text-xs font-medium text-slate-650 leading-relaxed space-y-2.5">
                <p>
                  You are about to permanently delete the alumnus profile of <span className="font-extrabold text-slate-800">{deletingAlumni.name}</span> (ID: <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded font-bold text-slate-700">{deletingAlumni.studentId}</span>).
                </p>
                <p className="text-[10px] text-rose-705 font-bold bg-rose-50 p-3 rounded-xl border border-rose-100/70">
                  ⚠️ WARNING: This will also delete their login credentials. This action is irreversible.
                </p>
              </div>
            </div>

            {/* Footer para sa mga Aksyon ng Modal */}
            <div className="p-5 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingAlumni(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-705 font-extrabold text-xs rounded-lg uppercase tracking-wide transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteAlumni(deletingAlumni.studentId);
                  setDeletingAlumni(null);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-lg uppercase tracking-wide transition cursor-pointer"
              >
                Permanently Delete
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Modal dialog para sa kumpirmasyon ng MARAMIHANG pagbura (Bulk Deletion Modal) */}
      {showBulkDeleteModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 font-sans animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden transform scale-100 transition-all duration-300">
            
            {/* Header ng Modal */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-rose-50/60">
              <div className="flex items-center gap-2.5 text-rose-700">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <h3 className="text-xs font-black uppercase tracking-wider">Confirm Bulk Deletion</h3>
              </div>
              <button 
                onClick={() => !isBulkDeleting && setShowBulkDeleteModal(false)}
                disabled={isBulkDeleting}
                className="text-slate-400 hover:text-slate-650 transition cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Katawan ng Modal (Modal Body) */}
            <div className="p-5 space-y-4">
              <div className="text-xs font-medium text-slate-650 leading-relaxed space-y-3">
                <p>
                  You are about to permanently delete <span className="font-extrabold text-rose-700 text-sm">{selectedStudentIds.length}</span> selected alumni profiles simultaneously.
                </p>

                {/* Listahan ng mga buburahing alumni */}
                <div className="max-h-40 overflow-y-auto bg-slate-50 rounded-xl p-3 border border-slate-200/80 space-y-1.5 divide-y divide-slate-100">
                  {selectedAlumniDetails.map(al => (
                    <div key={al.studentId} className="pt-1.5 first:pt-0 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-800 truncate mr-2">{al.name}</span>
                      <span className="font-mono text-[10px] bg-slate-200/70 text-slate-600 px-1.5 py-0.5 rounded font-bold shrink-0">{al.studentId}</span>
                    </div>
                  ))}
                </div>

                <div className="text-[11px] text-rose-800 font-bold bg-rose-50 p-3 rounded-xl border border-rose-200/70 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    CRITICAL WARNING: This action is irreversible. All login accounts, profiles, and associated records for these {selectedStudentIds.length} alumni will be permanently removed.
                  </span>
                </div>
              </div>
            </div>

            {/* Footer para sa mga Aksyon ng Modal */}
            <div className="p-5 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setShowBulkDeleteModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-705 font-extrabold text-xs rounded-lg uppercase tracking-wide transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={async () => {
                  setIsBulkDeleting(true);
                  try {
                    let success = false;
                    if (onDeleteMultipleAlumni) {
                      success = await onDeleteMultipleAlumni(selectedStudentIds);
                    } else if (onDeleteAlumni) {
                      for (const id of selectedStudentIds) {
                        await onDeleteAlumni(id);
                      }
                      success = true;
                    }
                    if (success !== false) {
                      setSelectedStudentIds([]);
                      setShowBulkDeleteModal(false);
                    }
                  } catch (e) {
                    console.error('Bulk deletion failed:', e);
                  } finally {
                    setIsBulkDeleting(false);
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-lg uppercase tracking-wide transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {isBulkDeleting ? 'Deleting...' : `Delete All (${selectedStudentIds.length})`}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
