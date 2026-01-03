/** Fields that can be overridden by a profile */
export interface ProfileOverrides {
  containerName?: string;
  frontendUrl?: string;
  backendUrl?: string;
  frontendPort?: number;
  backendPort?: number;
  mcpPort?: number;
  imageTag?: string;
  workspaceSlug?: string;
  apiKey?: string;
}

export interface LauncherConfig {
  containerName: string;
  frontendUrl: string;
  backendUrl: string;
  frontendPort: number;
  backendPort: number;
  mcpPort: number;
  imageTag: string;
  healthTimeoutSeconds: number;
  skipStart: boolean;
  skipHealthCheck: boolean;
  logDir: string;
  configPath: string;
  workspaceSlug?: string;
  apiKey?: string;
  mcpEnv: Record<string, string>;
  /** Selected profile name (if any) */
  profile?: string;
  /** Show browser window during onboarding (default: headless) */
  headed?: boolean;
}

export interface ResolvedLauncherConfig extends LauncherConfig {
  readinessUrl: string;
  readinessTimeoutMs: number;
  /** Active profile name for logging */
  activeProfile?: string;
}

export interface LaunchResult {
  startedPlane: boolean;
  reusedPlane: boolean;
}

export interface PlaneStatus {
  containersRunning: boolean;
  healthReady: boolean;
}

export interface JsonErrorPayload {
  timestamp: string;
  message: string;
  type?: string;
  component?: string;
  code?: string;
  retryable?: boolean;
  details?: unknown;
}
