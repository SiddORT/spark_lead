import { failureMessage, responseMessage } from "@/lib/feedback";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth-provider";
export type Person = { id: string; name: string };
export function useDelivery() {
  const { token, hasPermission } = useAuth(),
    cache = useQueryClient();
  const can = (action: string) => hasPermission("projects", action);
  async function request(path: string, method = "GET", body?: unknown) {
    const binary = body instanceof File;
    const res = await fetch(`${import.meta.env.BASE_URL}api/projects/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": binary
          ? "application/octet-stream"
          : "application/json",
      },
      body: binary ? body : JSON.stringify(body),
    }).catch(error => { throw Error(failureMessage(error)); });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json)
      throw Error(responseMessage(res.status, json, "access or change this project"));
    return json;
  }
  const refresh = () =>
    cache.invalidateQueries({
      predicate: (q) => String(q.queryKey[0]).startsWith("/api/projects"),
    });
  return { request, refresh, can };
}
export function usePeople(enabled: boolean) {
  const { request } = useDelivery();
  return useQuery<Person[]>({
    queryKey: ["/api/projects/people"],
    queryFn: () => request("people"),
    enabled,
  });
}
export function localDay() {
  const now = new Date();
  return new Date(+now - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
