import type { TransferDirection, TransferStateAccess } from "./types";

export function buildTransferContext(s: TransferStateAccess, dir: TransferDirection) {
  return {
    src: dir === "ltr" ? s.leftSource() : s.rightSource(),
    dst: dir === "ltr" ? s.rightSource() : s.leftSource(),
    srcFolder: s.currentFolder(dir === "ltr" ? "left" : "right"),
    dstFolder: s.currentFolder(dir === "ltr" ? "right" : "left"),
    dstAbs: dir === "ltr" ? s.rightAbsPath() : s.leftAbsPath(),
  };
}
