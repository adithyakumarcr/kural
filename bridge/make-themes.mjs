// Writes bridge/themes from Kural's colours: node bridge/make-themes.mjs  (a test fails when they differ)
import fs from "node:fs";
import { theme } from "../app/host/projects/look.mjs";

for (const mode of ["dark", "light"]) fs.writeFileSync(new URL(`themes/kural-${mode}.json`, import.meta.url), JSON.stringify(theme(mode), null, 1) + "\n");
