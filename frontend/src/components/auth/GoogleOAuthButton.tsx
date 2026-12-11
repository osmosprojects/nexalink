import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';

interface GoogleOAuthButtonProps {
  onSuccess?: (isComplete: boolean) => void;
  onError?: (error: string) => void;
}

declare global {
  interface Window {
    google?: any;
  }
}

const SCRIPT_ID = 'google-gsi-client';

/** Google's own sign-in button. Renders nothing until the server has a client ID. */
export const GoogleOAuthButton: React.FC<GoogleOAuthButtonProps> = ({ onSuccess, onError }) => {
  const { googleLogin } = useAuth();
  const [clientId, setClientId] = useState('');
  const container = useRef<HTMLDivElement>(null);

  // Google keeps the first callback it is given, so route it through a ref.
  const handleCredential = useRef<(response: { credential?: string }) => void>(() => {});
  handleCredential.current = async (response) => {
    if (!response.credential) return onError?.('Google did not return a sign-in. Please try again.');
    try {
      const result = await googleLogin({ credential: response.credential });
      onSuccess?.(result.isComplete);
    } catch (error) {
      onError?.((error as Error).message || 'Google sign-in failed');
    }
  };

  useEffect(() => {
    api.get<{ googleClientId: string | null }>('/auth/config')
      .then((data) => setClientId(data.googleClientId || ''))
      .catch(() => setClientId(''));
  }, []);

  useEffect(() => {
    const element = container.current;
    if (!clientId || !element) return;

    const render = () => {
      const google = window.google?.accounts?.id;
      if (!google) return;
      google.initialize({ client_id: clientId, callback: (response: any) => handleCredential.current(response) });
      element.replaceChildren();
      google.renderButton(element, {
        theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with',
        width: Math.min(element.clientWidth || 320, 400),
      });
    };

    let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      document.body.appendChild(script);
    }
    if (window.google?.accounts?.id) render();
    else script.addEventListener('load', render);
    return () => script!.removeEventListener('load', render);
  }, [clientId]);

  if (!clientId) return null;
  return (
    <div className="signin-google">
      <div className="signin-or">or</div>
      <div ref={container} className="signin-google-button" />
    </div>
  );
};
