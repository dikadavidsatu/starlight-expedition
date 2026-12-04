// Every tuning number and colour for Starlight Expedition, in one place.
// The playfield is a fixed 1280x720 logical view; the renderer scales it to
// the window, and the camera scrolls over a much larger star map, so no rule
// below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

export const WORLD = { width: 5200, height: 3600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One mission sol, in real seconds of play. */
export const SECONDS_PER_SOL = 45;

/** The mission ends when the sol clock passes this many sols. */
export const MISSION_SOLS = 12;

/** Chart this many bodies and hold this much total value, then dock home to finish. */
export const CHART_QUOTA = 8;
export const VALUE_QUOTA = 120;

export const SHIP = {
  radius: 13,
  accel: 300,
  turnRate: 3.4,
  maxSpeed: 430,
  brakeAccel: 340,
  /** Fuel burned per second of full thrust. */
  thrustFuel: 2.1,
  brakeFuel: 0.9,
  tank: 100,
};

export const SCAN = {
  /** Distance from a body's edge at which a scan can start. */
  range: 190,
  /** Seconds a scan takes to complete. */
  seconds: 2.5,
};

export const HARVEST = {
  /** Distance from a resource node at which the tractor can work. */
  range: 110,
  /** Units pulled in per second of tractor work. */
  rate: 6,
};

export const RESCUE = {
  cost: 30,
  fuel: 45,
  /** Seconds the rescue drone takes to reach a drifting ship. */
  seconds: 5,
};

/** Credits paid per unit of fuel at a station, and per unit of cargo sold there. */
export const STATION = {
  fuelPrice: 0.2,
  dockRange: 130,
};

export const UPGRADES = [
  { id: 'scanner', key: '1', name: 'Long-Range Scanner', cost: 60, text: 'Scan range +60%' },
  { id: 'tank', key: '2', name: 'Auxiliary Tank', cost: 80, text: 'Fuel tank +50' },
  { id: 'engine', key: '3', name: 'Efficient Thrusters', cost: 50, text: 'Fuel burn −35%' },
];

/** What one unit of each resource is worth when sold at a station. */
export const RESOURCE_VALUE = { ore: 1, he3: 3, crystal: 6, data: 4 };
export const RESOURCE_LABEL = { ore: 'Ore', he3: 'Helium-3', crystal: 'Xenocrystal', data: 'Survey Data' };

export const PALETTE = {
  backdrop: '#05070f',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: '#2a3a5e',
  text: '#e8eefc',
  muted: '#93a3c4',
  accent: '#7fd4ff',
  gold: '#f2c94c',
  green: '#7be495',
  red: '#ff6b6b',
  fuel: '#ffb454',
  ship: '#cfe6ff',
  shipTrim: '#ff9d5c',
  waypoint: '#7be495',
  scanRing: '#7fd4ff',
  danger: '#ff6b6b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best expedition score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-expedition.best';
