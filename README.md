# PageCommit

Edit existing HTML and CSS websites visually, review the diff, and publish directly to GitHub. No CMS, external service, analytics, or account beyond GitHub is required.

## Download

Go to [GitHub Releases](https://github.com/ericpassmore/PageCommit/releases).

- **Windows:** download and run the x64 setup executable. The initial release is unsigned; verify the checksum before installation. Windows SmartScreen may display a warning. Do not bypass security warnings for unexpected or unverified files.
- **Browser:** extract the browser ZIP and run `node serve.mjs` (Node.js 22+), then visit `http://127.0.0.1:4173`. Alternatively host the extracted files on a dedicated trusted static web origin. Do not double-click `index.html`.

The local static server does not proxy GitHub requests.

## Connect and edit

1. Create a [fine-grained GitHub personal access token](https://github.com/settings/personal-access-tokens/new) with **Contents: Read and write** for only the repository you intend to edit. Metadata read access is granted automatically. Use an expiration and revoke the token when no longer needed.
2. Open PageCommit, choose **Connect GitHub**, enter the token and `owner/repository`, and optionally enter a branch and repository-relative website root. A blank branch selects the repository's default branch.
3. Select an HTML page. In Visual mode, select an element to change its text, links, images, classes, inline CSS, or structure. Nested text is edited in fragments. In Source mode, edit HTML and CSS directly.
4. Insert basic elements, delete an element or duplicate complete `div`, `span` or `tr` markup up to **64 KiB** per duplication. Duplicate IDs and references are copied unchanged; review them.
5. Repository images may be selected, uploaded or replaced (up to 8 MiB each). Text files are limited to 2 MiB.
6. Review changes and enter a commit message. Publish creates one Git tree and commit on the selected branch. It refuses to publish if the branch head changed and never force-pushes. Branch protections and repository permissions still apply.

PageCommit does not deploy the site itself. Your GitHub Pages or other existing deployment system handles the live update. Publishing to a feature branch normally does not update production.

Edits are drafts in memory until published. Export a draft JSON file if you need to close the app; import it against the same repository, branch and base commit. Refreshing or connecting elsewhere can discard drafts after confirmation. The demo works without a token.

## Security model

- Only requests to `https://api.github.com` are made by the repository client. No analytics, external CDNs, remote API server or update service.
- The browser application sets a restrictive CSP. Preview markup is sanitized and reconstructed from the source parser, rendered in a sandboxed iframe with scripts, forms, external resources and navigation disabled. The preview CSP also blocks external connections. Local images and styles are read from GitHub using the selected commit.
- Preview is deliberately not an execution environment: third-party fonts, JavaScript, remote CSS, remote images, embeds, and certain complex CSS/HTML features are blocked or simplified. This can change the appearance relative to production. The original source is preserved.
- The token stays in memory unless **Remember token** is selected. Browser persistence uses unencrypted local storage; only enable it on a trusted origin/device. Windows uses Electron safeStorage (OS encryption). Uncheck Remember token and reconnect to remove the saved token.
- Desktop isolates renderer processes, denies native permissions and restricts renderer network requests to GitHub API and app-local resources. There is no automatic update check.
- A repository-specific fine-grained token is strongly recommended. Do not share a draft with anyone who should not have the underlying source.

## Development

Requires Node.js 22+.

```sh
npm ci
npm test
npm run dev
npm run build
npm run build:browser
npm run desktop
npm run build:win
```

Use a Windows build host for `build:win` if using electron-builder's default NSIS installer. A manual NSIS script is also provided for unsigned cross-builds from an unpacked Windows app.

Core modules: `src/source.js` performs narrow source edits via parse5 source locations; `src/preview.js` produces the isolated visual preview; `src/github.js` is the Git Data API client. The original repository files remain canonical; no editor metadata is written.

## Test repository

Happy Musik was used as a real static-site fixture. Its [isolated smoke-test branch](https://github.com/ericpassmore/happymusik/tree/pagecommit/v0.1.0-smoke-test) contains a one-line test edit; the main branch was left unchanged.

## Limitations

This is an initial preview, not a full browser runtime, framework editor, or general-purpose website builder. HTML elements without explicit source locations, JavaScript-driven pages, templating/build systems, external assets and some CSS imports are not fully supported. Visual CSS changes are inline declarations; use source mode for shared CSS rules. No PR workflow, automatic merges, deployment status, or automatic conflict resolution yet.

Apache-2.0 licensed.

For a browser smoke test using the Happy Musik fixture (GitHub API requests are intercepted with a fake token, so no real writes are made):

```sh
git clone --branch pagecommit/v0.1.0-smoke-test https://github.com/ericpassmore/happymusik.git ../happymusik-test
python -m pip install playwright
python -m playwright install chromium
npm run build
npm run preview -- --port 4181
# In a second terminal:
python tests/ui-smoke.py
```

Use `HAPPYMUSIK_FIXTURE`, `PAGECOMMIT_URL` and `CHROMIUM_PATH` to override the defaults.
