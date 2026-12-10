import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowRight, Lock, Mail, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import mark from '../assets/login/blue-mark.webp';
import portrait from '../assets/login/welcome-portrait.webp';
import './LoginPage.css';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpNotice, setOtpNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite') || '';

  useEffect(() => {
    const invitedEmail = searchParams.get('email');
    if (invitedEmail) setEmail(invitedEmail);
  }, [searchParams]);

  const { completeOtpLogin, login } = useAuth();
  const navigate = useNavigate();

  const handleRequestOtp = async () => {
    setLoading(true);
    setError(null);
    try {
      await api.post('/auth/request-otp', { email });
      setOtpSent(true);
      setOtpNotice('');
    } catch (err: any) {
      setError(err.message || 'Could not send verification code');
    } finally { setLoading(false); }
  };

  const handleResendOtp = async () => {
    setLoading(true);
    setError(null);
    try {
      await api.post('/auth/request-otp', { email });
      setOtpNotice('OTP resent to your email.');
      setOtp('');
    } catch (err: any) {
      setError(err.message || 'Could not resend verification code');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await login(email, password);
      navigate(result.isComplete ? '/feed' : '/profile');
    } catch (err: any) {
      setError(err.message || 'Could not sign in with password');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await completeOtpLogin(email, otp);
      navigate(result.isComplete ? '/feed' : '/profile');
    } catch (err: any) {
      setError(err.message || 'Could not verify the code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page welcome-login">
      <div className="welcome-login-art" aria-hidden="true">
        <img src={portrait} alt="" className="welcome-login-portrait" />
      </div>
      <div className="login-layout">
        <section className="login-intro" aria-labelledby="login-title">
          <header className="login-brand">
            <img src={mark} alt="" />
            <p>Sans<span>Networks</span></p>
          </header>
          <p className="welcome-login-tagline">The network of networkers!</p>
          <h1 id="login-title">Welcome to<br /> Sans<span>Networks!</span></h1>
          <p className="login-description">
            A premier, exclusive network of networkers — connecting professionals,
            business leaders and organisations to build meaningful relationships and grow together.
          </p>
        </section>

        <section
          tabIndex={-1}
          className="login-card"
          aria-label="Sign in with email code"
        >
          <header className="login-brand welcome-login-card-brand">
            <img src={mark} alt="" />
            <div>
              <p>Sans<span>Networks</span></p>
              <small>Build Meaningful Connections. Grow Together.</small>
            </div>
          </header>
          <>
              {!otpSent && <div className="login-rule login-divider">Sign in with your account</div>}
              {error && <p className="login-error" role="alert">{error}</p>}

              {!otpSent && <form onSubmit={handlePasswordLogin} className="login-form">
                <div>
                  <label htmlFor="login-email">Email address</label>
                  <div className="login-field">
                    <Mail aria-hidden="true" />
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="you@company.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="login-password">Password</label>
                  <div className="login-field"><Lock aria-hidden="true" /><input id="login-password" name="password" type="password" autoComplete="current-password" placeholder="Your password" value={password} onChange={(event) => setPassword(event.target.value)} /></div>
                </div>
                <button type="submit" disabled={loading} className="login-submit">
                  {loading ? 'Signing in…' : 'Sign in with password'} <ArrowRight aria-hidden="true" />
                </button>
              </form>}

              <section className={`${otpSent ? '' : 'mt-5 border-t border-slate-200 pt-4'}`} aria-label="OTP sign in">
                {!otpSent && <button type="button" disabled={loading || !email} onClick={handleRequestOtp} className="mb-4 w-full rounded-lg border border-indigo-200 px-4 py-2.5 font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">{loading ? 'Sending code…' : 'Sign in with OTP'}</button>}
                {otpSent && <p className="login-recovery mb-3">{otpNotice || <>Verification code sent to <strong>{email}</strong>. Enter it below to sign in.</>}</p>}
                {otpSent && <div className="mb-4"><label htmlFor="login-email-otp" className="mb-1.5 block font-semibold">Email address</label><div className="login-field"><Mail aria-hidden="true" /><input id="login-email-otp" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => { setEmail(event.target.value); setOtpSent(false); setOtp(''); }} /></div></div>}
                {otpSent && <form onSubmit={handleVerify} className="login-form">
                <div><label htmlFor="login-otp">Verification code</label><div className="login-field"><ShieldCheck aria-hidden="true" /><input id="login-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" /></div></div>
                <button type="submit" disabled={loading} className="login-submit">{loading ? 'Verifying…' : 'Verify and sign in'} <ArrowRight aria-hidden="true" /></button>
                <button type="button" className="login-options" onClick={handleResendOtp} disabled={loading}>{loading ? 'Sending…' : 'Send a new code'}</button>
              </form>}
              </section>
          </>
        </section>
      </div>

    </main>
  );
};
