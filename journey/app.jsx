// Root app — assembles HUD + Hero + Summary + Verified + Journey + Tweaks
// Tweaks expose: spectacle level, density, preview step count, layout direction.

const { useState: aUseState, useEffect: aUseEffect, useMemo: aUseMemo } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "previewSteps": 800000,
  "useRealCount": true,
  "spectacle": "max",
  "density": "smart",
  "hudPercentMode": "scientific"
}/*EDITMODE-END*/;

const TOTAL = 187_000_000_000;
const ACTUAL_CURRENT = 1_163_464; // The real total on 2026-12-25, until the live one arrives.

// The pace on the projection card is what the club really walked in the last
// 12 months. No assumptions, so it can be a silly number of years. That's fine.
function stepsInLastYear(walks) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  const since = d.toISOString().slice(0, 10);
  return walks.reduce((sum, w) => sum + (w.day > since ? w.steps : 0), 0);
}

// ── Supabase data layer ─────────────────────────────────────────────────────
// Live counter from v_step_totals; the walks come straight from claims.
// Schema: supabase/migrations/20260518000000_journey_page.sql
function mapWalker(row) {
  const tierNum = parseInt(String(row.tier || "").replace(/[^0-9]/g, ""), 10) || 10;
  const firstName = (row.holder || "").split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
  const where = row.state
    ? row.city + ", " + row.state
    : (row.city ? row.city + ", " + (row.country || "") : (row.country || "—"));
  const d = row.date ? new Date(row.date + "T00:00:00") : null;
  return {
    name: row.holder || "Walker",
    handle: "@" + (firstName || "walker"),
    tier: tierNum,
    steps: row.steps || 0,
    where: where,
    date: d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "",
    day: row.date || "",
    first: false,   // Set below, once every walk is in
    streak: 1,      // Computed server-side later if needed
  };
}

function useLiveData() {
  const [data, setData] = aUseState({ steps: null, walkers: null });
  aUseEffect(() => {
    if (typeof window === "undefined" || !window.supabase) return;
    if (typeof SUPABASE_URL === "undefined" || typeof SUPABASE_ANON_KEY === "undefined") return;
    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    Promise.all([
      sb.from("v_step_totals").select("*").single(),
      // Every verified walk, newest first. The gallery shows the latest, and the
      // pace and the first-timers need the rest.
      sb.from("claims")
        .select("holder, tier, steps, date, time_seconds, cities(city, country, state)")
        .eq("verified", true)
        .order("date", { ascending: false })
        .order("time_seconds", { ascending: true }),
    ]).then(([totalsRes, walkersRes]) => {
      if (totalsRes.error) console.warn("[journey] v_step_totals:", totalsRes.error.message);
      if (walkersRes.error) console.warn("[journey] claims:", walkersRes.error.message);
      const steps = totalsRes.data && totalsRes.data.total_steps != null
        ? Number(totalsRes.data.total_steps)
        : null;
      const walkers = (walkersRes.data || []).map(r => mapWalker(Object.assign({}, r, r.cities || {})))
        .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
      // Somebody's first walk is the oldest one with their name on it.
      const seen = new Set();
      walkers.slice().reverse().forEach(w => { w.first = !seen.has(w.name); seen.add(w.name); });
      setData({ steps, walkers });
    }).catch(err => console.warn("[journey] supabase fetch error:", err));
  }, []);
  return data;
}

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const live = useLiveData();

  const currentSteps = t.useRealCount
    ? (live.steps !== null ? live.steps : ACTUAL_CURRENT)
    : t.previewSteps;
  const percent = (currentSteps / TOTAL) * 100;

  const { nextMilestone, lastMilestone, nextProgress } = aUseMemo(() => {
    const past = window.MILESTONES.filter(m => currentSteps >= m.steps);
    const future = window.MILESTONES.filter(m => currentSteps < m.steps);
    const last = past[past.length - 1] || null;
    const next = future[0] || window.MILESTONES[window.MILESTONES.length - 1];
    const prevFloor = last ? last.steps : 0;
    const denom = (next.steps - prevFloor) || 1;
    const np = Math.min(1, Math.max(0, (currentSteps - prevFloor) / denom));
    return { lastMilestone: last, nextMilestone: next, nextProgress: np };
  }, [currentSteps]);

  // Years to go, if every year from here is like the last one
  const walks = (live.walkers && live.walkers.length > 0) ? live.walkers : window.VERIFIED;
  const yearlySteps = stepsInLastYear(walks);
  const etaYears = yearlySteps ? Math.max(0, TOTAL - currentSteps) / yearlySteps : null;

  // Apply spectacle level
  aUseEffect(() => {
    const root = document.documentElement;
    if (t.spectacle === "off") {
      root.style.setProperty("--motion", "0");
    } else {
      root.style.removeProperty("--motion");
    }
    // Toggle starfield + glow animations via class
    document.body.dataset.spectacle = t.spectacle;
  }, [t.spectacle]);

  return (
    <React.Fragment>
      <SceneBackdrop />
      <ScrollProgress />
      <Hud currentSteps={currentSteps} percent={percent} />
      <Hero
        currentSteps={currentSteps}
        percent={percent}
        nextMilestone={nextMilestone}
        nextProgress={nextProgress}
      />
      <div className="divider"></div>
      <SummaryCards
        currentSteps={currentSteps}
        percent={percent}
        nextMilestone={nextMilestone}
        lastMilestone={lastMilestone}
        nextProgress={nextProgress}
        etaYears={etaYears}
      />
      <div className="divider"></div>
      <VerifiedGallery verified={walks} />
      <div className="divider"></div>
      <Journey currentSteps={currentSteps} density={t.density} />

      <footer className="footer">
        <p className="quote">"Every step counts. Every step is counted. Walk to the sun."</p>
        <p className="also">
          <a href="/log">Log my steps</a> · <a href="/safety">Safety</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
        </p>
        <p className="small">100K Step Club · Journey to the Sun · v1.0</p>
      </footer>

      <TweaksPanel>
        <TweakSection label="Counter preview" />
        <TweakToggle label="Use live count" value={t.useRealCount}
                     onChange={v => setTweak("useRealCount", v)} />
        {!t.useRealCount && (
          <TweakSelect label="Preview at"
                       value={String(t.previewSteps)}
                       options={[
                         { value: "1000000",    label: "1M — end of Phase 1" },
                         { value: "10000000",   label: "10M — Silk Road" },
                         { value: "50000000",   label: "50M — Around the World" },
                         { value: "480000000",  label: "480M — The Moon" },
                         { value: "1740000000", label: "1.74B — Sun's diameter" },
                         { value: "48750000000",label: "48.75B — Venus" },
                         { value: "68750000000",label: "68.75B — Mars" },
                         { value: "93500000000",label: "93.5B — Halfway to the Sun" },
                         { value: "150000000000",label:"150B — entering Arrival" },
                         { value: "187000000000",label:"187B — THE SUN" },
                       ]}
                       onChange={v => setTweak("previewSteps", parseInt(v, 10))} />
        )}

        <TweakSection label="Spectacle" />
        <TweakRadio label="Effects"
                    value={t.spectacle}
                    options={["off", "med", "max"]}
                    onChange={v => setTweak("spectacle", v)} />

        <TweakSection label="Journey density" />
        <TweakRadio label="Show"
                    value={t.density}
                    options={["smart", "all", "markers"]}
                    onChange={v => setTweak("density", v)} />
      </TweaksPanel>

      <UserTweaksFab />
    </React.Fragment>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
