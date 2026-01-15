/**
 * Plane API client for workspace and project operations.
 * Used by setup flow to check existing resources before creating new ones.
 */

import { info, warn } from "./logger.js";
import { retryWithBackoff } from "./retry.js";
import type { InstanceStatus, InstanceStatusApiResponse } from "./types.js";

export interface PlaneWorkspace {
  id: string;
  slug: string;
  name: string;
}

export interface PlaneProject {
  id: string;
  identifier: string;
  name: string;
  description: string;
}

interface ApiClientConfig {
  apiKey: string;
  backendUrl: string;
}

/** Default timeout for API requests in milliseconds */
const API_TIMEOUT_MS = 30_000;

/**
 * Fetch JSON with timeout support.
 * Returns null on any error (network, timeout, non-2xx response).
 */
async function fetchWithTimeout<T>(
  url: string,
  headers?: Record<string, string>,
): Promise<T | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const options: RequestInit = { signal: controller.signal };
    if (headers) {
      options.headers = headers;
    }
    const res = await fetch(url, options);
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function apiRequest<T>(
  config: ApiClientConfig,
  path: string,
): Promise<T | null> {
  const url = `${config.backendUrl}${path}`;
  return fetchWithTimeout<T>(url, { "X-API-Key": config.apiKey });
}

function publicApiRequest<T>(
  backendUrl: string,
  path: string,
): Promise<T | null> {
  const url = `${backendUrl}${path}`;
  return fetchWithTimeout<T>(url);
}

/**
 * Check Plane instance status (fresh vs existing).
 * This endpoint requires no authentication.
 *
 * @param backendUrl - Plane backend URL (e.g., http://localhost:8000)
 * @returns Instance status or null on error
 */
export async function checkInstanceStatus(
  backendUrl: string,
): Promise<InstanceStatus | null> {
  const response = await publicApiRequest<InstanceStatusApiResponse>(
    backendUrl,
    "/api/instances/",
  );

  if (!response?.instance) {
    return null;
  }

  return {
    isSetupDone: response.instance.is_setup_done,
  };
}

/**
 * Check Plane instance status with retry on transient failures.
 * Uses exponential backoff per NFR6.
 *
 * @param backendUrl - Plane backend URL (e.g., http://localhost:8000)
 * @returns Instance status or null after all retries exhausted
 */
export async function checkInstanceStatusWithRetry(
  backendUrl: string,
): Promise<InstanceStatus | null> {
  return retryWithBackoff(() => checkInstanceStatus(backendUrl), {
    operationLabel: "Instance status check",
  });
}

/**
 * Check if a workspace exists by its slug.
 * @returns Workspace data if exists, null otherwise
 */
export async function getWorkspaceBySlug(
  config: ApiClientConfig,
  slug: string,
): Promise<PlaneWorkspace | null> {
  const result = await apiRequest<PlaneWorkspace>(
    config,
    `/api/v1/workspaces/${slug}/`,
  );
  if (result) {
    info(`Found existing workspace: ${result.name} (${result.slug})`);
  }
  return result;
}

/**
 * List all projects in a workspace.
 * @returns Array of projects, empty array if workspace not found or error
 */
export async function listProjects(
  config: ApiClientConfig,
  workspaceSlug: string,
): Promise<PlaneProject[]> {
  // API may return paginated { results: [...] } or direct array depending on version
  const result = await apiRequest<{ results: PlaneProject[] } | PlaneProject[]>(
    config,
    `/api/v1/workspaces/${workspaceSlug}/projects/`,
  );

  if (!result) {
    return [];
  }

  // Handle paginated response
  if ("results" in result && Array.isArray(result.results)) {
    return result.results;
  }

  // Handle direct array response
  if (Array.isArray(result)) {
    return result;
  }

  return [];
}

/**
 * Check if we have valid credentials to access Plane API.
 * @returns true if API key is valid and can access Plane
 */
export async function validateCredentials(
  config: ApiClientConfig,
): Promise<boolean> {
  const result = await apiRequest<{ id: string }>(config, "/api/v1/users/me/");
  return result !== null;
}

/**
 * Check if a workspace exists and we have access to it.
 * Used to determine if we need browser onboarding or can reuse existing workspace.
 */
export async function checkWorkspaceAccess(
  config: ApiClientConfig,
  slug: string,
): Promise<{ exists: boolean; workspace: PlaneWorkspace | null }> {
  const workspace = await getWorkspaceBySlug(config, slug);
  return {
    exists: workspace !== null,
    workspace,
  };
}
