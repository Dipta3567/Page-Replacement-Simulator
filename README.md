# Page Replacement Simulator

An interactive, single-page web app that visualizes the FIFO, LRU and Optimal page replacement algorithms step by step and compares them on the same reference string.

**📄 Live demo: [dipta3567.github.io/Page-Replacement-Simulator](https://dipta3567.github.io/Page-Replacement-Simulator/)** (hosted on GitHub Pages)

## Features

- **Three algorithms:** FIFO (first in, first out), LRU (least recently used) and Optimal (replace the page needed furthest in the future).
- **Custom input:** type any reference string (spaces, commas or semicolons as separators), generate a random one, or load a built-in example (the classic textbook string, Belady's anomaly string, and a looping string).
- **Step-by-step playback:** play, pause, step forward, step back, jump to the start or end, and adjust the playback speed.
- **Textbook-style table:** frame contents, hit/fault markers and the evicted page for every step. Clicking a column jumps to that step.
- **Plain-language explanations:** each step states why a page was loaded or which page was replaced and why.
- **Live statistics:** page faults, hits, fault rate and hit rate.
- **Comparison view:** fault counts for all three algorithms side by side, plus a chart of faults for 1 to 10 frames. The app points out Belady's anomaly when FIFO shows it on the current string.
- **Shareable links:** the reference string, frame count and selected tab are stored in the URL hash, so a copied link reopens the same simulation.
- **Keyboard and accessibility support:** keyboard shortcuts, visible focus styles, screen-reader labels and reduced-motion support.

## Tech stack

- HTML, CSS and plain JavaScript (no frameworks and no build step)
- SVG for the comparison chart
- Node.js (built-in `node:assert` only) for the test suite

There are no runtime or development dependencies to install.

## Requirements

- A modern web browser (Chrome, Edge, Firefox or Safari)
- Optional: Python 3, to serve the files locally
- Optional: Node.js 18 or newer, to run the tests

## Getting started

### 1. Get the code

```bash
git clone https://github.com/Dipta3567/Page-Replacement-Simulator.git
cd Page-Replacement-Simulator
```

### 2. Run the app

**Option A: open the file directly.** Open `index.html` in a browser (for example by double-clicking it).

**Option B: use a local web server** (recommended). From the project folder:

Windows (PowerShell or Command Prompt):

```powershell
python -m http.server 8000
```

macOS / Linux:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000> in a browser. Stop the server with `Ctrl+C`.

### Deploying

The project is a set of static files, so it can be hosted as-is on any static host such as GitHub Pages or Netlify. No build step or server-side code is required.

## Configuration

The app has no environment variables, configuration files or secrets. The following limits are defined as constants at the top of `algorithms.js`:

| Constant | Default | Meaning |
| --- | --- | --- |
| `MAX_FRAMES` | `10` | Largest number of frames allowed |
| `MAX_LENGTH` | `60` | Longest reference string allowed |
| `MAX_PAGE` | `999` | Largest page number allowed |

## Usage

1. Enter a reference string, click **Random string**, or choose an example from **Load an example…**.
2. Set the number of frames (1 to 10) and click **Run simulation**. The animation starts at once, and on small screens the page scrolls down to it.
3. Choose the **FIFO**, **LRU** or **Optimal** tab and use the playback controls, or click a table column to jump to that step.
4. Open **Compare all three** to see the fault counts side by side and the faults-versus-frames chart.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play or pause |
| `←` / `→` | Step back / step forward |
| `Home` / `End` | Jump to the first / last step |
| `←` / `→` on the tabs | Switch between algorithm tabs |

## Running the tests

The tests need only Node.js 18 or newer:

```bash
node tests/algorithms.test.js
```

The suite covers `algorithms.js` and checks, among other things:

- The textbook string `7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1`: 15 / 12 / 9 faults (FIFO / LRU / Optimal) with 3 frames, and 10 / 8 / 8 with 4 frames.
- Belady's anomaly on `1 2 3 4 1 2 5 1 2 3 4 5`: FIFO has 9 faults with 3 frames and 10 with 4.
- Frame contents and evicted pages at specific steps.
- Edge cases: one frame, more frames than pages, an empty string, and invalid input (bad text, out-of-range frame counts, unknown algorithms, and non-numeric entries such as `null`).
- 200 random strings, checking that hits plus faults always equal the string length and that no algorithm beats Optimal.

The user interface (`app.js`) has no automated tests and is checked manually in the browser.

The test suite has been run on Windows 11 with Node.js 22. It uses only standard Node.js features and is expected to work on macOS and Linux, but has not been tested there.

## Project structure

```text
page-replacement/
├── index.html                 # Page layout and markup
├── styles.css                 # Styling (dark theme, responsive layout, focus styles, reduced motion)
├── algorithms.js              # FIFO, LRU and Optimal as pure functions (browser and Node.js)
├── app.js                     # UI: controls, playback, table, comparison view and chart
├── tests/
│   └── algorithms.test.js     # Tests for algorithms.js
├── LICENSE
└── README.md
```

`algorithms.js` has no DOM access. In the browser it is exposed as `window.PageReplacement`; in Node.js it can be loaded with `require("./algorithms.js")`. Its main function, `simulate(reference, frameCount, algorithm)`, returns every step of a run, which the UI uses for playback, stepping back and drawing the table.

## Design notes

- **Optimal ties:** when two or more pages are never needed again, the page that was loaded earliest is replaced. This affects only which frame holds which page, never the fault count.
- **Frame slots:** a page stays in the same frame row until it is replaced, as in most textbooks.
- **Deterministic results:** all tie-breaking is by load order and then frame number, so the same input always gives the same output.

## Troubleshooting

- **`python3` is not recognized on Windows:** use `python -m http.server 8000` or `py -m http.server 8000` instead.
- **Port 8000 is already in use:** choose another port, for example `python -m http.server 8080`, and open `http://localhost:8080`.
- **Changes to the code do not appear in the browser:** the browser may be using cached files. Do a hard refresh (`Ctrl+F5` on Windows/Linux, `Cmd+Shift+R` on macOS).
- **The address bar does not update when the page is opened from a `file://` path:** some browsers restrict URL changes for local files. Use a local web server (option B above) to get shareable links.
- **"Frames must be a whole number from 1 to 10" or a page-number error:** check that the reference string contains only whole numbers from 0 to 999 and the frame count is between 1 and 10.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
