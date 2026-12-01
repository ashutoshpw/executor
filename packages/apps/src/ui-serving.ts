/** Host-only rendering utilities; the host supplies authorized retained assets. */
export {
  appDocument,
  appAsset,
  appIcon,
  appUiPages,
  appFile,
  assetPath,
  storedAppFile,
} from "./implementation/ui-serving.ts";
export { appWatchScript } from "./implementation/ui-watch.ts";
export { serveRangedFile, type RangedFile } from "./implementation/range-serving.ts";
