import { afterEach, describe, expect, it, vi } from "vitest";
import relay from "../../netlify-relay/netlify/edge-functions/relay";

afterEach(() => vi.unstubAllGlobals());

describe("Netlify movie relay", () => {
  it("preserves byte ranges and MovieBox playback headers without buffering", async () => {
    const upstream = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response("movie-bytes", {
      status: 206,
      headers: {
        "content-type": "video/mp4",
        "content-length": "11",
        "content-range": "bytes 100-110/1000",
        "accept-ranges": "bytes",
      },
    }));
    vi.stubGlobal("fetch", upstream);

    const response = await relay(new Request("https://relay.example/?u=https%3A%2F%2Fcdn.hakunaymatata.com%2Fmovie.mp4%3Fsign%3Dabc", {
      headers: {
        range: "bytes=100-110",
        "if-range": '"etag"',
        referer: "https://mzfi.me/",
        "x-vip-restrict": "0",
        "x-no-high-risk-restrict": "0",
      },
    }));

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 100-110/1000");
    expect(await response.text()).toBe("movie-bytes");
    const init = upstream.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = new Headers(init?.headers);
    expect(headers.get("range")).toBe("bytes=100-110");
    expect(headers.get("if-range")).toBe('"etag"');
    expect(headers.get("x-vip-restrict")).toBe("0");
    expect(headers.get("x-no-high-risk-restrict")).toBe("0");
    expect(headers.get("accept-encoding")).toBe("identity");
  });

  it("passes a complete movie response through unchanged", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("complete-file", {
      status: 200,
      headers: { "content-type": "video/mp4", "content-length": "13" },
    })));
    const response = await relay(new Request("https://relay.example/?u=https%3A%2F%2Fcdn.hakunaymatata.com%2Fmovie.mp4"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-length")).toBe("13");
    expect(await response.text()).toBe("complete-file");
  });

  it("rejects missing and disallowed targets", async () => {
    expect((await relay(new Request("https://relay.example/"))).status).toBe(400);
    expect((await relay(new Request("https://relay.example/?u=https%3A%2F%2Fexample.com%2Ffile.mp4"))).status).toBe(403);
  });
});
