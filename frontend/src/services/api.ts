import {
  AIProviderStatus,
  BackendHealth,
  DishRecommendationResponse,
  ExpenseCreatePayload,
  ExpenseDeleteResponse,
  ExpenseListResponse,
  ExpenseRecord,
  ExpenseSummaryResponse,
  ExpenseUpdatePayload,
  MealPlanAPIResponse,
  MealPlanRequestPayload,
  MealSession,
  ParticipantDeleteResponse,
  ParticipantListResponse,
  SessionCreatePayload,
  SessionDeleteResponse,
  SessionListResponse,
  SessionParticipant,
  SessionResumeResponse,
  SessionStats,
  SessionStatus,
  SessionUpdatePayload,
  SettlementResponse,
  ShoppingFilter,
  ShoppingItemCreatePayload,
  ShoppingItemDeleteResponse,
  ShoppingItemUpdatePayload,
  ShoppingListResponse,
} from '../types/meal';

const API_V1_PREFIX = '/api/v1';

export function resolveApiBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl ?? '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\/+$/, '');
  if (!trimmed) {
    return API_V1_PREFIX;
  }
  if (trimmed === API_V1_PREFIX || trimmed.endsWith(API_V1_PREFIX)) {
    return trimmed;
  }
  if (trimmed.endsWith('/api')) {
    return `${trimmed}/v1`;
  }
  return `${trimmed}${API_V1_PREFIX}`;
}

const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
const HEALTH_TIMEOUT_MS = 12000;
const REQUEST_TIMEOUT_MS = 15000;
const AI_REQUEST_TIMEOUT_MS = 60000;

export function buildApiUrl(path: string): string {
  const withLeadingSlash = path.startsWith('/') ? path : `/${path}`;
  const normalizedPath = withLeadingSlash.startsWith(`${API_V1_PREFIX}/`)
    ? withLeadingSlash.slice(API_V1_PREFIX.length)
    : withLeadingSlash === API_V1_PREFIX
      ? ''
      : withLeadingSlash;
  return `${API_BASE_URL}${normalizedPath}`;
}

function extractErrorMessage(body: unknown, fallback: string): string {
  if (typeof body !== 'object' || body === null) {
    return fallback;
  }
  if ('detail' in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: string; loc?: unknown[] };
      if (first?.msg) {
        return first.msg;
      }
    }
  }
  if ('message' in body && typeof (body as { message: unknown }).message === 'string') {
    return (body as { message: string }).message;
  }
  return fallback;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);

  try {
    const response = await fetch(buildApiUrl(path), {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
      cache: 'no-store',
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data: unknown = isJson ? await response.json() : null;

    if (!response.ok) {
      const fallback = `Request failed with HTTP ${response.status}`;
      throw new Error(extractErrorMessage(data, fallback));
    }

    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out while contacting the BazaarBol API.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchBackendHealth(externalSignal?: AbortSignal): Promise<BackendHealth> {
  const data = await requestJson<unknown>(
    '/health',
    { method: 'GET', signal: externalSignal },
    HEALTH_TIMEOUT_MS,
  );

  if (
    typeof data !== 'object' ||
    data === null ||
    !('status' in data) ||
    !('app' in data) ||
    !('version' in data)
  ) {
    throw new Error('Unexpected health response payload');
  }

  const payload = data as BackendHealth;
  if (payload.status !== 'healthy') {
    throw new Error(`Backend reported status "${payload.status}"`);
  }

  return payload;
}

export function getHealthEndpointDisplay(): string {
  return buildApiUrl('/health');
}

export async function getAIStatus(): Promise<AIProviderStatus> {
  return requestJson<AIProviderStatus>('/ai/status', { method: 'GET' });
}

export async function createSession(payload: SessionCreatePayload): Promise<MealSession> {
  return requestJson<MealSession>('/sessions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getSessions(params?: {
  status?: SessionStatus;
  limit?: number;
  offset?: number;
}): Promise<SessionListResponse> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.limit !== undefined) query.set('limit', String(params.limit));
  if (params?.offset !== undefined) query.set('offset', String(params.offset));
  const qs = query.toString();
  return requestJson<SessionListResponse>(`/sessions${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

export async function getSession(sessionId: string): Promise<MealSession> {
  return requestJson<MealSession>(`/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'GET',
  });
}

export async function updateSession(
  sessionId: string,
  payload: SessionUpdatePayload,
): Promise<MealSession> {
  return requestJson<MealSession>(`/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateSessionStatus(
  sessionId: string,
  status: SessionStatus,
): Promise<MealSession> {
  return requestJson<MealSession>(`/sessions/${encodeURIComponent(sessionId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function resumeSession(sessionId: string): Promise<SessionResumeResponse> {
  return requestJson<SessionResumeResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/resume`,
    {
      method: 'POST',
    },
  );
}

export async function deleteSession(sessionId: string): Promise<SessionDeleteResponse> {
  return requestJson<SessionDeleteResponse>(`/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export async function getSessionStats(): Promise<SessionStats> {
  return requestJson<SessionStats>('/sessions/stats', {
    method: 'GET',
  });
}

export async function recommendDishes(
  sessionId: string,
  payload: MealPlanRequestPayload,
): Promise<DishRecommendationResponse> {
  return requestJson<DishRecommendationResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/recommend`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );
}

export async function quickPlanFromNote(
  payload: MealPlanRequestPayload,
): Promise<MealPlanAPIResponse> {
  return requestJson<MealPlanAPIResponse>(
    '/sessions/quick-plan',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );
}

export async function generateMealPlan(
  sessionId: string,
  payload: MealPlanRequestPayload,
): Promise<MealPlanAPIResponse> {
  return requestJson<MealPlanAPIResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/plan`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );
}

export async function getSessionPlan(sessionId: string): Promise<MealPlanAPIResponse> {
  return requestJson<MealPlanAPIResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/plan`,
    { method: 'GET' },
  );
}

// --- Milestone 4: Shopping List ---

export async function getShoppingList(
  sessionId: string,
  status: ShoppingFilter = 'all',
): Promise<ShoppingListResponse> {
  const qs = status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return requestJson<ShoppingListResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/shopping-list${qs}`,
    { method: 'GET' },
  );
}

export async function addShoppingItem(
  sessionId: string,
  payload: ShoppingItemCreatePayload,
): Promise<ShoppingListResponse> {
  return requestJson<ShoppingListResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/shopping-list/items`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateShoppingItem(
  sessionId: string,
  itemId: string,
  payload: ShoppingItemUpdatePayload,
): Promise<ShoppingListResponse> {
  return requestJson<ShoppingListResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/shopping-list/items/${encodeURIComponent(itemId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteShoppingItem(
  sessionId: string,
  itemId: string,
): Promise<ShoppingItemDeleteResponse> {
  return requestJson<ShoppingItemDeleteResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/shopping-list/items/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' },
  );
}

// --- Milestone 4: Participants ---

export async function getParticipants(sessionId: string): Promise<ParticipantListResponse> {
  return requestJson<ParticipantListResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/participants`,
    { method: 'GET' },
  );
}

export async function addParticipant(
  sessionId: string,
  name: string,
): Promise<SessionParticipant> {
  return requestJson<SessionParticipant>(
    `/sessions/${encodeURIComponent(sessionId)}/participants`,
    {
      method: 'POST',
      body: JSON.stringify({ name }),
    },
  );
}

export async function autoSetupParticipants(
  sessionId: string,
): Promise<ParticipantListResponse> {
  return requestJson<ParticipantListResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/participants/auto-setup`,
    { method: 'POST' },
  );
}

export async function updateParticipant(
  sessionId: string,
  participantId: string,
  name: string,
): Promise<SessionParticipant> {
  return requestJson<SessionParticipant>(
    `/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(participantId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    },
  );
}

export async function deleteParticipant(
  sessionId: string,
  participantId: string,
): Promise<ParticipantDeleteResponse> {
  return requestJson<ParticipantDeleteResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(participantId)}`,
    { method: 'DELETE' },
  );
}

// --- Milestone 4: Expenses, Summary & Settlement ---

export async function getExpenses(sessionId: string): Promise<ExpenseListResponse> {
  return requestJson<ExpenseListResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/expenses`,
    { method: 'GET' },
  );
}

export async function addExpense(
  sessionId: string,
  payload: ExpenseCreatePayload,
): Promise<ExpenseRecord> {
  return requestJson<ExpenseRecord>(
    `/sessions/${encodeURIComponent(sessionId)}/expenses`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateExpense(
  sessionId: string,
  expenseId: string,
  payload: ExpenseUpdatePayload,
): Promise<ExpenseRecord> {
  return requestJson<ExpenseRecord>(
    `/sessions/${encodeURIComponent(sessionId)}/expenses/${encodeURIComponent(expenseId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteExpense(
  sessionId: string,
  expenseId: string,
): Promise<ExpenseDeleteResponse> {
  return requestJson<ExpenseDeleteResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/expenses/${encodeURIComponent(expenseId)}`,
    { method: 'DELETE' },
  );
}

export async function getExpenseSummary(
  sessionId: string,
): Promise<ExpenseSummaryResponse> {
  return requestJson<ExpenseSummaryResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/expenses/summary`,
    { method: 'GET' },
  );
}

export async function getSettlement(sessionId: string): Promise<SettlementResponse> {
  return requestJson<SettlementResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/settlement`,
    { method: 'GET' },
  );
}
