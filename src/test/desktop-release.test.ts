import { expect, it } from "vitest";
import { DESKTOP_RELEASE, desktopAttachmentHeaders } from "@/lib/desktop-release";

it("downloads the desktop installer with the real Movie max name instead of a storage UUID", () => {
  expect(DESKTOP_RELEASE.filename).toBe("Movie max Setup.exe");
  expect(desktopAttachmentHeaders()["content-disposition"]).toBe('attachment; filename="Movie max Setup.exe"; filename*=UTF-8\'\'Movie%20max%20Setup.exe');
});