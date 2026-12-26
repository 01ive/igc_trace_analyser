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

## Dependencies

This application relies mainly on
* [leaflet](https://leafletjs.com/) for interactive map.
* [plotly](https://plotly.com/) for graphs.
* [gpxparser](https://github.com/Luuka/GPXParser.js) for GPX files.

It also integrates browser-ready adaptations of:
* [igc-parser](https://github.com/Turbo87/igc-parser#readme) (`igc-parser.js`)
* [flight-recorder-manufacturers](https://github.com/Turbo87/flight-recorder-manufacturers) (included in `igc-parser.js`)

## Licences

Please refer to **LICENCE** file.
Third party components licences are located in **licences** local folder.
