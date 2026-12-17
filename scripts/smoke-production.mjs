const baseUrl = (process.env.ARTEX_SMOKE_BASE_URL || `http://127.0.0.1:${process.env.PORT || "3000"}`).replace(/\/$/, "");

let response;
try {
  response = await fetch(`${baseUrl}/api/health`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  });
} catch {
  console.error("Production liveness check failed: the server could not be reached.");
  process.exitCode = 1;
}

if (response) {
  if (!response.ok) {
    console.error(`Production liveness check failed: /api/health returned HTTP ${response.status}.`);
    process.exitCode = 1;
  } else {
    let payload;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!payload || payload.status !== "ok") {
      console.error("Production liveness check failed: /api/health returned an unexpected response.");
      process.exitCode = 1;
    } else if (!response.headers.get("cache-control")?.includes("no-store")) {
      console.error("Production liveness check failed: health response is cacheable.");
      process.exitCode = 1;
    } else {
      console.log("Production liveness check passed.");
    }
  }
}
