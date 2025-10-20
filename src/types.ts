export interface LauncherConfig {
  dockerSocketPath?: string;
  containerName: string;
  readinessUrl: string;
  readinessTimeoutMs: number;
  mcpEnv: Record<string, string>;
  configPath: string;
  errorDir: string;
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
  details?: unknown;
}
