import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { googleAnalyticsMock } = vi.hoisted(() => ({
  googleAnalyticsMock: vi.fn(({ gaId }: { gaId: string }) => (
    <div data-testid="ga-script" data-ga-id={gaId} />
  )),
}));

vi.mock("@next/third-parties/google", () => ({
  GoogleAnalytics: googleAnalyticsMock,
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

import TrackingConsent, {
  CONSENT_KEY,
  GA_EXCLUDE_KEY,
  shouldEnableGoogleAnalytics,
} from "@/components/TrackingConsent";

function setHostname(hostname: string) {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, hostname },
  });
}

describe("TrackingConsent & GA4 gating", () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.unstubAllEnvs();
    setHostname("bayyane.com");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
  });

  it("disables GA4 when NODE_ENV is not production even on a live hostname", () => {
    vi.stubEnv("NODE_ENV", "development");
    setHostname("bayyane.com");
    window.localStorage.setItem(CONSENT_KEY, "accepted");

    expect(shouldEnableGoogleAnalytics()).toBe(false);
    render(<TrackingConsent />);
    expect(googleAnalyticsMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ga-script")).not.toBeInTheDocument();
  });

  it.each(["localhost", "127.0.0.1", "[::1]", "app.localhost"])(
    "disables GA4 in production when hostname is local (%s)",
    (hostname) => {
      vi.stubEnv("NODE_ENV", "production");
      setHostname(hostname);
      window.localStorage.setItem(CONSENT_KEY, "accepted");

      expect(shouldEnableGoogleAnalytics()).toBe(false);
      render(<TrackingConsent />);
      expect(googleAnalyticsMock).not.toHaveBeenCalled();
    }
  );

  it("disables GA4 on live production domain when ga_exclude is true", () => {
    vi.stubEnv("NODE_ENV", "production");
    setHostname("bayyane.com");
    window.localStorage.setItem(CONSENT_KEY, "accepted");
    window.localStorage.setItem(GA_EXCLUDE_KEY, "true");

    expect(shouldEnableGoogleAnalytics()).toBe(false);
    render(<TrackingConsent />);
    expect(googleAnalyticsMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ga-script")).not.toBeInTheDocument();
  });

  it("does not load GA4 when user clicks Accept while ga_exclude is true", () => {
    vi.stubEnv("NODE_ENV", "production");
    setHostname("bayyane.com");
    window.localStorage.setItem(GA_EXCLUDE_KEY, "true");

    render(<TrackingConsent />);
    fireEvent.click(screen.getByRole("button", { name: "accept" }));

    expect(googleAnalyticsMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ga-script")).not.toBeInTheDocument();
  });

  it("loads both existing GA4 Measurement IDs in production on live domain after consent when not excluded", () => {
    vi.stubEnv("NODE_ENV", "production");
    setHostname("bayyane.com");
    window.localStorage.setItem(CONSENT_KEY, "accepted");

    expect(shouldEnableGoogleAnalytics()).toBe(true);
    render(<TrackingConsent />);

    const scripts = screen.getAllByTestId("ga-script");
    expect(scripts).toHaveLength(2);
    expect(scripts.map((el) => el.getAttribute("data-ga-id"))).toEqual([
      "G-20M29XR18S",
      "G-BHTLHQH5HF",
    ]);
  });

  it("does not throw when localStorage access fails", () => {
    vi.stubEnv("NODE_ENV", "production");
    setHostname("bayyane.com");
    const getItemSpy = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("Storage blocked");
      });

    expect(() => shouldEnableGoogleAnalytics()).not.toThrow();
    expect(shouldEnableGoogleAnalytics()).toBe(false);
    expect(() => render(<TrackingConsent />)).not.toThrow();
    expect(googleAnalyticsMock).not.toHaveBeenCalled();

    getItemSpy.mockRestore();
  });
});
