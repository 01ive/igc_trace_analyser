# IGC file analyser

This project allows to read *.IGC files and to analyse flight data such as speed and finesse.

## Usage

### Direcly from web

[https://01ive.github.io/igc_trace_analyser/](https://01ive.github.io/igc_trace_analyser/)

### Localy

Download this project and serve it with a local HTTP server (required for ES modules), for example `python3 -m http.server`, then open `http://localhost:8000` in your browser.

## User manual

Use the folder icon at the top left of the screen to select your igc file to analyse.
Move mous cursor on top of graph or carto to analyse the trace.

## Scoring

1. **Relative sink** (35 points max) — How long the flight lasted in terms of "sinks": Based on $I_m = \frac{\text{Duration (s)} \times 1.15}{\max(\text{high}, 250)}$. A sink ($I_m \le 1$) scores $5\text{ points}$, and the maximum ($35\text{ points}$) is reached when the flight lasts five times the duration of a sink.

2. **Thermal utilization** (30 points max) — How many times the pilot recovered the site's elevation gain:
Based on the ratio $\frac{\text{elevation\_total}}{\max(\text{high}, 250)}$. For a site with $400\text{ m}$ of elevation, accumulating $400\text{ m}$ of positive gain (`elevation_total`) means you have recovered 100% of the initial height.

3. **Climb-out / Ceiling above launch** (20 points max):
Based on `elevation_over_start`. Climbing below launch is useful, but climbing above the terrain (`elevation_over_start > 0`) is key for cross-country flying—for example, $20\text{ points}$ are reached at $+250\text{ m}$ above launch.

4. **XC range / Transition** (15 points max):
Based on `distance_max_from_start` (minus the minimum glide distance for a local sink, approximately $1.4\text{ km}$). This rewards leaving the launch area and its immediate surroundings.

## Dependencies

This application relies mainly on
* [leaflet](https://leafletjs.com/) for interactive map.
* [Chart.js](https://www.chartjs.org/) for graphs.
* [gpxparser](https://github.com/Luuka/GPXParser.js) for GPX files.

It also integrates browser-ready adaptations of:
* [igc-parser](https://github.com/Turbo87/igc-parser#readme) (`igc-parser.js`)
* [flight-recorder-manufacturers](https://github.com/Turbo87/flight-recorder-manufacturers) (included in `igc-parser.js`)

## Licences

Please refer to **LICENCE** file.
Third party components licences are located in **licences** local folder.
