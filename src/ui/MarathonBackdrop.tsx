export function MarathonBackdrop({ active }: { active: boolean }) {
  return (
    <div className={`marathon-backdrop${active ? ' is-active' : ''}`} aria-hidden="true">
      <div className="marathon-backdrop__grid" />
      <div className="marathon-backdrop__ring marathon-backdrop__ring--a" />
      <div className="marathon-backdrop__ring marathon-backdrop__ring--b" />
      <div className="marathon-backdrop__line marathon-backdrop__line--a" />
      <div className="marathon-backdrop__line marathon-backdrop__line--b" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--a" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--b" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--c" />
      <div className="marathon-backdrop__scan" />
      <div className="marathon-backdrop__hazard" />
      <div className="marathon-backdrop__ticker">
        <span>SECTOR 04 // RUNNER TELEMETRY // LINK STABLE // SIGNAL 98.4 //</span>
      </div>
      <div className="marathon-backdrop__vignette" />
    </div>
  );
}
