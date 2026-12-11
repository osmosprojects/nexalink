import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, Settings, Shield, UserCheck, LogOut, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useIsAdmin } from '../../lib/useIsAdmin';
import { Avatar } from '../ui/Avatar';
import { primaryNav, networkingNav, productivityNav } from './navItems';

interface BottomNavProps {
  onOpenQuickAdd: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ onOpenQuickAdd }) => {
  const [showMoreDrawer, setShowMoreDrawer] = useState(false);
  const { user, profile, isProfileComplete, logout } = useAuth();
  const isAdmin = useIsAdmin();
  const navigate = useNavigate();

  const primaryTabs = [...primaryNav, { to: '/profile', label: 'My Profile', icon: UserCheck }];

  // Everything else in the sidebar, under the same headings.
  const moreSections = [
    { title: 'Networking', items: networkingNav },
    { title: 'Productivity', items: productivityNav },
    {
      title: 'Account',
      items: [
        { to: '/settings', label: 'Settings', icon: Settings },
        ...(isAdmin ? [{ to: '/admin/users', label: 'User access', icon: Shield }] : []),
      ],
    },
  ];

  const openPage = (path: string) => {
    setShowMoreDrawer(false);
    navigate(path);
  };

  return (
    <>
      {/* Mobile Bottom Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2 py-1.5 z-40 flex items-center justify-around shadow-lg">
        {!isProfileComplete ? (
          <>
            <button
              type="button"
              onClick={() => {
                if (window.location.pathname === '/profile') {
                  window.dispatchEvent(new CustomEvent('trigger-save-profile'));
                } else {
                  navigate('/profile');
                }
              }}
              className="flex items-center justify-center gap-2 py-2.5 px-6 rounded-xl bg-brand-600 text-white font-semibold text-xs shadow-md shadow-brand-600/30 active:scale-95 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>Complete Profile Setup</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('/admin/users')}
                aria-label="User access"
                className="flex items-center p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              >
                <Shield className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => logout()}
              className="flex items-center gap-1.5 py-2 px-4 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-medium"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </>
        ) : (
          <>
            {primaryTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all relative ${
                      isActive
                        ? 'text-brand-600 font-semibold scale-105'
                        : 'text-slate-500 hover:text-slate-800'
                    }`
                  }
                >
                  <div className="relative">
                    <Icon className="w-5 h-5 mb-0.5" />
                  </div>
                  <span className="whitespace-nowrap text-2xs">{tab.label}</span>
                </NavLink>
              );
            })}

            {/* More Button */}
            <button
              onClick={() => setShowMoreDrawer(true)}
              className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all ${
                showMoreDrawer ? 'text-brand-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Menu className="w-5 h-5 mb-0.5" />
              <span className="text-2xs">More</span>
            </button>
          </>
        )}
      </div>

      {/* More Bottom Sheet / Drawer */}
      {showMoreDrawer && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div
            className="flex-1"
            onClick={() => setShowMoreDrawer(false)}
          />
          <div className="bg-white rounded-t-3xl p-5 shadow-2xl max-h-[85vh] overflow-y-auto space-y-4 animate-slideUp">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <Avatar
                  src={user?.avatarUrl || profile?.avatar_url}
                  name={user?.displayName}
                  className="w-10 h-10 rounded-full ring-2 ring-brand-500/20"
                />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{user?.displayName || 'User'}</h4>
                  <p className="text-xs text-slate-500">{user?.email}</p>
                </div>
              </div>
              <button
                onClick={() => setShowMoreDrawer(false)}
                className="p-2 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Add In Mobile Drawer */}
            <button
              onClick={() => {
                setShowMoreDrawer(false);
                onOpenQuickAdd();
              }}
              className="w-full bg-gradient-to-r from-brand-600 to-purple-600 text-white font-semibold text-sm py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-md shadow-brand-600/20"
            >
              <Plus className="w-4 h-4" />
              <span>Add Networking Record</span>
            </button>

            {/* Grid of Navigation Links */}
            {moreSections.map((section) => (
              <div key={section.title} className="space-y-2">
                <p className="text-2xs font-bold uppercase tracking-wider text-slate-400">{section.title}</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.to}
                        type="button"
                        onClick={() => openPage(item.to)}
                        className="flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors bg-slate-50 hover:bg-brand-50 border-slate-100 text-slate-800"
                      >
                        <div className="w-8 h-8 rounded-xl bg-white flex items-center justify-center text-brand-600 shadow-sm border border-slate-100 shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="min-w-0 text-xs font-semibold leading-tight">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Logout button */}
            <button
              onClick={() => {
                setShowMoreDrawer(false);
                logout();
              }}
              className="w-full py-3 px-4 rounded-xl text-rose-600 font-semibold text-xs bg-rose-50 hover:bg-rose-100 flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
