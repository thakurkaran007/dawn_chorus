"use client";

import { useEffect, useState, useCallback } from "react";
import { SiteHeader } from "@/components/site-header";
import { SummaryStrip } from "@/components/summary-strip";
import { StationPanel } from "@/components/station-panel";
import { LiveFeed } from "@/components/live-feed";
import { ActivityChart } from "@/components/activity-chart";
import { SpeciesPanel } from "@/components/species-panel";
import { HabitatHealthPanel } from "@/components/habitat-health-panel";
import {
  api,
  ApiError,
  type DeviceStatus,
  type RecentEvent,
  type StatsAggregate,
} from "@/lib/api";

const EVENTS_POLL_MS = 8000;
const DEVICES_POLL_MS = 15000;

export function Dashboard() {
  const [devices, setDevices] = useState<DeviceStatus[] | null>(null);
  const [events, setEvents] = useState<RecentEvent[] | null>(null);
  const [stats, setStats] = useState<StatsAggregate | null>(null);

  const [window, setWindowParam] = useState("24h");
  const [error, setError] = useState<string | null>(null);
  const [reachable, setReachable] = useState(true);

  const [devicesLoading, setDevicesLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);

  // Single-station deployment: the /status route still returns an array
  // (so nothing needs to change if a second device ever joins), we just
  // always render the first entry as the one and only station.
  const primaryDevice = devices?.[0] ?? null;

  const loadDevices = useCallback(async () => {
    try {
      const data = await api.getDevices();
      setDevices(data);
      setReachable(true);
      setError(null);
    } catch (err) {
      setReachable(false);
      setError(err instanceof ApiError ? err.message : "Failed to load devices.");
    } finally {
      setDevicesLoading(false);
    }
  }, []);

  const loadEvents = useCallback(async () => {
    try {
      const data = await api.getRecentEvents({ limit: 30 });
      setEvents(data);
      setReachable(true);
    } catch (err) {
      setReachable(false);
      setError(err instanceof ApiError ? err.message : "Failed to load events.");
    } finally {
      setEventsLoading(false);
    }
  }, []);

  const loadStats = useCallback(async () => {
    try {
      const data = await api.getStats({ window });
      setStats(data);
      setReachable(true);
    } catch (err) {
      setReachable(false);
      setError(err instanceof ApiError ? err.message : "Failed to load stats.");
    } finally {
      setStatsLoading(false);
    }
  }, [window]);

  // Events and stats are fetched together on every poll — the graph and
  // species panel should move in lockstep with the live feed, not lag
  // behind on their own slower timer.
  const loadRecent = useCallback(async () => {
    await Promise.all([loadEvents(), loadStats()]);
  }, [loadEvents, loadStats]);

  useEffect(() => {
    loadDevices();
    const id = setInterval(loadDevices, DEVICES_POLL_MS);
    return () => clearInterval(id);
  }, [loadDevices]);

  useEffect(() => {
    setEventsLoading(true);
    setStatsLoading(true);
    loadRecent();
    const id = setInterval(loadRecent, EVENTS_POLL_MS);
    return () => clearInterval(id);
  }, [loadRecent]);

  return (
    <div className="min-h-screen">
      <SiteHeader
        reachable={reachable}
        deviceOnline={devicesLoading && !devices ? null : (primaryDevice?.online ?? false)}
      />

      <SummaryStrip
        totalDetections={stats?.total_detections ?? null}
        window={window}
        onWindowChange={setWindowParam}
      />

      {error && (
        <div className="mx-auto max-w-6xl px-6 pt-6">
          <div className="rounded-md border border-brick-muted bg-brick-muted/40 px-4 py-3 text-sm text-brick">
            {error} Refresh once it&rsquo;s back up.
          </div>
        </div>
      )}

      <StationPanel device={primaryDevice} loading={devicesLoading} />

      <section className="mx-auto max-w-6xl px-6 pb-16">
        {/* Habitat health first — it's the "how's the site doing" summary,
            averaged over the same window the charts below use. */}
        <HabitatHealthPanel
          //@ts-ignore
          data={stats?.habitat_health ?? null}
          loading={statsLoading}
          window={window}
        />

        {/* Charts up top, side by side, so they're visible without scrolling
            past the whole live feed to reach them. */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <ActivityChart data={stats?.hourly_activity ?? null} loading={statsLoading} />
          <SpeciesPanel counts={stats?.species_counts ?? null} loading={statsLoading} />
        </div>

        <div className="mt-5">
          <LiveFeed events={events} loading={eventsLoading} />
        </div>
      </section>

      <footer className="border-t border-moss-line px-6 py-6 text-center font-mono text-[11px] text-ink-muted">
        collector: {process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080"}
      </footer>
    </div>
  );
}
