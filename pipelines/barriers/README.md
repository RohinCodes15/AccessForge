# Project Sidewalk Barriers Pipeline

Fetches and saves `/v3/api/overallStats?filetype=json` snapshots from Project Sidewalk for Washington, DC (`sidewalk-dc.cs.washington.edu`) and Seattle (`sidewalk-sea.cs.washington.edu`).

## Usage

From the repository root:

```bash
python3 -m pipelines.barriers.fetch_overall_stats
```

By default, JSON snapshots are written to `pipelines/barriers/data/`:
- `dc_overall_stats.json`
- `seattle_overall_stats.json`

## Tests

```bash
python3 -m unittest discover -s pipelines/barriers/tests
```
