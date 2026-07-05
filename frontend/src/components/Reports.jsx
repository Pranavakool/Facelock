import React, { useEffect, useState } from 'react';
import { Calendar, Search, BookOpen, MapPin, Download, RefreshCw, FileSpreadsheet, FileText } from 'lucide-react';
import api from '../api';

export default function Reports() {
  const [records, setRecords] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  // Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deptId, setDeptId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [studentName, setStudentName] = useState('');

  const limit = 15;

  useEffect(() => {
    fetchFilters();
  }, []);

  useEffect(() => {
    fetchRecords();
  }, [page, startDate, endDate, deptId, subjectId, rollNumber, studentName]);

  const fetchFilters = async () => {
    try {
      const [deptRes, subjRes] = await Promise.all([
        api.get('/departments'),
        api.get('/subjects')
      ]);
      setDepartments(deptRes.data);
      setSubjects(subjRes.data);
    } catch (err) {
      console.error('Failed to load filter definitions:', err);
    }
  };

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const res = await api.get('/attendance', {
        params: {
          start_date: startDate || undefined,
          end_date: endDate || undefined,
          department_id: deptId || undefined,
          subject_id: subjectId || undefined,
          roll_number: rollNumber || undefined,
          student_name: studentName || undefined,
          skip: page * limit,
          limit
        }
      });
      setRecords(res.data.records);
      setTotal(res.data.total);
    } catch (err) {
      console.error('Failed to load attendance logs:', err);
    } finally {
      setLoading(false);
    }
  };

  // Export triggers
  const handleExport = (format) => {
    const params = new URLSearchParams({
      format,
      ...(startDate && { start_date: startDate }),
      ...(endDate && { end_date: endDate }),
      ...(deptId && { department_id: deptId }),
      ...(subjectId && { subject_id: subjectId }),
      ...(rollNumber && { roll_number: rollNumber }),
      ...(studentName && { student_name: studentName })
    });
    
    // Redirect browser to trigger file download stream
    const token = localStorage.getItem('token');
    const exportUrl = `${api.defaults.baseURL}/attendance/export?${params.toString()}&token=${token}`;
    
    // Alternatively download using fetch to include authorization header and trigger browser download dialog
    setLoading(true);
    api.get(`/attendance/export?${params.toString()}`, { responseType: 'blob' })
      .then((res) => {
        const url = window.URL.createObjectURL(new Blob([res.data]));
        const link = document.createElement('a');
        link.href = url;
        const fileExt = format === 'excel' ? 'xlsx' : format === 'pdf' ? 'pdf' : 'csv';
        link.setAttribute('download', `attendance_report_${Date.now()}.${fileExt}`);
        document.body.appendChild(link);
        link.click();
        link.remove();
      })
      .catch((err) => alert('Export failed: ' + err.message))
      .finally(() => setLoading(false));
  };

  const clearFilters = () => {
    setStartDate('');
    setEndDate('');
    setDeptId('');
    setSubjectId('');
    setRollNumber('');
    setStudentName('');
    setPage(0);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-extrabold text-white">Attendance Records & Reports</h1>
        <p className="text-slate-400">Search logs, apply academic filters, and compile Excel, PDF, or CSV sheets.</p>
      </div>

      {/* Query Filters */}
      <div className="glass-panel rounded-xl p-5 border border-slate-800 space-y-4">
        <h2 className="text-md font-bold text-white mb-2 flex items-center gap-2">
          <Search className="h-4 w-4 text-blue-500" />
          Filter Parameters
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {/* Start Date */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Start Date</label>
            <div className="relative">
              <input
                type="date"
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setPage(0); }}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* End Date */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">End Date</label>
            <div className="relative">
              <input
                type="date"
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setPage(0); }}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Department */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Department</label>
            <select
              value={deptId}
              onChange={(e) => { setDeptId(e.target.value); setPage(0); }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
            >
              <option value="">All Departments</option>
              {departments.map(dept => (
                <option key={dept.id} value={dept.id}>{dept.name}</option>
              ))}
            </select>
          </div>

          {/* Subject */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => { setSubjectId(e.target.value); setPage(0); }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
            >
              <option value="">All Subjects</option>
              {subjects.map(sub => (
                <option key={sub.id} value={sub.id}>{sub.code} - {sub.name}</option>
              ))}
            </select>
          </div>

          {/* Name search */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Student Name</label>
            <input
              type="text"
              placeholder="e.g. John Doe"
              value={studentName}
              onChange={(e) => { setStudentName(e.target.value); setPage(0); }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Roll Number search */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Roll Number</label>
            <input
              type="text"
              placeholder="e.g. CSE-42"
              value={rollNumber}
              onChange={(e) => { setRollNumber(e.target.value); setPage(0); }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white text-sm focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Clear Button */}
          <div className="flex items-end">
            <button
              onClick={clearFilters}
              className="w-full bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2 px-4 rounded-lg transition"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* Exporter Controls */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-wrap gap-3">
          <button
            onClick={() => handleExport('csv')}
            className="bg-slate-850 hover:bg-slate-800 text-slate-200 border border-slate-800 text-xs font-semibold py-2 px-4 rounded-lg flex items-center gap-2 transition"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            onClick={() => handleExport('excel')}
            className="bg-green-600/10 hover:bg-green-600/20 text-green-400 border border-green-500/20 text-xs font-semibold py-2 px-4 rounded-lg flex items-center gap-2 transition"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel
          </button>
          <button
            onClick={() => handleExport('pdf')}
            className="bg-rose-600/10 hover:bg-rose-600/20 text-rose-400 border border-rose-500/20 text-xs font-semibold py-2 px-4 rounded-lg flex items-center gap-2 transition"
          >
            <FileText className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Results Log Table */}
      <div className="glass-panel rounded-xl border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/50 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <th className="py-3 pl-4">Date</th>
                <th className="py-3">Time</th>
                <th className="py-3">Roll Number</th>
                <th className="py-3">Student Name</th>
                <th className="py-3">Department</th>
                <th className="py-3">Subject / Module</th>
                <th className="py-3">Location</th>
                <th className="py-3 text-center">Confidence</th>
                <th className="py-3 pr-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 text-sm">
              {records.length > 0 ? (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/20 transition-colors">
                    <td className="py-3 pl-4 text-slate-300 font-mono">{r.date}</td>
                    <td className="py-3 text-slate-400 font-mono">{r.time}</td>
                    <td className="py-3 text-slate-300 font-semibold font-mono">{r.roll_number}</td>
                    <td className="py-3 font-semibold text-white">{r.student_name}</td>
                    <td className="py-3 text-slate-400">{r.department}</td>
                    <td className="py-3 text-slate-400 truncate max-w-xs">{r.subject}</td>
                    <td className="py-3 text-slate-400 flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-slate-500" />
                      {r.location || 'N/A'}
                    </td>
                    <td className="py-3 text-center font-bold text-blue-400">{r.confidence.toFixed(1)}%</td>
                    <td className="py-3 pr-4 text-center">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        r.status === 'present' 
                          ? 'bg-green-500/10 text-green-400 border border-green-500/20' 
                          : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                      }`}>
                        {r.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="py-12 text-center text-slate-500">
                    {loading ? (
                      <div className="flex items-center justify-center gap-2 text-slate-400">
                        <RefreshCw className="h-4 w-4 animate-spin text-blue-500" />
                        Fetching logs...
                      </div>
                    ) : 'No attendance logs match your filter queries.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="bg-slate-900/30 border-t border-slate-800 px-4 py-3 flex items-center justify-between">
          <div className="text-xs text-slate-400">
            Showing <span className="font-semibold text-white">{page * limit + 1}</span> to{' '}
            <span className="font-semibold text-white">{Math.min((page + 1) * limit, total)}</span> of{' '}
            <span className="font-semibold text-white">{total}</span> records
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white text-xs font-semibold py-1.5 px-3 rounded transition"
            >
              Prev
            </button>
            <button
              onClick={() => setPage(p => ((p + 1) * limit < total ? p + 1 : p))}
              disabled={(page + 1) * limit >= total}
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white text-xs font-semibold py-1.5 px-3 rounded transition"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
