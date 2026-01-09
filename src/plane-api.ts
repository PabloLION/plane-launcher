/**
 * Plane API client for workspace and project operations.
 * Used by setup flow to check existing resources before creating new ones.
 */

import { info, warn } from "./logger.js";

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

async function apiRequest<T>(
  config: ApiClientConfig,
  path: string,
): Promise<T | null> {
  const url = `${config.backendUrl}${path}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: { "X-API-Key": config.apiKey },
      signal: controller.signal,
    });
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
