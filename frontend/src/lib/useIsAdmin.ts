import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from '../context/AuthContext';

/** Asks the server, so the menus follow its ADMIN_EMAIL setting. */
export function useIsAdmin(): boolean {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ['admin-access', user?.userId],
    queryFn: () => api.get<{ isAdmin: boolean }>('/admin/access'),
    enabled: Boolean(user),
    staleTime: Infinity,
  });
  return data?.isAdmin === true;
}
