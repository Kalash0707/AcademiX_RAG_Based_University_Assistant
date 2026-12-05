import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { Mail, Lock, User as UserIcon, Eye, EyeOff, Loader2, Sparkles, ArrowRight, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import Logo from '../shared/components/Logo';
import { FuturisticBackground } from '../shared/components/FuturisticBackground';

export default function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register, isAuthenticated } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // If already authenticated, redirect to dashboard
  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setErrorMessage('Full name is required.');
      return;
    }

    if (!trimmedEmail) {
      setErrorMessage('Email address is required.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please verify and try again.');
      return;
    }

    setLoading(true);
    try {
      await register({
        fullName: trimmedName,
        email: trimmedEmail,
        password
      });
      toast.success('Account created successfully! Welcome to AcademiX.');
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      const detail = err.response?.data?.detail || err.message || 'Registration failed. Please try again.';
      setErrorMessage(detail);
      toast.error(detail);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-bg-primary text-text-primary px-4 py-8 relative overflow-hidden select-none">
      {/* Pastel Watercolor Ambience */}
      <FuturisticBackground />

      <div className="w-full max-w-md relative z-10">
        {/* Brand Header */}
        <div className="text-center mb-8 space-y-2">
          <div className="flex justify-center mb-4">
            <Logo size="lg" showText={true} showBadge={true} badgeText="v4.2" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Create an Account
          </h1>
          <p className="text-xs md:text-sm text-text-secondary">
            Join AcademiX to analyze academic papers with neural intelligence
          </p>
        </div>

        {/* Register Card */}
        <div className="p-8 rounded-3xl bg-bg-elevated border border-border shadow-[var(--shadow-hover)] space-y-6">
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-2.5 animate-fadeIn">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider">
                Full Name
              </label>
              <div className="relative">
                <UserIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-dim" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Dr. Eleanor Vance"
                  className="w-full border border-border bg-surface-subtle focus:bg-bg-elevated rounded-2xl py-2.5 pl-10 pr-4 text-xs md:text-sm text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/55 focus:border-accent transition-all"
                />
              </div>
            </div>

            {/* Email Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider">
                Email Address
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-dim" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="researcher@university.edu"
                  className="w-full border border-border bg-surface-subtle focus:bg-bg-elevated rounded-2xl py-2.5 pl-10 pr-4 text-xs md:text-sm text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/55 focus:border-accent transition-all"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider">
                Password (min 6 characters)
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-dim" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full border border-border bg-surface-subtle focus:bg-bg-elevated rounded-2xl py-2.5 pl-10 pr-10 text-xs md:text-sm text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/55 focus:border-accent transition-all font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-dim hover:text-accent transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Confirm Password Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider">
                Confirm Password
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-dim" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full border border-border bg-surface-subtle focus:bg-bg-elevated rounded-2xl py-2.5 pl-10 pr-4 text-xs md:text-sm text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/55 focus:border-accent transition-all font-mono"
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-[#D66D92] to-[#BA8FD3] hover:brightness-[0.97] text-white font-bold rounded-full text-xs tracking-wide transition-all shadow-sm shadow-accent/25 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Registering...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="pt-3 border-t border-border text-center">
            <p className="text-xs text-text-secondary">
              Already have an account?{' '}
              <Link
                to="/login"
                className="font-bold text-accent hover:underline hover:text-accent-hover transition-colors"
              >
                Sign In
              </Link>
            </p>
          </div>
        </div>

        {/* Security Badge */}
        <div className="mt-6 flex items-center justify-center gap-2 text-center text-[11px] text-text-dim">
          <ShieldCheck size={14} className="text-pastel-mint-ink" />
          <span>MongoDB Authenticated Storage</span>
        </div>
      </div>
    </div>
  );
}
