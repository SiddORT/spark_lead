import { useAuth } from "@/components/auth-provider";
import { getGetUsersMapQueryKey, useGetUsersMap } from "@workspace/api-client-react";

export function useUserMap() {
  const { hasPermission } = useAuth();
  const enabled = hasPermission('leads','read') || hasPermission('leads','create') || hasPermission('leads','update') || hasPermission('team','read');
  const { data, isLoading } = useGetUsersMap({query:{queryKey:getGetUsersMapQueryKey(),enabled}});
  const users = enabled ? data : undefined;
  
  const map = new Map(users?.map(u => [u.id, u]) || []);
  
  const resolveName = (id?: string | null) => {
     if (!id) return 'Unassigned';
     return map.get(id)?.displayName || 'Unavailable user';
  };

  return { map, resolveName, isLoading, users: users || [] };
}
