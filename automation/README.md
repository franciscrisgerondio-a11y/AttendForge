# Local Cloud release

Use Node 24, npm 11, Python 3.12 with Playwright 1.62 and Chromium. Set CHROME to its executable and AF_BASELINES to a directory containing the archived Cloud ZIPs in policy.json. The default is the project root. The updater uses the project's specified Wrangler through npx. A populated npm cache supports offline execution.

Edit notes.md for the next release. Keep the last verified Cloud version, fixture hash and capabilities in policy.json. Review inputs.txt whenever adding source files. The literal version slots in templates cover current documentation. Historical mentions stay literal. Use npm run release:plan -- X.Y.Z for a preview. Run npm run release -- X.Y.Z to prepare and verify. The two phases are also available as release:prepare and release:verify with the same argument.

The release directory holds isolated work, logs, candidate and verified outputs. Use the verified source ZIP as the updated source tree. Keep previous archives. The command never changes the working checkout, commits or deploys. For Git publication explicitly include the exact verified Cloud ZIP despite the repository ZIP ignore rule. Verify the release checksums and the staged file list. For the next release advance previous and add the new reference hash and capability list. Authorize any new media hash or inventory change only after review.

The verifier checks the distribution ZIP and a clean source rebuild. It starts local Miniflare and Chromium fixtures, including a second client with pending operations. It requires completion markers and exact visual parity. Inspect logs on failure. The comparisons are Linux Chromium measurements. Windows launch and real hardware checks remain separate. Keep the signed-off archive and the matching report together.
