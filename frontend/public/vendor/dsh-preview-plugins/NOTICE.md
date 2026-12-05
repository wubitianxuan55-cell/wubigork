# DSH preview plugin bundles

These browser bundles are taken from the following upstream npm packages and applied
through the dsh-better-sidebar host facade. A bundle without a "Modified by gaea"
entry below is the published package, copied verbatim.

## @huanlin/dsh-plugin-better-sidebar-plugin-office 0.2.0

- Upstream: https://github.com/HuanLinOTO/dsh-plugin-better-sidebar-plugin-office
- License: AGPL-3.0
- Bundle: office.js
- Bundle SHA256: 9f82d9ffab9f8d82077a617321ff15f29b2e5447eb805471e96ad5066743c6fe

- Modified by gaea: xlsx-style-fidelity
- Source baseline: HuanLinOTO/dsh-plugin-better-sidebar-plugin-office@fbafdc6 (package 0.1.2; npm 0.2.0 publishes no source and differs only by rebuild noise)
- Changes: ExcelJS-based XLSX converter (styles, merges, dimensions, frozen panes, shared formulas) with a sanitized retry for chart-only drawings; the rest of the plugin is upstream.

- Embedded dependency: exceljs 4.4.0
- Embedded license: MIT
- Embedded license file: exceljs.LICENSE
- Embedded license SHA256: 2ed526b7e7c7681dc2347995b5036ddf73dc27d0539cdea59b6d4a72b63a57a0

## @huanlin/dsh-plugin-better-sidebar-plugin-audio 0.1.0

- Upstream: https://github.com/HuanLinOTO/dsh-plugin-better-sidebar-plugin-audio
- License: MIT
- Bundle: audio.js
- Bundle SHA256: 54dedae6d28992c7dbed798ef972bbe3ab69b5b84a6dfe2311aaadcf883cf8af

## dsh-video-preview 0.1.5

- Upstream: https://github.com/zemul/dsh-video-preview
- License: MIT
- Bundle: video.js
- Bundle SHA256: 1b0b9339c8f70f5e417e4819b50c6383e4740d704060590b75e4d4a5009c2c7d
