import { afterEach, expect, it, vi } from "vitest";
import { APP_BANNER_AUTO_EXIT_MS, APP_BANNER_START_SECONDS } from "@/components/youku/app-banner-timing";

afterEach(() => vi.useRealTimers());

it("keeps the download app banner on screen for 15 seconds before it times out", () => {
  vi.useFakeTimers();
  const close = vi.fn();
  const timer = setTimeout(close, APP_BANNER_AUTO_EXIT_MS);
  vi.advanceTimersByTime(14_999);
  expect(close).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(close).toHaveBeenCalledTimes(1);
  clearTimeout(timer);
});

it("counts down from the same 15 seconds the banner shows", () => {
  expect(APP_BANNER_START_SECONDS).toBe(15);
});
