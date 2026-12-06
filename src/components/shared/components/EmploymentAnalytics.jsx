import React, { useState, useMemo } from 'react';
import {
  Briefcase,
  TrendingUp,
  Clock,
  PhilippinePeso,
  Award,
  Building,
  GraduationCap
} from 'lucide-react';
import { BSC_PROGRAMS } from '../../../bscData';
import { calculateProfileCompleteness } from '../../../utils/tracerCompleteness';

export default function EmploymentAnalytics({ filteredAlumni = [] }) {
  const [selectedMajorFilter, setSelectedMajorFilter] = useState('All');
  const [viewMode, setViewMode] = useState('byMajor');
  const totalInScope = filteredAlumni.length;
  const respondingInScope = filteredAlumni.filter(a => calculateProfileCompleteness(a) > 0 || (a.hasLoggedIn && a.employmentStatus && a.employmentStatus !== 'No Response'));
  const totalRegisteredCount = filteredAlumni.filter(a => calculateProfileCompleteness(a) >= 100).length;

  // Employed base sets
  const employedList = respondingInScope.filter(a =>
    ['Employed', 'Freelance', 'Self-Employed'].includes(a.employmentStatus)
  );
  const employedCount = employedList.length;

  // Employment placement rate calculation
  const employmentRate = totalInScope > 0
    ? Math.round((employedCount / totalInScope) * 100)
    : 0;

  // Average Monthly Income ng mga employed (gumagamit ng tinantyang numerical average base sa bracket string)
  const getSalaryNumeric = (bracket) => {
    if (bracket === '10,000 - 20,000') return 15000;
    if (bracket === '20,001 - 30,000') return 25000;
    if (bracket === '30,001 - 40,000') return 35000;
    if (bracket === 'Above 40,000') return 45000;
    return 0;
  };
  const validSalaries = employedList.map(a => getSalaryNumeric(a.monthlyIncome)).filter(val => val > 0);
  const averageSalaryNumeric = validSalaries.length > 0
    ? Math.round(validSalaries.reduce((acc, curr) => acc + curr, 0) / validSalaries.length)
    : 0;

  const unregisteredCount = totalInScope - totalRegisteredCount;

  // Time to First Job representation (mga nakahanap ng trabaho sa loob ng 6 na buwan)
  const fastLandingCount = employedList.filter(a =>
    a.timeToFirstJob === 'Immediate' || a.timeToFirstJob === '1 to 6 months'
  ).length;
  const fastLandingPct = totalInScope > 0
    ? Math.round((fastLandingCount / totalInScope) * 100)
    : 0;

  // Course Relatedness distribution
  const courseAlignedCount = employedList.filter(a => a.jobRelatedToCourse === 'Yes').length;
  const courseAlignedPart = employedList.filter(a => a.jobRelatedToCourse === 'Partially').length;
  const courseAlignedNo = employedList.filter(a => a.jobRelatedToCourse === 'No').length;
  const alignedPct = totalInScope > 0
    ? Math.round((courseAlignedCount / totalInScope) * 100)
    : 0;
  const courseUnresponsiveCount = totalInScope - (courseAlignedCount + courseAlignedPart + courseAlignedNo);
  const courseUnregisteredPct = totalInScope > 0 ? Math.round((courseUnresponsiveCount / totalInScope) * 100) : 0;

  // Status distributions
  const fullTimeCount = employedList.filter(a => a.employmentStatus === 'Employed').length;
  const freelanceCount = employedList.filter(a => a.employmentStatus === 'Freelance').length;
  const selfCount = employedList.filter(a => a.employmentStatus === 'Self-Employed').length;
  const studyCount = respondingInScope.filter(a => a.employmentStatus === 'Further Studies').length;
  const unemployedCount = respondingInScope.filter(a => a.employmentStatus === 'Unemployed').length;
  const noResponseStatusCount = filteredAlumni.filter(a =>
    !['Employed', 'Freelance', 'Self-Employed', 'Further Studies', 'Unemployed'].includes(a.employmentStatus)
  ).length;

  // Salary brackets distributions
  const salaryBrackets = {
    'Under 10,000': employedList.filter(a => a.monthlyIncome === 'Under 10,000').length,
    '10,000 - 20,000': employedList.filter(a => a.monthlyIncome === '10,000 - 20,000').length,
    '20,001 - 30,000': employedList.filter(a => a.monthlyIncome === '20,001 - 30,000').length,
    '30,001 - 40,000': employedList.filter(a => a.monthlyIncome === '30,001 - 40,000').length,
    'Above 40,000': employedList.filter(a => a.monthlyIncome === 'Above 40,000').length,
  };
  const salUnresponsiveCount = totalInScope - (
    salaryBrackets['Under 10,000'] +
    salaryBrackets['10,000 - 20,000'] +
    salaryBrackets['20,001 - 30,000'] +
    salaryBrackets['30,001 - 40,000'] +
    salaryBrackets['Above 40,000']
  );
  const salUnregisteredPct = totalInScope > 0 ? Math.round((salUnresponsiveCount / totalInScope) * 100) : 0;

  // Industry distributions
  const industryCounts = {
    'Information Technology': employedList.filter(a => a.jobIndustry === 'Information Technology').length,
    'Education / Academia': employedList.filter(a => a.jobIndustry === 'Education / Academia').length,
    'Agriculture / Forestry / Fisheries': employedList.filter(a => a.jobIndustry === 'Agriculture / Forestry / Fisheries').length,
    'Hospitality / Tourism / Food Service': employedList.filter(a => a.jobIndustry === 'Hospitality / Tourism / Food Service').length,
    'Government / Public Administration': employedList.filter(a => a.jobIndustry === 'Government / Public Administration').length,
    'Business / Finance / Administration': employedList.filter(a => a.jobIndustry === 'Business / Finance / Administration').length,
    'Healthcare / Medical': employedList.filter(a => a.jobIndustry === 'Healthcare / Medical').length,
    'Engineering / Construction': employedList.filter(a => a.jobIndustry === 'Engineering / Construction').length,
    'Others': employedList.filter(a => a.jobIndustry === 'Others' || (!a.jobIndustry && ['Employed', 'Freelance', 'Self-Employed'].includes(a.employmentStatus))).length,
  };

  const industryDistribution = Object.entries(industryCounts)
    .map(([industry, count]) => ({ industry, count }))
    .concat(unregisteredCount > 0 ? [{ industry: 'Not Yet Completed / No Response', count: unregisteredCount }] : [])
    .sort((a, b) => b.count - a.count);

  // Group alumni by Major / Program for per-major field of employment analytics
  const uniqueMajors = useMemo(() => {
    const set = new Set();
    filteredAlumni.forEach(a => {
      const prog = (a.program || '').trim() || 'Unspecified Program';
      set.add(prog);
    });
    return Array.from(set).sort((a, b) => {
      const idxA = BSC_PROGRAMS.indexOf(a);
      const idxB = BSC_PROGRAMS.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [filteredAlumni]);

  const majorAnalytics = useMemo(() => {
    return uniqueMajors.map(majorName => {
      const batch = filteredAlumni.filter(a => ((a.program || '').trim() || 'Unspecified Program') === majorName);
      const total = batch.length;
      const responding = batch.filter(a => (a.profileCompleteness || 0) > 0 || (a.hasLoggedIn && a.employmentStatus && a.employmentStatus !== 'No Response'));
      const employed = responding.filter(a =>
        ['Employed', 'Freelance', 'Self-Employed'].includes(a.employmentStatus)
      );
      const employedCount = employed.length;
      const placementRate = total > 0 ? Math.round((employedCount / total) * 100) : 0;
      const notAnsweredCount = batch.filter(a => !a.profileCompleteness || a.profileCompleteness === 0).length;
      const unemployedCount = responding.filter(a => a.employmentStatus === 'Unemployed').length;
      const furtherStudiesCount = responding.filter(a => a.employmentStatus === 'Further Studies').length;
      const noResponseCount = notAnsweredCount;

      // Group employed by jobIndustry
      const industryMap = {};
      employed.forEach(a => {
        const ind = a.jobIndustry?.trim() || 'Others';
        industryMap[ind] = (industryMap[ind] || 0) + 1;
      });

      const industries = Object.entries(industryMap)
        .map(([industry, count]) => ({
          industry,
          count,
          pct: total > 0 ? Math.round((count / total) * 100) : 0
        }))
        .sort((a, b) => b.count - a.count);

      const nonEmployedBreakdown = [
        ...(unemployedCount > 0 ? [{ label: 'Unemployed', count: unemployedCount, pct: Math.round((unemployedCount / total) * 100) }] : []),
        ...(furtherStudiesCount > 0 ? [{ label: 'Further Studies', count: furtherStudiesCount, pct: Math.round((furtherStudiesCount / total) * 100) }] : []),
        ...(noResponseCount > 0 ? [{ label: 'No Status Response', count: noResponseCount, pct: Math.round((noResponseCount / total) * 100) }] : []),
        ...(unregisteredCount > 0 ? [{ label: 'Not Yet Completed', count: unregisteredCount, pct: Math.round((unregisteredCount / total) * 100) }] : [])
      ];

      return {
        majorName,
        total,
        employedCount,
        placementRate,
        industries,
        nonEmployedBreakdown
      };
    });
  }, [uniqueMajors, filteredAlumni]);

  const displayedMajors = selectedMajorFilter === 'All'
    ? majorAnalytics
    : majorAnalytics.filter(m => m.majorName === selectedMajorFilter);

  return (
    <div className="space-y-6">
      {/* 3. KPI Statistics Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Employment Rate */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 flex items-center justify-between shadow-xs">
          <div className="space-y-1">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Placement Rate</span>
            <div className="text-2xl font-extrabold text-[#7c191e]">{employmentRate}%</div>
            <span className="text-[9px] font-bold text-slate-400 block mt-0.5">
              {employedCount} out of {totalInScope} total {totalInScope <= 1 ? 'grad' : 'grads'}
            </span>
          </div>
          <div className="p-3 bg-[#7c191e]/10 text-[#7c191e] rounded-lg">
            <Briefcase className="w-5.5 h-5.5" />
          </div>
        </div>

        {/* KPI 2: Estimated Average Monthly Salary */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 flex items-center justify-between shadow-xs">
          <div className="space-y-1">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Average Salary</span>
            <div className="text-2xl font-extrabold text-slate-800">
              {averageSalaryNumeric > 0 ? `₱${averageSalaryNumeric.toLocaleString()}` : 'N/A'}
            </div>
            <span className="text-[9px] font-bold text-slate-400 block mt-0.5">
              Calculated from reported brackets
            </span>
          </div>
          <div className="p-3 bg-[#7c191e]/10 text-[#7c191e] rounded-lg">
            <PhilippinePeso className="w-5.5 h-5.5" />
          </div>
        </div>

        {/* KPI 3: Time To First Job (Fast landing rate) */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 flex items-center justify-between shadow-xs">
          <div className="space-y-1">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Fast Landing Index</span>
            <div className="text-2xl font-extrabold text-slate-800">{fastLandingPct}%</div>
            <span className="text-[9px] font-bold text-slate-400 block mt-0.5">
              Hired in less than 6 months
            </span>
          </div>
          <div className="p-3 bg-[#7c191e]/10 text-[#7c191e] rounded-lg">
            <Clock className="w-5.5 h-5.5" />
          </div>
        </div>

        {/* KPI 4: Curriculum Alignment index */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 flex items-center justify-between shadow-xs">
          <div className="space-y-1">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Course Alignment</span>
            <div className="text-2xl font-extrabold text-slate-800">{alignedPct}%</div>
            <span className="text-[9px] font-bold text-slate-400 block mt-0.5">
              Graduates in course-related jobs
            </span>
          </div>
          <div className="p-3 bg-[#7c191e]/10 text-[#7c191e] rounded-lg">
            <Award className="w-5.5 h-5.5" />
          </div>
        </div>
      </div>

      {/* 4. Graphical and Progress Distributions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Status Distribution progress bars */}
        <div className="bg-white rounded-xl border border-slate-100 p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-1.5 border-b border-slate-50 pb-2">
            <TrendingUp className="w-4 h-4 text-[#7c191e]" />
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Placement Distributions</span>
          </div>

          <div className="space-y-3.5 pt-1 text-xs">
            {/* Employed Full-time */}
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-slate-705 text-[11px]">
                <span>Full-time Employed</span>
                <span>{fullTimeCount} {fullTimeCount <= 1 ? 'grad' : 'grads'}</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="bg-[#7c191e] h-full" style={{ width: `${totalInScope > 0 ? (fullTimeCount / totalInScope) * 100 : 0}%` }} />
              </div>
            </div>

            {/* Freelancers */}
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-slate-705 text-[11px]">
                <span>Freelance Contractual</span>
                <span>{freelanceCount} {freelanceCount <= 1 ? 'grad' : 'grads'}</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="bg-[#cca43b] h-full" style={{ width: `${totalInScope > 0 ? (freelanceCount / totalInScope) * 100 : 0}%` }} />
              </div>
            </div>

            {/* Self-Employed */}
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-slate-705 text-[11px]">
                <span>Self-Employed (Entrepreneurs)</span>
                <span>{selfCount} {selfCount <= 1 ? 'grad' : 'grads'}</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="bg-emerald-600 h-full" style={{ width: `${totalInScope > 0 ? (selfCount / totalInScope) * 100 : 0}%` }} />
              </div>
            </div>

            {/* Further Studies */}
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-slate-705 text-[11px]">
                <span>Further Studies</span>
                <span>{studyCount} {studyCount <= 1 ? 'grad' : 'grads'}</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="bg-sky-600 h-full" style={{ width: `${totalInScope > 0 ? (studyCount / totalInScope) * 100 : 0}%` }} />
              </div>
            </div>

            {/* Unemployed */}
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-slate-705 text-[11px]">
                <span>Unemployed</span>
                <span>{unemployedCount} {unemployedCount <= 1 ? 'grad' : 'grads'}</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="bg-rose-500 h-full" style={{ width: `${totalInScope > 0 ? (unemployedCount / totalInScope) * 100 : 0}%` }} />
              </div>
            </div>

            {/* No Response */}
            {noResponseStatusCount > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between font-bold text-slate-705 text-[11px]">
                  <span>No Response</span>
                  <span>{noResponseStatusCount} {noResponseStatusCount <= 1 ? 'grad' : 'grads'}</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="bg-slate-500 h-full" style={{ width: `${totalInScope > 0 ? (noResponseStatusCount / totalInScope) * 100 : 0}%` }} />
                </div>
              </div>
            )}

            {/* Not Yet Completed */}
            {unregisteredCount > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between font-bold text-slate-705 text-[11px]">
                  <span>Not Yet Completed</span>
                  <span>{unregisteredCount} {unregisteredCount <= 1 ? 'grad' : 'grads'}</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="bg-slate-400 h-full" style={{ width: `${totalInScope > 0 ? (unregisteredCount / totalInScope) * 100 : 0}%` }} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Salary Bracket Distributions */}
        <div className="bg-white rounded-xl border border-slate-100 p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-1.5 border-b border-slate-50 pb-2">
            <PhilippinePeso className="w-4 h-4 text-[#cca43b]" />
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Salary Bracket Distribution</span>
          </div>

          <div className="space-y-4 pt-2 text-xs">
            {Object.entries(salaryBrackets).map(([bracket, count]) => {
              const pct = totalInScope > 0 ? Math.round((count / totalInScope) * 100) : 0;
              return (
                <div key={bracket} className="space-y-1">
                  <div className="flex justify-between items-center text-[10.5px]">
                    <span className="font-extrabold text-slate-655">{bracket}</span>
                    <span className="font-mono text-slate-455 font-bold">{count} {count <= 1 ? 'grad' : 'grads'} ({pct}%)</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                    <div className="h-full bg-slate-700 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {salUnresponsiveCount > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[10.5px]">
                  <span className="font-extrabold text-slate-400">Not Yet Completed / No Response</span>
                  <span className="font-mono text-slate-455 font-bold">{salUnresponsiveCount} {salUnresponsiveCount <= 1 ? 'grad' : 'grads'} ({salUnregisteredPct}%)</span>
                </div>
                <div className="w-full h-1.5 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                  <div className="h-full bg-slate-400 rounded-full" style={{ width: `${salUnregisteredPct}%` }} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Course Alignment Breakdown */}
        <div className="bg-white rounded-xl border border-slate-100 p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-1.5 border-b border-slate-50 pb-2">
            <Award className="w-4 h-4 text-[#7c191e]" />
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Degree-to-Career Alignment</span>
          </div>

          <div className="space-y-4 pt-2 text-xs">
            <p className="text-[10.5px] text-slate-455 font-medium leading-relaxed">
              Measures how well the graduates' active work profiles align with their degree programs at Batanes State College.
            </p>

            {/* Yes - Course Related */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-slate-700">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-emerald-500 rounded-full block" /> Course Related
                </span>
                <span>{courseAlignedCount} {courseAlignedCount <= 1 ? 'grad' : 'grads'} ({totalInScope > 0 ? Math.round((courseAlignedCount / totalInScope) * 100) : 0}%)</span>
              </div>
              <div className="w-full h-1.5 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                <div className="h-full bg-emerald-500" style={{ width: `${totalInScope > 0 ? (courseAlignedCount / totalInScope) * 100 : 0}%` }} />
              </div>
            </div>

            {/* Partially Aligned */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-slate-700">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-[#cca43b] rounded-full block" /> Partially Aligned
                </span>
                <span>{courseAlignedPart} {courseAlignedPart <= 1 ? 'grad' : 'grads'} ({totalInScope > 0 ? Math.round((courseAlignedPart / totalInScope) * 100) : 0}%)</span>
              </div>
              <div className="w-full h-1.5 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                <div className="h-full bg-[#cca43b]" style={{ width: `${totalInScope > 0 ? (courseAlignedPart / totalInScope) * 100 : 0}%` }} />
              </div>
            </div>

            {/* Non-Related */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-slate-700">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-rose-500 rounded-full block" /> Non-Related
                </span>
                <span>{courseAlignedNo} {courseAlignedNo <= 1 ? 'grad' : 'grads'} ({totalInScope > 0 ? Math.round((courseAlignedNo / totalInScope) * 100) : 0}%)</span>
              </div>
              <div className="w-full h-1.5 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                <div className="h-full bg-rose-500" style={{ width: `${totalInScope > 0 ? (courseAlignedNo / totalInScope) * 100 : 0}%` }} />
              </div>
            </div>
          </div>
          {/* Not Yet Completed / No Response */}
          {courseUnresponsiveCount > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-slate-705">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-slate-400 rounded-full block" /> Not Yet Completed / No Response
                </span>
                <span>{courseUnresponsiveCount} {courseUnresponsiveCount <= 1 ? 'grad' : 'grads'} ({courseUnregisteredPct}%)</span>
              </div>
              <div className="w-full h-1.5 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                <div className="h-full bg-slate-400" style={{ width: `${courseUnregisteredPct}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Industry / Field of Employment Distribution (Separated by Major) */}
      <div className="bg-white rounded-xl border border-slate-100 p-5 space-y-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-50 pb-3">
          <div className="flex items-center gap-2">
            <Building className="w-4.5 h-4.5 text-[#7c191e]" />
            <div>
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Field of Employment / Industry Distribution
              </span>
              <span className="text-[10px] text-slate-400 font-medium block">
                Employment industry breakdown separated across degree majors
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[10.5px] font-bold self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('byMajor')}
              className={`px-3 py-1 rounded-md transition cursor-pointer flex items-center gap-1.5 ${viewMode === 'byMajor'
                  ? 'bg-white text-[#7c191e] shadow-3xs'
                  : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Per Major
            </button>
            <button
              type="button"
              onClick={() => setViewMode('consolidated')}
              className={`px-3 py-1 rounded-md transition cursor-pointer flex items-center gap-1.5 ${viewMode === 'consolidated'
                  ? 'bg-white text-[#7c191e] shadow-3xs'
                  : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              <Building className="w-3.5 h-3.5" />
              Consolidated
            </button>
          </div>
        </div>

        {viewMode === 'byMajor' ? (
          <div className="space-y-4">
            {/* Major Filter Pills (only show if more than 1 major) */}
            {uniqueMajors.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedMajorFilter('All')}
                  className={`px-3 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${selectedMajorFilter === 'All'
                      ? 'bg-[#7c191e] text-white shadow-3xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                >
                  All Majors ({uniqueMajors.length})
                </button>
                {uniqueMajors.map(m => {
                  const isSelected = selectedMajorFilter === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSelectedMajorFilter(m)}
                      className={`px-3 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${isSelected
                          ? 'bg-[#7c191e] text-white shadow-3xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                        }`}
                      title={m}
                    >
                      {m.replace('Bachelor of Science in ', 'BS ')}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Major Cards Grid */}
            {displayedMajors.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs font-semibold">
                No alumni records found for this major.
              </div>
            ) : (
              <div className={`grid gap-4 ${selectedMajorFilter === 'All' && displayedMajors.length > 1 ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
                {displayedMajors.map(item => (
                  <div
                    key={item.majorName}
                    className="bg-slate-50/50 border border-slate-200/80 rounded-xl p-4.5 space-y-3.5 hover:border-slate-300 transition"
                  >
                    {/* Card Header with Major Title and Placement Badges */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/60 pb-2.5">
                      <div className="flex items-start gap-2">
                        <GraduationCap className="w-4.5 h-4.5 text-[#7c191e] shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-extrabold text-slate-800 leading-snug">
                            {item.majorName}
                          </h4>
                          <span className="text-[10px] font-bold text-slate-400">
                            {item.total} total {item.total <= 1 ? 'grad' : 'grads'} in scope
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${item.employedCount > 0 ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                          }`}>
                          {item.employedCount} employed ({item.placementRate}%)
                        </span>
                      </div>
                    </div>

                    {/* Industries for this major */}
                    {item.industries.length > 0 ? (
                      <div className="space-y-2.5 pt-1">
                        <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider block">
                          Field / Industry Placement
                        </span>
                        <div className="space-y-2">
                          {item.industries.map(ind => (
                            <div key={ind.industry} className="space-y-1">
                              <div className="flex justify-between items-center text-[11px]">
                                <span className="font-bold text-slate-700 truncate pr-2" title={ind.industry}>
                                  {ind.industry}
                                </span>
                                <span className="font-mono text-slate-600 font-bold shrink-0">
                                  {ind.count} {ind.count <= 1 ? 'grad' : 'grads'} ({ind.pct}%)
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#1e4620] rounded-full"
                                  style={{ width: `${ind.pct}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="py-3 px-3 bg-white rounded-lg text-center text-slate-400 text-[11px] font-medium border border-slate-100">
                        No active employed graduates recorded in this major yet.
                      </div>
                    )}

                    {/* Non-employed distribution if any */}
                    {item.nonEmployedBreakdown.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/50 space-y-1.5">
                        <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider block">
                          Other Status Breakdown
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {item.nonEmployedBreakdown.map(st => (
                            <div key={st.label} className="flex items-center justify-between text-[10px] bg-white border border-slate-200/60 px-2.5 py-1 rounded">
                              <span className="text-slate-600 font-semibold truncate pr-1">{st.label}</span>
                              <span className="font-mono text-slate-500 font-bold shrink-0">
                                {st.count} {st.count <= 1 ? 'grad' : 'grads'} ({st.pct}%)
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Consolidated View (College-wide) */
          <div className="space-y-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Consolidated Aggregate Industry Distribution (All Majors Combined)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 pt-1 text-xs">
              {industryDistribution.map(({ industry, count }) => {
                const pct = totalInScope > 0 ? Math.round((count / totalInScope) * 100) : 0;
                return (
                  <div key={industry} className="space-y-1">
                    <div className="flex justify-between items-center text-[10.5px]">
                      <span className="font-extrabold text-slate-655 truncate pr-2 w-3/4" title={industry}>{industry}</span>
                      <span className="font-mono text-slate-455 font-bold shrink-0">{count} {count <= 1 ? 'grad' : 'grads'} ({pct}%)</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#1e4620]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
