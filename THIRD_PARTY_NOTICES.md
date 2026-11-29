# Third-party notices

Marreira Router is licensed under the [MIT License](LICENSE). It includes or adapts the work below, each under its own
license.

## Copied source code

| Project | Where | License |
|---|---|---|
| [9router](https://github.com/decolua/9router), © 2024-2026 decolua and contributors | `vendor/9router/` (translation and provider engine, copied verbatim; our fixes live in `vendor/patches/`) and the two data files generated from it: `public/logos/` and `src/lib/logos-dos-provedores.json` | MIT, kept in [`vendor/9router/LICENSE`](vendor/9router/LICENSE) (in the Docker image, `licenses/MIT-9router.txt`) |

The 9router source in turn ports or adapts:

| Project | Where (inside the 9router copy) | License |
|---|---|---|
| [RTK](https://github.com/rtk-ai/rtk) | `open-sse/rtk/filters/` (shell output filters, ported from Rust) | Apache 2.0, [full text](licenses/Apache-2.0.txt) |
| [caveman](https://github.com/JuliusBrussee/caveman) | `open-sse/rtk/cavemanPrompts.js` (the "concise reply" instruction) | Apache 2.0, [full text](licenses/Apache-2.0.txt) |

`src/upstream/rtk.ts` calls some of the RTK filters with its own detection and limits; it does not change them.

## Fonts

| Font | License |
|---|---|
| [Geist Sans and Geist Mono](https://github.com/vercel/geist-font), © 2023 Vercel, in collaboration with basement.studio | SIL Open Font License 1.1, [full text](licenses/OFL-1.1-Geist.txt) |

## npm dependencies

Installed from `package.json`, each under the license in its own package. `pnpm licenses list --prod` prints the list.

## Trademarks

The files in `public/logos/` are the logos of the providers the router can talk to. They belong to their owners and are
used only to identify each provider. Marreira Router is an independent project: it is not affiliated with, endorsed by or
sponsored by any of them.
