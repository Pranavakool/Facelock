import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Camera, Users, FileBarChart, ShieldAlert, LogOut, Lock, UserCheck, Shield } from 'lucide-react';
import { authService } from './api';

// Components
import Dashboard from './components/Dashboard';
import LiveRecognition from './components/LiveRecognition';
import Students from './components/Students';
import Reports from './components/Reports';
import UnknownReview from './components/UnknownReview';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(authService.isAuthenticated());
  const [user, setUser] = useState(authService.getUser());
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // Login Form states
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setIsAuthenticated(authService.isAuthenticated());
    setUser(authService.getUser());
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoading(true);
    try {
      await authService.login(usernameInput, passwordInput);
      setIsAuthenticated(true);
      setUser(authService.getUser());
      setActiveTab('dashboard');
    } catch (err) {
      setLoginError(err.response?.data?.detail || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    authService.logout();
    setIsAuthenticated(false);
    setUser({ username: null, role: null });
    setUsernameInput('');
    setPasswordInput('');
  };

  // Sidebar Menu Items
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, role: 'faculty' },
    { id: 'recognition', label: 'Live Camera', icon: Camera, role: 'faculty' },
    { id: 'students', label: 'Student Directory', icon: Users, role: 'faculty' },
    { id: 'reports', label: 'Attendance Reports', icon: FileBarChart, role: 'faculty' },
    { id: 'unknown', label: 'Review Unknown', icon: ShieldAlert, role: 'admin' },
  ];

  // Render components according to chosen tab
  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard />;
      case 'recognition':
        return <LiveRecognition />;
      case 'students':
        return <Students />;
      case 'reports':
        return <Reports />;
      case 'unknown':
        if (user.role === 'admin') return <UnknownReview />;
        return <div className="text-center py-20 text-slate-400">Unauthorized Access.</div>;
      default:
        return <Dashboard />;
    }
  };

  // 1. Unauthenticated Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-950">
        {/* Glowing aura circles in background */}
        <div className="absolute top-1/4 left-1/4 w-72 h-72 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-md relative z-10">
          {/* Logo Heading */}
          <div className="text-center mb-8 space-y-2">
            <div className="inline-flex p-3 bg-blue-500/10 border border-blue-500/30 rounded-2xl mb-2 animate-bounce">
              <Camera className="h-8 w-8 text-blue-500" />
            </div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight font-sans">
              FaceLock Attendance
            </h1>
            <p className="text-slate-400 text-xs tracking-wide uppercase">
              Production AI Recognition Gate
            </p>
          </div>

          {/* Login Card */}
          <div className="glass-panel rounded-2xl border p-8 space-y-6 shadow-glass">
            <h2 className="text-lg font-bold text-white text-center">System Administrator Portal</h2>
            
            {loginError && (
              <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs px-3 py-2 rounded-lg text-center">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              {/* Username Input */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Username</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2.5 pl-4 pr-10 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    placeholder="admin"
                  />
                  <Users className="absolute right-3 top-3 h-4 w-4 text-slate-500" />
                </div>
              </div>

              {/* Password Input */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Password</label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2.5 pl-4 pr-10 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    placeholder="••••••••"
                  />
                  <Lock className="absolute right-3 top-3 h-4 w-4 text-slate-500" />
                </div>
              </div>

              {/* Submit button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg shadow-lg shadow-blue-500/10 transition active:scale-[0.98] flex items-center justify-center gap-2"
              >
                {loading ? 'Authenticating...' : 'Sign In'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // 2. Authenticated Dashboard Layout
  return (
    <div className="min-h-screen flex bg-slate-950">
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-slate-900/60 border-r border-slate-800/80 p-5 flex flex-col justify-between hidden md:flex backdrop-blur-md">
        <div className="space-y-8">
          {/* Logo Header */}
          <div className="flex items-center gap-3 pl-2">
            <div className="p-2 bg-blue-500/10 border border-blue-500/30 rounded-xl">
              <Camera className="h-5 w-5 text-blue-500 animate-pulse" />
            </div>
            <div>
              <span className="font-extrabold text-sm text-white tracking-tight">FaceLock AI</span>
              <span className="block text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Attendance</span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1.5">
            {menuItems.map((item) => {
              // Hide admin items for faculty role
              if (item.role === 'admin' && user.role !== 'admin') return null;

              const Icon = item.icon;
              const isActive = activeTab === item.id;
              
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3.5 py-2.5 px-4 rounded-lg text-sm font-semibold transition ${
                    isActive 
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/15' 
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Account panel */}
        <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
              {user.role === 'admin' ? <Shield className="h-4.5 w-4.5 text-blue-400" /> : <UserCheck className="h-4.5 w-4.5 text-blue-400" />}
            </div>
            <div className="overflow-hidden">
              <span className="block text-sm font-bold text-white truncate">{user.username}</span>
              <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider">{user.role} role</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-1.5 rounded-lg border border-slate-850 bg-slate-900 hover:bg-rose-900/10 hover:border-rose-900/20 hover:text-rose-400 text-slate-400 text-xs font-bold transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main View Area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header Bar */}
        <header className="bg-slate-900/40 border-b border-slate-800/80 py-4 px-6 flex md:hidden items-center justify-between backdrop-blur-md">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-blue-500" />
            <span className="font-extrabold text-sm text-white">FaceLock AI</span>
          </div>
          {/* Quick logout */}
          <button 
            onClick={handleLogout}
            className="text-slate-400 hover:text-rose-400 p-1 rounded-lg"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </header>

        {/* Content viewport */}
        <div className="flex-1 overflow-y-auto p-6 md:p-8">
          <div className="max-w-7xl mx-auto">
            {renderContent()}
          </div>
        </div>
      </main>
    </div>
  );
}
