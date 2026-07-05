import React, { useEffect, useState } from 'react';
import { Users, UserCheck, UserX, Clock, Award, TrendingUp } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';
import api from '../api';

export default function Dashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = async () => {
    try {
      const res = await api.get('/attendance/analytics/dashboard');
      setAnalytics(res.data);
    } catch (err) {
      console.error('Failed to load dashboard analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
    // Poll analytics every 10 seconds for real-time dashboard updates
    const interval = setInterval(fetchAnalytics, 10000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"></div>
      </div>
    );
  }

  const { summary, weekly_trends, department_stats, recent_logs } = analytics || {
    summary: { total_students: 0, present_today: 0, late_today: 0, absent_today: 0, attendance_rate: 0, avg_confidence: 0 },
    weekly_trends: [],
    department_stats: [],
    recent_logs: []
  };

  const cards = [
    { title: 'Total Students', value: summary.total_students, icon: Users, color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
    { title: 'Present Today', value: summary.present_today, icon: UserCheck, color: 'text-green-400 bg-green-500/10 border-green-500/20' },
    { title: 'Late Arrivals', value: summary.late_today, icon: Clock, color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
    { title: 'Absent Today', value: summary.absent_today, icon: UserX, color: 'text-rose-400 bg-rose-500/10 border-rose-500/20' },
    { title: 'Attendance Rate', value: `${summary.attendance_rate}%`, icon: TrendingUp, color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' },
    { title: 'Avg. Confidence', value: `${summary.avg_confidence}%`, icon: Award, color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' }
  ];

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white font-sans">System Analytics Dashboard</h1>
        <p className="mt-1 text-slate-400">Real-time attendance summaries, neural network metrics, and campus charts.</p>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((card, i) => (
          <div key={i} className="glass-panel glass-panel-hover rounded-xl p-5 border flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{card.title}</span>
              <div className={`p-2 rounded-lg border ${card.color.split(' ')[1]} ${card.color.split(' ')[2]}`}>
                <card.icon className={`h-5 w-5 ${card.color.split(' ')[0]}`} />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-2xl font-bold tracking-tight text-white">{card.value}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Weekly Area Trend */}
        <div className="glass-panel rounded-xl p-6 lg:col-span-2 border">
          <h2 className="text-lg font-bold text-white mb-4">Weekly Attendance Trends</h2>
          <div className="h-80 w-full">
            {weekly_trends.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weekly_trends}>
                  <defs>
                    <linearGradient id="colorPresent" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorAbsent" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#EF4444" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#EF4444" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="date" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip 
                    contentStyle={{ background: '#111827', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px' }}
                    labelStyle={{ color: '#94A3B8' }}
                  />
                  <Area type="monotone" dataKey="Present" stroke="#10B981" fillOpacity={1} fill="url(#colorPresent)" strokeWidth={2} />
                  <Area type="monotone" dataKey="Absent" stroke="#EF4444" fillOpacity={1} fill="url(#colorAbsent)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-slate-400">No weekly data available.</div>
            )}
          </div>
        </div>

        {/* Department-wise Bar Chart */}
        <div className="glass-panel rounded-xl p-6 border">
          <h2 className="text-lg font-bold text-white mb-4">Department Attendance Rate (%)</h2>
          <div className="h-80 w-full">
            {department_stats.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={department_stats} margin={{ top: 20, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="department" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{ background: '#111827', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px' }}
                    labelStyle={{ color: '#94A3B8' }}
                  />
                  <Bar dataKey="rate" radius={[4, 4, 0, 0]} barSize={35}>
                    {department_stats.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.rate > 75 ? '#3B82F6' : '#F59E0B'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-slate-400">No department logs today.</div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Logs & Real-time Stream Updates */}
      <div className="glass-panel rounded-xl p-6 border">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Recent Recognition Logs</h2>
          <span className="flex items-center text-xs text-emerald-400 gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping"></span>
            Live Updates Enabled
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <th className="pb-3 pl-4">Student Name</th>
                <th className="pb-3">Roll Number</th>
                <th className="pb-3">Dept</th>
                <th className="pb-3">Log Time</th>
                <th className="pb-3">Match confidence</th>
                <th className="pb-3 pr-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 text-sm">
              {recent_logs.length > 0 ? (
                recent_logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 pl-4 font-semibold text-white">{log.student_name}</td>
                    <td className="py-3 text-slate-300">{log.roll_number}</td>
                    <td className="py-3 text-slate-400">{log.department}</td>
                    <td className="py-3 text-slate-400">{log.time}</td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-300 font-semibold">{log.confidence}%</span>
                        <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-blue-500" 
                            style={{ width: `${log.confidence}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-center">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        log.status === 'present' 
                          ? 'bg-green-500/10 text-green-400 border border-green-500/20' 
                          : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                      }`}>
                        {log.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-500">
                    No face recognition events recorded today yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
