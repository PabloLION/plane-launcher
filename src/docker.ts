import type { LaunchResult, PlaneStatus, ResolvedLauncherConfig } from "./types.js";

export async function ensurePlaneContainers(
  _config?: ResolvedLauncherConfig,
): Promise<LaunchResult> {
  // TODO: implement docker lifecycle management
  return {
    startedPlane: false,
    reusedPlane: true,
  };
}

export async function checkPlaneStatus(): Promise<PlaneStatus> {
  // TODO: inspect docker and health checks
  return {
    containersRunning: false,
    healthReady: false,
  };
}
