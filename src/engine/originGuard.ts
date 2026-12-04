/* Sirna — 100% Local Official-Origin Guard & Anti-Mirror Integrity Verifier.
   Zero outbound network requests, zero telemetry. Verifies canonical host & top-frame context strictly in-browser. */

export const OFFICIAL_ORIGIN_HOST = "sirna.limaraya.com";
export const OFFICIAL_ORIGIN_URL = "https://sirna.limaraya.com/";
export const OFFICIAL_REPO_URL = "https://github.com/bobbyfch/sirna";

export type OriginTrustStatus = "official" | "local-dev" | "unofficial-mirror";

export interface OriginTrustReport {
  status: OriginTrustStatus;
  host: string;
  protocol: string;
  officialUrl: string;
  isFramed: boolean;
}

const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1", "0.0.0.0"]);

export function evaluateOriginTrust(
  hostname: string,
  protocol = "https:",
  isFramed = false,
): OriginTrustReport {
  const host = (hostname || "").trim().toLowerCase();
  const proto = (protocol || "").trim().toLowerCase();

  let status: OriginTrustStatus;
  if (isFramed) {
    status = "unofficial-mirror";
  } else if (host === OFFICIAL_ORIGIN_HOST && proto === "https:") {
    status = "official";
  } else if (
    proto === "file:" ||
    LOCAL_DEV_HOSTS.has(host) ||
    host.endsWith(".localhost")
  ) {
    status = "local-dev";
  } else {
    status = "unofficial-mirror";
  }

  return {
    status,
    host: host || "unknown",
    protocol: proto || "unknown",
    officialUrl: OFFICIAL_ORIGIN_URL,
    isFramed,
  };
}

export function getRuntimeOriginTrust(): OriginTrustReport {
  if (typeof window === "undefined" || !window.location) {
    return evaluateOriginTrust("localhost", "http:", false);
  }
  let isFramed = false;
  try {
    isFramed = window.self !== window.top;
  } catch {
    isFramed = true;
  }
  return evaluateOriginTrust(
    window.location.hostname,
    window.location.protocol,
    isFramed,
  );
}
