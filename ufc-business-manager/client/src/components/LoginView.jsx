import React, { useState } from 'react';
import { Lock, User, Crown, ShieldCheck } from 'lucide-react';
import { apiFetch, setStoredToken } from '../api.js';
import { GoldFloralCorner } from './RoyalOrnament.jsx';

export function LoginView({ onLogin }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      setStoredToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0B0D] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background luxury crockery hero artwork */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-25"
        style={{ backgroundImage: "url('/assets/ufc-hero.jpg')" }}
      />
      <div className="absolute inset-0 bg-gradient-to-br from-[#0B0B0D]/95 via-[#0B0B0D]/80 to-[#1C1608]/90" />

      <div className="relative z-10 w-full max-w-4xl grid md:grid-cols-2 rounded-2xl overflow-hidden border border-[#C9A227]/60 shadow-2xl bg-[#141418]">
        {/* Left Official UFC Showcase */}
        <div className="relative bg-[#0B0B0D] p-8 flex flex-col justify-between items-center text-center border-b md:border-b-0 md:border-r border-[#C9A227]/35">
          <GoldFloralCorner className="absolute top-0 left-0 w-20 h-20" />
          <GoldFloralCorner className="absolute bottom-0 right-0 w-20 h-20 rotate-180" />

          <div className="w-full pt-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#C9A227]/50 bg-[#C9A227]/10 text-[#E8CC6E] text-xs font-semibold tracking-widest uppercase mb-4">
              <Crown className="w-3.5 h-3.5" />
              Official Business Suite
            </div>
            <div className="bg-white rounded-xl p-3 border-2 border-[#C9A227] shadow-lg max-w-[230px] mx-auto">
              <img
                src="/assets/ufc-logo.jpg"
                alt="Umair Foreign Crockery Official Logo"
                className="w-full h-auto object-contain"
              />
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <h2 className="font-royal text-xl font-bold text-[#E8CC6E] tracking-wide">
              UMAIR FOREIGN CROCKERY
            </h2>
            <p className="text-xs italic text-[#FAF7F0]/80">
              Elegance for Every Home — Wholesale &amp; Retail Operations
            </p>
            <div className="ufc-gold-divider my-3" />
            <p className="text-[11px] text-[#FAF7F0]/60">
              100% Offline Local Storage • Role-Based Security • Fragile Stock &amp; Ledger Control
            </p>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="bg-[#FAF7F0] p-8 md:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h1 className="font-royal text-2xl font-bold text-[#0B0B0D]">
              Sign In to UFC Manager
            </h1>
            <p className="text-sm text-[#5A5344] mt-1">
              Enter your authorized Admin or Staff credentials.
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-[#8B2635]/40 bg-[#8B2635]/10 px-3.5 py-2.5 text-sm text-[#8B2635] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A5344] mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#9A7414] absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white border border-[#C9A227]/50 text-[#0B0B0D] focus:outline-none focus:border-[#C9A227] focus:ring-2 focus:ring-[#C9A227]/25"
                  placeholder="Username"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A5344] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9A7414] absolute left-3.5 top-3" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white border border-[#C9A227]/50 text-[#0B0B0D] focus:outline-none focus:border-[#C9A227] focus:ring-2 focus:ring-[#C9A227]/25"
                  placeholder="Password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0B0B0D] hover:bg-[#1C1C22] text-[#E8CC6E] font-semibold border border-[#C9A227] shadow transition cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Verifying Credentials...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#C9A227]/30">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A5C12] mb-2 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Quick Switch Default Accounts
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setUsername('admin');
                  setPassword('admin123');
                }}
                className="px-3 py-2 rounded-lg bg-white border border-[#C9A227]/40 hover:border-[#C9A227] text-left transition cursor-pointer"
              >
                <div className="font-bold text-[#0B0B0D]">Admin</div>
                <div className="text-[#5A5344]">admin / admin123</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('staff');
                  setPassword('staff123');
                }}
                className="px-3 py-2 rounded-lg bg-white border border-[#C9A227]/40 hover:border-[#C9A227] text-left transition cursor-pointer"
              >
                <div className="font-bold text-[#0B0B0D]">Sales Staff</div>
                <div className="text-[#5A5344]">staff / staff123</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
