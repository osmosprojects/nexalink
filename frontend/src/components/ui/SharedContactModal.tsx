import React, { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, Briefcase, Building2, MapPin, Globe, Linkedin, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { Avatar } from './Avatar';

interface SharedContact {
  contact_id: number;
  first_name: string;
  last_name: string;
  job_title: string | null;
  company: string | null;
  location: string | null;
  website: string | null;
  linkedin_url: string | null;
  avatar_url: string | null;
  relationship_type: string | null;
}

interface SharedContactModalProps {
  postId: number | null;
  sharedBy: string;
  onClose: () => void;
}

const toHref = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

/** Shows the public details of a connection that a member shared on the feed. */
export const SharedContactModal: React.FC<SharedContactModalProps> = ({ postId, sharedBy, onClose }) => {
  const { data: contact, isLoading, isError } = useQuery({
    queryKey: ['feed', 'shared-contact', postId],
    queryFn: () => api.get<SharedContact>(`/feed/${postId}/contact`),
    enabled: postId !== null,
    retry: false,
  });

  useEffect(() => {
    if (postId === null) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [postId, onClose]);

  if (postId === null) return null;

  const name = contact
    ? `${contact.first_name || ''}${contact.last_name && contact.last_name !== '.' ? ` ${contact.last_name}` : ''}`.trim()
    : '';

  const rows = contact
    ? [
        { icon: Briefcase, label: 'Role', value: contact.job_title },
        { icon: Building2, label: 'Company', value: contact.company },
        { icon: MapPin, label: 'Location', value: contact.location },
        {
          icon: Users,
          label: 'Relationship',
          value: contact.relationship_type && contact.relationship_type !== 'other'
            ? contact.relationship_type.charAt(0).toUpperCase() + contact.relationship_type.slice(1)
            : null,
        },
      ].filter((row) => row.value)
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center animate-fadeIn"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connection details"
        className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Connection details</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isLoading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
        ) : isError || !contact ? (
          <p className="py-10 text-center text-sm text-slate-500">
            These connection details are no longer available.
          </p>
        ) : (
          <div className="space-y-5 pt-5">
            <div className="flex items-center gap-4">
              <Avatar src={contact.avatar_url} name={name} className="h-14 w-14 shrink-0 rounded-full" />
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900 break-words">{name}</h3>
                <p className="text-xs text-slate-500">Shared by {sharedBy}</p>
              </div>
            </div>

            {rows.length > 0 && (
              <dl className="space-y-3">
                {rows.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-start gap-3">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
                      <dd className="text-sm font-medium text-slate-800 break-words">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            )}

            {(contact.linkedin_url || contact.website) && (
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                {contact.linkedin_url && (
                  <a
                    href={toHref(contact.linkedin_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    <Linkedin className="h-4 w-4" /> LinkedIn
                  </a>
                )}
                {contact.website && (
                  <a
                    href={toHref(contact.website)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    <Globe className="h-4 w-4" /> Website
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
