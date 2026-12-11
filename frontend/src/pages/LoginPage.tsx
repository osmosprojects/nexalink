import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, MailCheck, User, UserCheck } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { GoogleOAuthButton } from '../components/auth/GoogleOAuthButton';
import mark from '../assets/login/blue-mark.webp';
import portrait from '../assets/login/welcome-portrait.webp';
import './LoginPage.css';

const CODE_LENGTH = 6;
type Step = 'email' | 'code' | 'password';

export const LoginPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const invited = Boolean(searchParams.get('invite'));
  const invitedEmail = searchParams.get('email') || '';

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(invitedEmail);
  const [otp, setOtp] = useState('');
  const [isNewUser, setIsNewUser] = useState(false);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [notice, setNotice] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const { completeOtpLogin, login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => { if (invitedEmail) setEmail(invitedEmail); }, [invitedEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const goTo = (next: Step) => {
    setStep(next);
    setError(null);
    setNotice('');
    setOtp('');
  };

  const nameMissing = isNewUser && fullName.trim().length < 2;

  const requestCode = async () => {
    setLoading(true);
    setError(null);
    setNotice('');
    try {
      const data = await api.post<{ resendAfterSeconds: number; isNewUser: boolean }>('/auth/request-otp', { email });
      setIsNewUser(data.isNewUser);
      if (step === 'code') setNotice('A new code is on its way.');
      setStep('code');
      setOtp('');
      setCooldown(data.resendAfterSeconds);
    } catch (err) {
      const failure = err as ApiError;
      // A code sent moments ago is still valid, so let the person enter it.
      if (failure.code === 'OTP_COOLDOWN') {
        setStep('code');
        setIsNewUser(Boolean(failure.details?.isNewUser));
        setCooldown(failure.details?.retryAfterSeconds || 60);
        setNotice('We already sent you a code. Enter it below.');
      } else {
        setError({ message: failure.message || 'Could not send the code', code: failure.code });
      }
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (code: string) => {
    setLoading(true);
    setError(null);
    setNotice('');
    try {
      const result = await completeOtpLogin(email, code, isNewUser ? fullName : undefined);
      navigate(result.isComplete ? '/feed' : '/profile');
    } catch (err) {
      const failure = err as ApiError;
      if (failure.code === 'NAME_REQUIRED') setIsNewUser(true);
      else setOtp('');
      setError({ message: failure.message || 'Could not verify the code', code: failure.code });
      setLoading(false);
    }
  };

  const handleCodeChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setOtp(digits);
    if (digits.length === CODE_LENGTH && !loading && !nameMissing) verifyCode(digits);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (step === 'email') return requestCode();
    if (step === 'code') {
      if (otp.length === CODE_LENGTH && !nameMissing) verifyCode(otp);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await login(email, password);
      navigate(result.isComplete ? '/feed' : '/profile');
    } catch (err) {
      setError({ message: (err as Error).message || 'Could not sign in with password' });
      setLoading(false);
    }
  };

  const heading = step === 'code' ? 'Check your email' : step === 'password' ? 'Sign in with password' : invited ? 'Accept your invitation' : 'Sign in or sign up';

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

        <section className="login-card" aria-labelledby="signin-heading">
          <header className="login-brand welcome-login-card-brand">
            <img src={mark} alt="" />
            <div>
              <p>Sans<span>Networks</span></p>
              <small>Build Meaningful Connections. Grow Together.</small>
            </div>
          </header>
          <h2 id="signin-heading" className="signin-heading">{heading}</h2>
          <p className="signin-sub">
            {step === 'code' ? <>We sent a {CODE_LENGTH}-digit code to <strong>{email}</strong>. It expires in 10 minutes.</>
              : step === 'password' ? 'Use the password for your account.'
              : 'We’ll email you a one-time code. New here? This creates your account.'}
          </p>

          {invited && step === 'email' && !error && (
            <div className="signin-banner"><UserCheck aria-hidden="true" /><span>You’ve been invited to SansNetwork. Use an email code or Google to get started.</span></div>
          )}
          {error && (
            <div className="signin-banner signin-banner-error" role="alert">
              <AlertCircle aria-hidden="true" /><span>{error.message}</span>
            </div>
          )}
          {notice && <div className="signin-banner" role="status"><MailCheck aria-hidden="true" /><span>{notice}</span></div>}

          <form onSubmit={handleSubmit} className="login-form">
            {step !== 'code' && (
              <div>
                <label htmlFor="login-email">Email address</label>
                <div className="login-field">
                  <Mail aria-hidden="true" />
                  <input id="login-email" name="email" type="email" autoComplete="email" required placeholder="you@company.com" value={email} onChange={(event) => { setEmail(event.target.value); setError(null); }} />
                </div>
              </div>
            )}

            {step === 'password' && (
              <div>
                <label htmlFor="login-password">Password</label>
                <div className="login-field">
                  <Lock aria-hidden="true" />
                  <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required autoFocus value={password} onChange={(event) => setPassword(event.target.value)} />
                  <button type="button" className="signin-reveal" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </button>
                </div>
              </div>
            )}

            {step === 'code' && isNewUser && (
              <div>
                <label htmlFor="signup-name">Your full name</label>
                <div className="login-field">
                  <User aria-hidden="true" />
                  <input id="signup-name" name="name" autoComplete="name" required minLength={2} maxLength={150} autoFocus placeholder="Priya Sharma" value={fullName} onChange={(event) => { setFullName(event.target.value); setError(null); }} />
                </div>
              </div>
            )}

            {step === 'code' && (
              <div>
                <label htmlFor="login-otp">Verification code</label>
                <div className="otp">
                  <input id="login-otp" className="otp-input" inputMode="numeric" autoComplete="one-time-code" autoFocus={!isNewUser} value={otp} readOnly={loading} onChange={(event) => handleCodeChange(event.target.value)} />
                  {Array.from({ length: CODE_LENGTH }, (_, index) => (
                    <span key={index} aria-hidden="true" className={`otp-box ${index === Math.min(otp.length, CODE_LENGTH - 1) ? 'otp-box-current' : ''}`}>{otp[index] || ''}</span>
                  ))}
                </div>
              </div>
            )}

            <button type="submit" disabled={loading || (step === 'code' && (otp.length < CODE_LENGTH || nameMissing))} className="login-submit">
              {step === 'email' ? (loading ? 'Sending code…' : 'Sign in with OTP') : step === 'code' ? (loading ? 'Verifying…' : isNewUser ? 'Create account' : 'Verify and sign in') : (loading ? 'Signing in…' : 'Sign in')}
              <ArrowRight aria-hidden="true" />
            </button>
          </form>

          <div className="signin-links">
            {step === 'email' && <button type="button" onClick={() => goTo('password')}>Use a password instead</button>}
            {step === 'password' && <button type="button" onClick={() => goTo('email')}>Sign in with OTP instead</button>}
            {step === 'code' && (
              <>
                <button type="button" onClick={() => goTo('email')}><ArrowLeft aria-hidden="true" /> Change email</button>
                <button type="button" onClick={requestCode} disabled={loading || cooldown > 0}>
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </button>
              </>
            )}
          </div>
          {step === 'email' && (
            <GoogleOAuthButton
              onSuccess={(isComplete) => navigate(isComplete ? '/feed' : '/profile')}
              onError={(message) => setError({ message })}
            />
          )}
        </section>
      </div>

    </main>
  );
};
