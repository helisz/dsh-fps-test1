export function MarathonBackdrop({ active }: { active: boolean }) {
  return (
    <div className={`marathon-backdrop${active ? ' is-active' : ''}`} aria-hidden="true">
      <div className="marathon-backdrop__glow" />
      <div className="marathon-backdrop__streams" />
      <div className="marathon-backdrop__grid" />
      <div className="marathon-backdrop__ring marathon-backdrop__ring--a" />
      <div className="marathon-backdrop__ring marathon-backdrop__ring--b" />
      <div className="marathon-backdrop__line marathon-backdrop__line--a" />
      <div className="marathon-backdrop__line marathon-backdrop__line--b" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--a" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--b" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--c" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--d" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--e" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--f" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--g" />
      <div className="marathon-backdrop__glitch marathon-backdrop__glitch--h" />
      <div className="marathon-backdrop__slice marathon-backdrop__slice--a" />
      <div className="marathon-backdrop__slice marathon-backdrop__slice--b" />
      <div className="marathon-backdrop__slice marathon-backdrop__slice--c" />
      <div className="marathon-backdrop__wave">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
          <polyline
            className="marathon-backdrop__wave-line marathon-backdrop__wave-line--cyan"
            points="0,52 34,52 42,49 50,55 58,45 66,52 104,52 112,51 118,62 124,31 132,53 176,53 190,50 198,53 206,48 214,53 262,53 270,52 276,58 282,42 290,52 344,52 360,51 368,54 376,46 384,52 430,52 438,50 446,56 452,34 460,52 512,52 528,51 536,55 544,44 552,52 604,52 620,50 628,58 636,23 646,53 704,53 718,51 726,54 734,47 742,52 794,52 810,51 818,55 826,40 834,52 888,52 902,51 910,54 918,49 926,52 1000,52"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            className="marathon-backdrop__wave-line marathon-backdrop__wave-line--magenta"
            points="0,52 34,52 42,49 50,55 58,45 66,52 104,52 112,51 118,62 124,31 132,53 176,53 190,50 198,53 206,48 214,53 262,53 270,52 276,58 282,42 290,52 344,52 360,51 368,54 376,46 384,52 430,52 438,50 446,56 452,34 460,52 512,52 528,51 536,55 544,44 552,52 604,52 620,50 628,58 636,23 646,53 704,53 718,51 726,54 734,47 742,52 794,52 810,51 818,55 826,40 834,52 888,52 902,51 910,54 918,49 926,52 1000,52"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <div className="marathon-backdrop__error marathon-backdrop__error--a">SIGNAL LOST //</div>
      <div className="marathon-backdrop__error marathon-backdrop__error--b">LINK ERROR // NODE 04</div>
      <div className="marathon-backdrop__error marathon-backdrop__error--c">SYNC 98.4% // UNSTABLE</div>
      <div className="marathon-backdrop__scan" />
      <div className="marathon-backdrop__hazard" />
      <div className="marathon-backdrop__ticker">
        <span>SECTOR 04 // RUNNER TELEMETRY // LINK STABLE // SIGNAL 98.4 //</span>
      </div>
      <div className="marathon-backdrop__vignette" />
    </div>
  );
}
