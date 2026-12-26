import {
  ARENA_HALF_X,
  ARENA_HALF_Z,
  OBSTACLES,
  PLATFORM_HALF,
  RAMP_HALF_WIDTH,
  RAMP_OUTER,
} from '../game/world/mapData';
import {
  CASTLE_MAX_Z,
  CASTLE_MIN_X,
  CASTLE_RAMPS,
  ITALIAN_HEALTH_PADS,
  ITALIAN_HALF_X,
  ITALIAN_HALF_Z,
  ITALIAN_PIAZZA,
  ITALIAN_SOLIDS,
} from '../game/world/italianTownData';
import {
  SHIPMENT_BARRELS,
  SHIPMENT_CONTAINERS,
  SHIPMENT_CRATES,
  SHIPMENT_HALF_X,
  SHIPMENT_HALF_Z,
  SHIPMENT_NE_ANNEX,
} from '../game/world/shipmentData';
import { CASTLE_MINIMAP, CASTLE_SITES } from '../game/world/castleData';
import type { MapId, RadarBlip } from '../game/types';

interface MinimapProps {
  mapId: MapId;
  blips: RadarBlip[];
}

const RADAR_RADIUS = 24; // meters shown from player center to rim
const RIM_CLAMP = 21.6;
const RAD2DEG = 180 / Math.PI;

export function Minimap({ mapId, blips }: MinimapProps) {
  const player = blips.find((b) => b.isPlayer);
  const cx = player?.x ?? 0;
  const cz = player?.z ?? 0;
  const halfX =
    mapId === 'shipment'
      ? SHIPMENT_HALF_X
      : mapId === 'italian-town'
        ? ITALIAN_HALF_X
        : mapId === 'de-castle'
          ? CASTLE_MINIMAP.half
          : ARENA_HALF_X;
  const halfZ =
    mapId === 'shipment'
      ? SHIPMENT_HALF_Z
      : mapId === 'italian-town'
        ? ITALIAN_HALF_Z
        : mapId === 'de-castle'
          ? CASTLE_MINIMAP.half
          : ARENA_HALF_Z;

  return (
    <div className="hud-minimap" aria-label="Radar minimap">
      <span className="minimap-north" aria-hidden="true">
        N
      </span>
      <svg className="minimap-svg" viewBox={`${-RADAR_RADIUS} ${-RADAR_RADIUS} ${RADAR_RADIUS * 2} ${RADAR_RADIUS * 2}`}>
        <defs>
          <clipPath id="fb-radar-clip">
            <circle cx={0} cy={0} r={RADAR_RADIUS - 0.5} />
          </clipPath>
        </defs>

        {/* Subtle range rings & north-south/east-west crosshairs */}
        <circle cx={0} cy={0} r={RADAR_RADIUS * 0.5} className="minimap-grid-ring" />
        <line x1={-RADAR_RADIUS} y1={0} x2={RADAR_RADIUS} y2={0} className="minimap-grid-axis" />
        <line x1={0} y1={-RADAR_RADIUS} x2={0} y2={RADAR_RADIUS} className="minimap-grid-axis" />

        {/* Wireframe map geometry translated around player, fixed North-Up (-Z = up) */}
        <g clipPath="url(#fb-radar-clip)">
          <g transform={`translate(${-cx}, ${-cz})`}>
            {/* Outer arena perimeter wireframe */}
            <rect
              x={-halfX}
              y={-halfZ}
              width={halfX * 2}
              height={halfZ * 2}
              className="minimap-bounds"
            />

            {mapId === 'shipment' ? (
              <>
                {SHIPMENT_CONTAINERS.map((def) => {
                  if (def.kind === 'open') {
                    const wallZ = def.d / 2 - 0.08;
                    return (
                      <g key={def.id} transform={`rotate(${def.rotDeg} ${def.x} ${def.z})`}>
                        <rect
                          x={def.x - def.w / 2}
                          y={def.z - def.d / 2}
                          width={def.w}
                          height={def.d}
                          className="minimap-zone"
                        />
                        <rect
                          x={def.x - def.w / 2}
                          y={def.z - wallZ - 0.08}
                          width={def.w}
                          height={0.16}
                          className="minimap-building"
                        />
                        <rect
                          x={def.x - def.w / 2}
                          y={def.z + wallZ - 0.08}
                          width={def.w}
                          height={0.16}
                          className="minimap-building"
                        />
                      </g>
                    );
                  }
                  return (
                    <g key={def.id} transform={`rotate(${def.rotDeg} ${def.x} ${def.z})`}>
                      <rect
                        x={def.x - def.w / 2}
                        y={def.z - def.d / 2}
                        width={def.w}
                        height={def.d}
                        className="minimap-building"
                      />
                    </g>
                  );
                })}
                <rect
                  x={SHIPMENT_NE_ANNEX.x - SHIPMENT_NE_ANNEX.w / 2}
                  y={SHIPMENT_NE_ANNEX.z - SHIPMENT_NE_ANNEX.d / 2}
                  width={SHIPMENT_NE_ANNEX.w}
                  height={SHIPMENT_NE_ANNEX.d}
                  className="minimap-cover"
                />
                {SHIPMENT_CRATES.map((def, idx) => (
                  <rect
                    key={`crate-${idx}`}
                    x={def.x - def.w / 2}
                    y={def.z - def.d / 2}
                    width={def.w}
                    height={def.d}
                    transform={`rotate(${def.rotDeg} ${def.x} ${def.z})`}
                    className="minimap-cover"
                  />
                ))}
                {SHIPMENT_BARRELS.map((b, idx) => (
                  <circle
                    key={`barrel-${idx}`}
                    cx={b.x}
                    cy={b.z}
                    r={b.r}
                    className="minimap-cover"
                  />
                ))}
              </>
            ) : mapId === 'de-castle' ? (
              <>
                {/* Dry moat ring & bridges */}
                {CASTLE_MINIMAP.moat.map((r, idx) => (
                  <rect key={`moat-${idx}`} x={r.x - r.w / 2} y={r.z - r.d / 2} width={r.w} height={r.d} className="minimap-water" />
                ))}
                {CASTLE_MINIMAP.zones.map((r, idx) => (
                  <rect key={`zone-${idx}`} x={r.x - r.w / 2} y={r.z - r.d / 2} width={r.w} height={r.d} className="minimap-zone" />
                ))}
                {CASTLE_MINIMAP.platforms.map((r, idx) => (
                  <rect key={`plat-${idx}`} x={r.x - r.w / 2} y={r.z - r.d / 2} width={r.w} height={r.d} className="minimap-ramp" />
                ))}
                {CASTLE_MINIMAP.bridges.map((r, idx) => (
                  <rect key={`bridge-${idx}`} x={r.x - r.w / 2} y={r.z - r.d / 2} width={r.w} height={r.d} className="minimap-ramp" />
                ))}
                {CASTLE_MINIMAP.circles.map((c, idx) => (
                  <circle key={`well-${idx}`} cx={c.x} cy={c.z} r={c.r} className="minimap-cover" />
                ))}
                {CASTLE_MINIMAP.walls.map((r, idx) => (
                  <rect key={`wall-${idx}`} x={r.x - r.w / 2} y={r.z - r.d / 2} width={r.w} height={r.d} className="minimap-building" />
                ))}
                {CASTLE_MINIMAP.towers.map((c, idx) => (
                  <circle key={`tower-${idx}`} cx={c.x} cy={c.z} r={c.r} className="minimap-building" />
                ))}
                {/* Bombsite landmarks */}
                {(['A', 'B'] as const).map((label) => {
                  const site = label === 'A' ? CASTLE_SITES.a : CASTLE_SITES.b;
                  return (
                    <text
                      key={`site-${label}`}
                      x={site.x}
                      y={site.z + 0.85}
                      textAnchor="middle"
                      fontSize={2.6}
                      fontWeight={700}
                      fill="rgba(255, 222, 150, 0.85)"
                    >
                      {label}
                    </text>
                  );
                })}
              </>
            ) : mapId === 'italian-town' ? (
              <>
                {/* NE Castle elevated courtyard & 3 staircases */}
                <rect
                  x={CASTLE_MIN_X}
                  y={-ITALIAN_HALF_Z}
                  width={ITALIAN_HALF_X - CASTLE_MIN_X}
                  height={CASTLE_MAX_Z - -ITALIAN_HALF_Z}
                  className="minimap-zone"
                />
                {[CASTLE_RAMPS.main, CASTLE_RAMPS.north, CASTLE_RAMPS.east].map((r, idx) => (
                  <rect
                    key={idx}
                    x={r.minX}
                    y={r.minZ}
                    width={r.maxX - r.minX}
                    height={r.maxZ - r.minZ}
                    className="minimap-ramp"
                  />
                ))}
                {/* Central piazza circle */}
                <circle cx={ITALIAN_PIAZZA.x} cy={ITALIAN_PIAZZA.z} r={ITALIAN_PIAZZA.radius - 0.2} className="minimap-zone" />
                {/* Town buildings, canal, fountain, walls & cover */}
                {ITALIAN_SOLIDS.map((s, idx) => (
                  <rect
                    key={idx}
                    x={s.x - s.w / 2}
                    y={s.z - s.d / 2}
                    width={s.w}
                    height={s.d}
                    className={
                      s.kind === 'house' || s.kind === 'castle'
                        ? 'minimap-building'
                        : 'minimap-cover'
                    }
                  />
                ))}
                {/* Health pickup pad (+) */}
                {ITALIAN_HEALTH_PADS.map((pad) => (
                  <g key={pad.id} transform={`translate(${pad.x}, ${pad.z})`}>
                    <line x1={-1.1} y1={0} x2={1.1} y2={0} className="minimap-medkit" />
                    <line x1={0} y1={-1.1} x2={0} y2={1.1} className="minimap-medkit" />
                  </g>
                ))}
              </>
            ) : (
              <>
                {/* Ice Arena central plateau & north/south ramps */}
                <rect
                  x={-PLATFORM_HALF}
                  y={-PLATFORM_HALF}
                  width={PLATFORM_HALF * 2}
                  height={PLATFORM_HALF * 2}
                  className="minimap-zone"
                />
                <rect
                  x={-RAMP_HALF_WIDTH}
                  y={PLATFORM_HALF}
                  width={RAMP_HALF_WIDTH * 2}
                  height={RAMP_OUTER - PLATFORM_HALF}
                  className="minimap-ramp"
                />
                <rect
                  x={-RAMP_HALF_WIDTH}
                  y={-RAMP_OUTER}
                  width={RAMP_HALF_WIDTH * 2}
                  height={RAMP_OUTER - PLATFORM_HALF}
                  className="minimap-ramp"
                />
                {OBSTACLES.map((o, idx) => (
                  <rect
                    key={idx}
                    x={o.x - o.w / 2}
                    y={o.z - o.d / 2}
                    width={o.w}
                    height={o.d}
                    className={o.kind === 'ice' || o.kind === 'pillar' ? 'minimap-building' : 'minimap-cover'}
                  />
                ))}
              </>
            )}
          </g>

          {/* Teammates and enemies (position + facing direction) */}
          {blips.map((b) => {
            if (b.isPlayer) return null;
            const dx = b.x - cx;
            const dz = b.z - cz;
            const dist = Math.hypot(dx, dz);
            const clamped = dist > RIM_CLAMP;
            const px = clamped ? (dx / dist) * RIM_CLAMP : dx;
            const pz = clamped ? (dz / dist) * RIM_CLAMP : dz;
            const deg = -b.yaw * RAD2DEG;
            return (
              <g
                key={b.id}
                transform={`translate(${px}, ${pz}) rotate(${deg})`}
                className={`minimap-blip minimap-blip--${b.team}${clamped ? ' is-edge' : ''}`}
              >
                <polygon points="0,-1.8 1.25,1.4 0,0.65 -1.25,1.4" />
              </g>
            );
          })}

          {/* Player FOV cone & directional arrow at center */}
          {player && (
            <g
              transform={`rotate(${-player.yaw * RAD2DEG})`}
              className={`minimap-player minimap-player--${player.team}`}
            >
              <path d="M 0 0 L -5.5 -9.5 A 11 11 0 0 1 5.5 -9.5 Z" className="minimap-fov" />
              <polygon points="0,-2.3 1.65,1.8 0,0.85 -1.65,1.8" className="minimap-player-arrow" />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
