# Random Pic API

Random image service built on Cloudflare Workers + R2, with format negotiation
(AVIF / WebP / JPEG), edge caching and an embedded image index.

## Project structure

```
worker/src/index.ts          routing, CORS, referer (hotlink) check
worker/src/api/              random / pic / categories / cache / referer handlers
worker/src/data/images.json  generated image index — do not edit by hand
worker/src/data/overrides.json  manual enabled / weight / tags overrides
worker/public/               static assets (index.html, favicon, static/nico.gif)
scripts/                     image upload + index generation
```

## Quick start

```bash
pnpm install
pnpm dev:worker      # http://127.0.0.1:8787
pnpm typecheck
pnpm test
pnpm build:worker    # wrangler deploy --dry-run
pnpm deploy:worker
```

Requires Node.js >= 22 and pnpm 10.

## Image data

The image index is split into generated facts and manual overrides:

- `worker/src/data/images.json` — generated from R2 by `pnpm fetch:images`.
  Contains `id`, `name`, `hash`, `url`, `category` only.
- `worker/src/data/overrides.json` — hand-edited, keyed by image `url`:

  ```json
  {
    "/meitu/anime/100-94b8436c": {
      "enabled": false,
      "weight": 5,
      "tags": ["portrait"]
    }
  }
  ```

  `enabled` defaults to `true`, `weight` to `1`, `tags` to `[]`.

`worker/src/data/index.ts` merges the two at build time, so regenerating the
index never wipes manual settings.

To refresh the index from R2:

```bash
pnpm fetch:images
```

By default it lists the `meitu/` and `travel/` prefixes; override with
`R2_PREFIXES=meitu,travel,other`.

To compress and upload images (requires ImageMagick, `cwebp`, `avifenc` and the
AWS CLI):

```bash
pnpm sync:images [source-dir] [root-folder] [category] [formats]
```

## Configuration

Worker runtime variables (set in `wrangler.jsonc` under `vars`, or in the
Cloudflare dashboard):

| Variable            | Description                                                        |
| ------------------- | ------------------------------------------------------------------ |
| `IMAGE_BASE_URL`    | Fallback origin used by `/api/random` when an image is not in R2   |
| `REFERER_WHITELIST` | Comma-separated hostnames allowed to hotlink images (optional)    |

`REFERER_WHITELIST` semantics: when set, image requests (`/api/pic/*` and
`/api/random`, except `?format=json`) that carry a `Referer` from any other
hostname are rejected with `403`. Requests without a `Referer` (curl, direct
navigation, privacy mode) are allowed. Leave it unset to disable the check.

Local scripts read `.env` (see `.env.example`):

| Variable                | Description              |
| ----------------------- | ------------------------ |
| `R2_ACCOUNT_ID`         | Cloudflare account ID    |
| `R2_BUCKET`             | R2 bucket name           |
| `AWS_ACCESS_KEY_ID`     | R2 S3 access key         |
| `AWS_SECRET_ACCESS_KEY` | R2 S3 secret key         |

## API

| Endpoint                    | Description                              |
| --------------------------- | ---------------------------------------- |
| `/api/random`               | Random image stream                      |
| `/api/random?format=json`   | Random image metadata                    |
| `/api/random?category=xxx`  | Random image within a category           |
| `/api/pic/<path>`           | Image proxy (only `meitu/`, `travel/`)   |
| `/api/categories`           | List categories                          |
| `/api/health`               | Health check                             |
| `/nico.gif`                 | 404 fallback image                       |

Examples:

```html
<img src="https://your-domain.com/api/random" />
<img src="https://your-domain.com/api/random?category=anime" />
```

```bash
curl "https://your-domain.com/api/random?format=json"
# {"success":true,"data":{"id":1,"url":"/api/pic/meitu/anime/100-94b8436c","category":"anime","tags":[]}}
```

## Caching

- `/api/pic/*` — cached at the edge for 30 days. The cache key includes the
  negotiated format (`avif` / `webp` / `jpeg`) so different `Accept` headers
  cannot poison each other. Image filenames contain a content hash, so paths
  are immutable. Missing images are negatively cached for 60 seconds to keep
  broken links from hitting R2 repeatedly.
- `/api/random` — `Cache-Control: no-store`; every request returns a new image.
- `/api/health` — `no-store`.

## License

MIT
