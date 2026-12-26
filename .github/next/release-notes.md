Preview build of the modernised Archiver Viewer, made from commit `${GITHUB_SHA}`. It is not an official release of the original project.

### Run it with Docker

```bash
docker run --rm -p 8080:8080 ghcr.io/${GITHUB_REPOSITORY}:${VERSION}
```

Then open http://localhost:8080. Use the `next` tag instead of `${VERSION}` to follow the latest preview.

### Run it without Docker

Download `archiver-viewer-${VERSION}.zip` or `.tar.gz`, extract it and serve the folder with any web server, for example:

```bash
python3 -m http.server 8080 --directory archiver-viewer-${VERSION}
```

Opening `index.html` directly from disk does not work.

### Good to know

- Searching and plotting need network access to the CNPEM archiver. The app contacts it with the same protocol, HTTP or HTTPS, that serves the page.
- `SHA256SUMS` has the checksums of both archives.
