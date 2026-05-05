import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Slider,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import FastForwardIcon from '@mui/icons-material/FastForward';
import FastRewindIcon from '@mui/icons-material/FastRewind';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { useMemo, useState } from 'react';
import { AlgorithmName, Coordinate, OsrmResult, PathResultStats, RoadGraph } from '../types';
import { formatCoord } from '../lib/geo';
import { runAlgorithm } from '../lib/algorithms';

type SidebarProps = {
  center: Coordinate | null;
  firstMarker: Coordinate | null;
  secondMarker: Coordinate | null;
  graph: RoadGraph | null;
  graphLoading: boolean;
  graphError: string | null;
  algorithm: AlgorithmName;
  setAlgorithm: (algorithm: AlgorithmName) => void;
  canRun: boolean;
  isRunning: boolean;
  run: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  jumpStart: () => void;
  jumpEnd: () => void;
  clearFirst: () => void;
  clearSecond: () => void;
  speed: number;
  setSpeed: (speed: number) => void;
  stats: PathResultStats;
  osrm: OsrmResult | null;
  osrmLoading: boolean;
  osrmError: string | null;
  startId: string | null;
  endId: string | null;
};

const algorithms: { value: AlgorithmName; label: string }[] = [
  { value: 'dijkstra', label: 'Dijkstra' },
  { value: 'astar', label: 'A*' },
  { value: 'greedy', label: 'Greedy' },
  { value: 'bidirectional', label: 'BiDir' }
];

export function Sidebar(props: SidebarProps) {
  const [compareOpen, setCompareOpen] = useState(false);

  const compareRows = useMemo(() => {
    if (!props.graph || !props.startId || !props.endId || !compareOpen) return [];
    return algorithms.map((item) => {
      const result = runAlgorithm(props.graph!, props.startId!, props.endId!, item.value);
      const last = result.snapshots[result.snapshots.length - 1];
      return {
        name: item.label,
        steps: result.snapshots.length,
        visited: last?.visitedCount ?? 0,
        distance: last?.pathLength ?? 0,
        time: result.elapsedMs
      };
    });
  }, [compareOpen, props.endId, props.graph, props.startId]);

  const runButton = (
    <span>
      <Button
        fullWidth
        variant="contained"
        startIcon={<PlayArrowIcon />}
        disabled={!props.canRun}
        onClick={props.run}
      >
        Run
      </Button>
    </span>
  );

  return (
    <aside className="sidebar">
      <Stack spacing={2}>
        <Box>
          <Typography variant="h5" fontWeight={800}>Road Pathfinder</Typography>
          <Typography variant="body2" color="rgba(226,232,240,0.72)">Real OSM road graph with algorithm playback</Typography>
          {props.center && <Chip className="location-chip" size="small" label={`${formatCoord(props.center.lat, 'lat')}, ${formatCoord(props.center.lng, 'lng')}`} />}
        </Box>

        <Divider />

        <Box>
          <Typography className="section-title">Algorithm</Typography>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={props.algorithm}
            onChange={(_, value) => value && props.setAlgorithm(value)}
          >
            {algorithms.map((item) => (
              <ToggleButton key={item.value} value={item.value}>{item.label}</ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>

        <Box>
          <Typography className="section-title">Markers</Typography>
          <Stack spacing={1}>
            <PointChip label="First" coordinate={props.firstMarker} onClear={props.clearFirst} />
            <PointChip label="Second" coordinate={props.secondMarker} onClear={props.clearSecond} />
          </Stack>
        </Box>

        <Box className="status-box">
          <Typography variant="body2">
            {props.graphLoading
              ? 'Fetching roads within 5 km...'
              : props.graph
                ? `${props.graph.nodes.size.toLocaleString()} nodes, ${props.graph.edges.size.toLocaleString()} road segments`
                : 'Left-click the map to choose the first marker.'}
          </Typography>
          {props.graphError && <Typography color="error.main" variant="caption">{props.graphError}</Typography>}
        </Box>

        <Box>
          <Typography className="section-title">Playback</Typography>
          <Stack spacing={1}>
            <Tooltip title={props.canRun ? '' : 'Place start and end points first.'}>{runButton}</Tooltip>
            <Stack direction="row" spacing={1}>
              <Button fullWidth variant="outlined" startIcon={<PauseIcon />} onClick={props.pause}>Pause</Button>
              <Button fullWidth variant="outlined" startIcon={<PlayArrowIcon />} onClick={props.resume}>Resume</Button>
            </Stack>
            <Stack direction="row" spacing={1}>
              <IconButton aria-label="Jump to start" onClick={props.jumpStart}><FastRewindIcon /></IconButton>
              <IconButton aria-label="Jump to end" onClick={props.jumpEnd}><FastForwardIcon /></IconButton>
              <IconButton aria-label="Reset playback" onClick={props.reset}><RestartAltIcon /></IconButton>
            </Stack>
          </Stack>
        </Box>

        <Box>
          <Typography className="section-title">Animation Speed</Typography>
          <Slider min={1} max={20} value={props.speed} marks={[{ value: 1 }, { value: 5 }, { value: 10 }, { value: 15 }, { value: 20 }]} step={1} onChange={(_, value) => props.setSpeed(value as number)} />
        </Box>

        <Box className="stats-grid">
          <Stat label="Visited" value={props.stats.visited.toLocaleString()} />
          <Stat label="Steps" value={props.stats.steps.toLocaleString()} />
          <Stat label="Path" value={`${(props.stats.pathLength / 1000).toFixed(2)} km`} />
          <Stat label="Time" value={`${props.stats.elapsedMs.toFixed(1)} ms`} />
        </Box>

        <Box className="status-box">
          <Typography className="section-title">OSRM</Typography>
          {props.osrmLoading && <Typography variant="body2">Fetching comparison route...</Typography>}
          {props.osrm && (
            <Typography variant="body2">
              {(props.osrm.distance / 1000).toFixed(2)} km, {(props.osrm.duration / 60).toFixed(1)} min
            </Typography>
          )}
          {props.osrmError && <Typography color="error.main" variant="caption">{props.osrmError}</Typography>}
        </Box>

        <Button variant="outlined" startIcon={<CompareArrowsIcon />} disabled={!props.graph || !props.startId || !props.endId} onClick={() => setCompareOpen(true)}>
          Compare All
        </Button>

        <Box>
          <Typography className="section-title">Legend</Typography>
          <div className="legend"><i className="swatch start" /> First marker</div>
          <div className="legend"><i className="swatch end" /> Second marker</div>
          <div className="legend"><i className="swatch open" /> Open</div>
          <div className="legend"><i className="swatch closed" /> Closed</div>
          <div className="legend"><i className="swatch path" /> Path</div>
          <div className="legend"><i className="swatch osrm" /> OSRM</div>
        </Box>
      </Stack>

      <Dialog open={compareOpen} onClose={() => setCompareOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Algorithm comparison</DialogTitle>
        <DialogContent>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Route</TableCell>
                <TableCell align="right">Steps</TableCell>
                <TableCell align="right">Visited</TableCell>
                <TableCell align="right">Distance</TableCell>
                <TableCell align="right">Runtime</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {compareRows.map((row) => (
                <TableRow key={row.name}>
                  <TableCell>{row.name}</TableCell>
                  <TableCell align="right">{row.steps}</TableCell>
                  <TableCell align="right">{row.visited}</TableCell>
                  <TableCell align="right">{(row.distance / 1000).toFixed(2)} km</TableCell>
                  <TableCell align="right">{row.time.toFixed(1)} ms</TableCell>
                </TableRow>
              ))}
              {props.osrm && (
                <TableRow>
                  <TableCell>OSRM</TableCell>
                  <TableCell align="right">-</TableCell>
                  <TableCell align="right">-</TableCell>
                  <TableCell align="right">{(props.osrm.distance / 1000).toFixed(2)} km</TableCell>
                  <TableCell align="right">{(props.osrm.duration / 60).toFixed(1)} min</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </DialogContent>
      </Dialog>
    </aside>
  );
}

function PointChip({ label, coordinate, onClear }: { label: string; coordinate: Coordinate | null; onClear: () => void }) {
  return (
    <Chip
      className={`point-chip ${label.toLowerCase()}`}
      label={coordinate ? `${label}: ${formatCoord(coordinate.lat, 'lat')}, ${formatCoord(coordinate.lng, 'lng')}` : `${label}: not placed`}
      deleteIcon={<CloseIcon />}
      onDelete={coordinate ? onClear : undefined}
    />
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
