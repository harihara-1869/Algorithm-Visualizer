# Real Road Pathfinding Visualizer

An interactive web application that visualizes pathfinding algorithms on real-world road networks. Built with React, TypeScript, Deck.gl, and MapLibre GL.

![Project Preview](https://via.placeholder.com/800x400?text=Pathfinding+Visualizer)

## Features

- **Real Road Data**: Fetches actual road networks from OpenStreetMap within a 5 km radius
- **Interactive Map**: Click to place start and end markers on the map
- **Algorithm Visualization**: Watch algorithms explore nodes and edges in real-time
- **Playback Controls**: Play, pause, step forward/backward, and adjust speed
- **OSRM Comparison**: Compare algorithm results with OSRM (Open Source Routing Machine)
- **Statistics**: View path length, nodes visited, and execution time
- **Multiple Algorithms**:
  - Dijkstra's Algorithm
  - A* (A-Star) Search
  - Greedy Best-First Search
  - Bidirectional Search

## Tech Stack

- **Frontend**: React 18 + TypeScript
- **Build Tool**: Vite
- **Mapping**: MapLibre GL + Deck.gl
- **UI Components**: Material UI (MUI)
- **Styling**: SCSS

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

The app will be available at `http://localhost:5173` (default Vite port).

## Usage

1. **Allow Location Access**: The app will attempt to use your geolocation (defaults to RVCE, Bengaluru if denied)
2. **Place First Marker**: Click anywhere on the map to set the starting point
3. **Place Second Marker**: Click within the 5 km radius circle to set the destination
4. **Select Algorithm**: Choose from Dijkstra, A*, Greedy, or Bidirectional
5. **Run Visualization**: Click "Run" to start the algorithm animation
6. **Control Playback**: Use the scrubber to pause, play, or step through the algorithm

## Project Structure

```
src/
├── App.tsx               # Main application component
├── main.tsx             # React entry point
├── components/
│   ├── Sidebar.tsx      # Control panel sidebar
│   └── AlgorithmScrubber.tsx  # Playback controls
├── hooks/
│   ├── usePathfinding.ts    # Algorithm execution logic
│   ├── useRoadGraph.ts      # Road network data fetching
│   ├── useMarkerPlacement.ts # Marker placement handling
│   ├── useOsrmComparison.ts # OSRM route comparison
│   └── useGeolocation.ts    # User location handling
├── lib/
│   ├── algorithms.ts    # Pathfinding algorithm implementations
│   ├── overpass.ts     # OpenStreetMap Overpass API
│   ├── osrm.ts         # OSRM routing API
│   └── geo.ts          # Geographic utilities
└── types.ts            # TypeScript type definitions
```

## Algorithms

### Dijkstra's Algorithm
Guarantees the shortest path by exploring nodes in order of increasing distance from the start.

### A* Search
Uses heuristics to find the shortest path more efficiently than Dijkstra when a good heuristic is available.

### Greedy Best-First Search
Optimizes for speed by always exploring the node that appears closest to the goal.

### Bidirectional Search
Runs two searches simultaneously from start and end, meeting in the middle for faster exploration.

## API Credits

- **OpenStreetMap**: Road network data via Overpass API
- **CARTO**: Dark map tiles
- **OSRM**: Route comparison

## License

MIT