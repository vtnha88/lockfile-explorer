# Lockfile Explorer

Công cụ xem **cây phụ thuộc** của một dự án JavaScript từ lockfile của nó: gói nào kéo theo gói nào, vì sao một gói có mặt trong `node_modules`, nhánh nào làm dự án phình to, thư viện nào bị cài nhiều phiên bản, license nào cần để ý, và giữa hai lần cập nhật đã thay đổi những gì.

Toàn bộ chạy **trong trình duyệt**, đóng gói thành **một file HTML duy nhất** (`dist/index.html`, ~490 KB), không cần server. Lockfile không rời khỏi máy; chỉ khi bạn bật các tính năng tra cứu (dung lượng/license từ registry, lỗ hổng từ OSV) thì **tên + phiên bản** gói mới được gửi đi.

Giao diện tiếng Việt / tiếng Anh, theme sáng / tối.

---

## Mục lục
1. [Định dạng hỗ trợ](#định-dạng-hỗ-trợ)
2. [Tính năng](#tính-năng)
3. [Chạy và phát triển](#chạy-và-phát-triển)
4. [Kiến trúc](#kiến-trúc)
5. [Cây thư mục và nhiệm vụ từng file](#cây-thư-mục-và-nhiệm-vụ-từng-file)
6. [Luồng dữ liệu](#luồng-dữ-liệu)
7. [Quy ước khi sửa code](#quy-ước-khi-sửa-code)
8. [Giới hạn đã biết](#giới-hạn-đã-biết)

---

## Định dạng hỗ trợ

| Trình quản lý gói | File | Ghi chú |
|---|---|---|
| npm | `package-lock.json` v1, v2, v3 | v1 không ghi dependency trực tiếp → thả kèm `package.json` để chính xác |
| Yarn classic | `yarn.lock` v1 | thả kèm `package.json` để biết devDependencies |
| Yarn Berry | `yarn.lock` (`__metadata`) | như trên |
| pnpm | `pnpm-lock.yaml` v5.x, v6, v9 | gồm workspaces (`importers`) |
| Bun | `bun.lock` (dạng văn bản) | `bun.lockb` nhị phân: chạy `bun install --save-text-lockfile` trước |

Định dạng được nhận diện theo nội dung file, không cần đúng tên file.

## Tính năng

**Ba cách xem**
- **Sơ đồ cây**: cây mở dần theo từng click, vẽ trên canvas nên mượt với hàng chục nghìn nút (đo được < 3 ms/khung với 8.000 nút đang mở). Vòng lặp phụ thuộc hiện thành nút lá có nhãn "↻", gói đã mở ở nhánh khác có viền nét đứt.
- **Phân bổ**: treemap theo nhánh — mỗi gói chỉ được tính một lần, ở nhánh *đầu tiên* kéo nó vào — đếm theo **số gói** hoặc theo **dung lượng**. Kèm danh sách "nhánh nặng nhất".
- **Danh sách**: bảng mọi gói, sắp xếp theo độ sâu / số gói phụ thuộc / transitive / dung lượng / license, lọc theo trực tiếp, dev, trùng bản, vòng lặp, license, lỗ hổng.

**Tìm và truy vết**
- Gõ tên gói → tự mở đường đi ngắn nhất từ root tới gói đó, highlight và đưa vào giữa màn hình; có thể ẩn các nhánh khác.
- Bảng chi tiết gói: số phụ thuộc trực tiếp / transitive / bị phụ thuộc bởi, độ sâu, đường đi từ root, danh sách dependents và dependencies, license, link tải gói.
- Tắt devDependencies để xem riêng phần chạy production.

**Dung lượng và license**
- Dung lượng một gói và tổng dung lượng mọi thứ nó kéo theo, lấy từ **npm registry** (hoặc registry riêng: Verdaccio, mirror công ty — đổi ngay trong bảng chi tiết). Có cache trên máy và chế độ offline.
- Hoặc **chọn thư mục `node_modules`** để đo dung lượng *thật* trên đĩa (tính cả bản cài trùng, cấu trúc `.pnpm`, gói thừa không có trong lockfile). Đọc tại chỗ, không tải lên đâu.
- License lấy từ lockfile, registry hoặc `node_modules`; bảng **"License đáng chú ý"** cho cả dự án: copyleft (GPL/AGPL…), copyleft yếu (LGPL/MPL…), license riêng, thiếu license.

**Gói trùng phiên bản**
- Liệt kê thư viện bị cài nhiều bản, viền cam trên sơ đồ.
- **Gợi ý gộp**: tìm một phiên bản mà *mọi* khoảng phiên bản được yêu cầu (`^1.2.0`, `~2.0`…) đều chấp nhận. Nếu có, tạo sẵn đoạn `overrides` (npm, bun) / `resolutions` (yarn) / `pnpm.overrides` để copy. Nếu không, chỉ ra gói nào đang chặn và nó yêu cầu khoảng nào.

**So sánh hai lockfile**
- Chọn bản lockfile cũ → danh sách gói **thêm / xoá / đổi phiên bản**, đánh dấu major / minor / patch và hạ phiên bản, lọc "chỉ trực tiếp", tính thay đổi dung lượng.
- Trên sơ đồ: viền xanh lá = gói mới, xanh dương = đổi bản, đỏ hồng = lên major; chip "±" trên nhánh đang thu gọn có thay đổi bên trong.

**Lỗ hổng bảo mật** (bật khi cần): tra [OSV.dev](https://osv.dev) cho các gói đang hiển thị, hiện mã CVE, mức độ, mô tả.

**Xuất và chia sẻ**
- Ảnh **SVG / PNG** của toàn bộ cây đang mở hoặc treemap.
- **Báo cáo CSV** (mỗi gói một dòng, mở bằng Excel/Sheets) hoặc **JSON** (tổng quan, gói trùng + gợi ý, kết quả so sánh, danh sách gói).
- **Link chia sẻ**: URL lưu gói đang chọn, tab, bộ lọc dev, cách đếm treemap (`#pkg=lodash@4.17.21&tab=treemap`). Người nhận mở link rồi thả cùng lockfile là thấy đúng chỗ đó. Lockfile không nằm trong link.

## Chạy và phát triển

Yêu cầu: Node.js ≥ 22 (cho test và script chụp màn hình), Chrome (chỉ cho script chụp màn hình).

```bash
npm install
npm run build     # → dist/index.html: một file tự chứa (React, D3, worker, CSS đều được nhúng)
npm test          # 41 test (node --test), chạy < 1 giây, không cần mạng
npm run shots     # chụp mọi tổ hợp theme × ngôn ngữ × màn hình vào shots/ để kiểm tra bằng mắt
```

Mở `dist/index.html` trực tiếp bằng trình duyệt là dùng được. Nút **"Load Sample Data"** sinh một lockfile mẫu ~500 gói (có nhánh dev, vòng lặp, gói trùng) để thử nhanh.

- **Build** (`build.mjs`): esbuild bundle worker thành chuỗi, nhúng vào bundle chính; Tailwind sinh CSS; cả hai được chèn vào `src/template.html`.
- **Test** (`test/`): mỗi file fixture mô tả *cùng một* dự án nhỏ ở mọi định dạng, nên mọi bộ đọc phải ra cùng một cây. Mạng được giả lập bằng cách thay `globalThis.fetch`.
- **Chụp màn hình** (`scripts/screenshots.mjs`): điều khiển Chrome headless qua DevTools Protocol, tự bấm qua từng màn hình, báo lỗi nếu app không khởi động, bước nào quá hạn, sai theme/ngôn ngữ hoặc có lỗi console.

## Kiến trúc

### Các lớp

Code chia làm 5 lớp; lớp trên được phép import lớp dưới, **không bao giờ ngược lại**:

```
┌─────────────────────────────────────────────────────────────┐
│ components/   giao diện (React), chia theo vùng màn hình    │
├─────────────────────────────────────────────────────────────┤
│ hooks/        state của từng tính năng, nối services ↔ UI   │
├─────────────────────────────────────────────────────────────┤
│ services/     I/O: registry, OSV, tải file, URL hash        │
├─────────────────────────────────────────────────────────────┤
│ core/         logic thuần: parser, graph, semver, diff,     │
│               dedupe, báo cáo — không DOM, không mạng       │
├─────────────────────────────────────────────────────────────┤
│ shared/       tiện ích nhỏ: i18n, theme, định dạng số,      │
│               license, localStorage an toàn, mapLimit       │
└─────────────────────────────────────────────────────────────┘
        worker/   chạy core/parsers trong Web Worker
```

Hệ quả: toàn bộ `core/` chạy được trong Web Worker và trong Node (test) mà không cần trình duyệt; đổi giao diện không đụng tới logic phân tích.

### Mô hình dữ liệu: graph đã "đóng băng"

Mọi bộ đọc lockfile đều trả về **cùng một cấu trúc** (xem `core/parsers/finalize.js`). Mỗi gói (`name@version`) là một chỉ số `i`, **gốc dự án luôn là `0`**:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `name[i]`, `version[i]`, `license[i]`, `resolved[i]` | mảng chuỗi | thông tin gói |
| `dev`, `optional`, `inCycle`, `rootKind` | `Uint8Array` | cờ; `rootKind` = loại dependency trực tiếp (prod/dev/optional/peer/workspace) |
| `depOff` / `depTgt` | `Int32Array` (CSR) | con của `i` là `depTgt[depOff[i] … depOff[i+1])`, sắp theo tên |
| `revOff` / `revTgt` | `Int32Array` (CSR) | gói phụ thuộc vào `i` |
| `transitive[i]` | `Int32Array` | số gói duy nhất `i` kéo theo |
| `dupCount`, `duplicates` | | gói cài nhiều bản + khoảng phiên bản mỗi gói cha yêu cầu |
| `meta` | object | định dạng, tên file, các con số tổng, cảnh báo (`{ code, n }`) |

Dùng mảng số (CSR) thay vì object lồng nhau để graph 10.000+ gói vẫn nhẹ, chuyển từ worker sang UI không cần copy (transferable buffers).

Graph có thể có vòng lặp; **cây trên màn hình** được dựng lười từ tập "khoá đường đi" đang mở (`"0>12>87"`), mỗi nhánh kiểm tra tổ tiên nên vòng lặp thành nút lá thay vì lặp vô hạn (`core/graph.js`).

### Cây component

```
App                                   (src/App.jsx — chỉ ghép các phần)
├── AppHeader                         logo, file đang mở, tab, Export/Báo cáo, mở file, ngôn ngữ, theme
├── DropZone                          màn hình bắt đầu (chưa có lockfile)
└── (khi đã có lockfile)
    ├── Toolbar                       tìm kiếm + chip đường đi, dev, độ sâu, So sánh, Gói trùng, OSV, Thu gọn
    │   └── SearchBox
    ├── main
    │   ├── TreeCanvas                tab "Sơ đồ cây"
    │   │   └── TreeLegend
    │   ├── TreemapView               tab "Phân bổ"
    │   │   ├── SizeSourcePicker / SizeSourceLine
    │   │   └── LicensePanel
    │   ├── ListView                  tab "Danh sách"
    │   ├── DiffPanel                 panel nổi khi so sánh
    │   ├── DuplicatesPanel           panel nổi gói trùng
    │   │   └── DedupeTip
    │   └── ScanAlert, NoticeBanner, BusyOverlay
    ├── Inspector                     bảng chi tiết gói đang chọn
    │   ├── LicenseValue
    │   ├── SizeSection
    │   │   └── RegistrySetting
    │   ├── VulnList
    │   └── PackageList (×2)
    └── StatusBar
```

### Hook theo tính năng

| Hook | Giữ state gì | Dùng bởi |
|---|---|---|
| `useLockfileWorker` | Web Worker đọc lockfile (dự phòng chạy trên main thread) | App, useComparison |
| `usePreferences` | ngôn ngữ, theme | AppHeader |
| `useTreeExplorer` | nhánh đang mở, gói đang chọn, đường đi tìm kiếm, lọc dev, lệnh camera | Toolbar, TreeCanvas, Inspector… |
| `useOsvScan` | bật/tắt quét, tiến độ, `vulns` | Toolbar, TreeCanvas, Inspector, StatusBar |
| `usePackageData` | dung lượng + license cả dự án (registry hoặc `node_modules`) | TreemapView, ListView, Inspector |
| `useComparison` | kết quả so sánh với lockfile cũ | Toolbar, DiffPanel, TreeCanvas |
| `useShareLink` | đồng bộ URL hash ↔ giao diện | App |
| `useExporter` | xuất ảnh SVG/PNG, báo cáo CSV/JSON | AppHeader |
| `useCopy` | copy vào clipboard + trạng thái "đã copy" | CopyButton |

## Cây thư mục và nhiệm vụ từng file

```
build.mjs                   build một file: bundle worker + app, sinh CSS, chèn vào template
tailwind.config.cjs         bảng màu Tailwind là biến CSS; theme sáng đảo thang màu (50↔950…)
scripts/screenshots.mjs     chụp ma trận theme × ngôn ngữ × màn hình qua Chrome DevTools Protocol
test/                       test node:test + fixtures (một dự án mẫu ở mọi định dạng)
src/
├── main.jsx                khởi tạo ngôn ngữ/theme rồi render <App>
├── App.jsx                 state cấp app (graph, tab, panel, thông báo) + ghép hook và màn hình
├── template.html           khung HTML, nơi build chèn CSS/JS
├── index.css               Tailwind + vài style nền (thanh cuộn, giảm chuyển động)
│
├── shared/                 ── tiện ích, không phụ thuộc lớp nào khác
│   ├── i18n.js             tr('tiếng Việt', 'English'), ngôn ngữ hiện tại, câu cảnh báo khi parse
│   ├── theme.js            theme sáng/tối trên <html data-theme>, onThemeChange cho canvas
│   ├── format.js           fmt (số theo ngôn ngữ), fmtBytes, pct, slug cho tên file
│   ├── license.js          normalizeLicense (mọi dạng trường license), licenseFlag (copyleft…)
│   ├── storage.js          localStorage không bao giờ throw (worker, Node, chế độ riêng tư)
│   └── async.js            mapLimit: chạy song song có giới hạn, huỷ được, báo tiến độ
│
├── core/                   ── logic thuần: không DOM, không mạng
│   ├── parsers/
│   │   ├── index.js        detectAndParse: nhận diện định dạng từng file, gọi bộ đọc phù hợp
│   │   ├── builder.js      GraphBuilder (graph đang dựng), KIND, ROOT_KEY, helper chung
│   │   ├── finalize.js     đóng băng graph: CSR, lọc dev, transitive, vòng lặp (Tarjan), gói trùng
│   │   ├── npm.js          package-lock v1 (lồng nhau) và v2/v3 (map "packages", luật tìm node_modules)
│   │   ├── yarn.js         yarn.lock classic + Berry
│   │   ├── pnpm.js         pnpm-lock v5/v6/v9, workspaces, link:
│   │   └── bun.js          bun.lock → chuyển sang mô hình package-lock v3 rồi dùng npm.js
│   ├── graph.js            truy vấn graph: con/cha, BFS từ root, đường đi, cây hiển thị lười,
│   │                       mở tới độ sâu, cây khung cho treemap, tìm kiếm, closureOf, changedBelow
│   ├── semver.js           parseVersion, cmpSemver, bumpKind, satisfies (^ ~ x * >= < || a - b)
│   ├── diff.js             diffGraphs (thêm/xoá/đổi bản + mức nâng), sizeDelta
│   ├── dedupe.js           suggest (gộp được về bản nào / bị gói nào chặn), overrideSnippet
│   ├── report.js           packageRows, toCSV (chống công thức Excel), toJSON
│   └── sample.js           sinh lockfile mẫu ~500 gói cố định (có dev, vòng lặp, gói trùng)
│
├── services/               ── I/O với bên ngoài
│   ├── registry.js         client npm registry: dung lượng/số file/license một gói, đổi registry,
│   │                       cache localStorage theo registry, phát hiện offline, câu báo lỗi mạng
│   ├── packageData.js      dung lượng + license cả dự án: từ registry hoặc đo thư mục node_modules;
│   │                       sumSizes, spanningBytes (trọng số byte cho treemap)
│   ├── osv.js              tra lỗ hổng OSV.dev theo lô, chi tiết advisory
│   ├── download.js         lưu file (khả năng downloads của artifact hoặc <a download>), SVG→PNG
│   └── share.js            đọc/ghi URL hash, tìm gói theo "name@version"
│
├── worker/
│   └── lockfile.worker.js  nhận { type, files|sample, lang }, đọc file, gọi parser, trả graph
│
├── hooks/                  ── state theo tính năng (xem bảng Hook ở trên)
│   ├── useLockfileWorker.js   useTreeExplorer.js   useOsvScan.js     usePackageData.js
│   ├── useComparison.js       useShareLink.js      useExporter.js    usePreferences.js
│   └── useCopy.js
│
└── components/             ── giao diện, chia theo vùng màn hình
    ├── ui/index.jsx        khối dựng dùng chung: IconButton, CopyButton, ToolbarButton, Segmented,
    │                       Badge, SectionTitle, FloatingPanel, FilterInput
    ├── layout/             AppHeader, Toolbar, SearchBox, StatusBar, Overlays (thông báo, đang xử lý,
    │                       vùng thả file, cảnh báo quét OSV)
    ├── start/DropZone.jsx  màn hình bắt đầu
    ├── tree/               TreeCanvas (canvas + d3-zoom + hiệu ứng), drawTree (vẽ nút, xuất PNG/SVG),
    │                       palette (màu canvas theo theme), TreeLegend
    ├── treemap/            TreemapView, SizeSource (chọn nguồn dung lượng), LicensePanel
    ├── list/ListView.jsx   bảng ảo hoá (chỉ vẽ dòng đang thấy)
    ├── inspector/          Inspector + SizeSection, RegistrySetting, LicenseValue, VulnList,
    │                       PackageList, usePackageInfo
    └── panels/             DiffPanel, DuplicatesPanel, DedupeTip
```

## Luồng dữ liệu

```
 file / sample ──► useLockfileWorker ──► worker: detectAndParse ──► graph (đóng băng, transferable)
                                                                         │
                     App: setG(graph), graphId++ ◄───────────────────────┘
                                │
   ┌──────────────┬─────────────┼───────────────┬─────────────────┬──────────────┐
useTreeExplorer  useOsvScan   usePackageData   useComparison    useShareLink
 (bfs, tree,     (OSV → vulns) (registry /      (worker đọc bản  (URL hash ↔ sel,
  sel, reveal)                  node_modules)    cũ → diffGraphs) tab, dev, metric)
   │                 │              │                 │
   └──────► TreeCanvas / TreemapView / ListView / Inspector / panels  ◄── props
```

- Đọc lockfile luôn chạy trong **Web Worker** nên file 10 MB không làm đơ giao diện; nếu trình duyệt không cho tạo worker, cùng code chạy trên main thread.
- Ngôn ngữ được gửi kèm mỗi yêu cầu tới worker (worker có bản `i18n` riêng) để thông báo lỗi khi parse đúng ngôn ngữ.
- Dữ liệu mạng (registry, OSV) chỉ được gọi khi người dùng yêu cầu, có cache, và mọi lần tải có thể bị huỷ khi đổi gói / đổi file (kết quả cũ bị bỏ).

## Quy ước khi sửa code

- **Chuỗi giao diện**: viết tại chỗ `tr('tiếng Việt', 'English')`. Không lưu câu đã dịch vào dữ liệu — lưu mã (như cảnh báo `{ code, n }`) rồi dịch lúc hiển thị.
- **Màu**: dùng class Tailwind có sẵn (`neutral`, `blue`, `red`, `green`, `amber`, `violet`, `orange`, `yellow`) — chúng tự đảo ở theme sáng. Màu vẽ trên canvas/SVG lấy từ `components/tree/palette.js`.
- **Thêm định dạng lockfile**: tạo `core/parsers/<tên>.js` dùng `GraphBuilder` + `finalize` (hoặc chuyển sang mô hình package-lock như `bun.js`), thêm nhận diện trong `parsers/index.js`, thêm fixture mô tả cùng dự án mẫu vào `test/fixtures/` và một case trong `test/parsers.test.js`.
- **Thêm tính năng có state**: một hook trong `hooks/`, component trong thư mục vùng màn hình tương ứng; `App.jsx` chỉ nối chúng.
- Trước khi commit: `npm test && npm run build && npm run shots`.

## Giới hạn đã biết

- Dung lượng từ registry là `unpackedSize` của từng gói, không phải kích thước thực của `node_modules` (cài trùng, gộp chung). Muốn số thật: chọn thư mục `node_modules`.
- Bên trong khung artifact của claude.ai, kết nối ra ngoài bị chặn: tra registry và OSV chỉ chạy khi mở `dist/index.html` trực tiếp. Chọn thư mục `node_modules` chạy được ở mọi nơi.
- Gợi ý gộp gói trùng xét từng thư viện riêng lẻ; gộp một thư viện đôi khi tự giải quyết thư viện khác mà tool chưa nhận ra.
- pnpm chỉ ghi khoảng phiên bản cho dependency trực tiếp, nên gợi ý gộp với pnpm kém chắc chắn hơn (tool ghi chú điều này).
- Giới hạn 20.000 nút đang mở trên sơ đồ (8.000 khi dùng "Mở tới độ sâu"); dự án lớn hơn nên dùng tab Danh sách.
- Kiểm tra tự động trên Chrome; Firefox/Safari chưa được kiểm tra có hệ thống.
