package builtin

// png_phys.go — 给 PNG 写物理分辨率（pHYs 块）。
//
// ECharts canvas 导出的 PNG 不带 pHYs：Word 与 python-docx 只能按缺省 dpi 估
// 原生尺寸，×3 像素比的文档图会被当成三倍大——插入即被强缩，COM helper 的
// 字号可读性检查也跟着误报（「只有原尺寸的 33%」）。写入 96×像素比 后，原生
// 宽度 = 画布落纸宽度，按原生插入即得文档契约里的印刷字号。

import (
	"bytes"
	"encoding/binary"
	"errors"
	"hash/crc32"
	"math"
)

var (
	pngSignature = []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}
	errNotPNG    = errors.New("不是合法 PNG（签名或块结构不符）")
)

// pngSetPhysDPI 返回写入（或替换）pHYs 块后的 PNG 副本；dpi 取整到像素/米
// （PNG 规范单位），紧跟 IHDR 之后。
func pngSetPhysDPI(png []byte, dpi int) ([]byte, error) {
	if dpi <= 0 {
		return nil, errors.New("dpi 必须为正")
	}
	if len(png) < 8 || !bytes.Equal(png[:8], pngSignature) {
		return nil, errNotPNG
	}
	var out bytes.Buffer
	out.Grow(len(png) + 21)
	out.Write(pngSignature)
	ppm := uint32(math.Round(float64(dpi) / 0.0254))
	wrote := false
	for off := 8; off < len(png); {
		if off+8 > len(png) {
			return nil, errNotPNG
		}
		size := int(binary.BigEndian.Uint32(png[off : off+4]))
		end := off + 12 + size
		if size < 0 || end < off || end > len(png) {
			return nil, errNotPNG
		}
		typ := png[off+4 : off+8]
		if !bytes.Equal(typ, []byte("pHYs")) {
			out.Write(png[off:end])
			if !wrote && bytes.Equal(typ, []byte("IHDR")) {
				writePhysChunk(&out, ppm)
				wrote = true
			}
		}
		off = end
	}
	if !wrote {
		return nil, errors.New("PNG 缺 IHDR 块")
	}
	return out.Bytes(), nil
}

// writePhysChunk 写一个 pHYs 块：x/y 像素每米各 4 字节 + 单位字节（1=米）。
func writePhysChunk(out *bytes.Buffer, ppm uint32) {
	var head [8]byte
	binary.BigEndian.PutUint32(head[0:4], 9)
	copy(head[4:8], "pHYs")
	var data [9]byte
	binary.BigEndian.PutUint32(data[0:4], ppm)
	binary.BigEndian.PutUint32(data[4:8], ppm)
	data[8] = 1
	out.Write(head[:])
	out.Write(data[:])
	sum := crc32.NewIEEE()
	sum.Write(head[4:8])
	sum.Write(data[:])
	var crc [4]byte
	binary.BigEndian.PutUint32(crc[:], sum.Sum32())
	out.Write(crc[:])
}
