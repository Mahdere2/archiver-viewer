# EPICS Archiver Web Interface

A web interface based on [Chartjs](http://www.chartjs.org/)

## Building

Using docker:
```bash
docker-compose up build
```
## Development

Requires the Node.js version in `.node-version` and [pnpm](https://pnpm.io/installation).

```bash
pnpm install
pnpm start
pnpm test
pnpm run build
```

The browser tests run against `build` with a fake archiver. The comparison also needs Docker or Podman, because it extracts the released image.

```bash
pnpm exec playwright install chromium
pnpm run e2e
pnpm run e2e:compare-release 1.5.2
```

![Chart](./imgs/chart.png)
![SearchResults](./imgs/menu.png)

## Roadmap

See [ROADMAP.md](./ROADMAP.md) for the plan of this fork.
