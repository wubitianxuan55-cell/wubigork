# Third-Party Notices

## dsh-bloom-theme

- Project: `dsh-bloom-theme`
- Copyright: Copyright (c) 2026 webkubor
- Source: https://github.com/webkubor/dsh-bloom-theme
- Reference version: 0.30.1
- Reference commit: `ab06f1f05058afccfa3c040255ad89dc4a2157ea`
- License: MIT

gaea 的主题色板、OKLCH 双轨配色方法、15 套全量与 12 套精选组织方式参考并移植自
该项目。2026-11-29 复核 0.30.1：调色板、主题令牌、材质与星尘实现相对 0.29.0
未变；上游新增的是 DSH 设置页 CSS 注入时机、设置行图标尺寸、匿名遥测隐私与插件
版本，均属 DSH 专属接线或 gaea 已有等价能力。DSH 专属 DOM 选择器、插件生命周期与
宿主适配代码未复制。

```text
MIT License

Copyright (c) 2026 webkubor

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## deepseek-harness ui-theme

- Project: `deepseek-harness`
- Copyright: Copyright (c) 2026 DeepSeek
- Source: https://github.com/deepseek-ai/deepseek-harness
- Reference commit: `d743267388641bc76f17c45ce8b4c231aed1d32c`
- License: MIT

gaea 的连续曲率层参考该项目 `packages/client/ui-theme/src/styles/corner-shape.css`
及其样式契约：在特性检测内以 `superellipse(1.5)` 平滑元素与伪元素圆角，不支持
`corner-shape` 的引擎保留标准圆弧。gaea 另行采用紧凑圆角尺度，并将控件半径改为
`30%`，不保留真圆控件例外。

```text
MIT License

Copyright (c) 2026 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
