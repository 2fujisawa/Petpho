# Petpho Gen

An internal AI image studio built for the [Petpho](https://petpho.com) team.

Petpho is a Japanese service where customers submit photos of their own pets to be turned into artwork. This is the tool the team uses to do that work: upload a customer's photo, render it as a Pixar-style 3D character (or a watercolor or oil painting), refine it, place it into a scene, and keep every result in permanent storage tied to the account rather than to one person's browser.

It is a private admin tool, not a public product — a single shared password gates the whole app.

## What it does

- **Generate** — upload a pet photo and describe a style or scene; get back 1–4 renders. Three art styles, and a model picker across three providers.
- **Edit** — re-prompt any result to iterate without starting over.
- **Inpaint** — brush over part of an image and describe what should replace it. A `<canvas>` tool exports the brushed mask at the image's native resolution and sends it for targeted regeneration.
- **Outpaint** — extend a finished image to a new aspect ratio, choosing where the original photo sits on the larger canvas; the model fills the new space by continuing the scene.
- **Scene compose** — drag a pet onto a background (18 built-in scenes or an upload), size and position it, then have a model blend it into one cohesive image with matching light and shadow. Optional background removal first, with a manual touch-up brush for what the segmentation missed.
- **Persistent gallery** — every result is copied into Vercel Blob, so history follows the account across devices and browsers.

## The interesting problems

**Every provider has a different shape.** Flux takes `input_image`, Nano Banana takes `image_input` as an array, GPT Image 2 takes `input_images` and calls its quality knob `quality` instead of `resolution`. They accept different aspect-ratio enums, and only one of them honors a real mask. [`lib/models.ts`](src/lib/models.ts) describes each model once in a single catalog and derives the generate / edit / compose lists from it, so routes and UI stay provider-agnostic — adding a model or a style is a one-entry change. Where a model doesn't support a requested ratio, the resolver snaps to the nearest one it does support.

**Model output URLs expire in about an hour.** A result saved straight from the provider becomes a dead image the next day, and the pixels are unrecoverable. [`lib/storage.ts`](src/lib/storage.ts) copies every result into Blob storage with retries, and says so loudly in the logs when archiving fails, because that failure is silent from the UI's side.

**Providers run out of capacity.** Replicate reports it as a _failed prediction_ carrying the provider's own text, not an HTTP status, so [`lib/replicateRun.ts`](src/lib/replicateRun.ts) matches on the message and retries with backoff — but only for capacity errors, since a rejected prompt fails identically no matter how many times you ask. If retries don't clear it, the request falls back to a model from a _different_ provider (capacity crunches are provider-wide), and only the outputs that actually failed are re-run.

**A brushed mask means different things to different models.** Flux Fill Pro repaints strictly inside the mask. The others rewrite the whole frame from the prompt, so the brushed region is composited onto the image as a translucent tint and described in words instead — a hint the model can follow, not a boundary it enforces. Outpainting keeps two separate masks for the same reason: merging them would let the user's edit prompt paint across the newly extended border.

**Misconfiguration should be legible.** [`lib/env.ts`](src/lib/env.ts) knows which variables the app needs, what a valid one looks like, and how to fix a broken one. `/api/status` exercises each credential against its provider and the studio shows a banner on load — so a revoked token is a sentence you can act on, not a raw provider error thrown at someone half-way through a job they've already paid for.

## Architecture

```
src/
├── app/
│   ├── studio/page.tsx              Main UI (client-rendered, Tailwind)
│   ├── login/page.tsx               Password gate
│   └── api/
│       ├── generate/                Photo → styled render (1–4 outputs, optional background photo)
│       ├── inpaint/                 Brushed edit / outpaint to a new aspect ratio
│       ├── compose/                 Pet + background → composite scene
│       ├── remove-bg/               Grounded SAM cutout → transparent PNG
│       ├── upload-cutout/           Save a hand-refined cutout
│       ├── history/                 List past generations from Blob
│       ├── delete/                  Remove a generation
│       ├── status/                  Report missing / rejected credentials
│       └── auth/                    Session cookie issuance
├── components/studio/               InpaintCanvas, CutoutRefiner, ImageCard, ConfigBanner, shared controls
├── hooks/                           usePersistedState, useDictation, useWheelBrushZoom
├── lib/
│   ├── models.ts                    One catalog of image models + per-role lists and resolvers
│   ├── styles.ts                    Art-style prompt recipes (Pixar, watercolor, oil)
│   ├── storage.ts                   Rehosts model output to permanent Blob URLs
│   ├── replicate.ts                 Lazily built, token-checked Replicate client
│   ├── replicateRun.ts              Retry on provider capacity errors, friendly error text
│   ├── env.ts                       Which env vars are needed, and what a broken one looks like
│   ├── routeError.ts                One error shape (and one body parser) for every route
│   ├── cutout.ts                    Segmentation mask → clean alpha channel
│   ├── sharpConfig.ts               Memory-capped sharp instance + safe dimension reads
│   ├── session.ts                   Signed, expiring session cookie
│   ├── geometry.ts / browser.ts     Pure helpers (client + server) / browser-only helpers
│   └── api.ts                       Client wrappers for the app's own routes
├── types/studio.ts                  Gallery / editor / job types
└── proxy.ts                         Middleware enforcing the auth gate
```

Long-running work — an edit, a composite — is fired and forgotten: everything the request needs is snapshotted up front, so you can queue several, switch models, or leave the screen entirely and each one still lands in the gallery on its own.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · sharp · Replicate API · Vercel Blob · deployed on Vercel

Image models: Flux Kontext Pro, Flux Fill Pro (Black Forest Labs) · Nano Banana Pro (Google) · GPT Image 2 (OpenAI) · Grounded SAM for segmentation.

## Running locally

```bash
npm install
vercel env pull   # or fill in .env.local by hand — see .env.example
npm run dev
```

Needs `REPLICATE_API_TOKEN` and `ADMIN_PASSWORD`. Storage authenticates by OIDC on Vercel and needs no secret of its own; [`.env.example`](.env.example) documents every variable and where to get it. Any deployment reports on its own configuration at `/api/status`.

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run build       # production build
```
