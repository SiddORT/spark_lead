import { getGetCompaniesQueryKey, getGetServicesQueryKey, useGetCompanies, useGetServices } from '@workspace/api-client-react';
import { useAuth } from '@/components/auth-provider';

// Lead forms and filters must not fetch a restricted directory or display a cached copy.
export function useCompanyOptions() {
  const enabled = useAuth().hasPermission('companies', 'read');
  const query = useGetCompanies({ query: { queryKey: getGetCompaniesQueryKey(), enabled } });
  return enabled ? query.data ?? [] : [];
}
export function useServiceOptions() {
  const enabled = useAuth().hasPermission('services', 'read');
  const query = useGetServices({ query: { queryKey: getGetServicesQueryKey(), enabled } });
  return enabled ? query.data ?? [] : [];
}
