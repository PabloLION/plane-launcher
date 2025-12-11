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
}

export interface ResolvedLauncherConfig extends LauncherConfig {
  readinessUrl: string;
  readinessTimeoutMs: number;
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
