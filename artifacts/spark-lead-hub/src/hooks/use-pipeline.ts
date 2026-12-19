import { responseMessage, failureMessage } from "@/lib/feedback";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

export interface PipelineStatus {
  id: string;
  stageId: string;
  name: string;
  displayName: string;
  description?: string | null;
  color: string;
  sortOrder: number;
  isWon: boolean;
  isLost: boolean;
  isActive: boolean;
}

export interface PipelineStage {
  id: string;
  name: string;
  displayName: string;
  description?: string | null;
  color: string;
  icon?: string | null;
  sortOrder: number;
  isTerminal: boolean;
  isActive: boolean;
  statuses: PipelineStatus[];
}

function authHeaders() {
  const token = localStorage.getItem("slh_token");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function pipelineFetch(path: string, init: RequestInit) {
  const item = path.includes('/statuses') ? 'status' : 'stage';
  const verb = init.method === 'DELETE' ? 'delete' : init.method === 'PATCH' ? 'edit' : init.method === 'POST' ? 'create' : 'view';
  const res = await fetch(path, init).catch(error => { throw Error(failureMessage(error)); });
  if (!res.ok) {
    const body = await res.clone().json().catch(() => null);
    if (res.status === 409 && body?.impact && item === 'status' && verb === 'edit') return res;
    throw Error(responseMessage(res.status, body, `${verb} this ${item}`));
  }
  return res;
}

async function fetchStages(): Promise<PipelineStage[]> {
  const res = await pipelineFetch("/api/pipeline/stages", { headers: authHeaders() });
  return res.json();
}

async function createStage(data: any): Promise<PipelineStage> {
  const res = await pipelineFetch("/api/pipeline/stages", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return res.json();
}

async function updateStage(id: string, data: any): Promise<PipelineStage> {
  const res = await pipelineFetch(`/api/pipeline/stages/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return res.json();
}

async function deleteStage(id: string): Promise<void> {
  const res = await pipelineFetch(`/api/pipeline/stages/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

}

async function createStatus(data: any): Promise<PipelineStatus> {
  const res = await pipelineFetch("/api/pipeline/statuses", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return res.json();
}

async function updateStatus(id: string, data: any): Promise<PipelineStatus> {
  const res = await pipelineFetch(`/api/pipeline/statuses/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  if(res.status===409){const preview=await res.json();if(!preview.impact||!window.confirm(`This change will create ${preview.impact} new project(s) from matching leads. Existing project links will remain unchanged. Continue?`))throw Error('No changes made.');return updateStatus(id,{...data,confirmImpact:preview.confirmation})}
  return res.json();
}

async function deleteStatus(id: string): Promise<void> {
  const res = await pipelineFetch(`/api/pipeline/statuses/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

}

export const PIPELINE_STAGES_KEY = ["pipeline", "stages"];

export function usePipelineStages() {
  return useQuery({ queryKey: PIPELINE_STAGES_KEY, queryFn: fetchStages, staleTime: 60_000 });
}

export function useCreateStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createStage,
    onSuccess: () => qc.invalidateQueries({ queryKey: PIPELINE_STAGES_KEY }),
  });
}

export function useUpdateStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updateStage(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: PIPELINE_STAGES_KEY }),
  });
}

export function useDeleteStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteStage(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: PIPELINE_STAGES_KEY }),
  });
}

export function useCreateStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createStatus,
    onSuccess: () => qc.invalidateQueries({ queryKey: PIPELINE_STAGES_KEY }),
  });
}

export function useUpdateStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updateStatus(id, data),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useDeleteStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteStatus(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: PIPELINE_STAGES_KEY }),
  });
}
