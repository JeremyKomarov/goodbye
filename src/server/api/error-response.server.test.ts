import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { apiError, handlingApiErrors, PRIVATE_ANSWER, SLOW_ANSWER_MS } =
  await import("./error-response.server");
const { ApiError, API_ERROR_CODES } = await import("@/core/api/api-error");

describe("handlingApiErrors", () => {
  it("passes a response through", async () => {
    const handler = handlingApiErrors("/t", async () => new Response("ok"));
    expect(await (await handler()).text()).toBe("ok");
  });

  it("keeps a thrown ApiError's code and picks its status", async () => {
    const handler = handlingApiErrors("/t", async () => {
      throw new ApiError(API_ERROR_CODES.voting_closed, 0);
    });
    const response = await handler();
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: "voting_closed" } });
  });

  it("turns anything else into internal, with no detail on the wire", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = handlingApiErrors("/t", async () => {
      throw new Error("secret detail");
    });
    const response = await handler();
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain("secret");
  });
});

describe("an API answer's caching", () => {
  const cacheControl = async (handler: () => Promise<Response>) =>
    (await handlingApiErrors("/t", handler)()).headers.get("cache-control");

  it("is private and stored nowhere when the handler says nothing", async () => {
    expect(
      await cacheControl(async () => Response.json({ user_id: "a" })),
    ).toBe(PRIVATE_ANSWER);
  });

  it("is private on a returned failure and on a thrown one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      await cacheControl(async () =>
        apiError(API_ERROR_CODES.not_found, { route: "/t" }),
      ),
    ).toBe(PRIVATE_ANSWER);
    expect(
      await cacheControl(async () => {
        throw new ApiError(API_ERROR_CODES.unauthorized, 401);
      }),
    ).toBe(PRIVATE_ANSWER);
    expect(
      await cacheControl(async () => {
        throw new Error("boom");
      }),
    ).toBe(PRIVATE_ANSWER);
  });

  it("is the handler's own when it sets one", async () => {
    const own = "public, s-maxage=300";
    expect(
      await cacheControl(
        async () => new Response("png", { headers: { "cache-control": own } }),
      ),
    ).toBe(own);
  });
});

describe("apiError", () => {
  it("names the field when there is one", async () => {
    const response = apiError(API_ERROR_CODES.invalid_input, {
      route: "/t",
      field: "name",
    });
    expect(await response.json()).toEqual({
      error: { code: "invalid_input", field: "name" },
    });
  });
});

describe("the log of an answer", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const get = () => new Request("http://test/api/rooms/abc", { method: "GET" });

  it("is one prefixed line for a 5xx: status, method, the route's pattern, time", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = handlingApiErrors(
      "/api/rooms/[slug]",
      async (_: Request) => {
        throw new ApiError(API_ERROR_CODES.upstream_failed, 0);
      },
    );
    expect((await handler(get())).status).toBe(502);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]).toEqual([
      "[goodbye]",
      "api",
      502,
      "GET",
      "/api/rooms/[slug]",
      expect.stringMatching(/^\d+ms$/),
    ]);
  });

  it("is a line for an answer slower than SLOW_ANSWER_MS, and nothing for a quick one", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.useFakeTimers();
    const quick = handlingApiErrors(
      "/t",
      async (_: Request) => new Response("ok"),
    );
    await quick(get());
    expect(log).not.toHaveBeenCalled();
    const slow = handlingApiErrors("/t", async (_: Request) => {
      vi.advanceTimersByTime(SLOW_ANSWER_MS + 1);
      return new Response("ok");
    });
    await slow(get());
    expect(log).toHaveBeenCalledWith(
      "[goodbye]",
      "api slow",
      200,
      "GET",
      "/t",
      `${SLOW_ANSWER_MS + 1}ms`,
    );
  });

  it("keeps a 4xx out of it", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = handlingApiErrors("/t", async () => {
      throw new ApiError(API_ERROR_CODES.not_found, 0);
    });
    await handler();
    expect(error).not.toHaveBeenCalled();
  });

  // Plan 43: `connection()`'s rejection when a build's prerender ends is one of these. Taken for
  // the handler's failure, it was a 500 line in every build's log, for an answer nobody got.
  it("keeps Next's own errors out of it, and throws them on to Next", async () => {
    const { notFound, redirect } = await import("next/navigation");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const next of [() => notFound(), () => redirect("/elsewhere")]) {
      let thrown: unknown;
      try {
        next();
      } catch (caught) {
        thrown = caught;
      }
      const handler = handlingApiErrors("/t", async (_: Request) => {
        throw thrown;
      });
      await expect(handler(get())).rejects.toBe(thrown);
    }
    expect(error).not.toHaveBeenCalled();
  });
});
